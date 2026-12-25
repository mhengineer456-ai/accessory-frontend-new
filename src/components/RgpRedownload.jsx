import React, { useState, useEffect, useMemo, useRef } from "react";
import { getBackendUrl } from "../utils/api";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import {
  generateRgpPDF,
  generateQRCode,
  toDataURL,
  WEB_APP_URL
} from "./rgp";

const HARDCODED_API_KEY = import.meta.env.VITE_GOOGLE_API_KEY || "";
const DEFAULT_SPREADSHEET_ID = import.meta.env.VITE_RGP_SPREADSHEET_ID || "";

function normalizeRgpNo(val) {
  return String(val || "")
    .toUpperCase()
    .trim()
    .replace(/\s+/g, "");
}

function parseRgpSeq(val) {
  const norm = normalizeRgpNo(val);
  const nums = norm.match(/\d+/g) || [];
  if (nums.length > 0) {
    return parseInt(nums[nums.length - 1], 10);
  }
  return null;
}

export default function RgpRedownload({
  spreadsheetId = DEFAULT_SPREADSHEET_ID,
  apiKey = HARDCODED_API_KEY,
  onBack
}) {
  const [searchQuery, setSearchQuery] = useState("");
  const [loading, setLoading] = useState(false);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncedAt, setSyncedAt] = useState(null);
  const [syncMessage, setSyncMessage] = useState("");
  const [error, setError] = useState("");

  const [rgpMainData, setRgpMainData] = useState([]);
  const [rgpItemsData, setRgpItemsData] = useState([]);

  const [selectedRgpNo, setSelectedRgpNo] = useState("");
  const [generatingPdf, setGeneratingPdf] = useState(false);
  const [previewPdfUrl, setPreviewPdfUrl] = useState(null);
  const [showPreviewModal, setShowPreviewModal] = useState(false);

  // Month, Year & Status Filter State (Auto-Applies Live)
  const [draftYear, setDraftYear] = useState("ALL");
  const [draftMonths, setDraftMonths] = useState([]);
  const [draftStatuses, setDraftStatuses] = useState([]); // [] means All Statuses
  const [isMonthDropdownOpen, setIsMonthDropdownOpen] = useState(false);
  const [isStatusDropdownOpen, setIsStatusDropdownOpen] = useState(false);
  const monthDropdownRef = useRef(null);
  const statusDropdownRef = useRef(null);

  useEffect(() => {
    const handleOutside = (e) => {
      if (monthDropdownRef.current && !monthDropdownRef.current.contains(e.target)) {
        setIsMonthDropdownOpen(false);
      }
      if (statusDropdownRef.current && !statusDropdownRef.current.contains(e.target)) {
        setIsStatusDropdownOpen(false);
      }
    };
    document.addEventListener("mousedown", handleOutside);
    return () => document.removeEventListener("mousedown", handleOutside);
  }, []);

  // Fetch all Fabric_RGP & Fabric_RGP_Items from fast MySQL database (with auto-sync from Google Sheets)
  const fetchAllData = async (forceSync = false) => {
    setLoading(true);
    setError("");
    setSyncMessage("");

    try {
      if (forceSync) {
        setIsSyncing(true);
        setSyncMessage("Syncing latest entries from Google Sheet into database...");
        try {
          const syncRes = await fetch(`${getBackendUrl()}/api/old-rgp/sync`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ apiKey, spreadsheetId })
          });
          if (syncRes.ok) {
            const syncData = await syncRes.json();
            setSyncMessage(`Synced ${syncData.syncedCount || 0} RGPs successfully!`);
          }
        } catch (syncErr) {
          console.warn("[Old RGP] Sync trigger warning:", syncErr.message);
        } finally {
          setIsSyncing(false);
        }
      }

      // 1. Primary: Fast instant fetch from MySQL old_rgp table (< 50ms)
      try {
        const dbRes = await fetch(`${getBackendUrl()}/api/old-rgp?limit=3500`);
        if (dbRes.ok) {
          const dbData = await dbRes.json();
          if (dbData.records && dbData.records.length > 0) {
            setRgpMainData(dbData.mainRecords || dbData.records);
            setRgpItemsData(dbData.itemsRecords || dbData.records.flatMap(r => r.items || []));
            if (dbData.lastSyncedAt || dbData.records[0]?.synced_at) {
              setSyncedAt(dbData.lastSyncedAt || dbData.records[0].synced_at);
            }
            if (!selectedRgpNo) {
              const lastRec = dbData.mainRecords?.[dbData.mainRecords.length - 1] || dbData.records[dbData.records.length - 1];
              setSelectedRgpNo(lastRec?.["RGP No"] || lastRec?.["RGP No."] || lastRec?.rgp_no || "");
            }
            setLoading(false);
            return;
          }
        }
      } catch (dbErr) {
        console.warn("[Old RGP] MySQL fetch failed, checking sync fallback:", dbErr.message);
      }

      // 2. If MySQL table was empty, auto-sync from Google Sheets to MySQL
      if (!forceSync) {
        setIsSyncing(true);
        try {
          const syncRes = await fetch(`${getBackendUrl()}/api/old-rgp/sync`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ apiKey, spreadsheetId })
          });
          if (syncRes.ok) {
            const refetchRes = await fetch(`${getBackendUrl()}/api/old-rgp?limit=3500`);
            if (refetchRes.ok) {
              const refData = await refetchRes.json();
              if (refData.records && refData.records.length > 0) {
                setRgpMainData(refData.mainRecords || refData.records);
                setRgpItemsData(refData.itemsRecords || refData.records.flatMap(r => r.items || []));
                if (refData.lastSyncedAt || refData.records[0]?.synced_at) {
                  setSyncedAt(refData.lastSyncedAt || refData.records[0].synced_at);
                }
                if (!selectedRgpNo) {
                  const lastRec = refData.mainRecords?.[refData.mainRecords.length - 1] || refData.records[refData.records.length - 1];
                  setSelectedRgpNo(lastRec?.["RGP No"] || lastRec?.["RGP No."] || lastRec?.rgp_no || "");
                }
                setLoading(false);
                setIsSyncing(false);
                return;
              }
            }
          }
        } catch (syncErr) {
          console.warn("[Old RGP] Auto sync failed, falling back to direct sheets API:", syncErr.message);
        } finally {
          setIsSyncing(false);
        }
      }

      // 3. Fallback: Direct Google Sheets API if server cannot be reached
      const mainUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
        "Fabric_RGP!A1:Z"
      )}?key=${apiKey}`;
      const itemsUrl = `https://sheets.googleapis.com/v4/spreadsheets/${spreadsheetId}/values/${encodeURIComponent(
        "Fabric_RGP_Items!A1:Z"
      )}?key=${apiKey}`;

      const [mainRes, itemsRes] = await Promise.all([
        fetch(mainUrl),
        fetch(itemsUrl)
      ]);

      if (!mainRes.ok) {
        const text = await mainRes.text();
        throw new Error(`Failed to fetch Fabric_RGP sheet (${mainRes.status}): ${text.slice(0, 150)}`);
      }

      const mainJson = await mainRes.json();
      const mainRows = mainJson.values || [];
      if (mainRows.length === 0) {
        throw new Error("Fabric_RGP sheet is empty");
      }

      const mainHeaders = mainRows[0].map((h) => String(h || "").trim());
      const parsedMain = mainRows.slice(1).map((row) => {
        const obj = {};
        mainHeaders.forEach((hdr, idx) => {
          obj[hdr] = row[idx] !== undefined ? String(row[idx]).trim() : "";
        });
        return obj;
      }).filter(r => r["RGP No"] || r["RGP No."]);

      let parsedItems = [];
      if (itemsRes.ok) {
        const itemsJson = await itemsRes.json();
        const itemsRows = itemsJson.values || [];
        if (itemsRows.length > 0) {
          const itemsHeaders = itemsRows[0].map((h) => String(h || "").trim());
          parsedItems = itemsRows.slice(1).map((row) => {
            const obj = {};
            itemsHeaders.forEach((hdr, idx) => {
              obj[hdr] = row[idx] !== undefined ? String(row[idx]).trim() : "";
            });
            return obj;
          }).filter(r => r["RGP No"] || r["RGP No."]);
        }
      }

      setRgpMainData(parsedMain);
      setRgpItemsData(parsedItems);

      if (parsedMain.length > 0) {
        setSelectedRgpNo(parsedMain[parsedMain.length - 1]["RGP No"] || parsedMain[parsedMain.length - 1]["RGP No."]);
      }
    } catch (err) {
      console.error("Error fetching RGP data:", err);
      setError(err.message || "Failed to load RGP data.");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAllData();
  }, [spreadsheetId, apiKey]);

  // Helper: normalize RGP date into YYYY-MM-DD
  const normalizeRgpDateKey = (raw) => {
    if (!raw) return "";
    const str = String(raw).trim().split("T")[0].split(" ")[0];
    if (/^\d{4}-\d{2}-\d{2}$/.test(str)) return str;
    const dmy = str.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})$/);
    if (dmy) {
      const p1 = parseInt(dmy[1], 10);
      const p2 = parseInt(dmy[2], 10);
      const yr = dmy[3];
      const mon = p2 > 12 ? p1 : p2;
      const d = p2 > 12 ? p2 : p1;
      return `${yr}-${String(mon).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
    }
    return "";
  };

  const formatMonthLabel = (ym) => {
    if (!ym || ym === "ALL") return "All Months";
    const [y, m] = ym.split("-");
    const names = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
    const idx = parseInt(m, 10) - 1;
    return idx >= 0 && idx < 12 ? `${names[idx]} ${y}` : ym;
  };

  // Unique Years & Months from RGP records
  const availableYears = useMemo(() => {
    const set = new Set();
    rgpMainData.forEach(r => {
      const dk = normalizeRgpDateKey(r["Date"] || r.date);
      if (dk && dk.length >= 4) set.add(dk.slice(0, 4));
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [rgpMainData]);

  const availableMonths = useMemo(() => {
    const set = new Set();
    rgpMainData.forEach(r => {
      const dk = normalizeRgpDateKey(r["Date"] || r.date);
      if (dk && dk.length >= 7) {
        if (draftYear === "ALL" || dk.startsWith(draftYear)) {
          set.add(dk.slice(0, 7));
        }
      }
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [rgpMainData, draftYear]);

  const uniqueStatuses = useMemo(() => {
    const set = new Set(rgpMainData.map(r => String(r["Status"] || "").trim().toUpperCase()).filter(Boolean));
    return ["ALL", ...Array.from(set).sort()];
  }, [rgpMainData]);

  const toggleDraftMonth = (ym) => {
    setDraftMonths(prev => (prev.includes(ym) ? prev.filter(m => m !== ym) : [...prev, ym]));
  };

  const toggleDraftStatus = (st) => {
    setDraftStatuses(prev => (prev.includes(st) ? prev.filter(s => s !== st) : [...prev, st]));
  };

  const handleResetFilters = () => {
    setSearchQuery("");
    setDraftYear("ALL");
    setDraftMonths([]);
    setDraftStatuses([]);
    setIsMonthDropdownOpen(false);
    setIsStatusDropdownOpen(false);
  };

  // Filtered RGP Main records for search dropdown / list / report export
  const filteredMainRecords = useMemo(() => {
    const q = normalizeRgpNo(searchQuery);
    const querySeq = q ? parseRgpSeq(q) : null;

    return rgpMainData.filter((row) => {
      const rgpNo = normalizeRgpNo(row["RGP No"] || row["RGP No."]);
      const vendor = String(row["Vendor / Party"] || row["Vendor"] || "").toUpperCase();
      const dept = String(row["Department"] || "").toUpperCase();
      const rgpType = String(row["RGP Type"] || "").toUpperCase();
      const rawStatus = String(row["Status"] || "").trim().toUpperCase();

      let matchesSearch = true;
      if (q) {
        matchesSearch =
          rgpNo.includes(q) ||
          vendor.includes(q) ||
          dept.includes(q) ||
          rgpType.includes(q) ||
          (querySeq !== null && parseRgpSeq(rgpNo) === querySeq);
      }

      const dateKey = normalizeRgpDateKey(row["Date"] || row.date);
      const matchesYear = draftYear === "ALL" || (dateKey && dateKey.startsWith(draftYear));
      const matchesMonth = draftMonths.length === 0 || (dateKey && draftMonths.includes(dateKey.slice(0, 7)));
      const matchesStatus = draftStatuses.length === 0 || draftStatuses.includes(rawStatus);

      return matchesSearch && matchesYear && matchesMonth && matchesStatus;
    });
  }, [rgpMainData, searchQuery, draftYear, draftMonths, draftStatuses]);

  // Helper: build RGP report rows matching active filters (expands Fabric_RGP_Items if present)
  const buildFilteredRgpReportRows = () => {
    const itemsByRgp = new Map();
    rgpItemsData.forEach(it => {
      const key = normalizeRgpNo(it["RGP No"] || it["RGP No."]);
      if (!key) return;
      if (!itemsByRgp.has(key)) itemsByRgp.set(key, []);
      itemsByRgp.get(key).push(it);
    });

    const rows = [];
    filteredMainRecords.forEach(r => {
      const rgpNo = r["RGP No"] || r["RGP No."] || r.rgp_no || "—";
      const key = normalizeRgpNo(rgpNo);
      const dateStr = normalizeRgpDateKey(r["Date"] || r.date) || r["Date"] || "—";
      const vendor = r["Vendor / Party"] || r["Vendor"] || "—";
      const rgpType = r["RGP Type"] || "—";
      const dept = r["Department"] || "—";
      const expectedRet = normalizeRgpDateKey(r["Expected Return Date"]) || r["Expected Return Date"] || "—";
      const status = r["Status"] || "Dispatched";
      const preparedBy = r["Prepared By"] || "—";

      const items = itemsByRgp.get(key) || [];
      if (items.length > 0) {
        items.forEach(it => {
          const lot = it["Lot No "] || it["Lot No"] || it["Lot"] || "—";
          const desc = it["Description"] || it["Item Description"] || r["Item Description"] || "—";
          const q1 = it["Qty1"] || it["Qty"] || r["Quantity Sent"] || 0;
          const uom = it["UOM"] || r["UOM"] || "";
          rows.push({
            rgpNo,
            dateStr,
            vendor,
            rgpType,
            dept,
            lot,
            desc,
            qtyText: `${q1}${uom ? " " + uom : ""}`,
            expectedRet,
            preparedBy,
            status
          });
        });
      } else {
        const q = r["Quantity Sent"] || r["Qty"] || "—";
        const uom = r["UOM"] || "";
        rows.push({
          rgpNo,
          dateStr,
          vendor,
          rgpType,
          dept,
          lot: "—",
          desc: r["Item Description"] || r["Purpose"] || "—",
          qtyText: q === "—" ? "—" : `${q}${uom ? " " + uom : ""}`,
          expectedRet,
          preparedBy,
          status
        });
      }
    });
    return rows;
  };

  // Download Filtered Old RGP Report PDF
  const handleDownloadFilteredRgpPdfReport = () => {
    if (!filteredMainRecords.length) {
      alert("No Old RGP records match the current filter to download.");
      return;
    }

    const reportRows = buildFilteredRgpReportRows();
    const doc = new jsPDF({ orientation: "landscape", unit: "pt", format: "a4" });
    doc.setFont("helvetica", "bold");
    doc.setFontSize(14);
    doc.setTextColor(15, 23, 42);
    doc.text("OLD RGP (FABRIC GATE PASS) REPORT", 25, 30);

    const filterParts = [];
    if (draftYear !== "ALL") filterParts.push(`Year: ${draftYear}`);
    if (draftMonths.length > 0) filterParts.push(`Months: ${draftMonths.map(formatMonthLabel).join(", ")}`);
    if (draftStatuses.length > 0) filterParts.push(`Statuses: ${draftStatuses.join(", ")}`);
    if (searchQuery.trim()) filterParts.push(`Search: ${searchQuery.trim()}`);

    doc.setFont("helvetica", "normal");
    doc.setFontSize(8.5);
    doc.setTextColor(71, 85, 105);
    doc.text(
      `RGPs: ${filteredMainRecords.length} (${reportRows.length} Items)  |  Filter: ${filterParts.length ? filterParts.join(" | ") : "All"}  |  Generated: ${new Date().toLocaleString("en-IN")}`,
      25,
      45,
      { maxWidth: doc.internal.pageSize.getWidth() - 50 }
    );

    autoTable(doc, {
      head: [["#", "RGP No", "Date", "Vendor / Party", "Type", "Dept", "Lot No", "Description", "Qty", "Expected Return", "Status"]],
      body: reportRows.map((r, idx) => [
        idx + 1,
        r.rgpNo,
        r.dateStr,
        r.vendor,
        r.rgpType,
        r.dept,
        r.lot,
        r.desc,
        r.qtyText,
        r.expectedRet,
        r.status
      ]),
      startY: 58,
      margin: { left: 25, right: 25, bottom: 28 },
      theme: "grid",
      styles: {
        fontSize: 7.5,
        cellPadding: 3.5,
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
        0: { cellWidth: 24, halign: "center" },
        1: { cellWidth: 72, fontStyle: "bold" },
        2: { cellWidth: 54, halign: "center" },
        6: { cellWidth: 48, halign: "center", fontStyle: "bold" },
        8: { cellWidth: 56, halign: "right", fontStyle: "bold" },
        9: { cellWidth: 56, halign: "center" },
        10: { cellWidth: 56, halign: "center", fontStyle: "bold" }
      },
      didDrawPage: (data) => {
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        const pageStr = `Page ${data.pageNumber} of ${doc.internal.getNumberOfPages()}`;
        doc.text(pageStr, doc.internal.pageSize.getWidth() - 25 - doc.getTextWidth(pageStr), doc.internal.pageSize.getHeight() - 12);
        doc.text("Old RGP Gate Pass Audit Report", 25, doc.internal.pageSize.getHeight() - 12);
      }
    });

    const tag = draftMonths.length === 1 ? draftMonths[0] : draftMonths.length > 1 ? `${draftMonths.length}_Months` : draftYear !== "ALL" ? draftYear : new Date().toISOString().slice(0, 10);
    doc.save(`Old_RGP_Report_${tag}.pdf`);
  };

  // Download Filtered Old RGP Excel Report (#FCE4D6 & #FFFFFF striped)
  const handleDownloadFilteredRgpExcelReport = () => {
    if (!filteredMainRecords.length) {
      alert("No Old RGP records match the current filter to export.");
      return;
    }

    const reportRows = buildFilteredRgpReportRows();
    const esc = (v) => String(v ?? "").replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
    const filterParts = [];
    if (draftYear !== "ALL") filterParts.push(`Year: ${draftYear}`);
    if (draftMonths.length > 0) filterParts.push(`Months: ${draftMonths.map(formatMonthLabel).join(", ")}`);
    if (draftStatuses.length > 0) filterParts.push(`Statuses: ${draftStatuses.join(", ")}`);
    const filterSummary = filterParts.length ? filterParts.join(" | ") : "All Records";

    const rowsHtml = reportRows.map((r, idx) => {
      const bg = idx % 2 === 0 ? "#FCE4D6" : "#FFFFFF";
      return `
        <tr style="background-color: ${bg};">
          <td style="border: 1px solid #F4B084; padding: 6px 8px; text-align: center;">${idx + 1}</td>
          <td style="border: 1px solid #F4B084; padding: 6px 8px; font-weight: bold;">${esc(r.rgpNo)}</td>
          <td style="border: 1px solid #F4B084; padding: 6px 8px; text-align: center;">${esc(r.dateStr)}</td>
          <td style="border: 1px solid #F4B084; padding: 6px 8px;">${esc(r.vendor)}</td>
          <td style="border: 1px solid #F4B084; padding: 6px 8px;">${esc(r.rgpType)}</td>
          <td style="border: 1px solid #F4B084; padding: 6px 8px;">${esc(r.dept)}</td>
          <td style="border: 1px solid #F4B084; padding: 6px 8px; text-align: center; font-weight: bold;">${esc(r.lot)}</td>
          <td style="border: 1px solid #F4B084; padding: 6px 8px;">${esc(r.desc)}</td>
          <td style="border: 1px solid #F4B084; padding: 6px 8px; text-align: right; font-weight: bold;">${esc(r.qtyText)}</td>
          <td style="border: 1px solid #F4B084; padding: 6px 8px; text-align: center;">${esc(r.expectedRet)}</td>
          <td style="border: 1px solid #F4B084; padding: 6px 8px;">${esc(r.preparedBy)}</td>
          <td style="border: 1px solid #F4B084; padding: 6px 8px; text-align: center; font-weight: bold;">${esc(r.status)}</td>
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
              OLD RGP GATE PASS REPORT (${filteredMainRecords.length} RGPs / ${reportRows.length} Lines) — ${esc(filterSummary)}
            </th>
          </tr>
          <tr style="background-color: #F4B084; color: #000000; font-size: 11px; font-weight: bold;">
            <th style="border: 1px solid #ED7D31; padding: 8px; text-align: center;">#</th>
            <th style="border: 1px solid #ED7D31; padding: 8px;">RGP NO</th>
            <th style="border: 1px solid #ED7D31; padding: 8px; text-align: center;">DATE</th>
            <th style="border: 1px solid #ED7D31; padding: 8px;">VENDOR / PARTY</th>
            <th style="border: 1px solid #ED7D31; padding: 8px;">TYPE</th>
            <th style="border: 1px solid #ED7D31; padding: 8px;">DEPARTMENT</th>
            <th style="border: 1px solid #ED7D31; padding: 8px; text-align: center;">LOT NO</th>
            <th style="border: 1px solid #ED7D31; padding: 8px;">DESCRIPTION</th>
            <th style="border: 1px solid #ED7D31; padding: 8px; text-align: right;">QUANTITY</th>
            <th style="border: 1px solid #ED7D31; padding: 8px; text-align: center;">EXPECTED RETURN</th>
            <th style="border: 1px solid #ED7D31; padding: 8px;">PREPARED BY</th>
            <th style="border: 1px solid #ED7D31; padding: 8px; text-align: center;">STATUS</th>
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
    const tag = appliedMonths.length === 1 ? appliedMonths[0] : appliedMonths.length > 1 ? `${appliedMonths.length}_Months` : appliedYear !== "ALL" ? appliedYear : new Date().toISOString().slice(0, 10);
    a.download = `Old_RGP_Report_${tag}.xls`;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  };

  // Auto-select first matching record when search/filters exclude the previously selected RGP
  useEffect(() => {
    if (filteredMainRecords.length === 0) return;
    const selNorm = normalizeRgpNo(selectedRgpNo);
    const stillVisible = selNorm && filteredMainRecords.some(
      (row) => normalizeRgpNo(row["RGP No"] || row["RGP No."]) === selNorm
    );
    if (!stillVisible) {
      const firstNo = filteredMainRecords[0]["RGP No"] || filteredMainRecords[0]["RGP No."] || "";
      if (firstNo) setSelectedRgpNo(firstNo);
    }
  }, [filteredMainRecords, selectedRgpNo]);

  // Currently selected main record
  const currentMainRecord = useMemo(() => {
    if (!selectedRgpNo) return null;
    const targetNorm = normalizeRgpNo(selectedRgpNo);
    const targetSeq = parseRgpSeq(selectedRgpNo);

    return rgpMainData.find((row) => {
      const rNo = normalizeRgpNo(row["RGP No"] || row["RGP No."]);
      if (rNo === targetNorm) return true;
      if (targetSeq !== null && parseRgpSeq(rNo) === targetSeq) return true;
      return false;
    }) || null;
  }, [rgpMainData, selectedRgpNo]);

  // Currently matching item records from Fabric_RGP_Items
  const currentItemRecords = useMemo(() => {
    if (!currentMainRecord) return [];
    const mainRgpNo = currentMainRecord["RGP No"] || currentMainRecord["RGP No."];
    const targetNorm = normalizeRgpNo(mainRgpNo);

    return rgpItemsData.filter((item) => {
      const iRgpNo = normalizeRgpNo(item["RGP No"] || item["RGP No."]);
      return iRgpNo === targetNorm;
    });
  }, [currentMainRecord, rgpItemsData]);

  // Build standard payload for generateRgpPDF
  const buildPdfPayload = () => {
    if (!currentMainRecord) return null;

    const rgpNo = currentMainRecord["RGP No"] || currentMainRecord["RGP No."];

    const entries = currentItemRecords.length > 0
      ? currentItemRecords.map((r) => ({
        lotNo: r["Lot No "] || r["Lot No"] || r["Lot"] || "",
        itemDesc: r["Description"] || r["Item Description"] || "",
        qty1: Number(r["Qty1"]) || Number(r["Qty"]) || 0,
        qty2: Number(r["Qty2"]) || Number(r["Bags"]) || 0,
        uom: r["UOM"] || currentMainRecord["UOM"] || "",
        department: r["Department"] || currentMainRecord["Department"] || "",
        purpose: r["Purpose"] || currentMainRecord["Purpose"] || "",
      }))
      : [{
        lotNo: "",
        itemDesc: currentMainRecord["Item Description"] || "",
        qty1: Number(currentMainRecord["Quantity Sent"]) || Number(currentMainRecord["Qty"]) || 0,
        qty2: 0,
        uom: currentMainRecord["UOM"] || "",
        department: currentMainRecord["Department"] || "",
        purpose: currentMainRecord["Purpose"] || "",
      }];

    return {
      rgpNo: rgpNo,
      date: currentMainRecord["Date"] || "",
      rgpType: currentMainRecord["RGP Type"] || "Fabric",
      vendor: currentMainRecord["Vendor / Party"] || currentMainRecord["Vendor"] || currentMainRecord["Party"] || "",
      expectedReturnDate: currentMainRecord["Expected Return Date"] || "",
      vehicleNo: currentMainRecord["Vehicle No"] || currentMainRecord["Vehicle No."] || "",
      preparedBy: currentMainRecord["Prepared By"] || "",
      authorizedBy: currentMainRecord["Authorized By"] || "",
      remarks: currentMainRecord["Remarks"] || "",
      entries: entries,
    };
  };

  // Helper to generate PDF document with QR codes
  const generatePdfDocObj = async () => {
    const payload = buildPdfPayload();
    if (!payload) throw new Error("No RGP selected or payload is invalid");

    const assignedRgpNo = payload.rgpNo || currentMainRecord?.["RGP No"] || currentMainRecord?.["RGP No."] || "";
    const host = typeof window !== 'undefined' ? window.location.origin : "";
    const baseUrl = WEB_APP_URL || import.meta.env.VITE_GOOGLE_RGP_WEB_APP_URL || host || "";

    const isGoogleScript = baseUrl.includes("script.google.com");
    const entryUrl = isGoogleScript
      ? `${baseUrl}?mode=entry&rgp=${encodeURIComponent(assignedRgpNo)}`
      : `${baseUrl}/?action=rgpEntryForm&rgp=${encodeURIComponent(assignedRgpNo)}`;

    const returnUrl = isGoogleScript
      ? `${baseUrl}?mode=return&rgp=${encodeURIComponent(assignedRgpNo)}`
      : `${baseUrl}/?action=rgpReturnForm&rgp=${encodeURIComponent(assignedRgpNo)}`;

    const gateUrl = isGoogleScript
      ? `${baseUrl}?mode=gate&rgp=${encodeURIComponent(assignedRgpNo)}`
      : `${baseUrl}/?action=gateForm&rgp=${encodeURIComponent(assignedRgpNo)}`;

    let entryQR = null, returnQR = null, gateQR = null;
    try {
      [entryQR, returnQR, gateQR] = await Promise.all([
        generateQRCode(entryUrl),
        generateQRCode(returnUrl),
        generateQRCode(gateUrl)
      ]);
    } catch (e) {
      console.warn("QR code generation error:", e);
    }

    let entryQRDataUrl = entryQR, returnQRDataUrl = returnQR, gateQRDataUrl = gateQR;
    if (entryQR && typeof entryQR === 'string' && entryQR.startsWith('blob:')) {
      try { entryQRDataUrl = await toDataURL(entryQR); } catch (e) { console.warn("Entry QR blob convert error:", e); }
    }
    if (returnQR && typeof returnQR === 'string' && returnQR.startsWith('blob:')) {
      try { returnQRDataUrl = await toDataURL(returnQR); } catch (e) { console.warn("Return QR blob convert error:", e); }
    }
    if (gateQR && typeof gateQR === 'string' && gateQR.startsWith('blob:')) {
      try { gateQRDataUrl = await toDataURL(gateQR); } catch (e) { console.warn("Gate QR blob convert error:", e); }
    }

    return generateRgpPDF({
      payload,
      options: {
        qrEntryImage: entryQRDataUrl,
        qrReturnImage: returnQRDataUrl,
        qrGateImage: gateQRDataUrl
      }
    });
  };

  // Download PDF file
  const handleDownloadPdf = async () => {
    if (!currentMainRecord || generatingPdf) return;
    setGeneratingPdf(true);
    try {
      const pdfDoc = await generatePdfDocObj();
      const rgpNo = currentMainRecord["RGP No"] || currentMainRecord["RGP No."] || "RGP";
      const safeNo = String(rgpNo).replace(/[^\w\-]+/g, "-");
      pdfDoc.save(`RGP-${safeNo}.pdf`);
    } catch (err) {
      console.error("PDF generation failed:", err);
      alert(`❌ Failed to generate PDF: ${err.message}`);
    } finally {
      setGeneratingPdf(false);
    }
  };

  // Open Preview Modal
  const handlePreviewPdf = async () => {
    if (!currentMainRecord || generatingPdf) return;
    setGeneratingPdf(true);
    try {
      const pdfDoc = await generatePdfDocObj();
      const blob = pdfDoc.output("blob");
      const url = URL.createObjectURL(blob);
      setPreviewPdfUrl(url);
      setShowPreviewModal(true);
    } catch (err) {
      console.error("Preview PDF failed:", err);
      alert(`❌ Failed to preview PDF: ${err.message}`);
    } finally {
      setGeneratingPdf(false);
    }
  };

  const closePreviewModal = () => {
    setShowPreviewModal(false);
    if (previewPdfUrl) {
      URL.revokeObjectURL(previewPdfUrl);
      setPreviewPdfUrl(null);
    }
  };

  return (
    <div className="redownload-rgp-root">
      <style>{`
        .redownload-rgp-root {
          width: 100%;
          color: var(--text-main, #0f172a);
          font-family: inherit;
        }

        .redownload-container {
          width: 100%;
          display: flex;
          flex-direction: column;
          gap: 20px;
        }

        /* Search & Control Panel */
        .rgp-control-panel {
          background: var(--surface, #ffffff);
          padding: 18px 24px;
          border-radius: 16px;
          border: 1px solid var(--border-color, #e2e8f0);
          box-shadow: 0 4px 20px rgba(0, 0, 0, 0.02);
          display: grid;
          grid-template-columns: 2fr 1.5fr auto auto;
          gap: 16px;
          align-items: end;
        }

        @media (max-width: 900px) {
          .rgp-control-panel {
            grid-template-columns: 1fr;
          }
        }

        .rgp-field-group {
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .rgp-field-label {
          font-size: 11px;
          font-weight: 700;
          color: var(--text-muted, #475569);
          text-transform: uppercase;
          letter-spacing: 0.04em;
        }

        .rgp-input-text, .rgp-select-input {
          height: 44px;
          border-radius: 10px;
          border: 1.5px solid var(--border-color, #cbd5e1);
          padding: 0 14px;
          font-size: 13px;
          font-weight: 600;
          color: var(--text-main, #0f172a);
          outline: none;
          transition: all 0.2s ease;
          background: var(--surface, #ffffff);
        }

        .rgp-input-text:focus, .rgp-select-input:focus {
          border-color: #1e3a8a;
          box-shadow: 0 0 0 3px rgba(30, 58, 138, 0.14);
        }

        .btn-rgp-action {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          height: 44px;
          padding: 0 20px;
          border-radius: 10px;
          font-size: 13px;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.2s ease;
          border: 1px solid var(--border-color, #cbd5e1);
          background: var(--surface, #ffffff);
          color: var(--text-main, #334155);
        }

        .btn-rgp-action:hover:not(:disabled) {
          background: #eff6ff;
          border-color: #1e3a8a;
          color: #1e3a8a;
          transform: translateY(-1px);
        }

        .btn-rgp-primary {
          background: linear-gradient(135deg, #0f172a 0%, #172554 55%, #1e3a8a 100%);
          color: white;
          border: none;
          box-shadow: 0 4px 14px rgba(30, 58, 138, 0.28);
        }

        .btn-rgp-primary:hover:not(:disabled) {
          background: linear-gradient(135deg, #172554 0%, #1e3a8a 55%, #2563eb 100%);
          color: white;
          box-shadow: 0 6px 20px rgba(30, 58, 138, 0.36);
          transform: translateY(-2px);
        }

        .btn-rgp-action:disabled {
          opacity: 0.6;
          cursor: not-allowed;
        }

        /* Main Workspace Layout */
        .rgp-workspace-grid {
          display: grid;
          grid-template-columns: 320px minmax(0, 1fr);
          gap: 20px;
          align-items: start;
          width: 100%;
          box-sizing: border-box;
        }

        @media (max-width: 1024px) {
          .rgp-workspace-grid {
            grid-template-columns: 1fr;
          }
        }

        /* Side RGP List */
        .rgp-list-card {
          background: var(--surface, #ffffff);
          border-radius: 16px;
          border: 1px solid var(--border-color, #e2e8f0);
          box-shadow: 0 4px 20px rgba(0, 0, 0, 0.02);
          display: flex;
          flex-direction: column;
          max-height: calc(100vh - 240px);
          overflow: hidden;
        }

        .rgp-list-card-header {
          padding: 16px 20px;
          border-bottom: 1px solid var(--border-color, #e2e8f0);
          background: var(--surface-subtle, #f8fafc);
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        .rgp-list-card-header h3 {
          font-size: 14px;
          font-weight: 800;
          color: #1e3a8a;
          margin: 0;
        }

        .rgp-badge-count {
          background: #eff6ff;
          color: #1e3a8a;
          border: 1px solid #bfdbfe;
          font-size: 11px;
          font-weight: 800;
          padding: 4px 10px;
          border-radius: 99px;
        }

        .rgp-list-items-container {
          overflow-y: auto;
          padding: 12px;
          display: flex;
          flex-direction: column;
          gap: 8px;
        }

        .rgp-item-row {
          padding: 12px 14px;
          border-radius: 12px;
          border: 1.5px solid var(--border-color, #e2e8f0);
          background: var(--surface, #ffffff);
          cursor: pointer;
          transition: all 0.2s ease;
          display: flex;
          flex-direction: column;
          gap: 6px;
        }

        .rgp-item-row:hover {
          border-color: #2563eb;
          background: #f8fbff;
          transform: translateX(2px);
        }

        .rgp-item-row.active {
          border-color: #1e3a8a;
          background: linear-gradient(135deg, #eff6ff 0%, #dbeafe 100%);
          box-shadow: 0 4px 12px rgba(30, 58, 138, 0.14);
        }

        .rgp-item-row-top {
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        .rgp-item-rgp-no {
          font-size: 14px;
          font-weight: 800;
          color: var(--text-main, #0f172a);
        }

        .rgp-item-status {
          font-size: 10px;
          font-weight: 800;
          padding: 3px 8px;
          border-radius: 6px;
          text-transform: uppercase;
        }

        .status-active { background: #dcfce7; color: #166534; }
        .status-partial { background: #ffedd5; color: #9a3412; }
        .status-closed { background: #e0e7ff; color: #3730a3; }

        .rgp-item-row-bottom {
          display: flex;
          justify-content: space-between;
          font-size: 11px;
          color: var(--text-muted, #64748b);
        }

        /* Detail & Action View */
        .rgp-detail-panel {
          display: flex;
          flex-direction: column;
          gap: 20px;
          min-width: 0;
          width: 100%;
          box-sizing: border-box;
        }

        .rgp-detail-card {
          background: var(--surface, #ffffff);
          border-radius: 16px;
          border: 1px solid var(--border-color, #e2e8f0);
          box-shadow: 0 4px 20px rgba(0, 0, 0, 0.02);
          padding: 20px;
          min-width: 0;
          width: 100%;
          box-sizing: border-box;
          overflow: hidden;
        }

        .rgp-detail-card-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 16px;
          border-bottom: 2px dashed var(--border-color, #e2e8f0);
          padding-bottom: 18px;
          margin-bottom: 20px;
        }

        .rgp-detail-rgp-title {
          font-size: 22px;
          font-weight: 800;
          color: #1e3a8a;
          margin: 0;
        }

        .rgp-detail-actions {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
        }

        .rgp-grid-info {
          display: grid;
          grid-template-columns: repeat(auto-fit, minmax(180px, 1fr));
          gap: 14px;
          margin-bottom: 20px;
        }

        .rgp-info-block {
          background: var(--surface-subtle, #f8fafc);
          padding: 12px 16px;
          border-radius: 10px;
          border: 1px solid var(--border-color, #e2e8f0);
        }

        .rgp-info-block-lbl {
          font-size: 11px;
          font-weight: 700;
          color: var(--text-muted, #64748b);
          text-transform: uppercase;
        }

        .rgp-info-block-val {
          font-size: 14px;
          font-weight: 700;
          color: var(--text-main, #0f172a);
          margin-top: 4px;
        }

        /* Items Table */
        .rgp-items-table-wrapper {
          width: 100%;
          max-width: 100%;
          overflow-x: auto;
          border-radius: 12px;
          border: 1px solid var(--border-color, #e2e8f0);
          box-sizing: border-box;
        }

        .rgp-items-table {
          width: 100%;
          border-collapse: collapse;
          font-size: 13px;
        }

        .rgp-items-table th {
          background: linear-gradient(135deg, #0f172a 0%, #172554 55%, #1e3a8a 100%);
          color: white;
          padding: 12px 14px;
          text-align: left;
          font-weight: 800;
          font-size: 11px;
          text-transform: uppercase;
          letter-spacing: 0.05em;
          border-right: 1px solid rgba(255, 255, 255, 0.14);
        }

        .rgp-items-table th:last-child {
          border-right: none;
        }

        .rgp-items-table td {
          padding: 10px 14px;
          border-bottom: 1px solid var(--border-color, #e2e8f0);
          color: var(--text-main, #334155);
          font-weight: 600;
        }

        .rgp-items-table tr:last-child td {
          border-bottom: none;
        }

        .rgp-empty-state {
          padding: 50px 20px;
          text-align: center;
          color: var(--text-muted, #64748b);
        }

        .rgp-empty-state-icon {
          font-size: 40px;
          margin-bottom: 10px;
        }

        /* Preview Modal */
        .rgp-modal-overlay {
          position: fixed;
          top: 0; left: 0; right: 0; bottom: 0;
          background: rgba(15, 23, 42, 0.7);
          backdrop-filter: blur(6px);
          display: flex;
          align-items: center;
          justify-content: center;
          z-index: 9999;
          padding: 20px;
        }

        .rgp-modal-container {
          background: var(--surface, #ffffff);
          border-radius: 20px;
          width: 90%;
          max-width: 1000px;
          height: 85vh;
          display: flex;
          flex-direction: column;
          overflow: hidden;
          box-shadow: 0 25px 50px -12px rgba(0, 0, 0, 0.4);
        }

        .rgp-modal-header {
          padding: 16px 24px;
          background: var(--surface-subtle, #f8fafc);
          border-bottom: 1px solid var(--border-color, #e2e8f0);
          display: flex;
          justify-content: space-between;
          align-items: center;
        }

        .rgp-modal-header h2 {
          font-size: 16px;
          font-weight: 800;
          color: #1e3a8a;
          margin: 0;
        }

        .rgp-modal-close-btn {
          background: none;
          border: 1px solid var(--border-color, #cbd5e1);
          border-radius: 8px;
          width: 32px;
          height: 32px;
          cursor: pointer;
          font-weight: 800;
          color: var(--text-muted, #64748b);
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .rgp-modal-body {
          flex: 1;
          background: #f1f5f9;
          padding: 12px;
        }

        .rgp-modal-iframe {
          width: 100%;
          height: 100%;
          border: none;
          border-radius: 8px;
        }
      `}</style>

      <div className="redownload-container">
        {/* Error Banner */}
        {error && (
          <div style={{ background: "#fef2f2", border: "1px solid #fca5a5", color: "#b91c1c", padding: "14px 20px", borderRadius: "12px", fontWeight: "600", display: "flex", alignItems: "center", gap: "10px" }}>
            <span>⚠️ {error}</span>
            <button
              onClick={fetchAllData}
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

        {/* Database Status & Sync Banner */}
        <div
          className="rgp-sync-banner"
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '10px',
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            borderRadius: '8px',
            padding: '8px 14px',
            marginBottom: '12px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span
              className="rgp-fast-db-badge"
              style={{
                fontSize: '12px',
                background: '#ecfdf5',
                color: '#047857',
                border: '1px solid #a7f3d0',
                padding: '2px 8px',
                borderRadius: '6px',
                fontWeight: '800',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '4px'
              }}
            >
              ⚡ Fast Database ({rgpMainData.length.toLocaleString('en-IN')} RGPs)
            </span>
            <span style={{ fontSize: '11px', color: '#64748b', fontWeight: '600' }}>
              Auto-syncs every 30m {syncedAt ? `• Synced: ${new Date(syncedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })} (${new Date(syncedAt).toLocaleDateString()})` : ''}
            </span>
            {syncMessage && (
              <span style={{ fontSize: '11px', color: '#1e3a8a', background: '#eff6ff', border: '1px solid #bfdbfe', padding: '2px 8px', borderRadius: '4px', fontWeight: '700' }}>
                {syncMessage}
              </span>
            )}
          </div>
          <button
            className="btn-rgp-action"
            style={{ fontSize: '12px', padding: '5px 12px', cursor: (loading || isSyncing) ? 'wait' : 'pointer' }}
            onClick={() => fetchAllData(true)}
            disabled={loading || isSyncing}
            title="Fetch new entries from Google Sheet and update database"
          >
            {isSyncing ? "⏳ Syncing Sheet..." : (loading ? "⏳ Loading..." : "🔄 Sync Google Sheet")}
          </button>
        </div>

        {/* Search & Selector Control Panel */}
        <div className="rgp-control-panel">
          <div className="rgp-field-group">
            <label className="rgp-field-label">Search RGP Number / Vendor / Dept</label>
            <input
              type="text"
              className="rgp-input-text"
              placeholder="e.g. RGP/2025/0001 or 0001..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
            />
          </div>

          <div className="rgp-field-group">
            <label className="rgp-field-label">Select RGP Record</label>
            <select
              className="rgp-select-input"
              value={selectedRgpNo}
              onChange={(e) => setSelectedRgpNo(e.target.value)}
            >
              {filteredMainRecords.map((r, i) => {
                const no = r["RGP No"] || r["RGP No."];
                const vendor = r["Vendor / Party"] || r["Vendor"] || "";
                return (
                  <option key={i} value={no}>
                    {no} {vendor ? `(${vendor})` : ""}
                  </option>
                );
              })}
            </select>
          </div>

          <button
            className="btn-rgp-action"
            onClick={() => fetchAllData(true)}
            disabled={loading || isSyncing}
            title="Sync new entries from Google Sheet into database"
          >
            {isSyncing ? "⏳ Syncing..." : "🔄 Refresh Sheet"}
          </button>

          <button
            className="btn-rgp-action btn-rgp-primary"
            onClick={handleDownloadPdf}
            disabled={!currentMainRecord || generatingPdf}
          >
            {generatingPdf ? "⏳ Generating..." : "📄 Download PDF"}
          </button>
        </div>

        {/* Month / Year Filter & Filtered Report Download Bar */}
        <div
          className="rgp-filter-bar"
          style={{
            background: "#ffffff",
            border: "1px solid #e2e8f0",
            borderRadius: "14px",
            padding: "12px 18px",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "flex-end",
            justifyContent: "space-between",
            gap: "12px",
            boxShadow: "0 2px 8px rgba(0,0,0,0.03)"
          }}
        >
          <div style={{ display: "flex", flexWrap: "wrap", alignItems: "flex-end", gap: "10px" }}>
            <div>
              <label style={{ display: "block", fontSize: "11px", fontWeight: "700", color: "#64748b", marginBottom: "4px", textTransform: "uppercase" }}>
                Year
              </label>
              <select
                value={draftYear}
                onChange={(e) => {
                  const yr = e.target.value;
                  setDraftYear(yr);
                  if (yr !== "ALL") {
                    setDraftMonths(prev => prev.filter(m => m.startsWith(yr)));
                  }
                }}
                className="rgp-select-input"
                style={{ height: "38px", minWidth: "110px" }}
              >
                <option value="ALL">All Years</option>
                {availableYears.map(y => (
                  <option key={y} value={y}>{y}</option>
                ))}
              </select>
            </div>

            <div ref={monthDropdownRef} style={{ position: "relative" }}>
              <label style={{ display: "block", fontSize: "11px", fontWeight: "700", color: "#64748b", marginBottom: "4px", textTransform: "uppercase" }}>
                Month Wise (Multi-Select)
              </label>
              <button
                type="button"
                onClick={() => setIsMonthDropdownOpen(prev => !prev)}
                className="rgp-select-input"
                style={{
                  height: "38px",
                  minWidth: "175px",
                  maxWidth: "240px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "8px",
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
                <div
                  className="rgp-dropdown-menu"
                  style={{
                    position: "absolute",
                    top: "100%",
                    left: 0,
                    marginTop: "4px",
                    width: "225px",
                    background: "#ffffff",
                    border: "1.5px solid #cbd5e1",
                    borderRadius: "10px",
                    boxShadow: "0 10px 25px rgba(0,0,0,0.12)",
                    zIndex: 1000,
                    overflow: "hidden"
                  }}
                >
                  <div
                    className="rgp-dropdown-header"
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "8px 10px",
                      borderBottom: "1px solid #e2e8f0",
                      background: "#f8fafc"
                    }}
                  >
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
                  <div style={{ maxHeight: "230px", overflowY: "auto", padding: "6px" }}>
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

            <div ref={statusDropdownRef} style={{ position: "relative" }}>
              <label style={{ display: "block", fontSize: "11px", fontWeight: "700", color: "#64748b", marginBottom: "4px", textTransform: "uppercase" }}>
                Status (Multi-Select)
              </label>
              <button
                type="button"
                onClick={() => { setIsStatusDropdownOpen(prev => !prev); setIsMonthDropdownOpen(false); }}
                className="rgp-select-input"
                style={{
                  minWidth: "155px",
                  maxWidth: "220px",
                  height: "38px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: "8px",
                  cursor: "pointer",
                  textAlign: "left"
                }}
                title={draftStatuses.length > 0 ? draftStatuses.join(", ") : "All Statuses"}
              >
                <span style={{ overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>
                  {draftStatuses.length === 0
                    ? "All Statuses"
                    : draftStatuses.length === 1
                      ? draftStatuses[0]
                      : `${draftStatuses.length} Statuses`}
                </span>
                <span style={{ fontSize: "10px", color: "#64748b", flexShrink: 0 }}>▼</span>
              </button>

              {isStatusDropdownOpen && (
                <div
                  className="rgp-dropdown-menu"
                  style={{
                    position: "absolute",
                    top: "100%",
                    left: 0,
                    marginTop: "4px",
                    width: "220px",
                    background: "#ffffff",
                    border: "1.5px solid #cbd5e1",
                    borderRadius: "10px",
                    boxShadow: "0 10px 25px rgba(0,0,0,0.14)",
                    zIndex: 1000,
                    overflow: "hidden"
                  }}
                >
                  <div
                    className="rgp-dropdown-header"
                    style={{
                      display: "flex",
                      justifyContent: "space-between",
                      alignItems: "center",
                      padding: "8px 10px",
                      borderBottom: "1px solid #e2e8f0",
                      background: "#f8fafc"
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => setDraftStatuses([])}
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
                    {uniqueStatuses.filter(st => st !== "ALL").map(st => {
                      const checked = draftStatuses.includes(st);
                      return (
                        <label
                          key={st}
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
                            onChange={() => toggleDraftStatus(st)}
                            style={{ accentColor: "#0284c7", cursor: "pointer", flexShrink: 0 }}
                          />
                          <span>{st}</span>
                        </label>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>

            <button
              type="button"
              className="rgp-reset-btn"
              onClick={handleResetFilters}
              style={{
                height: "38px",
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
              className="rgp-excel-btn"
              onClick={handleDownloadFilteredRgpExcelReport}
              disabled={filteredMainRecords.length === 0}
              style={{
                height: "38px",
                padding: "0 14px",
                borderRadius: "8px",
                border: "1.5px solid #ea580c",
                background: "#fff7ed",
                color: "#c2410c",
                fontSize: "12.5px",
                fontWeight: "700",
                cursor: filteredMainRecords.length === 0 ? "not-allowed" : "pointer",
                opacity: filteredMainRecords.length === 0 ? 0.6 : 1,
                display: "inline-flex",
                alignItems: "center",
                gap: "6px"
              }}
              title="Download filtered Old RGP Excel Report"
            >
              <span>📊</span>
              <span>Excel Report ({filteredMainRecords.length})</span>
            </button>

            <button
              type="button"
              className="rgp-pdf-btn"
              onClick={handleDownloadFilteredRgpPdfReport}
              disabled={filteredMainRecords.length === 0}
              style={{
                height: "38px",
                padding: "0 14px",
                borderRadius: "8px",
                border: "1.5px solid #dc2626",
                background: "#fef2f2",
                color: "#b91c1c",
                fontSize: "12.5px",
                fontWeight: "700",
                cursor: filteredMainRecords.length === 0 ? "not-allowed" : "pointer",
                opacity: filteredMainRecords.length === 0 ? 0.6 : 1,
                display: "inline-flex",
                alignItems: "center",
                gap: "6px"
              }}
              title="Download filtered Old RGP PDF Report"
            >
              <span>📄</span>
              <span>Download Report PDF ({filteredMainRecords.length})</span>
            </button>
          </div>
        </div>

        {/* Workspace Layout */}
        <div className="rgp-workspace-grid">
          {/* Left Column: Filtered List */}
          <div className="rgp-list-card">
            <div className="rgp-list-card-header">
              <h3>Available RGP Records</h3>
              <span className="rgp-badge-count">{filteredMainRecords.length} records</span>
            </div>

            <div className="rgp-list-items-container">
              {loading ? (
                <div className="rgp-empty-state">
                  <div className="rgp-empty-state-icon">⏳</div>
                  <p>Loading sheet data from Fabric_RGP...</p>
                </div>
              ) : filteredMainRecords.length === 0 ? (
                <div className="rgp-empty-state">
                  <div className="rgp-empty-state-icon">🔍</div>
                  <p>No matching RGP records found.</p>
                </div>
              ) : (
                filteredMainRecords.map((r, idx) => {
                  const no = r["RGP No"] || r["RGP No."];
                  const status = (r["Status"] || "ACTIVE").toLowerCase();
                  const isSelected = selectedRgpNo === no;

                  return (
                    <div
                      key={idx}
                      className={`rgp-item-row ${isSelected ? "active" : ""}`}
                      onClick={() => setSelectedRgpNo(no)}
                    >
                      <div className="rgp-item-row-top">
                        <span className="rgp-item-rgp-no">{no}</span>
                        <span className={`rgp-item-status status-${status}`}>
                          {r["Status"] || "Active"}
                        </span>
                      </div>
                      <div className="rgp-item-row-bottom">
                        <span>{r["Vendor / Party"] || r["Vendor"] || "N/A"}</span>
                        <span>{r["Date"] || ""}</span>
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          {/* Right Column: Record Details & Actions */}
          <div className="rgp-detail-panel">
            {currentMainRecord ? (
              <div className="rgp-detail-card">
                <div className="rgp-detail-card-header">
                  <div>
                    <h2 className="rgp-detail-rgp-title">
                      {currentMainRecord["RGP No"] || currentMainRecord["RGP No."]}
                    </h2>
                    <p style={{ fontSize: "12px", color: "var(--text-muted, #64748b)", marginTop: "4px" }}>
                      Created on: {currentMainRecord["Date"] || "N/A"}
                    </p>
                  </div>

                  <div className="rgp-detail-actions">
                    <button
                      className="btn-rgp-action"
                      onClick={handlePreviewPdf}
                      disabled={generatingPdf}
                    >
                      👁️ Preview PDF
                    </button>
                    <button
                      className="btn-rgp-action btn-rgp-primary"
                      onClick={handleDownloadPdf}
                      disabled={generatingPdf}
                    >
                      {generatingPdf ? "⏳ Preparing PDF..." : "📥 Download PDF"}
                    </button>
                  </div>
                </div>

                {/* Metadata Grid */}
                <div className="rgp-grid-info">
                  <div className="rgp-info-block">
                    <div className="rgp-info-block-lbl">Party / Vendor</div>
                    <div className="rgp-info-block-val">
                      {currentMainRecord["Vendor / Party"] || currentMainRecord["Vendor"] || "N/A"}
                    </div>
                  </div>

                  <div className="rgp-info-block">
                    <div className="rgp-info-block-lbl">RGP Type</div>
                    <div className="rgp-info-block-val">
                      {currentMainRecord["RGP Type"] || "Fabric"}
                    </div>
                  </div>

                  <div className="rgp-info-block">
                    <div className="rgp-info-block-lbl">Department</div>
                    <div className="rgp-info-block-val">
                      {currentMainRecord["Department"] || "N/A"}
                    </div>
                  </div>

                  <div className="rgp-info-block">
                    <div className="rgp-info-block-lbl">Expected Return</div>
                    <div className="rgp-info-block-val">
                      {currentMainRecord["Expected Return Date"] || "N/A"}
                    </div>
                  </div>

                  <div className="rgp-info-block">
                    <div className="rgp-info-block-lbl">Prepared By</div>
                    <div className="rgp-info-block-val">
                      {currentMainRecord["Prepared By"] || "N/A"}
                    </div>
                  </div>

                  <div className="rgp-info-block">
                    <div className="rgp-info-block-lbl">Authorized By</div>
                    <div className="rgp-info-block-val">
                      {currentMainRecord["Authorized By"] || "N/A"}
                    </div>
                  </div>

                  <div className="rgp-info-block">
                    <div className="rgp-info-block-lbl">Vehicle No</div>
                    <div className="rgp-info-block-val">
                      {currentMainRecord["Vehicle No"] || currentMainRecord["Vehicle No."] || "N/A"}
                    </div>
                  </div>

                  <div className="rgp-info-block">
                    <div className="rgp-info-block-lbl">Status</div>
                    <div className="rgp-info-block-val" style={{ textTransform: "capitalize" }}>
                      {currentMainRecord["Status"] || "Active"}
                    </div>
                  </div>
                </div>

                {/* Remarks if present */}
                {currentMainRecord["Remarks"] && (
                  <div style={{ background: "#fffbeb", border: "1px solid #fde68a", padding: "12px 16px", borderRadius: "10px", marginBottom: "20px", fontSize: "13px", color: "#92400e" }}>
                    <b>Remarks:</b> {currentMainRecord["Remarks"]}
                  </div>
                )}

                {/* Items Table */}
                <h3 style={{ fontSize: "15px", fontWeight: "800", color: "#1e3a8a", marginBottom: "12px" }}>
                  📦 RGP Items ({currentItemRecords.length > 0 ? currentItemRecords.length : 1})
                </h3>

                <div className="rgp-items-table-wrapper">
                  <table className="rgp-items-table">
                    <thead>
                      <tr>
                        <th>#</th>
                        <th>Lot No</th>
                        <th>Department</th>
                        <th>Description</th>
                        <th>Purpose</th>
                        <th>UOM</th>
                        <th style={{ textAlign: "right" }}>Qty1</th>
                        <th style={{ textAlign: "right" }}>Qty2 / Bags</th>
                      </tr>
                    </thead>
                    <tbody>
                      {currentItemRecords.length > 0 ? (
                        currentItemRecords.map((item, idx) => (
                          <tr key={idx}>
                            <td>{idx + 1}</td>
                            <td>{item["Lot No "] || item["Lot No"] || "-"}</td>
                            <td>{item["Department"] || currentMainRecord["Department"] || "-"}</td>
                            <td>{item["Description"] || item["Item Description"] || "-"}</td>
                            <td>{item["Purpose"] || currentMainRecord["Purpose"] || "-"}</td>
                            <td>{item["UOM"] || currentMainRecord["UOM"] || "-"}</td>
                            <td style={{ textAlign: "right" }}>{item["Qty1"] || item["Qty"] || 0}</td>
                            <td style={{ textAlign: "right" }}>{item["Qty2"] || item["Bags"] || 0}</td>
                          </tr>
                        ))
                      ) : (
                        <tr>
                          <td>1</td>
                          <td>-</td>
                          <td>{currentMainRecord["Department"] || "-"}</td>
                          <td>{currentMainRecord["Item Description"] || "-"}</td>
                          <td>{currentMainRecord["Purpose"] || "-"}</td>
                          <td>{currentMainRecord["UOM"] || "-"}</td>
                          <td style={{ textAlign: "right" }}>{currentMainRecord["Quantity Sent"] || currentMainRecord["Qty"] || 0}</td>
                          <td style={{ textAlign: "right" }}>0</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
            ) : (
              <div className="rgp-detail-card rgp-empty-state">
                <div className="rgp-empty-state-icon">📋</div>
                <h3>No RGP Selected</h3>
                <p>Select an RGP number from the list or enter search criteria above.</p>
              </div>
            )}
          </div>
        </div>
      </div>

      {/* PDF Preview Modal */}
      {showPreviewModal && previewPdfUrl && (
        <div className="rgp-modal-overlay">
          <div className="rgp-modal-container">
            <div className="rgp-modal-header">
              <h2>👁️ RGP PDF Document Preview</h2>
              <button className="rgp-modal-close-btn" onClick={closePreviewModal}>
                ✕
              </button>
            </div>
            <div className="rgp-modal-body">
              <iframe
                src={previewPdfUrl}
                title="RGP PDF Preview"
                className="rgp-modal-iframe"
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
