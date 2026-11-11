import React, { useState, useEffect, useMemo, useRef } from 'react';
import { getBackendUrl } from '../utils/api';
import {
  DollarSign, Download, FileSpreadsheet, FileText, Search, Filter, RefreshCw,
  CheckCircle2, AlertCircle, ArrowUpDown, ChevronDown, ChevronUp, Tag, Layers,
  Boxes, Package, Eye, Edit3, X, Check, Copy, ExternalLink, Printer,
  Building2, Hash, AlertTriangle, ArrowUpRight, ShieldCheck, Scale, Clock
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import * as XLSX from 'xlsx';

// ── Date Formatting Helpers ───────────────────────────────────────────────────
const formatDateTime = (dateVal) => {
  if (!dateVal) return '—';
  const str = String(dateVal).trim();
  const dmyRegex = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:\s+(\d{1,2}):(\d{2})(?::\d{2})?)?(?:\s*(AM|PM))?/i;
  const match = str.match(dmyRegex);

  if (match) {
    const day = match[1].padStart(2, '0');
    const month = match[2].padStart(2, '0');
    const year = match[3];
    const hour = match[4];
    const minute = match[5];
    const ampm = match[6];

    if (hour && minute) {
      if (ampm) {
        return `${day}/${month}/${year} ${hour.padStart(2, '0')}:${minute} ${ampm.toUpperCase()}`;
      }
      let hr = parseInt(hour, 10);
      const calculatedAmPm = hr >= 12 ? 'PM' : 'AM';
      hr = hr % 12;
      hr = hr ? hr : 12;
      return `${day}/${month}/${year} ${String(hr).padStart(2, '0')}:${minute} ${calculatedAmPm}`;
    }
    return `${day}/${month}/${year}`;
  }

  try {
    const parsed = new Date(dateVal);
    if (!isNaN(parsed.getTime())) {
      return parsed.toLocaleString('en-GB', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      }).replace(',', '');
    }
  } catch (e) {}

  return str;
};

