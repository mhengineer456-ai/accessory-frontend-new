import React, { useState, useEffect, useMemo, useRef } from "react";
import "./PoDashboard.css";
import { getBackendUrl } from "../utils/api";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  generatePurchaseOrderPDF,
  downloadPdfBlob,
  buildPoQrUrls,
  toDataURL_QR
} from "./GeneratePOView";

// Local Storage Keys
const PO_DASH_KEYS = {
  API_KEY: "po_dash_api_key",
  SPREADSHEET_ID: "po_dash_spreadsheet_id",
  GST_ENABLED: "po_dash_gst_enabled",
  GST_PERCENTAGE: "po_dash_gst_percentage",
  SHADE_ENABLED: "po_dash_shade_enabled"
};

// Default Values from Environment
const DEFAULT_API_KEY = import.meta.env.VITE_GOOGLE_API_KEY || "";
const DEFAULT_SPREADSHEET_ID = import.meta.env.VITE_PO_SPREADSHEET_ID || "";

export default function StandardPoRedownload() {
  // Settings State
  const [apiKey, setApiKey] = useState(() => localStorage.getItem(PO_DASH_KEYS.API_KEY) || DEFAULT_API_KEY);
  const [spreadsheetId, setSpreadsheetId] = useState(() => localStorage.getItem(PO_DASH_KEYS.SPREADSHEET_ID) || DEFAULT_SPREADSHEET_ID);

  // PDF Options State
  const [gstEnabled, setGstEnabled] = useState(() => JSON.parse(localStorage.getItem(PO_DASH_KEYS.GST_ENABLED) || "false"));
  const [gstPercentage, setGstPercentage] = useState(() => parseFloat(localStorage.getItem(PO_DASH_KEYS.GST_PERCENTAGE) || "18"));
  const [shadeEnabled, setShadeEnabled] = useState(() => JSON.parse(localStorage.getItem(PO_DASH_KEYS.SHADE_ENABLED) || "false"));

  // Dialog State
  const [showSettingsDialog, setShowSettingsDialog] = useState(false);
  const [tempApiKey, setTempApiKey] = useState(apiKey);
  const [tempSpreadsheetId, setTempSpreadsheetId] = useState(spreadsheetId);

  // Data State
  const [poMain, setPoMain] = useState([]);
  const [poItems, setPoItems] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [selectedPoNumber, setSelectedPoNumber] = useState(null);

  // Search/Filter State
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStatuses, setSelectedStatuses] = useState([]); // [] means All Statuses
  const [isStatusDropdownOpen, setIsStatusDropdownOpen] = useState(false);
  const statusDropdownRef = useRef(null);
  const [selectedSuppliers, setSelectedSuppliers] = useState([]); // [] means All Suppliers
  const [isSupplierDropdownOpen, setIsSupplierDropdownOpen] = useState(false);
  const [supplierSearchText, setSupplierSearchText] = useState("");
  const supplierDropdownRef = useRef(null);
  const [lotFilter, setLotFilter] = useState("ALL"); // "ALL", "WITH_LOT", "WITHOUT_LOT"

  // Year, Month-wise (Multi-Select) & Date-wise Filter State (Auto-Applies Live)
  const [selectedYears, setSelectedYears] = useState([]); // [] means All Years
  const [draftMonths, setDraftMonths] = useState([]); // [] means All Months
  const [draftFromDate, setDraftFromDate] = useState("");
  const [draftToDate, setDraftToDate] = useState("");
  const [isYearDropdownOpen, setIsYearDropdownOpen] = useState(false);
  const [isMonthDropdownOpen, setIsMonthDropdownOpen] = useState(false);
  const yearDropdownRef = useRef(null);
  const monthDropdownRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (yearDropdownRef.current && !yearDropdownRef.current.contains(e.target)) {
        setIsYearDropdownOpen(false);
      }
      if (monthDropdownRef.current && !monthDropdownRef.current.contains(e.target)) {
        setIsMonthDropdownOpen(false);
      }
      if (statusDropdownRef.current && !statusDropdownRef.current.contains(e.target)) {
        setIsStatusDropdownOpen(false);
      }
      if (supplierDropdownRef.current && !supplierDropdownRef.current.contains(e.target)) {
        setIsSupplierDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  // PDF Generation loading state
  const [generatingPdf, setGeneratingPdf] = useState(false);

  // Syncing state
  const [syncing, setSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState("");
  const [syncedAt, setSyncedAt] = useState(null);

  const fetchAllOldPos = async () => {
    const res = await fetch(`${getBackendUrl()}/api/old-pos?limit=10000&offset=0`);
    if (!res.ok) return { loaded: 0, total: 0 };
    const data = await res.json();
    const records = Array.isArray(data.records) ? data.records : [];
    const total = Number(data.totalCount ?? data.stats?.total ?? records.length) || records.length;

    setPoMain(records);
    if (records[0]?.synced_at) {
      setSyncedAt(records[0].synced_at);
    }
    if (!selectedPoNumber && records[0]?.["PO #"]) {
      setSelectedPoNumber(records[0]["PO #"]);
    }

    return { loaded: records.length, total };
  };

  // Fetch all Old PO records from MySQL backend in a single request
  const fetchData = async () => {
    setLoading(true);
    setError("");
    try {
      // 1. Primary: Fetch all records from MySQL old_purchase_orders table
      try {
        const { loaded } = await fetchAllOldPos();
        if (loaded > 0) {
          setLoading(false);
          return;
        }
      } catch (dbErr) {
        console.warn("[Old PO] MySQL query failed or empty, checking fallback:", dbErr.message);
      }

      // 2. If MySQL was empty, trigger server-side sync from Google Sheets to MySQL
      try {
        setSyncing(true);
        const syncRes = await fetch(`${getBackendUrl()}/api/old-pos/sync`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ apiKey, spreadsheetId })
        });
        if (syncRes.ok) {
          const { loaded } = await fetchAllOldPos();
          if (loaded > 0) {
            setLoading(false);
            setSyncing(false);
            return;
          }
        }
      } catch (syncErr) {
        console.warn("[Old PO] Auto sync failed, falling back to direct sheets API:", syncErr.message);
      } finally {
        setSyncing(false);
      }

      // 3. Fallback: Direct Google Sheets API if server cannot be reached
      const mainRange = "PO_Main!A:Q";
      const itemsRange = "PO_Items!A:I";

      const mainUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(mainRange)}?key=${apiKey}`;
      const mainRes = await fetch(mainUrl);
      if (!mainRes.ok) throw new Error(`Failed to fetch PO metadata: HTTP ${mainRes.status}`);
      const mainData = await mainRes.json();
      const mainRows = mainData.values || [];

      const itemsUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(itemsRange)}?key=${apiKey}`;
      const itemsRes = await fetch(itemsUrl);
      if (!itemsRes.ok) throw new Error(`Failed to fetch PO items: HTTP ${itemsRes.status}`);
      const itemsData = await itemsRes.json();
      const itemsRows = itemsData.values || [];

      if (mainRows.length === 0) {
        throw new Error("PO_Main sheet is empty");
      }

      const mainHeaders = mainRows[0].map(h => String(h || "").trim());
      const parsedMain = mainRows.slice(1).map((row) => {
        const item = {};
        mainHeaders.forEach((header, cIdx) => {
          item[header] = row[cIdx] !== undefined ? String(row[cIdx]).trim() : "";
        });
        item["Total Amount"] = parseFloat(item["Total Amount"]) || 0;
        return item;
      }).filter(item => item["PO #"]);

      const itemsHeaders = itemsRows.length > 0 ? itemsRows[0].map(h => String(h || "").trim()) : [];
      const parsedItems = itemsRows.slice(1).map((row) => {
        const item = {};
        itemsHeaders.forEach((header, cIdx) => {
          item[header] = row[cIdx] !== undefined ? String(row[cIdx]).trim() : "";
        });
        item["Qty"] = parseFloat(item["Qty"]) || 0;
        item["Rate"] = parseFloat(item["Rate"]) || 0;
        item["Amount"] = parseFloat(item["Amount"]) || (item["Qty"] * item["Rate"]);
        return item;
      }).filter(item => item["PO #"]);

      setPoMain(parsedMain);
      setPoItems(parsedItems);

      if (parsedMain.length > 0 && !selectedPoNumber) {
        setSelectedPoNumber(parsedMain[0]["PO #"]);
      }
    } catch (err) {
      console.error(err);
      setError(err.message || "Failed to load sheets data.");
    } finally {
      setLoading(false);
      setSyncing(false);
    }
  };

  // Manual Trigger: Synchronize live Google Sheets into MySQL Database
  const handleManualSync = async () => {
    setSyncing(true);
    setSyncMsg("");
    try {
      const res = await fetch(`${getBackendUrl()}/api/old-pos/sync`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ apiKey, spreadsheetId })
      });
      if (!res.ok) {
        const errJson = await res.json().catch(() => ({}));
        throw new Error(errJson.error || `HTTP ${res.status}`);
      }
      const data = await res.json();
      setSyncMsg(`✅ Synced ${data.syncedCount || data.totalRecords || 0} POs from Google Sheet into MySQL!`);

      // Reload all Old POs from MySQL
      await fetchAllOldPos();
      setTimeout(() => setSyncMsg(""), 6000);
    } catch (e) {
      console.error("[Manual Sync Error]:", e);
      alert("Sync failed: " + e.message);
    } finally {
      setSyncing(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [apiKey, spreadsheetId]);

  // Handle settings update
  const saveSettings = () => {
    setApiKey(tempApiKey);
    setSpreadsheetId(tempSpreadsheetId);
    localStorage.setItem(PO_DASH_KEYS.API_KEY, tempApiKey);
    localStorage.setItem(PO_DASH_KEYS.SPREADSHEET_ID, tempSpreadsheetId);
    setShowSettingsDialog(false);
  };

  // Sync temp values when dialog opens
  useEffect(() => {
    if (showSettingsDialog) {
      setTempApiKey(apiKey);
      setTempSpreadsheetId(spreadsheetId);
    }
  }, [showSettingsDialog, apiKey, spreadsheetId]);

  // Sync pdf option values to localStorage
  useEffect(() => {
    localStorage.setItem(PO_DASH_KEYS.GST_ENABLED, JSON.stringify(gstEnabled));
    localStorage.setItem(PO_DASH_KEYS.GST_PERCENTAGE, gstPercentage.toString());
    localStorage.setItem(PO_DASH_KEYS.SHADE_ENABLED, JSON.stringify(shadeEnabled));
  }, [gstEnabled, gstPercentage, shadeEnabled]);

  // Selected PO full details
  const selectedPO = useMemo(() => {
    if (!selectedPoNumber) return null;
    return poMain.find(po => po["PO #"] === selectedPoNumber) || null;
  }, [poMain, selectedPoNumber]);

  // Line items matching selected PO (reads directly from MySQL items or fallback poItems)
  const selectedPOItems = useMemo(() => {
    if (!selectedPoNumber) return [];
    if (selectedPO && Array.isArray(selectedPO.Items) && selectedPO.Items.length > 0) {
      return selectedPO.Items.map(it => ({
        "PO #": selectedPoNumber,
        "Line #": it.line,
        "Lot #": it["Lot #"] || it.lot_no || selectedPO["Lot No"] || "",
        "lot_no": it.lot_no || it["Lot #"] || selectedPO["Lot No"] || "",
        "Department": it.department || "",
        "Description": it.description || "",
        "Shade": it.shade || "",
        "UOM": it.uom || "PCS",
        "Qty": parseFloat(it.qty) || 0,
        "Rate": parseFloat(it.rate) || 0,
        "Amount": parseFloat(it.amount) || ((parseFloat(it.qty) || 0) * (parseFloat(it.rate) || 0))
      }));
    }
    return poItems.filter(item => item["PO #"] === selectedPoNumber).map(item => ({
      ...item,
      "Lot #": item["Lot #"] || item.lot_no || selectedPO?.["Lot No"] || "",
      "lot_no": item.lot_no || item["Lot #"] || selectedPO?.["Lot No"] || ""
    }));
  }, [selectedPO, poItems, selectedPoNumber]);

  // Helper: normalize PO date string into YYYY-MM-DD
  const normalizePoDateKey = (raw) => {
    if (!raw) return "";
    const str = String(raw).trim().split("T")[0].split(" ")[0];
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    const dmy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (dmy) {
      const p1 = parseInt(dmy[1], 10);
      const p2 = parseInt(dmy[2], 10);
      const yr = dmy[3];
      // Support DD/MM/YYYY (default) or MM/DD/YYYY if p2 > 12
      const day = p2 > 12 ? p1 : p1;
      const mon = p2 > 12 ? p1 : p2;
      const d = p2 > 12 ? p2 : p1;
      return `${yr}-${String(mon).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
    return "";
  };

  // Unique suppliers list for filter dropdown
  const uniqueSuppliers = useMemo(() => {
    const suppliers = new Set(poMain.map(po => po["Supplier"]).filter(Boolean));
    return ["ALL", ...Array.from(suppliers).sort()];
  }, [poMain]);

  // Unique YYYY years available in Old POs
  const availableYears = useMemo(() => {
    const set = new Set();
    poMain.forEach(po => {
      const dk = normalizePoDateKey(po["Order Date"] || po["Created At"]);
      if (dk && dk.length >= 4) set.add(dk.slice(0, 4));
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [poMain]);

  // Unique YYYY-MM months available in Old POs (filtered by selectedYears if chosen)
  const availableMonths = useMemo(() => {
    const set = new Set();
    poMain.forEach(po => {
      const dk = normalizePoDateKey(po["Order Date"] || po["Created At"]);
      if (!dk || dk.length < 7) return;
      if (selectedYears.length > 0 && !selectedYears.includes(dk.slice(0, 4))) return;
      set.add(dk.slice(0, 7));
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [poMain, selectedYears]);

  const formatMonthLabel = (ym) => {
    if (!ym || ym === "ALL") return "All Months";
    const [y, m] = ym.split("-");
    const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const idx = parseInt(m, 10) - 1;
    return idx >= 0 && idx < 12 ? `${names[idx]} ${y}` : ym;
  };

  // Helper: map raw PO status into category
  const getStatusCategory = (rawStatus) => {
    const st = String(rawStatus || "").trim().toUpperCase();
    if (["CANCEL", "CANCELLED", "CANCELED"].includes(st)) return "CANCELLED";
    if (["RECEIVED", "COMPLETED", "COMPLETE", "CLOSED"].includes(st)) return "COMPLETED";
    return "ACTIVE";
  };

  // Filtered PO records for list pane & report download
  const filteredPOs = useMemo(() => {
    return poMain.filter(po => {
      const poNo = String(po["PO #"] || "").toLowerCase();
      const supplier = String(po["Supplier"] || "").toLowerCase();
      const lotNo = String(po["Lot No"] || po.lot_no || "").toLowerCase();
      const rawStatus = String(po["Status"] || "").trim().toUpperCase();
      const statusCat = getStatusCategory(rawStatus);

      // Search Query filter (matches PO Number, Supplier, or Lot Number)
      const q = searchQuery.toLowerCase();
      const matchesSearch = poNo.includes(q) ||
        supplier.includes(q) ||
        lotNo.includes(q);

      // Status Multi-Select filter (supports ACTIVE, COMPLETED, CANCELLED or exact status)
      const matchesStatus =
        selectedStatuses.length === 0 ||
        selectedStatuses.some(st =>
          (st === "ACTIVE" && statusCat === "ACTIVE") ||
          (st === "COMPLETED" && statusCat === "COMPLETED") ||
          (st === "CANCELLED" && statusCat === "CANCELLED") ||
          rawStatus === st
        );

      // Supplier Multi-Select Dropdown filter
      const matchesSupplier = selectedSuppliers.length === 0 || selectedSuppliers.includes(po["Supplier"]);

      // Lot Number Filter
      const hasLot = Boolean(po["Lot No"] && po["Lot No"] !== "N/A");
      const matchesLot = lotFilter === "ALL" ||
        (lotFilter === "WITH_LOT" && hasLot) ||
        (lotFilter === "WITHOUT_LOT" && !hasLot);

      // Year, Month-wise (multi-select) & Date-wise filter (auto-applied live)
      const dateKey = normalizePoDateKey(po["Order Date"] || po["Created At"]);
      const matchesYear = selectedYears.length === 0 || (dateKey && selectedYears.includes(dateKey.slice(0, 4)));
      const matchesMonth = draftMonths.length === 0 || (dateKey && draftMonths.includes(dateKey.slice(0, 7)));
      const matchesFrom = !draftFromDate || (dateKey && dateKey >= draftFromDate);
      const matchesTo = !draftToDate || (dateKey && dateKey <= draftToDate);

      return matchesSearch && matchesStatus && matchesSupplier && matchesLot && matchesYear && matchesMonth && matchesFrom && matchesTo;
    });
  }, [poMain, searchQuery, selectedStatuses, selectedSuppliers, lotFilter, selectedYears, draftMonths, draftFromDate, draftToDate]);

  const PO_STATUS_OPTIONS = [
    { value: "ACTIVE", label: "Active PO" },
    { value: "COMPLETED", label: "Complete PO" },
    { value: "CANCELLED", label: "Cancel PO" },
    { value: "DRAFT", label: "Draft" },
    { value: "GATE IN", label: "Gate In" },
    { value: "RECEIVED", label: "Received" },
    { value: "CANCEL", label: "Cancel" }
  ];

  const toggleStatusFilter = (st) => {
    setSelectedStatuses(prev =>
      prev.includes(st) ? prev.filter(s => s !== st) : [...prev, st]
    );
  };

  const toggleSupplierFilter = (sup) => {
    setSelectedSuppliers(prev =>
      prev.includes(sup) ? prev.filter(s => s !== sup) : [...prev, sup]
    );
  };

  const toggleDraftYear = (yr) => {
    setSelectedYears(prev =>
      prev.includes(yr) ? prev.filter(y => y !== yr) : [...prev, yr]
    );
  };

  const toggleDraftMonth = (ym) => {
    setDraftMonths(prev =>
      prev.includes(ym) ? prev.filter(m => m !== ym) : [...prev, ym]
    );
  };

  const handleResetAllFilters = () => {
    setSearchQuery("");
    setSelectedStatuses([]);
    setIsStatusDropdownOpen(false);
    setSelectedSuppliers([]);
    setSupplierSearchText("");
    setIsSupplierDropdownOpen(false);
    setLotFilter("ALL");
    setSelectedYears([]);
    setDraftMonths([]);
    setDraftFromDate("");
    setDraftToDate("");
    setIsYearDropdownOpen(false);
    setIsMonthDropdownOpen(false);
  };

  // Dashboard Stats Calculations
  const stats = useMemo(() => {
    const total = poMain.length;
    const spend = poMain.reduce((sum, po) => sum + (parseFloat(po["Total Amount"]) || 0), 0);
    const active = poMain.filter(po => getStatusCategory(po["Status"]) === "ACTIVE").length;
    const completed = poMain.filter(po => getStatusCategory(po["Status"]) === "COMPLETED").length;
    const cancelled = poMain.filter(po => getStatusCategory(po["Status"]) === "CANCELLED").length;
    const withLot = poMain.filter(po => Boolean(po["Lot No"] && po["Lot No"] !== "N/A")).length;
    return { total, spend, active, completed, cancelled, withLot };
  }, [poMain]);

  // Shared helper: expand filtered Old POs into line-item report rows (Lot No, Description, Qty, UOM)
  const buildOldPoReportRows = () => {
    const rows = [];
    filteredPOs.forEach((po) => {
      const poNo = po["PO #"] || "—";
      const orderDate = normalizePoDateKey(po["Order Date"] || po["Created At"]) || po["Order Date"] || "—";
      const expectedDate = normalizePoDateKey(po["Expected Date"]) || po["Expected Date"] || "—";
      const supplier = po["Supplier"] || "—";
      const poLot = po["Lot No"] && po["Lot No"] !== "N/A" ? po["Lot No"] : "";
      const supervisor = po["Supervisor"] || "—";
      const reqBy = po["REQUISITION RAISED BY"] || "—";
      const authBy = po["AUTHORIZED BY"] || "—";
      const status = po["Status"] || "Draft";
      const remarks = po["Remarks"] || "";
      const poAmt = parseFloat(po["Total Amount"]) || 0;

      const items = (Array.isArray(po.Items) && po.Items.length > 0)
        ? po.Items
        : poItems.filter(it => it["PO #"] === poNo);

      if (items.length > 0) {
        items.forEach((it) => {
          const itemLot = it["Lot #"] || it.lot_no || poLot || "—";
          const descBase = it.description || it.Description || "—";
          const shadeVal = it.shade || it.Shade || "";
          const description = shadeVal ? `${descBase} (${shadeVal})` : descBase;
          const qtyVal = it.qty ?? it.Qty ?? 0;
          const uomVal = it.uom || it.UOM || "PCS";
          const lineAmt = parseFloat(it.amount ?? it.Amount);
          const displayAmt = Number.isFinite(lineAmt) && lineAmt > 0 ? lineAmt : poAmt;

          rows.push({
            poNo,
            orderDate,
            expectedDate,
            supplier,
            lotNo: itemLot,
            description,
            qty: qtyVal,
            uom: uomVal,
            supervisor,
            reqBy,
            authBy,
            amount: displayAmt,
            status,
            remarks
          });
        });
      } else {
        rows.push({
          poNo,
          orderDate,
          expectedDate,
          supplier,
          lotNo: poLot || "—",
          description: "—",
          qty: "—",
          uom: "",
          supervisor,
          reqBy,
          authBy,
          amount: poAmt,
          status,
          remarks
        });
      }
    });
    return rows;
  };

  // Download Striped Excel Report (#FCE4D6 Peach & #FFFFFF White alternating rows)
  const handleDownloadOldPoExcelReport = () => {
    if (!filteredPOs.length) {
      alert("No Old PO records match the current filter to export.");
      return;
    }

    const reportRows = buildOldPoReportRows();
    const filterParts = [];
    if (selectedYears.length > 0) filterParts.push(`Years: ${selectedYears.join(", ")}`);
    if (draftMonths.length > 0) filterParts.push(`Months: ${draftMonths.map(formatMonthLabel).join(", ")}`);
    if (draftFromDate) filterParts.push(`From: ${draftFromDate}`);
    if (draftToDate) filterParts.push(`To: ${draftToDate}`);
    if (selectedStatuses.length > 0) filterParts.push(`Statuses: ${selectedStatuses.join(", ")}`);
    if (selectedSuppliers.length > 0) filterParts.push(`Suppliers: ${selectedSuppliers.join(", ")}`);
    if (lotFilter !== "ALL") filterParts.push(`Type: ${lotFilter}`);
    const filterSummary = filterParts.length > 0 ? filterParts.join(" | ") : "All Records";

    const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");

    const rowsHtml = reportRows.map((r, idx) => {
      const bg = idx % 2 === 0 ? "#FCE4D6" : "#FFFFFF";
      const qtyText = r.qty === "—" ? "—" : `${r.qty}${r.uom ? " " + r.uom : ""}`;
      return `
        <tr style="background-color: ${bg};">
          <td style="border: 1px solid #F4B084; padding: 6px 8px; text-align: center;">${idx + 1}</td>
          <td style="border: 1px solid #F4B084; padding: 6px 8px; font-weight: bold;">${esc(r.poNo)}</td>
          <td style="border: 1px solid #F4B084; padding: 6px 8px; text-align: center;">${esc(r.orderDate)}</td>
          <td style="border: 1px solid #F4B084; padding: 6px 8px;">${esc(r.supplier)}</td>
          <td style="border: 1px solid #F4B084; padding: 6px 8px; text-align: center; font-weight: bold;">${esc(r.lotNo)}</td>
          <td style="border: 1px solid #F4B084; padding: 6px 8px;">${esc(r.description)}</td>
          <td style="border: 1px solid #F4B084; padding: 6px 8px; text-align: right; font-weight: bold;">${esc(qtyText)}</td>
          <td style="border: 1px solid #F4B084; padding: 6px 8px;">${esc(r.supervisor)}</td>
          <td style="border: 1px solid #F4B084; padding: 6px 8px;">${esc(r.reqBy)}</td>
          <td style="border: 1px solid #F4B084; padding: 6px 8px; text-align: right; font-weight: bold;">${r.amount > 0 ? r.amount.toFixed(2) : "0.00"}</td>
          <td style="border: 1px solid #F4B084; padding: 6px 8px; text-align: center; font-weight: bold;">${esc(r.status)}</td>
          <td style="border: 1px solid #F4B084; padding: 6px 8px;">${esc(r.remarks)}</td>
        </tr>
      `;
    }).join("");

    const html = `
      <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
      <head><meta charset="utf-8" /></head>
      <body style="font-family: Arial, sans-serif;">
        <table style="border-collapse: collapse; width: 100%;">
          <tr>
            <th colspan="12" style="background-color: #ED7D31; color: #FFFFFF; font-size: 15px; font-weight: bold; text-align: center; padding: 12px; border: 1px solid #C55A11;">
              OLD PURCHASE ORDERS REPORT (${filteredPOs.length} POs / ${reportRows.length} Lines) — ${esc(filterSummary)}
            </th>
          </tr>
          <tr style="background-color: #F4B084; color: #000000; font-size: 11px; font-weight: bold;">
            <th style="border: 1px solid #ED7D31; padding: 8px; text-align: center;">#</th>
            <th style="border: 1px solid #ED7D31; padding: 8px;">PO NUMBER</th>
            <th style="border: 1px solid #ED7D31; padding: 8px; text-align: center;">ORDER DATE</th>
            <th style="border: 1px solid #ED7D31; padding: 8px;">SUPPLIER</th>
            <th style="border: 1px solid #ED7D31; padding: 8px; text-align: center;">LOT NO</th>
            <th style="border: 1px solid #ED7D31; padding: 8px;">DESCRIPTION</th>
            <th style="border: 1px solid #ED7D31; padding: 8px; text-align: right;">QUANTITY</th>
            <th style="border: 1px solid #ED7D31; padding: 8px;">SUPERVISOR</th>
            <th style="border: 1px solid #ED7D31; padding: 8px;">REQUISITION BY</th>
            <th style="border: 1px solid #ED7D31; padding: 8px; text-align: right;">AMOUNT (₹)</th>
            <th style="border: 1px solid #ED7D31; padding: 8px; text-align: center;">STATUS</th>
            <th style="border: 1px solid #ED7D31; padding: 8px;">REMARKS</th>
          </tr>
          ${rowsHtml}
        </table>
      </body>
      </html>
    `;

    const blob = new Blob([html], { type: "application/vnd.ms-excel;charset=utf-8" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `Old_PO_Report_${draftMonths.length === 1 ? draftMonths[0] : draftMonths.length > 1 ? `${draftMonths.length}_Months` : new Date().toISOString().slice(0, 10)}.xls`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Download Striped PDF Report (Landscape A4 with matching Peach/White stripes)
  const handleDownloadOldPoPdfReport = () => {
    if (!filteredPOs.length) {
      alert("No Old PO records match the current filter to download.");
      return;
    }

    const reportRows = buildOldPoReportRows();
    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text("OLD PURCHASE ORDERS REPORT", 25, 30);

    const filterParts = [];
    if (selectedYears.length > 0) filterParts.push(`Years: ${selectedYears.join(", ")}`);
    if (draftMonths.length > 0) filterParts.push(`Months: ${draftMonths.map(formatMonthLabel).join(", ")}`);
    if (draftFromDate) filterParts.push(`From: ${draftFromDate}`);
    if (draftToDate) filterParts.push(`To: ${draftToDate}`);
    if (selectedStatuses.length > 0) filterParts.push(`Statuses: ${selectedStatuses.join(", ")}`);
    if (selectedSuppliers.length > 0) filterParts.push(`Suppliers: ${selectedSuppliers.join(", ")}`);
    if (lotFilter !== "ALL") filterParts.push(`Type: ${lotFilter}`);
    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `POs: ${filteredPOs.length} (${reportRows.length} Items)  |  Filter: ${filterParts.length ? filterParts.join(" | ") : "All"}  |  Generated: ${new Date().toLocaleString("en-IN")}`,
      25,
      45,
      { maxWidth: doc.internal.pageSize.getWidth() - 50 }
    );

    autoTable(doc, {
      head: [["#", "PO #", "Order Date", "Supplier", "Lot No", "Description", "Quantity", "Supervisor", "Status"]],
      body: reportRows.map((r, idx) => [
        idx + 1,
        r.poNo,
        r.orderDate,
        r.supplier,
        r.lotNo,
        r.description,
        r.qty === "—" ? "—" : `${r.qty}${r.uom ? " " + r.uom : ""}`,
        r.supervisor,
        r.status
      ]),
      startY: 58,
      margin: { left: 25, right: 25, bottom: 28 },
      theme: "grid",
      styles: {
        fontSize: 8,
        cellPadding: 4,
        textColor: [15, 23, 42],
        lineColor: [244, 176, 132],
        lineWidth: 0.5
      },
      headStyles: {
        fillColor: [237, 125, 49],
        textColor: [255, 255, 255],
        fontStyle: "bold"
      },
      alternateRowStyles: {
        fillColor: [252, 228, 214] // #FCE4D6 peach stripe
      },
      columnStyles: {
        0: { cellWidth: 26, halign: "center" },
        1: { cellWidth: 75, fontStyle: "bold" },
        2: { cellWidth: 60, halign: "center" },
        4: { cellWidth: 55, halign: "center", fontStyle: "bold" },
        6: { cellWidth: 65, halign: "right", fontStyle: "bold" },
        8: { cellWidth: 60, halign: "center", fontStyle: "bold" }
      },
      didDrawPage: (data) => {
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        const pageStr = `Page ${data.pageNumber} of ${doc.internal.getNumberOfPages()}`;
        doc.text(pageStr, doc.internal.pageSize.getWidth() - 25 - doc.getTextWidth(pageStr), doc.internal.pageSize.getHeight() - 12);
        doc.text("Old Purchase Orders Audit Report", 25, doc.internal.pageSize.getHeight() - 12);
      }
    });

    doc.save(`Old_PO_Report_${draftMonths.length === 1 ? draftMonths[0] : draftMonths.length > 1 ? `${draftMonths.length}_Months` : new Date().toISOString().slice(0, 10)}.pdf`);
  };

  // PDF Regeneration Trigger
  const handleRegeneratePdf = async () => {
    if (!selectedPO) return;
    setGeneratingPdf(true);
    try {
      const poNo = selectedPO["PO #"];

      // Constants match defaults from form
      const WEB_APP_BASE = import.meta.env.VITE_GOOGLE_RGP_WEB_APP_URL || "";
      const company = {
        name: "StitchPro Pvt. Ltd.",
        address: "Plot 42, Industrial Area, Jaipur, RJ",
        gstin: "08AABCS1234F1Z2",
        phone: "+91 98765 43210",
        email: "accounts@stitchpro.example",
      };

      // Construct URLs and QR images
      const supervisorName = selectedPO["Supervisor"] || selectedPO["supervisorName"] || selectedPO["supervisor"] || selectedPO["REQUISITION RAISED BY"] || "";
      const { gateUrl, recvUrl } = buildPoQrUrls({
        base: WEB_APP_BASE,
        poNo,
        orderDate: selectedPO["Order Date"],
        expectedDate: selectedPO["Expected Date"],
        supervisorName,
      });

      let gateQR = null;
      let recvQR = null;

      try {
        const qrResults = await Promise.all([
          toDataURL_QR(gateUrl, 320),
          toDataURL_QR(recvUrl, 320)
        ]);
        gateQR = qrResults[0];
        recvQR = qrResults[1];
      } catch (qrErr) {
        console.warn("Failed to generate QR codes:", qrErr);
      }

      // Reconstruct payload totals structure
      const subtotal = selectedPOItems.reduce((sum, item) => sum + (parseFloat(item["Amount"]) || 0), 0);
      const calculatedGst = gstEnabled ? (subtotal * gstPercentage) / 100 : 0;
      const grandTotal = subtotal + calculatedGst;

      const payload = {
        meta: {
          poNumber: poNo,
          lotNo: selectedPO["Lot No"] || selectedPO.lot_no || "",
          orderDate: selectedPO["Order Date"] || null,
          orderTime: selectedPO["Order Time"] || null,
          expectedDate: selectedPO["Expected Date"] || null,
          expectedTime: selectedPO["Expected Time"] || null,
          leadTimeMs: parseFloat(selectedPO["Lead Time (ms)"]) || null,
          leadTimeHuman: selectedPO["Lead Time (human)"] || null,
          requisitionRaisedBy: selectedPO["REQUISITION RAISED BY"] || selectedPO.requisitionRaisedBy || null,
          preparedBy: selectedPO["Supervisor"] || selectedPO.preparedBy || null,
          approvedBy: selectedPO["AUTHORIZED BY"] || selectedPO.approvedBy || null,
          remarks: selectedPO["Remarks"] || selectedPO.remarks || "",
          createdAt: selectedPO["Created At"] || new Date().toISOString(),
          shadeEnabled,
          gstEnabled,
          gstPercentage: gstEnabled ? gstPercentage : 0
        },
        company,
        supplierName: selectedPO["Supplier"] || "N/A",
        rows: selectedPOItems.map((item, idx) => ({
          line: parseInt(item["Line #"]) || idx + 1,
          lotNo: item["Lot #"] || item.lot_no || selectedPO["Lot No"] || "",
          department: item["Department"] || "",
          description: item["Description"] || "",
          shade: item["Shade"] || "",
          uom: item["UOM"] || "PCS",
          qty: parseFloat(item["Qty"]) || 0,
          rate: parseFloat(item["Rate"]) || 0,
          amount: parseFloat(item["Amount"]) || 0
        })),
        totals: {
          sub: subtotal,
          discountTotal: 0,
          taxTotal: 0,
          gstAmount: calculatedGst,
          gstPercentage: gstEnabled ? gstPercentage : 0,
          gross: subtotal,
          payable: grandTotal,
          grandTotal: grandTotal,
          roundAdj: 0
        }
      };

      const doc = generatePurchaseOrderPDF({
        payload,
        options: {
          qrGateImage: gateQR,
          qrRecvImage: recvQR,
          qrSide: 96,
          shadeEnabled,
          gstEnabled,
          gstPercentage: gstEnabled ? gstPercentage : 0
        }
      });

      downloadPdfBlob(doc, `${poNo}.pdf`);
    } catch (e) {
      console.error(e);
      alert(`Could not regenerate PDF:\n${e.message || String(e)}`);
    } finally {
      setGeneratingPdf(false);
    }
  };

  const getBadgeClass = (status) => {
    if (!status) return "";
    const s = String(status).toUpperCase();
    if (["APPROVED", "COMPLETED", "RECEIVED"].includes(s)) return "status-approved";
    if (["PENDING", "ACTIVE", "ISSUED"].includes(s)) return "status-pending";
    if (s === "DRAFT") return "status-draft";
    return "status-cancelled";
  };

  return (
    <div className="po-dash-container" id="po-dash-root">
      {/* Global Error Banner */}
      {error && (
        <div className="po-dash-error-card" id="po-dash-error">
          <span role="img" aria-label="Error icon">⚠️</span>
          <span>{error}</span>
          <button
            onClick={fetchData}
            style={{
              marginLeft: "auto",
              background: "none",
              border: "none",
              color: "inherit",
              textDecoration: "underline",
              cursor: "pointer",
              fontWeight: 700
            }}
          >
            Retry
          </button>
        </div>
      )}

      {/* Quick analytics counters (clickable to filter) */}
      <section className="po-dash-stats-grid" id="po-dash-stats">
        <div
          className={`po-dash-stat-card ${selectedStatuses.length === 0 && lotFilter === "ALL" ? "active-filter" : ""}`}
          onClick={() => { setSelectedStatuses([]); setLotFilter("ALL"); }}
          style={{ cursor: "pointer" }}
          title="Show all Old POs"
        >
          <div className="po-dash-stat-icon-wrapper">📦</div>
          <div className="po-dash-stat-info">
            <span className="po-dash-stat-label">Total POs</span>
            <span className="po-dash-stat-value">{stats.total}</span>
          </div>
        </div>
        <div
          className={`po-dash-stat-card stat-warning ${selectedStatuses.includes("ACTIVE") ? "active-filter" : ""}`}
          onClick={() => setSelectedStatuses(prev => prev.length === 1 && prev[0] === "ACTIVE" ? [] : ["ACTIVE"])}
          style={{ cursor: "pointer" }}
          title="Click to filter Active POs"
        >
          <div className="po-dash-stat-icon-wrapper">⏳</div>
          <div className="po-dash-stat-info">
            <span className="po-dash-stat-label">Active PO</span>
            <span className="po-dash-stat-value">{stats.active}</span>
          </div>
        </div>
        <div
          className={`po-dash-stat-card stat-success ${selectedStatuses.includes("COMPLETED") ? "active-filter" : ""}`}
          onClick={() => setSelectedStatuses(prev => prev.length === 1 && prev[0] === "COMPLETED" ? [] : ["COMPLETED"])}
          style={{ cursor: "pointer" }}
          title="Click to filter Complete POs"
        >
          <div className="po-dash-stat-icon-wrapper">✅</div>
          <div className="po-dash-stat-info">
            <span className="po-dash-stat-label">Complete PO</span>
            <span className="po-dash-stat-value">{stats.completed}</span>
          </div>
        </div>
        <div
          className={`po-dash-stat-card ${selectedStatuses.includes("CANCELLED") ? "active-filter" : ""}`}
          onClick={() => setSelectedStatuses(prev => prev.length === 1 && prev[0] === "CANCELLED" ? [] : ["CANCELLED"])}
          style={{ cursor: "pointer", borderColor: selectedStatuses.includes("CANCELLED") ? "#ef4444" : undefined }}
          title="Click to filter Cancel POs"
        >
          <div className="po-dash-stat-icon-wrapper" style={{ background: "#fee2e2", color: "#dc2626" }}>❌</div>
          <div className="po-dash-stat-info">
            <span className="po-dash-stat-label" style={{ color: "#dc2626" }}>Cancel PO</span>
            <span className="po-dash-stat-value" style={{ color: "#dc2626" }}>{stats.cancelled}</span>
          </div>
        </div>
        <div
          className={`po-dash-stat-card stat-lot ${lotFilter === "WITH_LOT" ? "active-filter" : ""}`}
          onClick={() => setLotFilter(prev => prev === "WITH_LOT" ? "ALL" : "WITH_LOT")}
          style={{ cursor: "pointer" }}
          title="Click to filter POs with Lot Numbers"
        >
          <div className="po-dash-stat-icon-wrapper">🏷️</div>
          <div className="po-dash-stat-info">
            <span className="po-dash-stat-label">With Lot No</span>
            <span className="po-dash-stat-value" style={{ color: "#15803d" }}>{stats.withLot}</span>
          </div>
        </div>
      </section>

      {/* Date-wise & Month-wise Filter + Report Download Toolbar */}
      <div className="po-dash-filter-bar" style={{
        background: "#ffffff",
        border: "1px solid #e2e8f0",
        borderRadius: "12px",
        padding: "12px 16px",
        marginBottom: "16px",
        display: "flex",
        flexWrap: "wrap",
        alignItems: "flex-end",
        justifyContent: "space-between",
        gap: "12px",
        boxShadow: "0 2px 6px rgba(0,0,0,0.03)"
      }}>
        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: "10px" }}>
          <div ref={yearDropdownRef} style={{ position: "relative" }}>
            <label style={{ display: "block", fontSize: "11px", fontWeight: "700", color: "#64748b", marginBottom: "4px", textTransform: "uppercase" }}>
              Year (Multi-Select)
            </label>
            <button
              type="button"
              onClick={() => { setIsYearDropdownOpen(prev => !prev); setIsMonthDropdownOpen(false); }}
              className="po-dash-filter-select"
              style={{
                minWidth: "145px",
                height: "36px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "8px",
                background: "#fff",
                cursor: "pointer",
                textAlign: "left"
              }}
            >
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {selectedYears.length === 0
                  ? "All Years"
                  : selectedYears.length <= 2
                    ? selectedYears.join(", ")
                    : `${selectedYears.length} Years`}
              </span>
              <span style={{ fontSize: "10px", color: "#64748b" }}>▼</span>
            </button>

            {isYearDropdownOpen && (
              <div style={{
                position: "absolute",
                top: "100%",
                left: 0,
                marginTop: "4px",
                width: "190px",
                background: "#ffffff",
                border: "1.5px solid #cbd5e1",
                borderRadius: "10px",
                boxShadow: "0 10px 25px rgba(0,0,0,0.12)",
                zIndex: 1000,
                overflow: "hidden"
              }}>
                <div style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "8px 10px",
                  borderBottom: "1px solid #e2e8f0",
                  background: "#f8fafc"
                }}>
                  <button
                    type="button"
                    onClick={() => setSelectedYears([])}
                    style={{ border: "none", background: "none", color: "#0284c7", fontSize: "11.5px", fontWeight: "700", cursor: "pointer" }}
                  >
                    All Years (Clear)
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsYearDropdownOpen(false)}
                    style={{ border: "none", background: "#0284c7", color: "#fff", fontSize: "11px", fontWeight: "700", padding: "3px 8px", borderRadius: "5px", cursor: "pointer" }}
                  >
                    Done
                  </button>
                </div>
                <div style={{ maxHeight: "220px", overflowY: "auto", padding: "6px" }}>
                  {availableYears.map(yr => {
                    const checked = selectedYears.includes(yr);
                    return (
                      <label
                        key={yr}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                          padding: "6px 8px",
                          borderRadius: "6px",
                          cursor: "pointer",
                          fontSize: "12.5px",
                          fontWeight: checked ? "700" : "500",
                          background: checked ? "#eff6ff" : "transparent",
                          color: checked ? "#1d4ed8" : "#0f172a"
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleDraftYear(yr)}
                          style={{ accentColor: "#0284c7", width: "14px", height: "14px", cursor: "pointer" }}
                        />
                        <span>{yr}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div ref={monthDropdownRef} style={{ position: "relative" }}>
            <label style={{ display: "block", fontSize: "11px", fontWeight: "700", color: "#64748b", marginBottom: "4px", textTransform: "uppercase" }}>
              Month Wise (Multi-Select)
            </label>
            <button
              type="button"
              onClick={() => { setIsMonthDropdownOpen(prev => !prev); setIsYearDropdownOpen(false); }}
              className="po-dash-filter-select"
              style={{
                minWidth: "175px",
                maxWidth: "250px",
                height: "36px",
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "8px",
                background: "#fff",
                cursor: "pointer",
                textAlign: "left"
              }}
            >
              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                {draftMonths.length === 0
                  ? "All Months"
                  : draftMonths.length <= 2
                    ? draftMonths.map(formatMonthLabel).join(", ")
                    : `${draftMonths.length} Months Selected`}
              </span>
              <span style={{ fontSize: "10px", color: "#64748b" }}>▼</span>
            </button>

            {isMonthDropdownOpen && (
              <div style={{
                position: "absolute",
                top: "100%",
                left: 0,
                marginTop: "4px",
                width: "230px",
                background: "#ffffff",
                border: "1.5px solid #cbd5e1",
                borderRadius: "10px",
                boxShadow: "0 10px 25px rgba(0,0,0,0.12)",
                zIndex: 1000,
                overflow: "hidden"
              }}>
                <div style={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  padding: "8px 10px",
                  borderBottom: "1px solid #e2e8f0",
                  background: "#f8fafc"
                }}>
                  <button
                    type="button"
                    onClick={() => setDraftMonths([])}
                    style={{ border: "none", background: "none", color: "#0284c7", fontSize: "11.5px", fontWeight: "700", cursor: "pointer" }}
                  >
                    All Months (Clear)
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsMonthDropdownOpen(false)}
                    style={{ border: "none", background: "#0284c7", color: "#fff", fontSize: "11px", fontWeight: "700", padding: "3px 8px", borderRadius: "5px", cursor: "pointer" }}
                  >
                    Done
                  </button>
                </div>
                <div style={{ maxHeight: "240px", overflowY: "auto", padding: "6px" }}>
                  {availableMonths.map(m => {
                    const checked = draftMonths.includes(m);
                    return (
                      <label
                        key={m}
                        style={{
                          display: "flex",
                          alignItems: "center",
                          gap: "8px",
                          padding: "6px 8px",
                          borderRadius: "6px",
                          cursor: "pointer",
                          fontSize: "12.5px",
                          fontWeight: checked ? "700" : "500",
                          background: checked ? "#eff6ff" : "transparent",
                          color: checked ? "#1d4ed8" : "#0f172a"
                        }}
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleDraftMonth(m)}
                          style={{ accentColor: "#0284c7", width: "14px", height: "14px", cursor: "pointer" }}
                        />
                        <span>{formatMonthLabel(m)}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <div>
            <label style={{ display: "block", fontSize: "11px", fontWeight: "700", color: "#64748b", marginBottom: "4px", textTransform: "uppercase" }}>
              From Date
            </label>
            <input
              type="date"
              value={draftFromDate}
              onChange={(e) => setDraftFromDate(e.target.value)}
              className="po-dash-filter-select"
              style={{ height: "36px" }}
            />
          </div>

          <div>
            <label style={{ display: "block", fontSize: "11px", fontWeight: "700", color: "#64748b", marginBottom: "4px", textTransform: "uppercase" }}>
              To Date
            </label>
            <input
              type="date"
              value={draftToDate}
              onChange={(e) => setDraftToDate(e.target.value)}
              className="po-dash-filter-select"
              style={{ height: "36px" }}
            />
          </div>

          <button
            type="button"
            onClick={handleResetAllFilters}
            style={{
              height: "36px",
              padding: "0 12px",
              borderRadius: "8px",
              border: "1px solid #cbd5e1",
              background: "#f8fafc",
              color: "#475569",
              fontSize: "12.5px",
              fontWeight: "600",
              cursor: "pointer"
            }}
          >
            Reset
          </button>
        </div>

        <div style={{ display: "flex", flexWrap: "wrap", alignItems: "center", gap: "8px" }}>
          <button
            type="button"
            onClick={handleDownloadOldPoExcelReport}
            disabled={filteredPOs.length === 0}
            style={{
              height: "36px",
              padding: "0 14px",
              borderRadius: "8px",
              border: "1.5px solid #ea580c",
              background: "#fff7ed",
              color: "#c2410c",
              fontSize: "12.5px",
              fontWeight: "700",
              cursor: filteredPOs.length === 0 ? "not-allowed" : "pointer",
              opacity: filteredPOs.length === 0 ? 0.6 : 1,
              display: "inline-flex",
              alignItems: "center",
              gap: "6px"
            }}
            title="Download filtered Old PO Excel Report (Peach & White striped)"
          >
            <span>📊</span>
            <span>Download Report ({filteredPOs.length})</span>
          </button>

          <button
            type="button"
            onClick={handleDownloadOldPoPdfReport}
            disabled={filteredPOs.length === 0}
            style={{
              height: "36px",
              padding: "0 14px",
              borderRadius: "8px",
              border: "1.5px solid #dc2626",
              background: "#fef2f2",
              color: "#b91c1c",
              fontSize: "12.5px",
              fontWeight: "700",
              cursor: filteredPOs.length === 0 ? "not-allowed" : "pointer",
              opacity: filteredPOs.length === 0 ? 0.6 : 1,
              display: "inline-flex",
              alignItems: "center",
              gap: "6px"
            }}
            title="Download filtered Old PO PDF Report"
          >
            <span>📄</span>
            <span>PDF Report</span>
          </button>
        </div>
      </div>

      {/* Main interactive area */}
      <div className="po-dash-split-layout">
        {/* Left Pane: PO Search & List */}
        <aside className="po-dash-list-pane">
          <div className="po-dash-pane-header">
            <div className="po-dash-pane-title-row">
              <div>
                <h2 className="po-dash-pane-title">
                  <span>📂</span> Standard Purchase Orders ({filteredPOs.length})
                </h2>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px' }}>
                  <span style={{ fontSize: '11px', fontWeight: '700', color: '#16a34a', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    ⚡ MySQL Engine
                  </span>
                  {syncedAt && (
                    <span style={{ fontSize: '11px', color: 'var(--text-muted, #64748b)' }}>
                      • Synced {new Date(syncedAt).toLocaleDateString()}
                    </span>
                  )}
                </div>
              </div>
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <button
                  onClick={handleManualSync}
                  disabled={syncing || loading}
                  className="po-dash-config-toggle"
                  style={{
                    width: 'auto',
                    padding: '0 12px',
                    fontSize: '12px',
                    fontWeight: '700',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    background: syncing ? '#e2e8f0' : 'rgba(99, 102, 241, 0.08)',
                    color: '#4f46e5',
                    border: '1px solid rgba(99, 102, 241, 0.2)',
                    cursor: syncing ? 'not-allowed' : 'pointer'
                  }}
                  title="Sync live records from Google Sheet into MySQL"
                >
                  <span className={syncing ? "spin-animation" : ""}>🔄</span>
                  {syncing ? "Syncing..." : "Sync Sheet"}
                </button>
              </div>
            </div>

            {/* Sync Notification Banner */}
            {syncMsg && (
              <div style={{
                background: '#ecfdf5',
                border: '1px solid #6ee7b7',
                color: '#065f46',
                padding: '8px 12px',
                borderRadius: '8px',
                fontSize: '12px',
                fontWeight: '600'
              }}>
                {syncMsg}
              </div>
            )}

            {/* Search Bar */}
            <div className="po-dash-search-box">
              <span className="po-dash-search-icon">🔍</span>
              <input
                type="text"
                className="po-dash-search-input"
                placeholder="Search by PO # or Supplier..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
            </div>

            {/* Filters dropdown and tabs */}
            <div className="po-dash-filter-row" style={{ gridTemplateColumns: "1fr 1fr 1fr" }}>
              <div ref={statusDropdownRef} style={{ position: "relative" }}>
                <button
                  type="button"
                  onClick={() => setIsStatusDropdownOpen(prev => !prev)}
                  className="po-dash-filter-select"
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "6px",
                    background: "#fff",
                    cursor: "pointer",
                    textAlign: "left"
                  }}
                  title={selectedStatuses.length > 0 ? selectedStatuses.join(", ") : "All Statuses"}
                >
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {selectedStatuses.length === 0
                      ? "All Statuses"
                      : selectedStatuses.length === 1
                        ? (PO_STATUS_OPTIONS.find(o => o.value === selectedStatuses[0])?.label || selectedStatuses[0])
                        : `${selectedStatuses.length} Statuses`}
                  </span>
                  <span style={{ fontSize: "10px", color: "#64748b", flexShrink: 0 }}>▼</span>
                </button>

                {isStatusDropdownOpen && (
                  <div style={{
                    position: "absolute",
                    top: "100%",
                    left: 0,
                    marginTop: "4px",
                    width: "210px",
                    background: "#ffffff",
                    border: "1.5px solid #cbd5e1",
                    borderRadius: "10px",
                    boxShadow: "0 10px 25px rgba(0,0,0,0.14)",
                    zIndex: 1000,
                    overflow: "hidden"
                  }}>
                    <div style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "8px 10px",
                      borderBottom: "1px solid #e2e8f0",
                      background: "#f8fafc"
                    }}>
                      <button
                        type="button"
                        onClick={() => setSelectedStatuses([])}
                        style={{ border: "none", background: "none", color: "#0284c7", fontSize: "11.5px", fontWeight: "700", cursor: "pointer" }}
                      >
                        All Statuses (Clear)
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsStatusDropdownOpen(false)}
                        style={{ border: "none", background: "#0284c7", color: "#fff", fontSize: "11px", fontWeight: "700", padding: "3px 8px", borderRadius: "5px", cursor: "pointer" }}
                      >
                        Done
                      </button>
                    </div>
                    <div style={{ maxHeight: "230px", overflowY: "auto", padding: "6px" }}>
                      {PO_STATUS_OPTIONS.map(opt => {
                        const checked = selectedStatuses.includes(opt.value);
                        return (
                          <label
                            key={opt.value}
                            style={{
                              display: "flex",
                              alignItems: "center",
                              gap: "8px",
                              padding: "6px 8px",
                              borderRadius: "6px",
                              cursor: "pointer",
                              fontSize: "12.5px",
                              fontWeight: checked ? "700" : "500",
                              background: checked ? "#eff6ff" : "transparent",
                              color: checked ? "#1d4ed8" : "#0f172a"
                            }}
                          >
                            <input
                              type="checkbox"
                              checked={checked}
                              onChange={() => toggleStatusFilter(opt.value)}
                              style={{ accentColor: "#0284c7", cursor: "pointer", flexShrink: 0 }}
                            />
                            <span>{opt.label}</span>
                          </label>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>

              <div ref={supplierDropdownRef} style={{ position: "relative" }}>
                <button
                  type="button"
                  onClick={() => setIsSupplierDropdownOpen(prev => !prev)}
                  className="po-dash-filter-select"
                  style={{
                    width: "100%",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "6px",
                    background: "#fff",
                    cursor: "pointer",
                    textAlign: "left"
                  }}
                  title={selectedSuppliers.length > 0 ? selectedSuppliers.join(", ") : "All Suppliers"}
                >
                  <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                    {selectedSuppliers.length === 0
                      ? "All Suppliers"
                      : selectedSuppliers.length === 1
                        ? selectedSuppliers[0]
                        : `${selectedSuppliers.length} Suppliers`}
                  </span>
                  <span style={{ fontSize: "10px", color: "#64748b", flexShrink: 0 }}>▼</span>
                </button>

                {isSupplierDropdownOpen && (
                  <div style={{
                    position: "absolute",
                    top: "100%",
                    left: 0,
                    marginTop: "4px",
                    width: "250px",
                    background: "#ffffff",
                    border: "1.5px solid #cbd5e1",
                    borderRadius: "10px",
                    boxShadow: "0 10px 25px rgba(0,0,0,0.14)",
                    zIndex: 1000,
                    overflow: "hidden"
                  }}>
                    <div style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "8px 10px",
                      borderBottom: "1px solid #e2e8f0",
                      background: "#f8fafc"
                    }}>
                      <button
                        type="button"
                        onClick={() => setSelectedSuppliers([])}
                        style={{ border: "none", background: "none", color: "#0284c7", fontSize: "11.5px", fontWeight: "700", cursor: "pointer" }}
                      >
                        All Suppliers (Clear)
                      </button>
                      <button
                        type="button"
                        onClick={() => setIsSupplierDropdownOpen(false)}
                        style={{ border: "none", background: "#0284c7", color: "#fff", fontSize: "11px", fontWeight: "700", padding: "3px 8px", borderRadius: "5px", cursor: "pointer" }}
                      >
                        Done
                      </button>
                    </div>
                    <div style={{ padding: "6px 8px", borderBottom: "1px solid #f1f5f9" }}>
                      <input
                        type="text"
                        value={supplierSearchText}
                        onChange={(e) => setSupplierSearchText(e.target.value)}
                        placeholder="Search supplier..."
                        style={{
                          width: "100%",
                          padding: "5px 8px",
                          fontSize: "12px",
                          borderRadius: "6px",
                          border: "1px solid #cbd5e1",
                          outline: "none",
                          boxSizing: "border-box"
                        }}
                      />
                    </div>
                    <div style={{ maxHeight: "230px", overflowY: "auto", padding: "6px" }}>
                      {uniqueSuppliers
                        .filter(s => s !== "ALL" && s.toLowerCase().includes(supplierSearchText.toLowerCase().trim()))
                        .map(sup => {
                          const checked = selectedSuppliers.includes(sup);
                          return (
                            <label
                              key={sup}
                              style={{
                                display: "flex",
                                alignItems: "center",
                                gap: "8px",
                                padding: "6px 8px",
                                borderRadius: "6px",
                                cursor: "pointer",
                                fontSize: "12.5px",
                                fontWeight: checked ? "700" : "500",
                                background: checked ? "#eff6ff" : "transparent",
                                color: checked ? "#1d4ed8" : "#0f172a"
                              }}
                            >
                              <input
                                type="checkbox"
                                checked={checked}
                                onChange={() => toggleSupplierFilter(sup)}
                                style={{ accentColor: "#0284c7", cursor: "pointer", flexShrink: 0 }}
                              />
                              <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{sup}</span>
                            </label>
                          );
                        })}
                    </div>
                  </div>
                )}
              </div>

              <select
                value={lotFilter}
                onChange={(e) => setLotFilter(e.target.value)}
                className="po-dash-filter-select"
              >
                <option value="ALL">All PO Types</option>
                <option value="WITH_LOT">🏷️ Lot POs Only</option>
                <option value="WITHOUT_LOT">📦 General POs Only</option>
              </select>
            </div>
          </div>

          {/* List scroll */}
          <div className="po-dash-list-scroll">
            {loading ? (
              <div className="po-dash-loading-wrapper">
                <div className="po-dash-spinner"></div>
                <div className="po-dash-loading-text">Fetching PO records...</div>
              </div>
            ) : filteredPOs.length === 0 ? (
              <div className="po-dash-empty-list">
                <div className="po-dash-empty-icon">📂</div>
                <div>No Purchase Orders match your filters.</div>
              </div>
            ) : (
              <>
                {filteredPOs.map((po, index) => {
                  const poNo = po["PO #"];
                  const isActive = poNo === selectedPoNumber;
                  const amt = po["Total Amount"];
                  const dateStr = po["Order Date"] || po["Created At"] || "";
                  return (
                    <div
                      key={poNo || index}
                      onClick={() => setSelectedPoNumber(poNo)}
                      className={`po-dash-record-card ${isActive ? "active" : ""}`}
                    >
                      <div className="po-dash-card-header">
                        <span className="po-dash-card-po-no">{poNo}</span>
                        <span className={`po-dash-status-badge ${getBadgeClass(po["Status"])}`}>
                          {po["Status"] || "Draft"}
                        </span>
                      </div>
                      <div className="po-dash-card-supplier">
                        {po["Supplier"] || "Unknown Supplier"}
                      </div>
                      <div className="po-dash-card-lot">
                        {po["Lot No"] && po["Lot No"] !== "N/A" ? (
                          <span className="po-dash-lot-badge" title={`Original Lot Number: ${po["Lot No"]}`}>
                            🏷️ Lot: {po["Lot No"]}
                          </span>
                        ) : (
                          <span className="po-dash-lot-badge-general" title="General Factory PO">
                            📦 General PO
                          </span>
                        )}
                      </div>
                      <div className="po-dash-card-details">
                        <span>{dateStr.split("T")[0]}</span>
                        <span className="po-dash-card-amount">
                          {amt > 0 ? `₹${amt.toLocaleString("en-IN")}` : "—"}
                        </span>
                      </div>
                    </div>
                  );
                })}
                <div style={{ padding: "8px 4px", display: "flex", alignItems: "center", justifyContent: "space-between", gap: "8px" }}>
                  <span style={{ fontSize: "11.5px", color: "#64748b", fontWeight: "600" }}>
                    {`Showing ${filteredPOs.length} of ${poMain.length}`}
                  </span>
                </div>
              </>
            )}
          </div>
        </aside>

        {/* Right Pane: Selected PO Details */}
        <section className="po-dash-detail-pane">
          {!selectedPO ? (
            <div className="po-dash-detail-empty-state">
              <span className="po-dash-detail-empty-icon" role="img" aria-label="Folder icon">📁</span>
              <h3 className="po-dash-detail-empty-title">No Purchase Order Selected</h3>
              <p className="po-dash-detail-empty-desc">
                Select a purchase order from the list on the left to inspect its details and download copies.
              </p>
            </div>
          ) : (
            <>
              {/* Header detail row */}
              <div className="po-dash-detail-header">
                <div className="po-dash-detail-header-top">
                  <div className="po-dash-detail-title-wrapper">
                    <h1 className="po-dash-detail-title">{selectedPO["PO #"]}</h1>
                    <span className={`po-dash-status-badge ${getBadgeClass(selectedPO["Status"])}`}>
                      {selectedPO["Status"] || "Draft"}
                    </span>
                  </div>

                  <div className="po-dash-actions-row">
                    <button
                      onClick={handleRegeneratePdf}
                      disabled={generatingPdf || selectedPOItems.length === 0}
                      className="po-dash-action-btn"
                      id="po-regenerate-pdf-btn"
                    >
                      {generatingPdf ? (
                        <>⌛ Rebuilding PDF...</>
                      ) : (
                        <>🖨️ Re-Download PO PDF</>
                      )}
                    </button>
                  </div>
                </div>

                <div className="po-dash-detail-info-grid">
                  <div className="po-dash-info-block">
                    <span className="po-dash-info-label">Supplier</span>
                    <span className="po-dash-info-value">{selectedPO["Supplier"] || "N/A"}</span>
                  </div>
                  <div className="po-dash-info-block">
                    <span className="po-dash-info-label">Supervisor</span>
                    <span className="po-dash-info-value">{selectedPO["Supervisor"] || selectedPO["supervisorName"] || selectedPO["supervisor"] || "N/A"}</span>
                  </div>
                  <div className="po-dash-info-block po-dash-info-lot-block">
                    <span className="po-dash-info-label">Original Lot No</span>
                    {selectedPO["Lot No"] && selectedPO["Lot No"] !== "N/A" ? (
                      <span className="po-dash-info-value lot-number-highlight">
                        🏷️ Lot {selectedPO["Lot No"]}
                      </span>
                    ) : (
                      <span className="po-dash-info-value lot-number-general">
                        General PO (No Lot)
                      </span>
                    )}
                  </div>
                  <div className="po-dash-info-block">
                    <span className="po-dash-info-label">Total Amount</span>
                    <span className="po-dash-info-value">
                      {selectedPO["Total Amount"] > 0
                        ? `₹${selectedPO["Total Amount"].toLocaleString("en-IN")}`
                        : `₹${selectedPOItems.reduce((sum, i) => sum + (parseFloat(i["Amount"]) || 0), 0).toLocaleString("en-IN")}`}
                    </span>
                  </div>
                </div>
              </div>

              {/* Detail Information scrollable body */}
              <div className="po-dash-detail-scroll">
                {/* Local PDF generation control options */}
                <div className="po-dash-meta-section" style={{ gridTemplateColumns: "1fr", marginBottom: "4px" }}>
                  <div className="po-dash-detail-card" style={{ flexDirection: "row", flexWrap: "wrap", gap: "24px", alignItems: "center" }}>
                    <span className="po-dash-info-label" style={{ border: "none", padding: 0, margin: 0 }}>PDF Options:</span>

                    <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "13px", fontWeight: "600", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={gstEnabled}
                        onChange={(e) => setGstEnabled(e.target.checked)}
                        style={{ cursor: "pointer" }}
                      />
                      Include GST
                    </label>

                    {gstEnabled && (
                      <div style={{ display: "inline-flex", alignItems: "center", gap: "8px" }}>
                        <span style={{ fontSize: "13px", color: "var(--text-muted, #64748b)" }}>GST %:</span>
                        <input
                          type="number"
                          min="0"
                          max="100"
                          value={gstPercentage}
                          onChange={(e) => setGstPercentage(parseFloat(e.target.value) || 0)}
                          style={{ width: "60px", padding: "4px 8px", border: "1px solid #cbd5e1", borderRadius: "4px", outline: "none" }}
                        />
                      </div>
                    )}

                    <label style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontSize: "13px", fontWeight: "600", cursor: "pointer" }}>
                      <input
                        type="checkbox"
                        checked={shadeEnabled}
                        onChange={(e) => setShadeEnabled(e.target.checked)}
                        style={{ cursor: "pointer" }}
                      />
                      Include Shade Column
                    </label>
                  </div>
                </div>

                <div className="po-dash-meta-section">
                  {/* Time details card */}
                  <div className="po-dash-detail-card">
                    <h3 className="po-dash-card-title">Order Timeline</h3>
                    <div className="po-dash-kv-list">
                      <div className="po-dash-kv-row">
                        <span className="po-dash-key">Order Date & Time</span>
                        <span className="po-dash-value">
                          {[selectedPO["Order Date"], selectedPO["Order Time"]].filter(Boolean).join(" ")}
                        </span>
                      </div>
                      <div className="po-dash-kv-row">
                        <span className="po-dash-key">Expected Date & Time</span>
                        <span className="po-dash-value">
                          {[selectedPO["Expected Date"], selectedPO["Expected Time"]].filter(Boolean).join(" ")}
                        </span>
                      </div>
                      <div className="po-dash-kv-row">
                        <span className="po-dash-key">Lead Time</span>
                        <span className="po-dash-value">{selectedPO["Lead Time (human)"] || "—"}</span>
                      </div>
                      <div className="po-dash-kv-row">
                        <span className="po-dash-key">Created At</span>
                        <span className="po-dash-value">{selectedPO["Created At"] ? new Date(selectedPO["Created At"]).toLocaleString() : "—"}</span>
                      </div>
                    </div>
                  </div>

                  {/* Metadata attributes card */}
                  <div className="po-dash-detail-card">
                    <h3 className="po-dash-title">Approval Signatures</h3>
                    <div className="po-dash-kv-list">
                      <div className="po-dash-kv-row">
                        <span className="po-dash-key">Requisition Raised By</span>
                        <span className="po-dash-value">{selectedPO["REQUISITION RAISED BY"] || "—"}</span>
                      </div>
                      <div className="po-dash-kv-row">
                        <span className="po-dash-key">Authorized By</span>
                        <span className="po-dash-value">{selectedPO["AUTHORIZED BY"] || "—"}</span>
                      </div>
                      <div className="po-dash-kv-row">
                        <span className="po-dash-key">Gate In Timestamp</span>
                        <span className="po-dash-value">{selectedPO["Gate In At"] || "Not Gate In Yet"}</span>
                      </div>
                      <div className="po-dash-kv-row">
                        <span className="po-dash-key">Received Timestamp</span>
                        <span className="po-dash-value">{selectedPO["Received At"] || "Not Received Yet"}</span>
                      </div>
                    </div>
                  </div>
                </div>

                {/* Line Items section */}
                <div className="po-dash-items-section">
                  <h3 className="po-dash-items-title">PO Line Items ({selectedPOItems.length})</h3>
                  <div className="po-dash-table-wrapper">
                    <table className="po-dash-table">
                      <thead>
                        <tr>
                          <th className="align-center">Line #</th>
                          <th className="align-center">Lot #</th>
                          <th>Department</th>
                          <th>Description</th>
                          {shadeEnabled && <th>Shade</th>}
                          <th className="align-center">UOM</th>
                          <th className="align-right">Qty</th>
                          <th className="align-right">Rate</th>
                          <th className="align-right">Amount</th>
                        </tr>
                      </thead>
                      <tbody>
                        {selectedPOItems.map((item, idx) => {
                          const itemLot = item["Lot #"] || item.lot_no || selectedPO["Lot No"] || "";
                          return (
                            <tr key={item["Line #"] || idx}>
                              <td className="align-center">{item["Line #"] || (idx + 1)}</td>
                              <td className="align-center">
                                <span className={`po-dash-item-lot-tag ${itemLot ? "has-lot" : ""}`}>
                                  {itemLot || "—"}
                                </span>
                              </td>
                              <td>{item["Department"]}</td>
                              <td>{item["Description"]}</td>
                              {shadeEnabled && <td>{item["Shade"] || "—"}</td>}
                              <td className="align-center">{item["UOM"]}</td>
                              <td className="align-right">{parseFloat(item["Qty"] || 0).toLocaleString()}</td>
                              <td className="align-right">₹{parseFloat(item["Rate"] || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                              <td className="align-right">₹{parseFloat(item["Amount"] || 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}</td>
                            </tr>
                          );
                        })}

                        {/* Totals row */}
                        <tr className="po-dash-table-total-row">
                          <td colSpan={shadeEnabled ? 6 : 5} className="align-right" style={{ fontWeight: 700 }}>Total Items Value:</td>
                          <td className="align-right" style={{ fontWeight: 700 }}>
                            {selectedPOItems.reduce((sum, item) => sum + (parseFloat(item["Qty"]) || 0), 0).toLocaleString()}
                          </td>
                          <td></td>
                          <td className="align-right" style={{ fontWeight: 700 }}>
                            ₹{selectedPOItems.reduce((sum, item) => sum + (parseFloat(item["Amount"]) || 0), 0).toLocaleString(undefined, { minimumFractionDigits: 2 })}
                          </td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>

              </div>
            </>
          )}
        </section>
      </div>

      {/* Sheets Config Dialog */}
      {showSettingsDialog && (
        <div className="po-dash-dialog-overlay" id="po-settings-overlay">
          <div className="po-dash-dialog">
            <div className="po-dash-dialog-header">
              <h3 className="po-dash-dialog-title">Configure Spreadsheet Integration</h3>
              <button onClick={() => setShowSettingsDialog(false)} className="po-dash-dialog-close">
                ×
              </button>
            </div>
            <div className="po-dash-dialog-body">
              <div className="po-dash-form-group">
                <label className="po-dash-form-label">Google Sheet Spreadsheet ID</label>
                <input
                  type="text"
                  value={tempSpreadsheetId}
                  onChange={(e) => setTempSpreadsheetId(e.target.value)}
                  className="po-dash-form-input"
                  placeholder="Enter spreadsheet ID..."
                />
              </div>
              <div className="po-dash-form-group">
                <label className="po-dash-form-label">Google API Key</label>
                <input
                  type="password"
                  value={tempApiKey}
                  onChange={(e) => setTempApiKey(e.target.value)}
                  className="po-dash-form-input"
                  placeholder="Enter API key..."
                />
              </div>
            </div>
            <div className="po-dash-dialog-footer">
              <button onClick={() => setShowSettingsDialog(false)} className="po-dash-btn-secondary">
                Cancel
              </button>
              <button onClick={saveSettings} className="po-dash-btn-primary">
                Save & Load
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