export default function MaterialRateListView({
  materials: propMaterials = null,
  itemCodes: propItemCodes = null,
  weightCaptures: propWeightCaptures = null,
  issueLogs: propIssueLogs = null,
  currencySymbol = '₹',
  currentUser = null
}) {
  // ── Raw Data States ─────────────────────────────────────────────────────────
  const [materialsList, setMaterialsList] = useState(propMaterials || []);
  const [itemCodesList, setItemCodesList] = useState(propItemCodes || []);
  const [weightCaptures, setWeightCaptures] = useState(propWeightCaptures || []);
  const [issueLogs, setIssueLogs] = useState(propIssueLogs || []);
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);

  // ── Filter & Search States ──────────────────────────────────────────────────
  const [searchQuery, setSearchQuery] = useState('');
  const [rateStatusFilter, setRateStatusFilter] = useState('all'); // 'all', 'decided', 'not_decided'
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [stockFilter, setStockFilter] = useState('all'); // 'all', 'in_stock', 'zero_stock'
  const [sortBy, setSortBy] = useState('rate_desc'); // 'rate_desc', 'rate_asc', 'valuation_desc', 'stock_desc', 'name_asc', 'code_asc'
  const [page, setPage] = useState(0);
  const [rowsPerPage, setRowsPerPage] = useState(25);

  // ── Modal & Action States ───────────────────────────────────────────────────
  const [selectedItemForEdit, setSelectedItemForEdit] = useState(null);
  const [editRateValue, setEditRateValue] = useState('');
  const [isSavingRate, setIsSavingRate] = useState(false);
  const [editRateFeedback, setEditRateFeedback] = useState(null); // { type: 'success'|'error', message }
  const [selectedItemForHistory, setSelectedItemForHistory] = useState(null);
  const [copiedCode, setCopiedCode] = useState(null);

  // ── Fetch Master Datasets ───────────────────────────────────────────────────
  const fetchData = async () => {
    setIsRefreshing(true);
    const backendUrl = getBackendUrl();
    try {
      const [matRes, icRes, wtRes, issRes] = await Promise.all([
        fetch(`${backendUrl}/api/materials`).catch(() => ({ ok: false })),
        fetch(`${backendUrl}/api/item-codes`).catch(() => ({ ok: false })),
        fetch(`${backendUrl}/api/weight-capture`).catch(() => ({ ok: false })),
        fetch(`${backendUrl}/api/issue-logs`).catch(() => ({ ok: false }))
      ]);

      if (matRes && matRes.ok) {
        const d = await matRes.json();
        setMaterialsList(Array.isArray(d) ? d : (d?.data || []));
      }
      if (icRes && icRes.ok) {
        const d = await icRes.json();
        const list = d?.success && Array.isArray(d?.data) ? d.data : (Array.isArray(d) ? d : []);
        setItemCodesList(list);
      }
      if (wtRes && wtRes.ok) {
        const d = await wtRes.json();
        setWeightCaptures(Array.isArray(d) ? d : (d?.data || []));
      }
      if (issRes && issRes.ok) {
        const d = await issRes.json();
        setIssueLogs(Array.isArray(d) ? d : (d?.data || []));
      }
    } catch (err) {
      console.error('Failed to load rate data:', err);
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  // ── Consolidate & Build Master Rate Records ─────────────────────────────────
  const consolidatedRateData = useMemo(() => {
    const itemMap = new Map();

    const normalizeKey = (code, name) => {
      const c = String(code || '').trim().toLowerCase();
      const n = String(name || '').trim().toLowerCase();
      if (c && c !== '—' && c !== 'null' && c !== 'undefined') return `c:${c}`;
      if (n) return `n:${n}`;
      return null;
    };

    // 1. Ingest from itemCodesList (Primary Item Master)
    (itemCodesList || []).forEach(ic => {
      const code = ic.item_code || ic.code || '';
      const name = ic.item_name || ic.name || '';
      const key = normalizeKey(code, name) || (ic.id ? `id:${ic.id}` : null);
      if (!key) return;

      const rawRate = ic.rate ?? ic.price ?? ic.unit_rate ?? ic.cost;
      const parsedRate = (rawRate != null && rawRate !== '' && !isNaN(Number(rawRate)) && Number(rawRate) > 0)
        ? Number(rawRate)
        : null;

      itemMap.set(key, {
        id: ic.id || key,
        rawItemCodeObj: ic,
        rawMaterialObj: null,
        item_code: code || '—',
        st_code: ic.st_code || ic.stCode || '—',
        item_name: name || 'Unnamed Item',
        category: ic.category || ic.type || 'General Material',
        unit: ic.unit || ic.uom || 'Pcs',
        brand: ic.brand || '—',
        supplier: ic.vendor || ic.supplier || '—',
        rate: parsedRate,
        isRateDecided: parsedRate !== null && parsedRate > 0,
        inwardQty: 0,
        issuedQty: 0,
        stockQty: Number(ic.current_stock ?? ic.stock ?? 0) || 0,
        lastUpdatedDate: ic.updated_at || ic.created_at || null,
        inwardHistory: [],
        issueHistory: []
      });
    });

    // 2. Ingest / Merge from materialsList (Inventory Master)
    (materialsList || []).forEach(m => {
      const code = m.itemCode || m.stCode || m.materialCode || m.barcodeId || '';
      const name = m.name || m.materialName || '';
      const key = normalizeKey(code, name) || (m.id ? `id:${m.id}` : null);
      if (!key) return;

      const rawRate = m.rate ?? m.unitRate ?? m.price ?? m.cost ?? m.unitPrice;
      const parsedRate = (rawRate != null && rawRate !== '' && !isNaN(Number(rawRate)) && Number(rawRate) > 0)
        ? Number(rawRate)
        : null;

      const stockFromMat = Number(m.stock ?? m.quantity ?? m.availableQty ?? 0) || 0;

      if (itemMap.has(key)) {
        const existing = itemMap.get(key);
        existing.rawMaterialObj = m;
        if (!existing.isRateDecided && parsedRate !== null && parsedRate > 0) {
          existing.rate = parsedRate;
          existing.isRateDecided = true;
        }
        if (existing.stockQty === 0 && stockFromMat > 0) {
          existing.stockQty = stockFromMat;
        }
        if (existing.brand === '—' && (m.brand || m.supplier)) {
          existing.brand = m.brand || m.supplier;
        }
        if (existing.category === 'General Material' && (m.category || m.type)) {
          existing.category = m.category || m.type;
        }
        if (existing.unit === 'Pcs' && (m.unit || m.uom)) {
          existing.unit = m.unit || m.uom;
        }
      } else {
        itemMap.set(key, {
          id: m.id || key,
          rawItemCodeObj: null,
          rawMaterialObj: m,
          item_code: code || '—',
          st_code: m.stCode || '—',
          item_name: name || 'Unnamed Material',
          category: m.category || m.type || 'General Material',
          unit: m.unit || m.uom || 'Pcs',
          brand: m.brand || m.supplier || '—',
          supplier: m.supplier || m.vendor || '—',
          rate: parsedRate,
          isRateDecided: parsedRate !== null && parsedRate > 0,
          inwardQty: 0,
          issuedQty: 0,
          stockQty: stockFromMat,
          lastUpdatedDate: m.updatedAt || m.createdAt || null,
          inwardHistory: [],
          issueHistory: []
        });
      }
    });

    // 3. Process weightCaptures (Inward movements & recent procurement rates)
    (weightCaptures || []).forEach(w => {
      const code = w.itemCode || w.stCode || w.materialCode || '';
      const name = w.materialName || w.name || '';
      const key = normalizeKey(code, name);
      if (!key) return;

      const wRate = (w.rate != null && w.rate !== '' && !isNaN(Number(w.rate)) && Number(w.rate) > 0)
        ? Number(w.rate)
        : null;

      const wQty = Number(w.pieces || w.quantity || w.qty || 0) || 0;

      let item = itemMap.get(key);
      if (!item) {
        item = {
          id: `wc_${w.id || Math.random()}`,
          rawItemCodeObj: null,
          rawMaterialObj: null,
          item_code: code || '—',
          st_code: w.stCode || '—',
          item_name: name || 'Inward Material',
          category: w.category || 'Inward Stock',
          unit: w.unit || 'Pcs',
          brand: w.supplier || '—',
          supplier: w.supplier || '—',
          rate: wRate,
          isRateDecided: wRate !== null && wRate > 0,
          inwardQty: 0,
          issuedQty: 0,
          stockQty: 0,
          lastUpdatedDate: w.capturedAt || w.date || null,
          inwardHistory: [],
          issueHistory: []
        };
        itemMap.set(key, item);
      }

      item.inwardQty += wQty;
      // If item still doesn't have a decided rate, use the inward rate
      if (!item.isRateDecided && wRate !== null && wRate > 0) {
        item.rate = wRate;
        item.isRateDecided = true;
      }
      if (item.supplier === '—' && w.supplier) {
        item.supplier = w.supplier;
      }

      item.inwardHistory.push({
        id: w.id,
        date: w.capturedAt || w.date,
        qty: wQty,
        rate: wRate,
        supplier: w.supplier || '—',
        invoiceNo: w.invoiceNo || '—',
        poNumber: w.poNumber || '—'
      });
    });

    // 4. Process issueLogs (Issued consumption across lots)
    (issueLogs || []).forEach(log => {
      const matArr = Array.isArray(log.materials) ? log.materials : (Array.isArray(log.items) ? log.items : []);
      matArr.forEach(m => {
        const code = m.itemCode || m.materialId || '';
        const name = m.name || m.materialName || '';
        const key = normalizeKey(code, name);
        if (!key) return;

        const iQty = Number(m.qty || m.quantity || 0) || 0;
        const iRate = (m.rate != null && m.rate !== '' && !isNaN(Number(m.rate)) && Number(m.rate) > 0)
          ? Number(m.rate)
          : null;

        const item = itemMap.get(key);
        if (item) {
          item.issuedQty += iQty;
          if (!item.isRateDecided && iRate !== null && iRate > 0) {
            item.rate = iRate;
            item.isRateDecided = true;
          }
          item.issueHistory.push({
            id: log.id,
            date: log.date || log.timestamp || log.createdAt,
            lotId: log.lotId || 'N/A',
            qty: iQty,
            receiver: log.receiverName || log.receiverDept || '—'
          });
        }
      });
    });

    // Calculate effective stock and valuation
    const resultList = Array.from(itemMap.values()).map(item => {
      const effectiveStock = item.stockQty > 0 ? item.stockQty : Math.max(0, item.inwardQty - item.issuedQty);
      const totalValuation = item.isRateDecided ? (effectiveStock * item.rate) : null;
      const totalIssuedValuation = item.isRateDecided ? (item.issuedQty * item.rate) : null;

      return {
        ...item,
        effectiveStock,
        totalValuation,
        totalIssuedValuation
      };
    });

    return resultList;
  }, [materialsList, itemCodesList, weightCaptures, issueLogs]);

  // ── Categories List for Filter Dropdown ──────────────────────────────────────
  const categoryOptions = useMemo(() => {
    const set = new Set();
    consolidatedRateData.forEach(it => {
      if (it.category && it.category !== '—') set.add(it.category);
    });
    return Array.from(set).sort();
  }, [consolidatedRateData]);

  // ── Filtered & Sorted Records ───────────────────────────────────────────────
  const filteredRecords = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return consolidatedRateData.filter(item => {
      // 1. Search Query
      if (q) {
        const matchCode = item.item_code.toLowerCase().includes(q);
        const matchName = item.item_name.toLowerCase().includes(q);
        const matchCat = item.category.toLowerCase().includes(q);
        const matchSt = String(item.st_code || '').toLowerCase().includes(q);
        const matchBrand = String(item.brand || '').toLowerCase().includes(q);
        const matchSupplier = String(item.supplier || '').toLowerCase().includes(q);
        if (!matchCode && !matchName && !matchCat && !matchSt && !matchBrand && !matchSupplier) {
          return false;
        }
      }

      // 2. Rate Status Filter
      if (rateStatusFilter === 'decided' && !item.isRateDecided) return false;
      if (rateStatusFilter === 'not_decided' && item.isRateDecided) return false;

      // 3. Category Filter
      if (categoryFilter !== 'all' && item.category !== categoryFilter) return false;

      // 4. Stock Availability Filter
      if (stockFilter === 'in_stock' && item.effectiveStock <= 0) return false;
      if (stockFilter === 'zero_stock' && item.effectiveStock > 0) return false;

      return true;
    }).sort((a, b) => {
      if (sortBy === 'rate_desc') {
        const rA = a.rate ?? -1;
        const rB = b.rate ?? -1;
        return rB - rA;
      }
      if (sortBy === 'rate_asc') {
        const rA = a.rate ?? 999999999;
        const rB = b.rate ?? 999999999;
        return rA - rB;
      }
      if (sortBy === 'valuation_desc') {
        const vA = a.totalValuation ?? -1;
        const vB = b.totalValuation ?? -1;
        return vB - vA;
      }
      if (sortBy === 'stock_desc') {
        return b.effectiveStock - a.effectiveStock;
      }
      if (sortBy === 'name_asc') {
        return a.item_name.localeCompare(b.item_name);
      }
      if (sortBy === 'code_asc') {
        return a.item_code.localeCompare(b.item_code);
      }
      return 0;
    });
  }, [consolidatedRateData, searchQuery, rateStatusFilter, categoryFilter, stockFilter, sortBy]);

  // ── Metrics & Summary Statistics ───────────────────────────────────────────
  const metrics = useMemo(() => {
    let totalItems = consolidatedRateData.length;
    let decidedCount = 0;
    let notDecidedCount = 0;
    let totalStockValuation = 0;
    let totalIssuedValuation = 0;
    let totalDecidedRateSum = 0;

    consolidatedRateData.forEach(item => {
      if (item.isRateDecided) {
        decidedCount++;
        totalStockValuation += (item.totalValuation || 0);
        totalIssuedValuation += (item.totalIssuedValuation || 0);
        totalDecidedRateSum += item.rate;
      } else {
        notDecidedCount++;
      }
    });

    const avgRate = decidedCount > 0 ? (totalDecidedRateSum / decidedCount) : 0;
    const decidedPercentage = totalItems > 0 ? Math.round((decidedCount / totalItems) * 100) : 0;

    return {
      totalItems,
      decidedCount,
      notDecidedCount,
      decidedPercentage,
      totalStockValuation,
      totalIssuedValuation,
      avgRate
    };
  }, [consolidatedRateData]);

  // ── Pagination Slice ────────────────────────────────────────────────────────
  const paginatedRecords = useMemo(() => {
    if (rowsPerPage === -1) return filteredRecords;
    const start = page * rowsPerPage;
    return filteredRecords.slice(start, start + rowsPerPage);
  }, [filteredRecords, page, rowsPerPage]);

  const totalPages = rowsPerPage === -1 ? 1 : Math.ceil(filteredRecords.length / rowsPerPage);

  // ── Copy to Clipboard Helper ────────────────────────────────────────────────
  const handleCopyCode = (code) => {
    if (!code || code === '—') return;
    navigator.clipboard.writeText(code);
    setCopiedCode(code);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  // ── Save / Update Rate Handler ──────────────────────────────────────────────
  const handleSaveRate = async () => {
    if (!selectedItemForEdit) return;
    const numericRate = parseFloat(editRateValue);
    if (isNaN(numericRate) || numericRate < 0) {
      setEditRateFeedback({ type: 'error', message: 'Please enter a valid numeric rate.' });
      return;
    }

    setIsSavingRate(true);
    setEditRateFeedback(null);
    const backendUrl = getBackendUrl();

    try {
      let updatedSuccess = false;

      // 1. Try updating material rate via /api/materials/update-rate
      const matPayload = {
        materialId: selectedItemForEdit.rawMaterialObj?.id || selectedItemForEdit.id,
        materialName: selectedItemForEdit.item_name,
        itemCode: selectedItemForEdit.item_code !== '—' ? selectedItemForEdit.item_code : undefined,
        rate: numericRate,
        policy: 'update_all'
      };

      const resMat = await fetch(`${backendUrl}/api/materials/update-rate`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(matPayload)
      }).catch(() => null);

      if (resMat && resMat.ok) {
        updatedSuccess = true;
      }

      // 2. If itemCode is available, update /api/item-codes
      if (selectedItemForEdit.rawItemCodeObj?.id) {
        await fetch(`${backendUrl}/api/item-codes/${selectedItemForEdit.rawItemCodeObj.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ rate: numericRate })
        }).catch(() => null);
        updatedSuccess = true;
      }

      setEditRateFeedback({
        type: 'success',
        message: `Rate successfully updated to ${currencySymbol}${numericRate.toFixed(2)}!`
      });

      // Refresh master datasets to update UI calculations
      setTimeout(() => {
        fetchData();
        setSelectedItemForEdit(null);
        setEditRateFeedback(null);
      }, 900);
    } catch (err) {
      console.error('Failed to update rate:', err);
      setEditRateFeedback({ type: 'error', message: `Update failed: ${err.message}` });
    } finally {
      setIsSavingRate(false);
    }
  };

  // ── Export to CSV ───────────────────────────────────────────────────────────
  const handleExportCSV = () => {
    const dateStr = new Date().toISOString().slice(0, 10);
    const headers = [
      'Sl No',
      'Item Code',
      'ST Code',
      'Material Name',
      'Category',
      'Unit',
      'Rate Status',
      `Rate (${currencySymbol})`,
      'Current Stock',
      `Stock Valuation (${currencySymbol})`,
      'Total Issued Qty',
      `Issued Valuation (${currencySymbol})`,
      'Supplier / Brand',
      'Last Updated'
    ];

    const rows = filteredRecords.map((item, idx) => [
      idx + 1,
      `"${item.item_code.replace(/"/g, '""')}"`,
      `"${String(item.st_code || '').replace(/"/g, '""')}"`,
      `"${item.item_name.replace(/"/g, '""')}"`,
      `"${item.category.replace(/"/g, '""')}"`,
      `"${item.unit.replace(/"/g, '""')}"`,
      item.isRateDecided ? 'Decided' : 'Not Decided',
      item.isRateDecided ? item.rate.toFixed(2) : 'Not Decided',
      item.effectiveStock,
      item.isRateDecided ? (item.totalValuation || 0).toFixed(2) : 'Not Decided',
      item.issuedQty,
      item.isRateDecided ? (item.totalIssuedValuation || 0).toFixed(2) : 'Not Decided',
      `"${(item.supplier !== '—' ? item.supplier : item.brand).replace(/"/g, '""')}"`,
      `"${formatDateTime(item.lastUpdatedDate)}"`
    ]);

    const csvContent = '\uFEFF' + [
      headers.join(','),
      ...rows.map(r => r.join(','))
    ].join('\r\n');

    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `Material_Rate_List_Master_${dateStr}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  // ── Export to Excel (.xlsx) ─────────────────────────────────────────────────
  const handleExportExcel = () => {
    const dateStr = new Date().toISOString().slice(0, 10);
    const dataToExport = filteredRecords.map((item, idx) => ({
      'Sl No': idx + 1,
      'Item Code': item.item_code,
      'ST Code': item.st_code || '—',
      'Material Name': item.item_name,
      'Category': item.category,
      'Unit': item.unit,
      'Rate Status': item.isRateDecided ? 'Decided' : 'Not Decided',
      'Unit Rate (₹)': item.isRateDecided ? item.rate : 'Not Decided',
      'Current Stock': item.effectiveStock,
      'Stock Valuation (₹)': item.isRateDecided ? (item.totalValuation || 0) : 'Not Decided',
      'Total Issued Qty': item.issuedQty,
      'Issued Valuation (₹)': item.isRateDecided ? (item.totalIssuedValuation || 0) : 'Not Decided',
      'Supplier / Brand': item.supplier !== '—' ? item.supplier : item.brand,
      'Last Updated': formatDateTime(item.lastUpdatedDate)
    }));

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Material Rates');
    XLSX.writeFile(workbook, `Material_Rate_List_Master_${dateStr}.xlsx`);
  };

  // ── Export to PDF (Clean, Print-Ready AutoTable) ────────────────────────────
  const handleExportPDF = () => {
    const doc = new jsPDF('landscape');
    const dateStr = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });

    const totalValuationStr = Number(metrics.totalStockValuation || 0).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });

    // 1. Top Header Banner
    doc.setFillColor(15, 23, 42); // slate-900
    doc.rect(0, 0, 297, 24, 'F');

    doc.setTextColor(255, 255, 255);
    doc.setFontSize(13);
    doc.setFont('helvetica', 'bold');
    doc.text('MATERIAL RATE MASTER & VALUATION LEDGER', 12, 11);

    doc.setFontSize(8);
    doc.setFont('helvetica', 'normal');
    doc.setTextColor(203, 213, 225);
    doc.text(`Generated on: ${dateStr}  |  Total Materials: ${filteredRecords.length}`, 12, 18);

    doc.setFont('helvetica', 'bold');
    doc.setTextColor(255, 255, 255);
    doc.text(`Total Stock Valuation: Rs. ${totalValuationStr}`, 285, 14, { align: 'right' });

    // 2. KPI Summary Box in PDF
    doc.setFillColor(248, 250, 252);
    doc.setDrawColor(226, 232, 240);
    doc.roundedRect(12, 28, 273, 14, 2, 2, 'FD');

    doc.setFontSize(8);
    doc.setTextColor(71, 85, 105);
    doc.setFont('helvetica', 'bold');
    doc.text(`CATALOG ITEMS: ${metrics.totalItems}`, 16, 36.5);

    doc.setTextColor(16, 185, 129); // green
    doc.text(`RATES DECIDED: ${metrics.decidedCount} (${metrics.decidedPercentage}%)`, 76, 36.5);

    doc.setTextColor(225, 29, 72); // rose
    doc.text(`NOT DECIDED: ${metrics.notDecidedCount}`, 148, 36.5);

    doc.setTextColor(79, 70, 229); // indigo
    doc.text(`AVG UNIT RATE: Rs. ${metrics.avgRate.toFixed(2)}`, 210, 36.5);

    // 3. Table Data (No special unicode chars, clean Rs. columns and numbers)
    const tableBody = filteredRecords.map((item, idx) => [
      idx + 1,
      item.item_code || '—',
      item.item_name || '—',
      item.category || '—',
      item.unit || 'Pcs',
      item.isRateDecided ? 'Decided' : 'Not Decided',
      item.isRateDecided
        ? Number(item.rate).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : 'Not Decided',
      item.effectiveStock > 0 ? Number(item.effectiveStock).toLocaleString('en-IN') : '0',
      item.isRateDecided
        ? Number(item.totalValuation || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })
        : 'Not Decided',
      item.issuedQty > 0 ? Number(item.issuedQty).toLocaleString('en-IN') : '0',
      item.supplier !== '—' ? item.supplier : item.brand
    ]);

    autoTable(doc, {
      startY: 46,
      head: [
        ['#', 'Item Code', 'Material Name', 'Category', 'Unit', 'Status', 'Rate (Rs.)', 'Stock', 'Valuation (Rs.)', 'Issued', 'Supplier / Brand']
      ],
      body: tableBody,
      theme: 'grid',
      headStyles: {
        fillColor: [15, 23, 42],
        textColor: [255, 255, 255],
        fontSize: 8,
        fontStyle: 'bold',
        halign: 'center',
        cellPadding: 2.5
      },
      bodyStyles: {
        fontSize: 7.5,
        textColor: [15, 23, 42],
        halign: 'center',
        cellPadding: { top: 2, right: 2, bottom: 2, left: 2 },
        valign: 'middle'
      },
      alternateRowStyles: {
        fillColor: [248, 250, 252]
      },
      columnStyles: {
        0: { cellWidth: 9, halign: 'center' },
        1: { cellWidth: 24, fontStyle: 'bold', halign: 'left' },
        2: { cellWidth: 54, halign: 'left' },
        3: { cellWidth: 23, halign: 'left' },
        4: { cellWidth: 14, halign: 'center' },
        5: { cellWidth: 24, fontStyle: 'bold', halign: 'center' },
        6: { cellWidth: 26, fontStyle: 'bold', halign: 'right' },
        7: { cellWidth: 20, halign: 'right' },
        8: { cellWidth: 34, fontStyle: 'bold', halign: 'right' },
        9: { cellWidth: 16, halign: 'right' },
        10: { cellWidth: 29, halign: 'left' }
      },
      didParseCell: (data) => {
        const raw = String(data.cell.raw || '');

        // Column 5: Rate Status Badge
        if (data.column.index === 5) {
          if (raw.includes('Not Decided')) {
            data.cell.styles.textColor = [225, 29, 72];
            data.cell.styles.fillColor = [255, 241, 242];
            data.cell.styles.fontStyle = 'bold';
          } else if (raw.includes('Decided')) {
            data.cell.styles.textColor = [5, 150, 105];
            data.cell.styles.fillColor = [236, 253, 245];
            data.cell.styles.fontStyle = 'bold';
          }
        }

        // Column 6: Rate (Rs.)
        if (data.column.index === 6) {
          if (raw === 'Not Decided') {
            data.cell.styles.textColor = [225, 29, 72];
            data.cell.styles.fillColor = [255, 241, 242];
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.halign = 'center';
          } else {
            data.cell.styles.textColor = [5, 150, 105];
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.halign = 'right';
          }
        }

        // Column 8: Valuation (Rs.)
        if (data.column.index === 8) {
          if (raw === 'Not Decided') {
            data.cell.styles.textColor = [225, 29, 72];
            data.cell.styles.fillColor = [255, 241, 242];
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.halign = 'center';
          } else {
            data.cell.styles.textColor = [2, 132, 199];
            data.cell.styles.fontStyle = 'bold';
            data.cell.styles.halign = 'right';
          }
        }
      },
      margin: { left: 12, right: 12 }
    });

    // 4. Clean Footer Page Numbers across all pages
    const pageCount = doc.internal.getNumberOfPages();
    for (let i = 1; i <= pageCount; i++) {
      doc.setPage(i);
      doc.setFontSize(7.5);
      doc.setTextColor(148, 163, 184);
      doc.text(
        `Material Rate Master & Valuation Ledger  |  Page ${i} of ${pageCount}`,
        doc.internal.pageSize.width / 2,
        doc.internal.pageSize.height - 6,
        { align: 'center' }
      );
    }

    doc.save(`Material_Rate_List_Master_${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  // ── Dedicated Direct Print Report (Browser Print Engine) ────────────────────
  const handlePrintReport = () => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) {
      alert('Pop-up blocked. Please allow pop-ups to print the report.');
      return;
    }

    const dateStr = new Date().toLocaleDateString('en-GB', {
      day: '2-digit',
      month: 'short',
      year: 'numeric'
    });

    const totalValStr = Number(metrics.totalStockValuation || 0).toLocaleString('en-IN', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2
    });

    const html = `
      <!DOCTYPE html>
      <html>
      <head>
        <title>Material Rate Master & Valuation Ledger</title>
        <style>
          @page {
            size: A4 landscape;
            margin: 10mm;
          }
          body {
            font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif;
            color: #0f172a;
            margin: 0;
            padding: 10px;
            font-size: 11px;
          }
          .header-banner {
            background-color: #0f172a;
            color: #ffffff;
            padding: 14px 20px;
            border-radius: 8px;
            display: flex;
            justify-content: space-between;
            align-items: center;
            margin-bottom: 12px;
          }
          .header-title {
            font-size: 16px;
            font-weight: 800;
            letter-spacing: 0.5px;
          }
          .header-sub {
            font-size: 10px;
            color: #94a3b8;
            margin-top: 2px;
          }
          .kpi-row {
            display: flex;
            gap: 10px;
            margin-bottom: 12px;
          }
          .kpi-box {
            flex: 1;
            padding: 8px 12px;
            background: #f8fafc;
            border: 1px solid #e2e8f0;
            border-radius: 6px;
          }
          .kpi-label {
            font-size: 9px;
            font-weight: 700;
            color: #64748b;
            text-transform: uppercase;
          }
          .kpi-val {
            font-size: 15px;
            font-weight: 800;
            margin-top: 2px;
          }
          table {
            width: 100%;
            border-collapse: collapse;
            font-size: 10px;
          }
          th {
            background-color: #1e293b;
            color: #ffffff;
            font-weight: 700;
            padding: 6px 8px;
            border: 1px solid #cbd5e1;
            text-align: left;
          }
          th.center, td.center { text-align: center; }
          th.right, td.right { text-align: right; }
          td {
            padding: 5px 8px;
            border: 1px solid #e2e8f0;
          }
          tr:nth-child(even) {
            background-color: #f8fafc;
          }
          .badge-decided {
            background-color: #ecfdf5;
            color: #059669;
            font-weight: 700;
            padding: 2px 6px;
            border-radius: 4px;
            border: 1px solid #a7f3d0;
            display: inline-block;
          }
          .badge-not-decided {
            background-color: #fff1f2;
            color: #e11d48;
            font-weight: 700;
            padding: 2px 6px;
            border-radius: 4px;
            border: 1px solid #fecdd3;
            display: inline-block;
          }
          .rate-val {
            font-weight: 700;
            color: #059669;
          }
          .val-val {
            font-weight: 700;
            color: #0284c7;
          }
          @media print {
            body { padding: 0; }
            .header-banner { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            th { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            tr:nth-child(even) { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            .badge-decided, .badge-not-decided { -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          }
        </style>
      </head>
      <body>
        <div class="header-banner">
          <div>
            <div class="header-title">MATERIAL RATE MASTER & VALUATION LEDGER</div>
            <div class="header-sub">Generated on: ${dateStr} | Total Records: ${filteredRecords.length}</div>
          </div>
          <div style="text-align: right;">
            <div style="font-size: 13px; font-weight: 800;">Total Stock Valuation: Rs. ${totalValStr}</div>
          </div>
        </div>

        <div class="kpi-row">
          <div class="kpi-box">
            <div class="kpi-label">Catalog Items</div>
            <div class="kpi-val">${metrics.totalItems}</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">Rates Decided</div>
            <div class="kpi-val" style="color: #059669;">${metrics.decidedCount} (${metrics.decidedPercentage}%)</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">Not Decided</div>
            <div class="kpi-val" style="color: #e11d48;">${metrics.notDecidedCount}</div>
          </div>
          <div class="kpi-box">
            <div class="kpi-label">Avg Unit Rate</div>
            <div class="kpi-val" style="color: #4f46e5;">Rs. ${metrics.avgRate.toFixed(2)}</div>
          </div>
        </div>

        <table>
          <thead>
            <tr>
              <th class="center" style="width: 30px;">#</th>
              <th>Item Code</th>
              <th>Material Name</th>
              <th>Category</th>
              <th class="center">Unit</th>
              <th class="center">Status</th>
              <th class="right">Rate (Rs.)</th>
              <th class="right">Stock</th>
              <th class="right">Valuation (Rs.)</th>
              <th class="right">Issued</th>
              <th>Supplier / Brand</th>
            </tr>
          </thead>
          <tbody>
            ${filteredRecords.map((item, idx) => `
              <tr>
                <td class="center">${idx + 1}</td>
                <td style="font-family: monospace; font-weight: 700;">${item.item_code}</td>
                <td style="font-weight: 600;">${item.item_name}</td>
                <td>${item.category}</td>
                <td class="center">${item.unit}</td>
                <td class="center">
                  ${item.isRateDecided
                    ? '<span class="badge-decided">Decided</span>'
                    : '<span class="badge-not-decided">Not Decided</span>'
                  }
                </td>
                <td class="right">
                  ${item.isRateDecided
                    ? `<span class="rate-val">${Number(item.rate).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>`
                    : '<span class="badge-not-decided">Not Decided</span>'
                  }
                </td>
                <td class="right" style="font-weight: 600;">${Number(item.effectiveStock || 0).toLocaleString('en-IN')}</td>
                <td class="right">
                  ${item.isRateDecided
                    ? `<span class="val-val">${Number(item.totalValuation || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</span>`
                    : '<span style="color: #94a3b8; font-style: italic;">—</span>'
                  }
                </td>
                <td class="right">${Number(item.issuedQty || 0).toLocaleString('en-IN')}</td>
                <td>${item.supplier !== '—' ? item.supplier : item.brand}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <script>
          window.onload = function() {
            setTimeout(function() {
              window.print();
            }, 300);
          };
        </script>
      </body>
      </html>
    `;

    printWindow.document.open();
    printWindow.document.write(html);
    printWindow.document.close();
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '20px' }}>
      {/* ── Top Header Bar ─────────────────────────────────────────────────── */}
      <div style={{
        background: 'linear-gradient(135deg, #0f172a 0%, #1e293b 100%)',
        borderRadius: '16px',
        padding: '24px 28px',
        color: '#ffffff',
        boxShadow: '0 10px 25px -5px rgba(15, 23, 42, 0.25)',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '20px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{
            width: '52px',
            height: '52px',
            borderRadius: '14px',
            background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 6px 16px rgba(16, 185, 129, 0.35)'
          }}>
            <DollarSign size={28} color="#ffffff" strokeWidth={2.4} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginBottom: '4px' }}>
              <h1 style={{ margin: 0, fontSize: '22px', fontWeight: '800', letterSpacing: '-0.3px', color: '#ffffff' }}>
                Material Rate Master & Valuation List
              </h1>
              <span style={{
                fontSize: '11px',
                fontWeight: '700',
                textTransform: 'uppercase',
                background: 'rgba(16, 185, 129, 0.2)',
                color: '#34d399',
                padding: '2px 8px',
                borderRadius: '6px',
                border: '1px solid rgba(52, 211, 153, 0.3)'
              }}>
                Live Register
              </span>
            </div>
            <p style={{ margin: 0, fontSize: '13.5px', color: '#94a3b8' }}>
              Inspect and audit rates, unit valuations, and inventory pricing across all accessories and raw materials.
            </p>
          </div>
        </div>

        {/* Action Buttons: Download PDF, CSV, Excel & Refresh */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={fetchData}
            disabled={isRefreshing}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 14px',
              backgroundColor: 'rgba(255, 255, 255, 0.08)',
              color: '#f8fafc',
              border: '1px solid rgba(255, 255, 255, 0.15)',
              borderRadius: '10px',
              fontSize: '12.5px',
              fontWeight: '600',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
            title="Refresh All Material Rates"
          >
            <RefreshCw size={15} className={isRefreshing ? 'animate-spin' : ''} />
            <span>{isRefreshing ? 'Refreshing...' : 'Refresh'}</span>
          </button>

          <button
            type="button"
            onClick={handleExportCSV}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 16px',
              backgroundColor: '#0284c7',
              color: '#ffffff',
              border: 'none',
              borderRadius: '10px',
              fontSize: '12.5px',
              fontWeight: '700',
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(2, 132, 199, 0.35)',
              transition: 'all 0.15s ease'
            }}
          >
            <FileSpreadsheet size={16} />
            <span>Download CSV</span>
          </button>

          <button
            type="button"
            onClick={handleExportPDF}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 16px',
              backgroundColor: '#e11d48',
              color: '#ffffff',
              border: 'none',
              borderRadius: '10px',
              fontSize: '12.5px',
              fontWeight: '700',
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(225, 29, 72, 0.35)',
              transition: 'all 0.15s ease'
            }}
          >
            <FileText size={16} />
            <span>Download PDF</span>
          </button>

          <button
            type="button"
            onClick={handlePrintReport}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 16px',
              backgroundColor: '#475569',
              color: '#ffffff',
              border: 'none',
              borderRadius: '10px',
              fontSize: '12.5px',
              fontWeight: '700',
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(71, 85, 105, 0.35)',
              transition: 'all 0.15s ease'
            }}
            title="Open Clean Browser Print Preview"
          >
            <Printer size={16} />
            <span>Print Report</span>
          </button>

          <button
            type="button"
            onClick={handleExportExcel}
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              padding: '9px 16px',
              backgroundColor: '#059669',
              color: '#ffffff',
              border: 'none',
              borderRadius: '10px',
              fontSize: '12.5px',
              fontWeight: '700',
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(5, 150, 105, 0.35)',
              transition: 'all 0.15s ease'
            }}
          >
            <Download size={16} />
            <span>Export Excel</span>
          </button>
        </div>
      </div>

      {/* ── KPI Metric Cards ───────────────────────────────────────────────── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
        gap: '16px'
      }}>
        {/* Total Catalog Items */}
        <div style={{
          backgroundColor: 'var(--bg-secondary, #ffffff)',
          border: '1px solid var(--border-color, #e2e8f0)',
          borderRadius: '14px',
          padding: '18px 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '12px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
              Materials Tracked
            </span>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', backgroundColor: '#e0e7ff', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Boxes size={18} color="#4f46e5" />
            </div>
          </div>
          <div style={{ fontSize: '26px', fontWeight: '800', color: 'var(--text-main, #0f172a)' }}>
            {metrics.totalItems.toLocaleString()}
          </div>
          <span style={{ fontSize: '11.5px', color: '#64748b' }}>
            Active accessory catalog items
          </span>
        </div>

        {/* Rates Decided */}
        <div
          onClick={() => setRateStatusFilter(rateStatusFilter === 'decided' ? 'all' : 'decided')}
          style={{
            backgroundColor: rateStatusFilter === 'decided' ? '#f0fdf4' : 'var(--bg-secondary, #ffffff)',
            border: rateStatusFilter === 'decided' ? '2px solid #10b981' : '1px solid var(--border-color, #e2e8f0)',
            borderRadius: '14px',
            padding: '18px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            cursor: 'pointer',
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)',
            transition: 'all 0.15s ease'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '12px', fontWeight: '700', color: '#047857', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
              Rates Decided
            </span>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', backgroundColor: '#dcfce7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <CheckCircle2 size={18} color="#10b981" />
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
            <span style={{ fontSize: '26px', fontWeight: '800', color: '#059669' }}>
              {metrics.decidedCount.toLocaleString()}
            </span>
            <span style={{ fontSize: '13px', fontWeight: '700', color: '#10b981' }}>
              ({metrics.decidedPercentage}%)
            </span>
          </div>
          <span style={{ fontSize: '11.5px', color: '#047857' }}>
            Active standard price set
          </span>
        </div>

        {/* Rates Not Decided (Clickable quick filter) */}
        <div
          onClick={() => setRateStatusFilter(rateStatusFilter === 'not_decided' ? 'all' : 'not_decided')}
          style={{
            backgroundColor: rateStatusFilter === 'not_decided' ? '#fff1f2' : 'var(--bg-secondary, #ffffff)',
            border: rateStatusFilter === 'not_decided' ? '2px solid #e11d48' : '1px solid var(--border-color, #e2e8f0)',
            borderRadius: '14px',
            padding: '18px 20px',
            display: 'flex',
            flexDirection: 'column',
            gap: '6px',
            cursor: 'pointer',
            boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)',
            transition: 'all 0.15s ease'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '12px', fontWeight: '700', color: '#be123c', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
              Rates Not Decided
            </span>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', backgroundColor: '#ffe4e6', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <AlertTriangle size={18} color="#e11d48" />
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'baseline', gap: '8px' }}>
            <span style={{ fontSize: '26px', fontWeight: '800', color: '#e11d48' }}>
              {metrics.notDecidedCount.toLocaleString()}
            </span>
            <span style={{ fontSize: '11.5px', fontWeight: '600', color: '#f43f5e' }}>
              {rateStatusFilter === 'not_decided' ? 'Filtering...' : 'Click to filter'}
            </span>
          </div>
          <span style={{ fontSize: '11.5px', color: '#be123c' }}>
            Requires rate assignment
          </span>
        </div>

        {/* Total Stock Valuation */}
        <div style={{
          backgroundColor: 'var(--bg-secondary, #ffffff)',
          border: '1px solid var(--border-color, #e2e8f0)',
          borderRadius: '14px',
          padding: '18px 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '12px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
              Stock Inventory Valuation
            </span>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', backgroundColor: '#e0f2fe', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <DollarSign size={18} color="#0284c7" />
            </div>
          </div>
          <div style={{ fontSize: '24px', fontWeight: '800', color: '#0284c7' }}>
            {currencySymbol}{metrics.totalStockValuation.toLocaleString('en-IN', { maximumFractionDigits: 2 })}
          </div>
          <span style={{ fontSize: '11.5px', color: '#64748b' }}>
            Current in-stock inventory value
          </span>
        </div>

        {/* Avg Unit Rate */}
        <div style={{
          backgroundColor: 'var(--bg-secondary, #ffffff)',
          border: '1px solid var(--border-color, #e2e8f0)',
          borderRadius: '14px',
          padding: '18px 20px',
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
          boxShadow: '0 2px 8px rgba(0, 0, 0, 0.04)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontSize: '12px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
              Avg Decided Rate
            </span>
            <div style={{ width: '32px', height: '32px', borderRadius: '8px', backgroundColor: '#fef3c7', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              <Tag size={18} color="#d97706" />
            </div>
          </div>
          <div style={{ fontSize: '24px', fontWeight: '800', color: '#d97706' }}>
            {currencySymbol}{metrics.avgRate.toFixed(2)}
          </div>
          <span style={{ fontSize: '11.5px', color: '#64748b' }}>
            Across all defined items
          </span>
        </div>
      </div>

      {/* ── Filters & Search Control Toolbar ───────────────────────────────── */}
      <div style={{
        backgroundColor: 'var(--bg-secondary, #ffffff)',
        border: '1px solid var(--border-color, #e2e8f0)',
        borderRadius: '14px',
        padding: '16px 20px',
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '14px',
        boxShadow: '0 2px 6px rgba(0, 0, 0, 0.03)'
      }}>
        {/* Search Input */}
        <div style={{ position: 'relative', flex: '1 1 280px', minWidth: '240px' }}>
          <Search size={17} color="#94a3b8" style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)' }} />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(0);
            }}
            placeholder="Search by Material Name, Item Code, ST Code, Brand..."
            style={{
              width: '100%',
              height: '38px',
              padding: '0 12px 0 38px',
              borderRadius: '9px',
              border: '1px solid var(--border-color, #cbd5e1)',
              backgroundColor: 'var(--bg-primary, #ffffff)',
              color: 'var(--text-main, #0f172a)',
              fontSize: '13px',
              outline: 'none',
              boxSizing: 'border-box'
            }}
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              style={{
                position: 'absolute',
                right: '10px',
                top: '50%',
                transform: 'translateY(-50%)',
                background: 'none',
                border: 'none',
                color: '#94a3b8',
                cursor: 'pointer',
                padding: '2px'
              }}
            >
              <X size={15} />
            </button>
          )}
        </div>

        {/* Dropdown Filters */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {/* Rate Status Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '11.5px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>
              Rate Status:
            </span>
            <select
              value={rateStatusFilter}
              onChange={(e) => {
                setRateStatusFilter(e.target.value);
                setPage(0);
              }}
              style={{
                height: '38px',
                padding: '0 10px',
                borderRadius: '9px',
                border: '1px solid var(--border-color, #cbd5e1)',
                backgroundColor: 'var(--bg-primary, #ffffff)',
                color: 'var(--text-main, #0f172a)',
                fontSize: '12.5px',
                fontWeight: '600',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="all">All Rates ({consolidatedRateData.length})</option>
              <option value="decided">Rate Decided ({metrics.decidedCount})</option>
              <option value="not_decided">Not Decided ({metrics.notDecidedCount})</option>
            </select>
          </div>

          {/* Category Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '11.5px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>
              Category:
            </span>
            <select
              value={categoryFilter}
              onChange={(e) => {
                setCategoryFilter(e.target.value);
                setPage(0);
              }}
              style={{
                height: '38px',
                padding: '0 10px',
                borderRadius: '9px',
                border: '1px solid var(--border-color, #cbd5e1)',
                backgroundColor: 'var(--bg-primary, #ffffff)',
                color: 'var(--text-main, #0f172a)',
                fontSize: '12.5px',
                fontWeight: '600',
                outline: 'none',
                cursor: 'pointer',
                maxWidth: '180px'
              }}
            >
              <option value="all">All Categories</option>
              {categoryOptions.map(cat => (
                <option key={cat} value={cat}>{cat}</option>
              ))}
            </select>
          </div>

          {/* Stock Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '11.5px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>
              Stock:
            </span>
            <select
              value={stockFilter}
              onChange={(e) => {
                setStockFilter(e.target.value);
                setPage(0);
              }}
              style={{
                height: '38px',
                padding: '0 10px',
                borderRadius: '9px',
                border: '1px solid var(--border-color, #cbd5e1)',
                backgroundColor: 'var(--bg-primary, #ffffff)',
                color: 'var(--text-main, #0f172a)',
                fontSize: '12.5px',
                fontWeight: '600',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="all">All Stock Levels</option>
              <option value="in_stock">In Stock (&gt; 0)</option>
              <option value="zero_stock">Zero Stock</option>
            </select>
          </div>

          {/* Sort By */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span style={{ fontSize: '11.5px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>
              Sort:
            </span>
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              style={{
                height: '38px',
                padding: '0 10px',
                borderRadius: '9px',
                border: '1px solid var(--border-color, #cbd5e1)',
                backgroundColor: 'var(--bg-primary, #ffffff)',
                color: 'var(--text-main, #0f172a)',
                fontSize: '12.5px',
                fontWeight: '600',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="rate_desc">Rate: High to Low</option>
              <option value="rate_asc">Rate: Low to High</option>
              <option value="valuation_desc">Valuation: High to Low</option>
              <option value="stock_desc">Stock: High to Low</option>
              <option value="name_asc">Name: A to Z</option>
              <option value="code_asc">Item Code: A to Z</option>
            </select>
          </div>
        </div>
      </div>

      {/* ── Table Container ────────────────────────────────────────────────── */}
      <div style={{
        backgroundColor: 'var(--bg-secondary, #ffffff)',
        border: '1px solid var(--border-color, #e2e8f0)',
        borderRadius: '14px',
        overflow: 'hidden',
        boxShadow: '0 4px 14px rgba(0, 0, 0, 0.04)'
      }}>
        {/* Table Subheader Strip */}
        <div style={{
          padding: '12px 20px',
          backgroundColor: 'var(--bg-primary, #f8fafc)',
          borderBottom: '1px solid var(--border-color, #e2e8f0)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-main, #1e293b)' }}>
              Showing {filteredRecords.length.toLocaleString()} matching materials
            </span>
            {rateStatusFilter !== 'all' && (
              <span style={{
                fontSize: '11px',
                fontWeight: '700',
                padding: '2px 8px',
                borderRadius: '6px',
                backgroundColor: rateStatusFilter === 'decided' ? '#ecfdf5' : '#fff1f2',
                color: rateStatusFilter === 'decided' ? '#059669' : '#e11d48',
                border: `1px solid ${rateStatusFilter === 'decided' ? '#a7f3d0' : '#fecdd3'}`
              }}>
                Filter: {rateStatusFilter === 'decided' ? 'Decided Rates' : 'Not Decided Only'}
              </span>
            )}
          </div>

          {/* Rows Per Page selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <span style={{ fontSize: '12px', color: '#64748b' }}>Rows per page:</span>
            <select
              value={rowsPerPage}
              onChange={(e) => {
                setRowsPerPage(Number(e.target.value));
                setPage(0);
              }}
              style={{
                height: '30px',
                padding: '0 6px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '12px',
                fontWeight: '600',
                cursor: 'pointer'
              }}
            >
              <option value={25}>25</option>
              <option value={50}>50</option>
              <option value={100}>100</option>
              <option value={-1}>All ({filteredRecords.length})</option>
            </select>
          </div>
        </div>

        {/* Scrollable Table */}
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', minWidth: '1000px' }}>
            <thead>
              <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '2px solid #e2e8f0', color: '#334155' }}>
                <th style={{ padding: '12px 14px', fontSize: '11.5px', fontWeight: '800', width: '40px', textAlign: 'center' }}>#</th>
                <th style={{ padding: '12px 14px', fontSize: '11.5px', fontWeight: '800' }}>ITEM CODE / ST</th>
                <th style={{ padding: '12px 14px', fontSize: '11.5px', fontWeight: '800' }}>MATERIAL NAME & CATEGORY</th>
                <th style={{ padding: '12px 14px', fontSize: '11.5px', fontWeight: '800', textAlign: 'center' }}>UNIT</th>
                <th style={{ padding: '12px 14px', fontSize: '11.5px', fontWeight: '800', textAlign: 'center' }}>RATE STATUS</th>
                <th style={{ padding: '12px 14px', fontSize: '11.5px', fontWeight: '800', textAlign: 'right' }}>RATE ({currencySymbol})</th>
                <th style={{ padding: '12px 14px', fontSize: '11.5px', fontWeight: '800', textAlign: 'right' }}>STOCK QTY</th>
                <th style={{ padding: '12px 14px', fontSize: '11.5px', fontWeight: '800', textAlign: 'right' }}>TOTAL VALUATION</th>
                <th style={{ padding: '12px 14px', fontSize: '11.5px', fontWeight: '800', textAlign: 'right' }}>ISSUED QTY</th>
                <th style={{ padding: '12px 14px', fontSize: '11.5px', fontWeight: '800' }}>SUPPLIER / BRAND</th>
                <th style={{ padding: '12px 14px', fontSize: '11.5px', fontWeight: '800', textAlign: 'center', width: '100px' }}>ACTIONS</th>
              </tr>
            </thead>
            <tbody>
              {isLoading ? (
                <tr>
                  <td colSpan="11" style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px' }}>
                      <RefreshCw size={26} className="animate-spin" color="#2563eb" />
                      <span style={{ fontSize: '14px', fontWeight: '600' }}>Loading material rate catalog...</span>
                    </div>
                  </td>
                </tr>
              ) : paginatedRecords.length === 0 ? (
                <tr>
                  <td colSpan="11" style={{ padding: '50px 20px', textAlign: 'center' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                      <AlertCircle size={36} color="#94a3b8" />
                      <span style={{ fontSize: '15px', fontWeight: '700', color: 'var(--text-main, #1e293b)' }}>
                        No matching materials found
                      </span>
                      <span style={{ fontSize: '13px', color: '#64748b' }}>
                        Try clearing search or adjusting your status and category filters.
                      </span>
                    </div>
                  </td>
                </tr>
              ) : (
                paginatedRecords.map((item, idx) => {
                  const absoluteIdx = page * (rowsPerPage === -1 ? filteredRecords.length : rowsPerPage) + idx + 1;
                  return (
                    <tr
                      key={item.id}
                      style={{
                        borderBottom: '1px solid var(--border-color, #e2e8f0)',
                        backgroundColor: idx % 2 === 0 ? 'transparent' : 'rgba(248, 250, 252, 0.6)',
                        transition: 'background-color 0.12s ease'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(241, 245, 249, 0.7)'}
                      onMouseLeave={(e) => e.currentTarget.style.backgroundColor = idx % 2 === 0 ? 'transparent' : 'rgba(248, 250, 252, 0.6)'}
                    >
                      {/* # */}
                      <td style={{ padding: '12px 14px', fontSize: '12px', color: '#64748b', textAlign: 'center', fontWeight: '600' }}>
                        {absoluteIdx}
                      </td>

                      {/* ITEM CODE */}
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{
                            fontFamily: 'monospace',
                            fontSize: '12.5px',
                            fontWeight: '700',
                            color: '#1e293b',
                            backgroundColor: '#f1f5f9',
                            padding: '2px 7px',
                            borderRadius: '5px',
                            border: '1px solid #e2e8f0'
                          }}>
                            {item.item_code}
                          </span>
                          {item.item_code !== '—' && (
                            <button
                              type="button"
                              onClick={() => handleCopyCode(item.item_code)}
                              style={{
                                background: 'none',
                                border: 'none',
                                color: copiedCode === item.item_code ? '#10b981' : '#94a3b8',
                                cursor: 'pointer',
                                padding: '2px',
                                display: 'flex',
                                alignItems: 'center'
                              }}
                              title="Copy item code"
                            >
                              {copiedCode === item.item_code ? <Check size={13} /> : <Copy size={13} />}
                            </button>
                          )}
                        </div>
                        {item.st_code && item.st_code !== '—' && (
                          <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                            ST: {item.st_code}
                          </div>
                        )}
                      </td>

                      {/* MATERIAL NAME & CATEGORY */}
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ fontSize: '13.5px', fontWeight: '700', color: 'var(--text-main, #0f172a)' }}>
                          {item.item_name}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '3px' }}>
                          <span style={{
                            fontSize: '11px',
                            fontWeight: '600',
                            color: '#475569',
                            backgroundColor: '#f1f5f9',
                            padding: '1px 6px',
                            borderRadius: '4px'
                          }}>
                            {item.category}
                          </span>
                          {item.lastUpdatedDate && (
                            <span style={{ fontSize: '11px', color: '#94a3b8' }}>
                              Updated {formatDateTime(item.lastUpdatedDate)}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* UNIT */}
                      <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                        <span style={{
                          fontSize: '12px',
                          fontWeight: '600',
                          color: '#475569',
                          backgroundColor: '#f8fafc',
                          padding: '3px 8px',
                          borderRadius: '6px',
                          border: '1px solid #e2e8f0'
                        }}>
                          {item.unit}
                        </span>
                      </td>

                      {/* RATE STATUS */}
                      <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                        {item.isRateDecided ? (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            fontSize: '11.5px',
                            fontWeight: '700',
                            backgroundColor: '#ecfdf5',
                            color: '#059669',
                            padding: '3px 10px',
                            borderRadius: '20px',
                            border: '1px solid #a7f3d0'
                          }}>
                            <CheckCircle2 size={13} color="#059669" />
                            <span>Decided</span>
                          </span>
                        ) : (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            fontSize: '11.5px',
                            fontWeight: '800',
                            backgroundColor: '#fff1f2',
                            color: '#e11d48',
                            padding: '3px 10px',
                            borderRadius: '20px',
                            border: '1px solid #fecdd3'
                          }}>
                            <AlertTriangle size={13} color="#e11d48" />
                            <span>Not Decided</span>
                          </span>
                        )}
                      </td>

                      {/* RATE (₹) */}
                      <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                        {item.isRateDecided ? (
                          <div>
                            <span style={{ fontSize: '14px', fontWeight: '800', color: '#059669' }}>
                              {currencySymbol}{item.rate.toFixed(2)}
                            </span>
                            <span style={{ fontSize: '11px', color: '#64748b', marginLeft: '4px' }}>
                              / {item.unit}
                            </span>
                          </div>
                        ) : (
                          <span style={{
                            fontSize: '12px',
                            fontWeight: '700',
                            color: '#e11d48',
                            backgroundColor: '#fee2e2',
                            padding: '3px 8px',
                            borderRadius: '6px'
                          }}>
                            Not Decided
                          </span>
                        )}
                      </td>

                      {/* STOCK QTY */}
                      <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                        <span style={{
                          fontSize: '13px',
                          fontWeight: '700',
                          color: item.effectiveStock > 0 ? '#0f172a' : '#94a3b8'
                        }}>
                          {item.effectiveStock.toLocaleString()}
                        </span>
                        <span style={{ fontSize: '11px', color: '#64748b', marginLeft: '3px' }}>
                          {item.unit}
                        </span>
                      </td>

                      {/* TOTAL VALUATION */}
                      <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                        {item.isRateDecided ? (
                          <span style={{ fontSize: '13.5px', fontWeight: '800', color: '#0284c7' }}>
                            {currencySymbol}{(item.totalValuation || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}
                          </span>
                        ) : (
                          <span style={{ fontSize: '11.5px', color: '#94a3b8', fontStyle: 'italic' }}>
                            — (Not Decided)
                          </span>
                        )}
                      </td>

                      {/* ISSUED QTY */}
                      <td style={{ padding: '12px 14px', textAlign: 'right' }}>
                        <span style={{ fontSize: '12.5px', fontWeight: '600', color: '#475569' }}>
                          {item.issuedQty.toLocaleString()}
                        </span>
                      </td>

                      {/* SUPPLIER / BRAND */}
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ fontSize: '12.5px', fontWeight: '600', color: '#334155' }}>
                          {item.supplier !== '—' ? item.supplier : item.brand}
                        </div>
                      </td>

                      {/* ACTIONS */}
                      <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}>
                          {/* Quick Decide / Edit Rate Button */}
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedItemForEdit(item);
                              setEditRateValue(item.isRateDecided ? String(item.rate) : '');
                              setEditRateFeedback(null);
                            }}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '5px 9px',
                              borderRadius: '7px',
                              border: item.isRateDecided ? '1px solid #cbd5e1' : '1px solid #f43f5e',
                              backgroundColor: item.isRateDecided ? '#ffffff' : '#fff1f2',
                              color: item.isRateDecided ? '#334155' : '#e11d48',
                              fontSize: '11.5px',
                              fontWeight: '700',
                              cursor: 'pointer',
                              transition: 'all 0.12s ease'
                            }}
                            title={item.isRateDecided ? 'Edit rate' : 'Decide rate now'}
                          >
                            <Edit3 size={13} />
                            <span>{item.isRateDecided ? 'Edit' : 'Decide'}</span>
                          </button>

                          {/* View Inward / Usage History */}
                          <button
                            type="button"
                            onClick={() => setSelectedItemForHistory(item)}
                            style={{
                              padding: '5px',
                              borderRadius: '7px',
                              border: '1px solid #cbd5e1',
                              backgroundColor: '#ffffff',
                              color: '#64748b',
                              cursor: 'pointer'
                            }}
                            title="View inward & movement history"
                          >
                            <Eye size={13} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>

        {/* ── Table Footer Pagination ────────────────────────────────────────── */}
        <div style={{
          padding: '14px 20px',
          backgroundColor: 'var(--bg-primary, #f8fafc)',
          borderTop: '1px solid var(--border-color, #e2e8f0)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '10px'
        }}>
          <span style={{ fontSize: '12.5px', color: '#64748b' }}>
            Showing {filteredRecords.length > 0 ? (page * (rowsPerPage === -1 ? filteredRecords.length : rowsPerPage) + 1) : 0} to {rowsPerPage === -1 ? filteredRecords.length : Math.min((page + 1) * rowsPerPage, filteredRecords.length)} of {filteredRecords.length} items
          </span>

          {rowsPerPage !== -1 && totalPages > 1 && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <button
                type="button"
                onClick={() => setPage(prev => Math.max(0, prev - 1))}
                disabled={page === 0}
                style={{
                  padding: '6px 12px',
                  borderRadius: '7px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: page === 0 ? '#f1f5f9' : '#ffffff',
                  color: page === 0 ? '#94a3b8' : '#334155',
                  fontSize: '12px',
                  fontWeight: '600',
                  cursor: page === 0 ? 'not-allowed' : 'pointer'
                }}
              >
                Previous
              </button>
              <span style={{ fontSize: '12px', fontWeight: '700', color: '#334155', padding: '0 8px' }}>
                Page {page + 1} of {totalPages}
              </span>
              <button
                type="button"
                onClick={() => setPage(prev => Math.min(totalPages - 1, prev + 1))}
                disabled={page >= totalPages - 1}
                style={{
                  padding: '6px 12px',
                  borderRadius: '7px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: page >= totalPages - 1 ? '#f1f5f9' : '#ffffff',
                  color: page >= totalPages - 1 ? '#94a3b8' : '#334155',
                  fontSize: '12px',
                  fontWeight: '600',
                  cursor: page >= totalPages - 1 ? 'not-allowed' : 'pointer'
                }}
              >
                Next
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── Modal: Decide / Edit Material Rate ──────────────────────────────── */}
      {selectedItemForEdit && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.6)',
          backdropFilter: 'blur(3px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '20px'
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '480px',
            boxShadow: '0 20px 40px rgba(0, 0, 0, 0.25)',
            border: '1px solid #e2e8f0',
            overflow: 'hidden'
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '18px 22px',
              backgroundColor: '#0f172a',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '32px',
                  height: '32px',
                  borderRadius: '8px',
                  backgroundColor: selectedItemForEdit.isRateDecided ? '#10b981' : '#e11d48',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <DollarSign size={18} color="#ffffff" />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: '800' }}>
                    {selectedItemForEdit.isRateDecided ? 'Update Material Rate' : 'Decide Material Rate'}
                  </h3>
                  <span style={{ fontSize: '11px', color: '#94a3b8' }}>
                    {selectedItemForEdit.item_code}
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItemForEdit(null)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  padding: '4px'
                }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Modal Body */}
            <div style={{ padding: '22px' }}>
              <div style={{ marginBottom: '16px' }}>
                <label style={{ fontSize: '12px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>
                  Material Name
                </label>
                <div style={{ fontSize: '14.5px', fontWeight: '700', color: '#0f172a', marginTop: '4px' }}>
                  {selectedItemForEdit.item_name}
                </div>
                <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                  Category: {selectedItemForEdit.category} | Unit: {selectedItemForEdit.unit}
                </div>
              </div>

              {/* Rate Input Field */}
              <div style={{ marginBottom: '16px' }}>
                <label style={{ fontSize: '12.5px', fontWeight: '700', color: '#1e293b', display: 'block', marginBottom: '6px' }}>
                  Enter Standard Rate ({currencySymbol} per {selectedItemForEdit.unit}) *
                </label>
                <div style={{ position: 'relative' }}>
                  <span style={{
                    position: 'absolute',
                    left: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    fontSize: '16px',
                    fontWeight: '700',
                    color: '#64748b'
                  }}>
                    {currencySymbol}
                  </span>
                  <input
                    type="number"
                    step="0.01"
                    min="0"
                    autoFocus
                    value={editRateValue}
                    onChange={(e) => setEditRateValue(e.target.value)}
                    placeholder="0.00"
                    style={{
                      width: '100%',
                      height: '42px',
                      padding: '0 12px 0 32px',
                      borderRadius: '9px',
                      border: '2px solid #2563eb',
                      fontSize: '15px',
                      fontWeight: '700',
                      color: '#0f172a',
                      outline: 'none',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>
                <span style={{ fontSize: '11.5px', color: '#64748b', marginTop: '4px', display: 'block' }}>
                  This will set the decided rate and revalue stock inventory valuation for this material.
                </span>
              </div>

              {/* Feedback Alert */}
              {editRateFeedback && (
                <div style={{
                  padding: '10px 14px',
                  borderRadius: '8px',
                  marginBottom: '16px',
                  backgroundColor: editRateFeedback.type === 'success' ? '#ecfdf5' : '#fef2f2',
                  color: editRateFeedback.type === 'success' ? '#047857' : '#b91c1c',
                  border: `1px solid ${editRateFeedback.type === 'success' ? '#a7f3d0' : '#fecaca'}`,
                  fontSize: '12.5px',
                  fontWeight: '600',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}>
                  {editRateFeedback.type === 'success' ? <CheckCircle2 size={16} /> : <AlertTriangle size={16} />}
                  <span>{editRateFeedback.message}</span>
                </div>
              )}

              {/* Action Buttons */}
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '10px', marginTop: '20px' }}>
                <button
                  type="button"
                  onClick={() => setSelectedItemForEdit(null)}
                  disabled={isSavingRate}
                  style={{
                    padding: '9px 16px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#f8fafc',
                    color: '#475569',
                    fontSize: '13px',
                    fontWeight: '600',
                    cursor: 'pointer'
                  }}
                >
                  Cancel
                </button>

                <button
                  type="button"
                  onClick={handleSaveRate}
                  disabled={isSavingRate || !editRateValue}
                  style={{
                    padding: '9px 20px',
                    borderRadius: '8px',
                    border: 'none',
                    backgroundColor: '#10b981',
                    color: '#ffffff',
                    fontSize: '13px',
                    fontWeight: '700',
                    cursor: (isSavingRate || !editRateValue) ? 'not-allowed' : 'pointer',
                    boxShadow: '0 4px 12px rgba(16, 185, 129, 0.35)',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  {isSavingRate ? <RefreshCw size={14} className="animate-spin" /> : <Check size={14} />}
                  <span>{isSavingRate ? 'Saving...' : 'Save & Decide Rate'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* ── Modal: Item Inward & Movement History ──────────────────────────── */}
      {selectedItemForHistory && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.6)',
          backdropFilter: 'blur(3px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '20px'
        }}>
          <div style={{
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '680px',
            maxHeight: '85vh',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: '0 20px 40px rgba(0, 0, 0, 0.25)',
            border: '1px solid #e2e8f0',
            overflow: 'hidden'
          }}>
            {/* Header */}
            <div style={{
              padding: '18px 22px',
              backgroundColor: '#0f172a',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between'
            }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800' }}>
                  {selectedItemForHistory.item_name}
                </h3>
                <span style={{ fontSize: '11.5px', color: '#94a3b8' }}>
                  Code: {selectedItemForHistory.item_code} | Category: {selectedItemForHistory.category}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setSelectedItemForHistory(null)}
                style={{
                  background: 'none',
                  border: 'none',
                  color: '#94a3b8',
                  cursor: 'pointer',
                  padding: '4px'
                }}
              >
                <X size={18} />
              </button>
            </div>

            {/* Content Scrollable */}
            <div style={{ padding: '20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              {/* Quick Summary Pill */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                gap: '10px',
                padding: '12px',
                backgroundColor: '#f8fafc',
                borderRadius: '10px',
                border: '1px solid #e2e8f0'
              }}>
                <div>
                  <span style={{ fontSize: '11px', color: '#64748b', display: 'block' }}>Decided Rate</span>
                  <span style={{ fontSize: '15px', fontWeight: '800', color: selectedItemForHistory.isRateDecided ? '#059669' : '#e11d48' }}>
                    {selectedItemForHistory.isRateDecided ? `${currencySymbol}${selectedItemForHistory.rate.toFixed(2)}` : 'Not Decided'}
                  </span>
                </div>
                <div>
                  <span style={{ fontSize: '11px', color: '#64748b', display: 'block' }}>Stock Qty</span>
                  <span style={{ fontSize: '15px', fontWeight: '800', color: '#0f172a' }}>
                    {selectedItemForHistory.effectiveStock.toLocaleString()} {selectedItemForHistory.unit}
                  </span>
                </div>
                <div>
                  <span style={{ fontSize: '11px', color: '#64748b', display: 'block' }}>Total Inward</span>
                  <span style={{ fontSize: '15px', fontWeight: '800', color: '#0284c7' }}>
                    {selectedItemForHistory.inwardQty.toLocaleString()} {selectedItemForHistory.unit}
                  </span>
                </div>
                <div>
                  <span style={{ fontSize: '11px', color: '#64748b', display: 'block' }}>Total Issued</span>
                  <span style={{ fontSize: '15px', fontWeight: '800', color: '#ea580c' }}>
                    {selectedItemForHistory.issuedQty.toLocaleString()} {selectedItemForHistory.unit}
                  </span>
                </div>
              </div>

              {/* Inward History Table */}
              <div>
                <h4 style={{ margin: '0 0 8px 0', fontSize: '13px', fontWeight: '700', color: '#334155' }}>
                  Inward Procurements & PO Details ({selectedItemForHistory.inwardHistory.length})
                </h4>
                {selectedItemForHistory.inwardHistory.length === 0 ? (
                  <div style={{ padding: '16px', backgroundColor: '#f8fafc', borderRadius: '8px', fontSize: '12px', color: '#64748b', textAlign: 'center' }}>
                    No recorded inward transactions yet.
                  </div>
                ) : (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                    <thead>
                      <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                        <th style={{ padding: '6px 8px', textAlign: 'left' }}>Date</th>
                        <th style={{ padding: '6px 8px', textAlign: 'left' }}>Invoice / PO</th>
                        <th style={{ padding: '6px 8px', textAlign: 'left' }}>Supplier</th>
                        <th style={{ padding: '6px 8px', textAlign: 'right' }}>Qty</th>
                        <th style={{ padding: '6px 8px', textAlign: 'right' }}>Inward Rate</th>
                      </tr>
                    </thead>
                    <tbody>
                      {selectedItemForHistory.inwardHistory.map((h, i) => (
                        <tr key={i} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '6px 8px', color: '#64748b' }}>{formatDateTime(h.date)}</td>
                          <td style={{ padding: '6px 8px', fontWeight: '600' }}>
                            {h.invoiceNo !== '—' ? `Inv: ${h.invoiceNo}` : (h.poNumber !== '—' ? `PO: ${h.poNumber}` : '—')}
                          </td>
                          <td style={{ padding: '6px 8px' }}>{h.supplier}</td>
                          <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: '700', color: '#0284c7' }}>
                            +{h.qty.toLocaleString()}
                          </td>
                          <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: '700', color: h.rate ? '#059669' : '#e11d48' }}>
                            {h.rate ? `${currencySymbol}${h.rate.toFixed(2)}` : 'Not Decided'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </div>
            </div>

            {/* Footer */}
            <div style={{ padding: '12px 20px', backgroundColor: '#f8fafc', borderTop: '1px solid #e2e8f0', textAlign: 'right' }}>
              <button
                type="button"
                onClick={() => setSelectedItemForHistory(null)}
                style={{
                  padding: '7px 16px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  backgroundColor: '#ffffff',
                  color: '#334155',
                  fontSize: '12.5px',
                  fontWeight: '600',
                  cursor: 'pointer'
                }}
              >
                Close
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

