import { getBackendUrl } from '../utils/api';
import React, { useState, useEffect, useMemo, useRef } from 'react';
import {
  Download, Search, FileText, Truck, Calendar, User,
  ChevronRight, RefreshCw, AlertCircle, Scissors, Layers, Tag
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { generatePurchaseOrderPDF, downloadPdfBlob, toDataURL_QR, buildPoQrUrls } from './GeneratePOView';
import { generateRgpPDF, generateQRCode } from './rgp';
import { generateIssuePdf as generateZipIssuePdf } from './pogenerate';
import { generateIssuePdf as generateDoriIssuePdf } from './dooripogenerate';
import StandardPoRedownload from './StandardPoRedownload';
import RgpRedownload from './RgpRedownload';
import CombinedTransactionsHubView from './CombinedTransactionsHubView';

const formatDateSafe = (dateVal) => {
  try {
    if (!dateVal) return new Date().toISOString().split('T')[0];
    const d = new Date(dateVal);
    if (isNaN(d.getTime())) {
      return new Date().toISOString().split('T')[0];
    }
    return d.toISOString().split('T')[0];
  } catch (_) {
    return new Date().toISOString().split('T')[0];
  }
};

const normalizeArchiveDateKey = (raw) => {
  if (!raw) return '';
  const s = String(raw).trim();
  if (!s) return '';
  const isoMatch = s.match(/^(\d{4})-(\d{2})-(\d{2})/);
  if (isoMatch) return `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
  const dmyMatch = s.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (dmyMatch) {
    return `${dmyMatch[3]}-${dmyMatch[2].padStart(2, '0')}-${dmyMatch[1].padStart(2, '0')}`;
  }
  const parsed = new Date(s);
  if (!isNaN(parsed.getTime())) {
    const y = parsed.getFullYear();
    const m = String(parsed.getMonth() + 1).padStart(2, '0');
    const d = String(parsed.getDate()).padStart(2, '0');
    return `${y}-${m}-${d}`;
  }
  return '';
};

const getArchivePoDate = (po) =>
  po?.Issue_Date || po?.Date_of_Issue || po?.Saved_At || po?.Timestamp || '';

const formatArchiveMonthLabel = (ym) => {
  if (!ym || ym.length < 7) return ym || '';
  const [y, m] = ym.split('-');
  const names = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const idx = parseInt(m, 10) - 1;
  return `${names[idx] || m} ${y}`;
};

export default function ReDownloadView({ currencySymbol = 'R', currentUser = null, initialTab = null, onNavigate = null }) {
  const getInitialSubTab = () => {
    try {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab') || params.get('subtab') || params.get('type');
      if (tabParam && ['combined', 'po', 'rgp', 'zip', 'dori'].includes(tabParam.toLowerCase())) {
        return tabParam.toLowerCase();
      }
    } catch (_) { }
    if (initialTab && ['combined', 'po', 'rgp', 'zip', 'dori'].includes(initialTab.toLowerCase())) {
      return initialTab.toLowerCase();
    }
    return 'po';
  };

  const [activeSubTab, setActiveSubTab] = useState(getInitialSubTab);

  // Sync subtab if URL parameters change
  useEffect(() => {
    try {
      const params = new URLSearchParams(window.location.search);
      const tabParam = params.get('tab') || params.get('subtab') || params.get('type');
      if (tabParam && ['combined', 'po', 'rgp', 'zip', 'dori'].includes(tabParam.toLowerCase())) {
        setActiveSubTab(tabParam.toLowerCase());
      }
    } catch (_) { }
  }, []);
  const [poList, setPoList] = useState([]);
  const [zipPoList, setZipPoList] = useState([]);
  const [syncingOldZip, setSyncingOldZip] = useState(false);
  const [oldZipSyncMsg, setOldZipSyncMsg] = useState('');
  const [doriPoList, setDoriPoList] = useState([]);
  const [doriSourceFilter, setDoriSourceFilter] = useState('all'); // 'all' | 'current' | 'old'
  const [syncingOldDori, setSyncingOldDori] = useState(false);
  const [oldDoriSyncMsg, setOldDoriSyncMsg] = useState('');
  const [rgpList, setRgpList] = useState([]);
  const [zipQualityData, setZipQualityData] = useState([]);

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedDocId, setSelectedDocId] = useState(null);
  const [downloadingId, setDownloadingId] = useState(null);

  // Fetch zip quality helper database references on mount
  useEffect(() => {
    const loadZipData = async () => {
      try {
        const url = 'https://docs.google.com/spreadsheets/d/16mifNw0WMIlnZ1XRHsuH_8kVUm_6Y1O3uVsoM-Hjppo/export?format=csv';
        const res = await fetch(url);
        if (res.ok) {
          const text = await res.text();
          const rows = text.split('\n').map(r => r.split(','));
          const parsed = [];
          for (let i = 1; i < rows.length; i++) {
            const r = rows[i];
            if (r.length >= 3) {
              const priceNum = parseFloat(String(r[2] || '').replace(/[₹,"]/g, '').trim()) || 0;
              parsed.push({
                type: (r[0] || '').replace(/"/g, '').trim(),
                color: (r[1] || '').replace(/"/g, '').trim(),
                price: priceNum
              });
            }
          }
          setZipQualityData(parsed);
        }
      } catch (err) {
        console.warn("Failed to fetch zip quality data from Google Sheet:", err);
      }
    };
    loadZipData();
  }, []);

  // Fetch cutting headers and doori orders for Zip & Dori tabs
  const fetchDocuments = async () => {
    setLoading(true);
    setError('');
    try {
      // 1. Fetch Old Zip POs from old_zip DB table
      try {
        const oldZipRes = await fetch(`${getBackendUrl()}/api/old-zip`);

        const combinedZip = [];
        if (oldZipRes.ok) {
          const oldZipData = await oldZipRes.json();
          const oldRows = Array.isArray(oldZipData?.records) ? oldZipData.records : [];
          oldRows.forEach((z, idx) => {
            combinedZip.push({
              ...z,
              source: 'old_zip',
              _uid: `old_zip_${z.record_key || z.Lot_Number || ''}_${z.id || idx}`
            });
          });
        }

        combinedZip.sort((a, b) => {
          const da = String(a.Issue_Date || a.Date_of_Issue || a.Saved_At || a.Timestamp || '');
          const db = String(b.Issue_Date || b.Date_of_Issue || b.Saved_At || b.Timestamp || '');
          if (db !== da) return db.localeCompare(da);
          return String(b.Lot_Number || '').localeCompare(String(a.Lot_Number || ''));
        });
        setZipPoList(combinedZip);
      } catch (e) {
        console.warn("Could not load old zip:", e);
      }

      // 2. Fetch Dori PO orders (current DB + old_doori DB table)
      try {
        const [doriRes, oldDoriRes] = await Promise.all([
          fetch(`${getBackendUrl()}/api/doori-orders`),
          fetch(`${getBackendUrl()}/api/old-doori`)
        ]);

        const combinedDori = [];
        if (doriRes.ok) {
          const doriData = await doriRes.json();
          if (Array.isArray(doriData)) {
            doriData.forEach((d, idx) => {
              combinedDori.push({
                ...d,
                source: 'doori',
                _uid: `doori_${d.Lot_Number || ''}_${d.id || idx}`
              });
            });
          }
        }
        if (oldDoriRes.ok) {
          const oldDoriData = await oldDoriRes.json();
          const oldRows = Array.isArray(oldDoriData?.records) ? oldDoriData.records : [];
          oldRows.forEach((d, idx) => {
            combinedDori.push({
              ...d,
              source: 'old_doori',
              _uid: `old_doori_${d.record_key || d.Lot_Number || ''}_${d.id || idx}`
            });
          });
        }

        combinedDori.sort((a, b) => {
          const da = String(a.Issue_Date || a.Timestamp || '');
          const db = String(b.Issue_Date || b.Timestamp || '');
          if (db !== da) return db.localeCompare(da);
          return String(b.Lot_Number || '').localeCompare(String(a.Lot_Number || ''));
        });
        setDoriPoList(combinedDori);
      } catch (e) {
        console.warn("Could not load doori orders:", e);
      }
    } catch (err) {
      console.error("Failed to load documents archive:", err);
      setError("Could not retrieve documents archive.");
    } finally {
      setLoading(false);
    }
  };

  // Trigger backend sync from zip_google_sheet -> old_zip table, then reload from DB
  const handleSyncOldZip = async () => {
    setSyncingOldZip(true);
    setOldZipSyncMsg('');
    try {
      const res = await fetch(`${getBackendUrl()}/api/old-zip/sync`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Sync failed');
      }
      setOldZipSyncMsg(`Synced: +${data.insertedCount || 0} new, ${data.updatedCount || 0} updated`);
      await fetchDocuments();
      setTimeout(() => setOldZipSyncMsg(''), 5000);
    } catch (err) {
      alert('Failed to sync Old Zip from Google Sheet: ' + (err.message || err));
    } finally {
      setSyncingOldZip(false);
    }
  };

  // Trigger backend sync from dori_google_sheet -> old_doori table (checks updated_at/hash), then reload from DB
  const handleSyncOldDori = async () => {
    setSyncingOldDori(true);
    setOldDoriSyncMsg('');
    try {
      const res = await fetch(`${getBackendUrl()}/api/old-doori/sync`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Sync failed');
      }
      setOldDoriSyncMsg(`Synced: +${data.insertedCount || 0} new, ${data.updatedCount || 0} updated`);
      await fetchDocuments();
      setTimeout(() => setOldDoriSyncMsg(''), 5000);
    } catch (err) {
      alert('Failed to sync Old Dori from Google Sheet: ' + (err.message || err));
    } finally {
      setSyncingOldDori(false);
    }
  };

  useEffect(() => {
    if (activeSubTab === 'zip' || activeSubTab === 'dori') {
      fetchDocuments();
    }
  }, [activeSubTab]);

  // Zip & Dori Archive Year / Month / Date Filter State (Auto-Applies Live)
  const [draftYears, setDraftYears] = useState([]);
  const [draftMonths, setDraftMonths] = useState([]);
  const [draftFromDate, setDraftFromDate] = useState('');
  const [draftToDate, setDraftToDate] = useState('');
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
    };
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, []);

  // Reset selected document & archive filters when active tab changes
  useEffect(() => {
    setSelectedDocId(null);
    setDraftYears([]);
    setDraftMonths([]);
    setDraftFromDate('');
    setDraftToDate('');
    setIsYearDropdownOpen(false);
    setIsMonthDropdownOpen(false);
  }, [activeSubTab]);

  // Filter lists based on search query
  const filteredPOs = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return poList;
    return poList.filter(po =>
      (po.poNumber || '').toLowerCase().includes(q) ||
      (po.vendorName || '').toLowerCase().includes(q) ||
      (po.designName || '').toLowerCase().includes(q)
    );
  }, [poList, searchQuery]);

  const availableArchiveYears = useMemo(() => {
    const list = activeSubTab === 'zip' ? zipPoList : activeSubTab === 'dori' ? doriPoList : [];
    const set = new Set();
    list.forEach(po => {
      const dk = normalizeArchiveDateKey(getArchivePoDate(po));
      if (dk) set.add(dk.slice(0, 4));
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [activeSubTab, zipPoList, doriPoList]);

  const availableArchiveMonths = useMemo(() => {
    const list = activeSubTab === 'zip' ? zipPoList : activeSubTab === 'dori' ? doriPoList : [];
    const set = new Set();
    list.forEach(po => {
      const dk = normalizeArchiveDateKey(getArchivePoDate(po));
      if (!dk) return;
      if (draftYears.length > 0 && !draftYears.includes(dk.slice(0, 4))) return;
      set.add(dk.slice(0, 7));
    });
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [activeSubTab, zipPoList, doriPoList, draftYears]);

  const toggleDraftYear = (yr) => {
    setDraftYears(prev => prev.includes(yr) ? prev.filter(y => y !== yr) : [...prev, yr]);
  };

  const toggleDraftMonth = (ym) => {
    setDraftMonths(prev => prev.includes(ym) ? prev.filter(m => m !== ym) : [...prev, ym]);
  };

  const handleResetArchiveFilters = () => {
    setSearchQuery('');
    setDraftYears([]);
    setDraftMonths([]);
    setDraftFromDate('');
    setDraftToDate('');
    setIsYearDropdownOpen(false);
    setIsMonthDropdownOpen(false);
  };

  const matchesArchiveDateFilters = (po) => {
    if (draftYears.length === 0 && draftMonths.length === 0 && !draftFromDate && !draftToDate) {
      return true;
    }
    const dk = normalizeArchiveDateKey(getArchivePoDate(po));
    if (!dk) return false;
    if (draftYears.length > 0 && !draftYears.includes(dk.slice(0, 4))) return false;
    if (draftMonths.length > 0 && !draftMonths.includes(dk.slice(0, 7))) return false;
    if (draftFromDate && dk < draftFromDate) return false;
    if (draftToDate && dk > draftToDate) return false;
    return true;
  };

  const filteredZipPOs = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return zipPoList.filter(po => {
      if (!matchesArchiveDateFilters(po)) return false;
      if (!q) return true;
      return (
        (po.Lot_Number || '').toLowerCase().includes(q) ||
        (po.Supervisor || '').toLowerCase().includes(q) ||
        (po.Style || '').toLowerCase().includes(q) ||
        (po.Garment_Type || '').toLowerCase().includes(q) ||
        (po.Supplier_Name || '').toLowerCase().includes(q)
      );
    });
  }, [zipPoList, searchQuery, draftYears, draftMonths, draftFromDate, draftToDate]);

  const filteredDoriPOs = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    return doriPoList.filter(po => {
      if (doriSourceFilter === 'current' && po.source === 'old_doori') return false;
      if (doriSourceFilter === 'old' && po.source !== 'old_doori') return false;
      if (!matchesArchiveDateFilters(po)) return false;
      if (!q) return true;
      return (
        (po.Lot_Number || '').toLowerCase().includes(q) ||
        (po.Supervisor || '').toLowerCase().includes(q) ||
        (po.Style || '').toLowerCase().includes(q) ||
        (po.Garment_Type || '').toLowerCase().includes(q) ||
        (po.Supplier_Name || '').toLowerCase().includes(q)
      );
    });
  }, [doriPoList, searchQuery, doriSourceFilter, draftYears, draftMonths, draftFromDate, draftToDate]);

  const filteredRGPs = useMemo(() => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return rgpList;
    return rgpList.filter(rgp =>
      (rgp.rgpNo || '').toLowerCase().includes(q) ||
      (rgp.vendor || '').toLowerCase().includes(q) ||
      (rgp.rgpType || '').toLowerCase().includes(q) ||
      (rgp.purpose || '').toLowerCase().includes(q)
    );
  }, [rgpList, searchQuery]);

  // Selected document data mapping
  const selectedDoc = useMemo(() => {
    if (activeSubTab === 'po') {
      return poList.find(po => po.poNumber === selectedDocId) || poList[0] || null;
    } else if (activeSubTab === 'zip') {
      return zipPoList.find(po => (po._uid || po.Lot_Number) === selectedDocId) || filteredZipPOs[0] || zipPoList[0] || null;
    } else if (activeSubTab === 'dori') {
      return doriPoList.find(po => (po._uid || po.Lot_Number) === selectedDocId) || filteredDoriPOs[0] || doriPoList[0] || null;
    } else {
      return rgpList.find(rgp => rgp.rgpNo === selectedDocId) || rgpList[0] || null;
    }
  }, [activeSubTab, poList, zipPoList, filteredZipPOs, doriPoList, filteredDoriPOs, rgpList, selectedDocId]);

  // Select first item by default
  useEffect(() => {
    if (selectedDoc && !selectedDocId) {
      if (activeSubTab === 'po') setSelectedDocId(selectedDoc.poNumber);
      else if (activeSubTab === 'zip') setSelectedDocId(selectedDoc._uid || selectedDoc.Lot_Number);
      else if (activeSubTab === 'dori') setSelectedDocId(selectedDoc._uid || selectedDoc.Lot_Number);
      else setSelectedDocId(selectedDoc.rgpNo);
    }
  }, [selectedDoc, selectedDocId, activeSubTab]);

  const [activeMatrix, setActiveMatrix] = useState(null);

  // Fetch Matrix Helper
  const fetchMatrix = async (lotNo) => {
    try {
      const hostname = window.location.hostname;
      const res = await fetch(`${getBackendUrl()}/api/cutting/${lotNo}`);
      if (res.ok) {
        const data = await res.json();
        const sizeKeys = ['M', 'L', 'XL', 'XXL'];

        const totals = { perSize: {}, grand: 0 };
        for (const k of sizeKeys) totals.perSize[k] = 0;
        for (const row of data.rows || []) {
          totals.grand += row.totalPcs || 0;
          for (const k of sizeKeys) {
            totals.perSize[k] += row.sizes?.[k] ?? 0;
          }
        }

        return {
          lotNumber: data.lotNumber,
          style: data.style,
          fabric: data.fabric,
          garmentType: data.garmentType,
          brand: data.brand,
          partyName: data.partyName,
          sizes: sizeKeys,
          rows: data.rows || [],
          totals,
          source: 'cutting'
        };
      }
    } catch (err) {
      console.error("Failed to fetch matrix for lot:", lotNo, err);
    }
    return null;
  };

  const reconstructMatrixFromPo = (po, type) => {
    if (!po) return null;
    let selections = {};
    try {
      if (type === 'dori' && po.Dori_Selections) {
        selections = typeof po.Dori_Selections === 'string' ? JSON.parse(po.Dori_Selections) : po.Dori_Selections;
      } else if (type === 'zip' && po.zip_payload) {
        const payload = typeof po.zip_payload === 'string' ? JSON.parse(po.zip_payload) : po.zip_payload;
        selections = payload.zipSelections || {};
      } else if (type === 'zip' && po.Zip_Selections) {
        selections = typeof po.Zip_Selections === 'string' ? JSON.parse(po.Zip_Selections) : po.Zip_Selections;
      }
    } catch (_) { }

    const rows = [];
    let grandTotal = 0;

    // Attempt 1: Parse po.Color_Breakdown
    if (po.Color_Breakdown) {
      const parts = po.Color_Breakdown.split(';');
      parts.forEach(part => {
        const match = part.match(/^\s*([^:]+):\s*(\d+)\s*pcs/i);
        if (match) {
          const colorName = match[1].trim();
          const pcs = parseInt(match[2], 10) || 0;
          rows.push({
            color: colorName,
            totalPcs: pcs,
            sizes: { M: 0, L: 0, XL: 0, XXL: 0 }
          });
          grandTotal += pcs;
        }
      });
    }

    // Attempt 2: If Zip PO, parse po.Shades
    if (rows.length === 0 && type === 'zip' && po.Shades) {
      const shadesList = po.Shades.split(',').map(s => s.trim()).filter(Boolean);
      const totalQty = po.Cutting_Qty || po.Total_Pieces || 0;
      const pcsPerShade = shadesList.length > 0 ? Math.round(totalQty / shadesList.length) : 0;

      shadesList.forEach(shade => {
        rows.push({
          color: shade,
          totalPcs: pcsPerShade,
          sizes: { M: 0, L: 0, XL: 0, XXL: 0 }
        });
      });
      grandTotal = totalQty;
    }

    // Fallback 1: If still empty, use selections keys
    if (rows.length === 0) {
      const keys = Object.keys(selections);
      const totalQty = po.Total_Pieces || po.Cutting_Qty || 0;
      const pcsPerColor = keys.length > 0 ? Math.round(totalQty / keys.length) : 0;

      keys.forEach(colorName => {
        rows.push({
          color: colorName,
          totalPcs: pcsPerColor,
          sizes: { M: 0, L: 0, XL: 0, XXL: 0 }
        });
      });
      grandTotal = totalQty;
    }

    // Fallback 2: If still empty, add a default row
    if (rows.length === 0) {
      rows.push({
        color: 'DEFAULT',
        totalPcs: po.Total_Pieces || po.Cutting_Qty || 100,
        sizes: { M: 0, L: 0, XL: 0, XXL: 0 }
      });
      grandTotal = po.Total_Pieces || po.Cutting_Qty || 100;
    }

    return {
      lotNumber: po.Lot_Number,
      style: po.Style || 'N/A',
      fabric: po.Fabric || 'N/A',
      garmentType: po.Garment_Type || 'N/A',
      brand: po.Brand || 'N/A',
      partyName: po.Party_Name || 'N/A',
      sizes: ['M', 'L', 'XL', 'XXL'],
      rows: rows,
      totals: {
        perSize: { M: 0, L: 0, XL: 0, XXL: 0 },
        grand: grandTotal
      }
    };
  };

  useEffect(() => {
    if (!selectedDocId || (activeSubTab !== 'zip' && activeSubTab !== 'dori')) {
      setActiveMatrix(null);
      return;
    }
    const loadMatrix = async () => {
      const matrix = await fetchMatrix(selectedDocId);
      if (matrix) {
        setActiveMatrix(matrix);
      } else {
        const reconstructed = reconstructMatrixFromPo(selectedDoc, activeSubTab);
        setActiveMatrix(reconstructed);
      }
    };
    loadMatrix();
  }, [selectedDocId, activeSubTab, selectedDoc]);

  // PDF Re-download Actions
  const handleDownloadPO = async (po) => {
    setDownloadingId(po.poNumber);
    try {
      const hostname = window.location.hostname;
      const isLocalHostOrIP =
        hostname === 'localhost' ||
        hostname === '127.0.0.1' ||
        hostname.startsWith('192.168.') ||
        hostname.startsWith('10.') ||
        hostname.startsWith('172.');

      let localSystemUrl = `${window.location.origin}/`;
      if (isLocalHostOrIP) {
        let serverIp = hostname;
        try {
          const res = await fetch(`${getBackendUrl()}/api/public/server-ip`);
          if (res.ok) {
            const data = await res.json();
            if (data.ip) serverIp = data.ip;
          }
        } catch (ipErr) {
          console.warn("Failed to fetch server IP:", ipErr);
        }
        const port = window.location.port ? `:${window.location.port}` : '';
        localSystemUrl = `http://${serverIp}${port}/`;
      }

      const { gateUrl, recvUrl } = buildPoQrUrls({
        base: localSystemUrl,
        poNo: po.poNumber,
        orderDate: po.date,
        expectedDate: po.deliveryDate,
        supervisorName: po.approvedBy || po.preparedBy || 'Supervisor',
      });

      const [gateQR, recvQR] = await Promise.all([
        toDataURL_QR(gateUrl, 320),
        toDataURL_QR(recvUrl, 320)
      ]);

      const orderDatePart = po.date ? (po.date.includes(' ') ? po.date.split(' ')[0] : po.date) : formatDateSafe(new Date());
      const orderTimePart = po.date && po.date.includes(' ') ? po.date.split(' ')[1] : '';
      const poRows = Array.isArray(po.items) ? po.items : [];

      const payload = {
        meta: {
          poNumber: po.poNumber,
          lotNo: po.lotNo || null,
          designName: po.designName || null,
          orderDate: orderDatePart,
          orderTime: orderTimePart,
          expectedDate: po.deliveryDate || null,
          expectedTime: "",
          requisitionRaisedBy: (po.requisitionRaisedBy || '').trim(),
          preparedBy: (po.preparedBy || '').trim(),
          approvedBy: (po.approvedBy || '').trim(),
          remarks: po.remarks || "",
          brandEnabled: poRows.some(r => r.brand) || !!po.brand,
          shadeEnabled: poRows.some(r => r.shade || (r.description && r.description !== r.name)),
          gstEnabled: (po.taxRate > 0 || po.tax > 0),
          gstPercentage: po.taxRate || 0
        },
        supplierName: po.vendorName || '',
        supplierAddress: po.vendorAddress || "",
        supplierEmail: po.vendorEmail || "",
        supplierPhone: po.vendorPhone || "",
        rows: poRows.map((it, idx) => ({
          line: it.line || (idx + 1),
          department: it.department || it.dept || "Trims",
          description: it.name || it.description || it.item || "",
          brand: it.brand || "",
          shade: it.shade || (it.description && it.description !== it.name ? it.description : ""),
          uom: it.unit || it.uom || "PCS",
          qty: parseFloat(it.qty ?? it.quantity) || 0,
          rate: parseFloat(it.price ?? it.rate) || 0,
          amount: (parseFloat(it.qty ?? it.quantity) || 0) * (parseFloat(it.price ?? it.rate) || 0)
        })),
        totals: {
          sub: po.subtotal || 0,
          gstAmount: po.tax || 0,
          grandTotal: po.total || 0
        }
      };

      const doc = generatePurchaseOrderPDF({
        payload,
        options: {
          qrGateImage: gateQR,
          qrRecvImage: recvQR,
          qrSide: 96,
          shadeEnabled: true,
          gstEnabled: po.taxRate > 0,
          gstPercentage: po.taxRate || 0
        }
      });

      downloadPdfBlob(doc, `${po.poNumber}.pdf`);
    } catch (err) {
      console.error("PO PDF compile error:", err);
      alert("Error generating PO PDF: " + err.message);
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDownloadZipPO = async (po) => {
    setDownloadingId(po.Lot_Number);
    try {
      let matrix = activeMatrix;
      if (!matrix) {
        matrix = await fetchMatrix(po.Lot_Number);
        if (!matrix) {
          matrix = reconstructMatrixFromPo(po, 'zip');
        }
      }

      if (matrix && (!matrix.totals || typeof matrix.totals.grand === 'undefined' || !matrix.sizes)) {
        const sizeKeys = ['M', 'L', 'XL', 'XXL'];
        const totals = { perSize: {}, grand: 0 };
        for (const k of sizeKeys) totals.perSize[k] = 0;
        for (const row of matrix.rows || []) {
          totals.grand += row.totalPcs || 0;
          for (const k of sizeKeys) {
            totals.perSize[k] += row.sizes?.[k] ?? 0;
          }
        }
        matrix.totals = totals;
        matrix.sizes = sizeKeys;
      }

      let options;
      if (po.zip_payload) {
        options = JSON.parse(po.zip_payload);
      } else {
        // Build fallback configuration options (also supports old_zip table columns)
        const zipSelections = {};
        if (po.Zip_Selections) {
          try {
            const parsedSel = typeof po.Zip_Selections === 'string' ? JSON.parse(po.Zip_Selections) : po.Zip_Selections;
            if (parsedSel && typeof parsedSel === 'object') Object.assign(zipSelections, parsedSel);
          } catch (_) { }
        }
        if (Object.keys(zipSelections).length === 0) {
          matrix.rows.forEach(r => {
            zipSelections[r.color] = r.color.toLowerCase() === 'black' ? 'Black' : 'Coloured';
          });
        }

        let placements = po.Sticker ? [po.Sticker] : ['DEFAULT'];
        let placementQuantities = { [po.Sticker || 'DEFAULT']: 1 };
        let placementZipTypes = { [po.Sticker || 'DEFAULT']: 'DEFAULT' };
        try {
          if (po.Selected_Placements) placements = JSON.parse(po.Selected_Placements);
          if (po.Placement_Quantities) placementQuantities = JSON.parse(po.Placement_Quantities);
          if (po.Placement_Zip_Types) placementZipTypes = JSON.parse(po.Placement_Zip_Types);
        } catch (_) { }

        options = {
          issueDate: po.Date_of_Issue || po.Issue_Date || po.Saved_At || po.Timestamp || new Date().toLocaleDateString('en-GB'),
          supervisor: po.Supervisor || 'Supervisor',
          priority: po.Priority || 'Normal',
          zipSelections,
          selectedPlacements: placements,
          placementQuantities,
          placementZipTypes,
          zipQualityData,
          blockedShades: new Set()
        };
      }

      options.supplier = options.supplier || po.Supplier_Name || po.supplier || '';
      await generateZipIssuePdf(matrix, options);
    } catch (err) {
      console.error("Zip PO PDF compile error:", err);
      alert("Error generating Zip PO PDF: " + err.message);
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDownloadDoriPO = async (po) => {
    setDownloadingId(po.Lot_Number);
    try {
      let matrix = activeMatrix;
      if (!matrix) {
        matrix = await fetchMatrix(po.Lot_Number);
        if (!matrix) {
          matrix = reconstructMatrixFromPo(po, 'dori');
        }
      }

      if (matrix && (!matrix.totals || typeof matrix.totals.grand === 'undefined' || !matrix.sizes)) {
        const sizeKeys = ['M', 'L', 'XL', 'XXL'];
        const totals = { perSize: {}, grand: 0 };
        for (const k of sizeKeys) totals.perSize[k] = 0;
        for (const row of matrix.rows || []) {
          totals.grand += row.totalPcs || 0;
          for (const k of sizeKeys) {
            totals.perSize[k] += row.sizes?.[k] ?? 0;
          }
        }
        matrix.totals = totals;
        matrix.sizes = sizeKeys;
      }

      let options;
      if (po.dori_payload) {
        options = JSON.parse(po.dori_payload);
      } else {
        // Build fallback configuration options
        const zipSelections = {};
        matrix.rows.forEach(r => {
          zipSelections[r.color] = r.color.toLowerCase() === 'black' ? 'Black' : 'Coloured';
        });

        let placements = ['DEFAULT'];
        try {
          if (po.Selected_Placements) placements = JSON.parse(po.Selected_Placements);
        } catch (_) { }

        options = {
          issueDate: po.Issue_Date || po.Timestamp || new Date().toLocaleDateString('en-GB'),
          supervisor: po.Supervisor || 'Supervisor',
          priority: 'Normal',
          zipSelections,
          selectedPlacements: placements,
          placementQuantities: po.Placement_Quantities ? JSON.parse(po.Placement_Quantities) : { 'DEFAULT': 1 },
          placementZipTypes: po.Placement_Dori_Types ? JSON.parse(po.Placement_Dori_Types) : { 'DEFAULT': 'DEFAULT' },
          zipQualityData: [],
          blockedShades: new Set()
        };
      }

      options.supplier = options.supplier || po.Supplier_Name || po.supplier || '';
      await generateDoriIssuePdf(matrix, options);
    } catch (err) {
      console.error("Dori PO PDF compile error:", err);
      alert("Error generating Dori PO PDF: " + err.message);
    } finally {
      setDownloadingId(null);
    }
  };

  const handleDownloadRGP = async (rgp) => {
    setDownloadingId(rgp.rgpNo);
    try {
      const hostname = window.location.hostname;
      const isLocalHostOrIP =
        hostname === 'localhost' ||
        hostname === '127.0.0.1' ||
        hostname.startsWith('192.168.') ||
        hostname.startsWith('10.') ||
        hostname.startsWith('172.');

      let localSystemUrl = `${window.location.origin}/`;
      if (isLocalHostOrIP) {
        let serverIp = hostname;
        try {
          const res = await fetch(`${getBackendUrl()}/api/public/server-ip`);
          if (res.ok) {
            const data = await res.json();
            if (data.ip) serverIp = data.ip;
          }
        } catch (ipErr) {
          console.warn("Failed to fetch server IP:", ipErr);
        }
        const port = window.location.port ? `:${window.location.port}` : '';
        localSystemUrl = `http://${serverIp}${port}/`;
      }

      const entryUrl = `${localSystemUrl}?action=rgpEntryForm&rgp=${encodeURIComponent(rgp.rgpNo)}`;
      const returnUrl = `${localSystemUrl}?action=rgpReturnForm&rgp=${encodeURIComponent(rgp.rgpNo)}`;
      const gateUrl = `${localSystemUrl}?action=gateForm&rgp=${encodeURIComponent(rgp.rgpNo)}`;

      let entryQR, returnQR, gateQR;
      try { entryQR = await generateQRCode(entryUrl); } catch (qrError) { console.error("Failed to generate entry QR:", qrError); }
      try { returnQR = await generateQRCode(returnUrl); } catch (qrError) { console.error("Failed to generate return QR:", qrError); }
      try { gateQR = await generateQRCode(gateUrl); } catch (qrError) { console.error("Failed to generate gate QR:", qrError); }

      const pdfDoc = generateRgpPDF({
        payload: rgp,
        options: { qrEntryImage: entryQR, qrReturnImage: returnQR, qrGateImage: gateQR }
      });

      pdfDoc.save(`RGP-${rgp.rgpNo}.pdf`);
    } catch (err) {
      console.error("RGP PDF compile error:", err);
      alert("Error generating RGP PDF: " + err.message);
    } finally {
      setDownloadingId(null);
    }
  };

  return (
    <div className="redownload-burgundy-shell" style={{ padding: '12px 18px 40px 18px', minHeight: '100vh', fontFamily: 'var(--font-family-body, sans-serif)' }}>
      <style>{`
        .redownload-burgundy-shell {
          background: #FFFFFF;
          --primary: #1E3A8A;
          --primary-hover: #1E40AF;
          --primary-light: #EFF6FF;
          --accent-color: #1E3A8A;
          --accent-hover: #1E40AF;
          --taupe-accent: #9E8B76;
          --taupe-border: #BFDBFE;
          --taupe-surface: #F8FBFF;
          --taupe-bg: #EFF6FF;
        }
        body.dark-theme .redownload-burgundy-shell {
          background: #0b1220 !important;
          color: #e2e8f0 !important;
          --surface: #111a2b;
          --surface-subtle: #1e293b;
          --border-color: #334155;
          --text-main: #f1f5f9;
          --text-muted: #94a3b8;
          --primary: #3b82f6;
          --primary-hover: #2563eb;
          --primary-light: rgba(59, 130, 246, 0.16);
          --accent-color: #60a5fa;
          --taupe-border: #334155;
          --taupe-surface: #1e293b;
          --taupe-bg: #0f172a;
        }
        body.dark-theme .redownload-burgundy-shell .rd-header-card {
          background: #111a2b !important;
          border-color: #334155 !important;
        }
        body.dark-theme .redownload-burgundy-shell .rd-header-card h2 {
          color: #60a5fa !important;
        }
        body.dark-theme .redownload-burgundy-shell .rd-tab-switcher {
          background: #1e293b !important;
          border-color: #334155 !important;
        }
        body.dark-theme .redownload-burgundy-shell .rd-tab-switcher button:not(.rd-tab-active) {
          color: #cbd5e1 !important;
        }
        body.dark-theme .redownload-burgundy-shell .po-dash-stat-card,
        body.dark-theme .redownload-burgundy-shell .po-dash-kpi-card,
        body.dark-theme .redownload-burgundy-shell .rgp-kpi-card {
          background: #111a2b !important;
          border-color: #334155 !important;
          border-top: 3px solid #3b82f6 !important;
        }
        body.dark-theme .redownload-burgundy-shell .po-dash-stat-value,
        body.dark-theme .redownload-burgundy-shell .po-dash-pane-title,
        body.dark-theme .redownload-burgundy-shell .po-dash-detail-title,
        body.dark-theme .redownload-burgundy-shell .po-dash-detail-empty-title,
        body.dark-theme .redownload-burgundy-shell .po-dash-card-po-no,
        body.dark-theme .redownload-burgundy-shell .rgp-card-title,
        body.dark-theme .redownload-burgundy-shell .rgp-detail-title {
          color: #f1f5f9 !important;
        }
        body.dark-theme .redownload-burgundy-shell .po-dash-filter-bar,
        body.dark-theme .redownload-burgundy-shell .po-dash-panel,
        body.dark-theme .redownload-burgundy-shell .rgp-panel,
        body.dark-theme .redownload-burgundy-shell .po-dash-list-pane,
        body.dark-theme .redownload-burgundy-shell .po-dash-detail-pane,
        body.dark-theme .redownload-burgundy-shell .po-dash-detail-card,
        body.dark-theme .redownload-burgundy-shell .po-dash-record-card {
          background: #111a2b !important;
          border-color: #334155 !important;
          color: #e2e8f0 !important;
        }
        body.dark-theme .redownload-burgundy-shell .po-dash-record-card:hover {
          background: rgba(59, 130, 246, 0.12) !important;
        }
        body.dark-theme .redownload-burgundy-shell .po-dash-record-card.active,
        body.dark-theme .redownload-burgundy-shell .po-dash-card.active,
        body.dark-theme .redownload-burgundy-shell .rgp-card.active,
        body.dark-theme .redownload-burgundy-shell .rgp-list-item.active {
          background: rgba(59, 130, 246, 0.18) !important;
          border-color: #3b82f6 !important;
        }
        body.dark-theme .redownload-burgundy-shell input,
        body.dark-theme .redownload-burgundy-shell select,
        body.dark-theme .redownload-burgundy-shell textarea,
        body.dark-theme .redownload-burgundy-shell .po-dash-search-input,
        body.dark-theme .redownload-burgundy-shell .po-dash-filter-select,
        body.dark-theme .redownload-burgundy-shell .po-dash-config-toggle,
        body.dark-theme .redownload-burgundy-shell .po-dash-btn-secondary,
        body.dark-theme .redownload-burgundy-shell .btn-rgp-action,
        body.dark-theme .redownload-burgundy-shell .rgp-select-input,
        body.dark-theme .redownload-burgundy-shell .rgp-input-text {
          background: #1e293b !important;
          color: #e2e8f0 !important;
          border-color: #334155 !important;
        }
        body.dark-theme .redownload-burgundy-shell .rgp-sync-banner,
        body.dark-theme .redownload-burgundy-shell .rgp-filter-bar {
          background: #111a2b !important;
          border-color: #334155 !important;
          color: #e2e8f0 !important;
        }
        body.dark-theme .redownload-burgundy-shell .rgp-filter-bar label {
          color: #94a3b8 !important;
        }
        body.dark-theme .redownload-burgundy-shell .rgp-fast-db-badge {
          background: rgba(16, 185, 129, 0.16) !important;
          color: #34d399 !important;
          border-color: rgba(16, 185, 129, 0.35) !important;
        }
        body.dark-theme .redownload-burgundy-shell .rgp-dropdown-menu {
          background: #111a2b !important;
          border-color: #334155 !important;
          box-shadow: 0 12px 28px rgba(0, 0, 0, 0.6) !important;
        }
        body.dark-theme .redownload-burgundy-shell .rgp-dropdown-header {
          background: #1e293b !important;
          border-color: #334155 !important;
        }
        body.dark-theme .redownload-burgundy-shell .rgp-dropdown-menu label {
          color: #e2e8f0 !important;
        }
        body.dark-theme .redownload-burgundy-shell .rgp-reset-btn {
          background: #1e293b !important;
          border-color: #334155 !important;
          color: #cbd5e1 !important;
        }
        body.dark-theme .redownload-burgundy-shell .rgp-excel-btn {
          background: rgba(234, 88, 12, 0.15) !important;
          border-color: rgba(249, 115, 22, 0.5) !important;
          color: #fb923c !important;
        }
        body.dark-theme .redownload-burgundy-shell .rgp-pdf-btn {
          background: rgba(220, 38, 38, 0.15) !important;
          border-color: rgba(239, 68, 68, 0.5) !important;
          color: #f87171 !important;
        }
        body.dark-theme .redownload-burgundy-shell .rd-sync-sheet-btn {
          background: rgba(2, 132, 199, 0.18) !important;
          border-color: rgba(56, 189, 248, 0.45) !important;
          color: #38bdf8 !important;
        }
        body.dark-theme .redownload-burgundy-shell .rgp-list-card-header h3,
        body.dark-theme .redownload-burgundy-shell .rgp-detail-rgp-title {
          color: #60a5fa !important;
        }
        body.dark-theme .redownload-burgundy-shell .rgp-badge-count {
          background: #1e293b !important;
          color: #93c5fd !important;
          border: 1px solid #334155 !important;
        }
        body.dark-theme .redownload-burgundy-shell .rgp-item-status {
          background: #1e293b !important;
          color: #cbd5e1 !important;
          border-color: #334155 !important;
        }
        body.dark-theme .redownload-burgundy-shell .rgp-item-status.status-closed {
          background: rgba(99, 102, 241, 0.18) !important;
          color: #a5b4fc !important;
          border-color: rgba(99, 102, 241, 0.35) !important;
        }
        body.dark-theme .redownload-burgundy-shell .rgp-item-status.status-active {
          background: rgba(16, 185, 129, 0.18) !important;
          color: #34d399 !important;
          border-color: rgba(16, 185, 129, 0.35) !important;
        }
        body.dark-theme .redownload-burgundy-shell .rgp-item-status.status-cancel {
          background: rgba(239, 68, 68, 0.18) !important;
          color: #f87171 !important;
          border-color: rgba(239, 68, 68, 0.35) !important;
        }
        .redownload-burgundy-shell .po-dash-btn-primary,
        .redownload-burgundy-shell .btn-rgp-primary {
          background: linear-gradient(135deg, #1E3A8A 0%, #1E40AF 100%) !important;
          color: #FFFFFF !important;
          border: none !important;
          box-shadow: 0 4px 12px rgba(30, 58, 138, 0.24) !important;
        }
        .redownload-burgundy-shell .po-dash-btn-primary:hover:not(:disabled),
        .redownload-burgundy-shell .btn-rgp-primary:hover:not(:disabled) {
          background: linear-gradient(135deg, #2563EB 0%, #1E3A8A 100%) !important;
          box-shadow: 0 6px 16px rgba(30, 58, 138, 0.32) !important;
        }
        .redownload-burgundy-shell .btn-rgp-action:hover:not(:disabled),
        .redownload-burgundy-shell .po-dash-btn-secondary:hover:not(:disabled) {
          border-color: #1E3A8A !important;
          color: #1E3A8A !important;
          background: #EFF6FF !important;
        }
        .redownload-burgundy-shell .po-dash-record-card.active,
        .redownload-burgundy-shell .po-dash-card.active,
        .redownload-burgundy-shell .rgp-card.active,
        .redownload-burgundy-shell .rgp-list-item.active {
          border-color: #1E3A8A !important;
          background: #EFF6FF !important;
          box-shadow: 0 4px 12px rgba(30, 58, 138, 0.1) !important;
        }
        .redownload-burgundy-shell .po-dash-record-card:hover,
        .redownload-burgundy-shell .po-dash-search-input:focus,
        .redownload-burgundy-shell .po-dash-filter-select:focus,
        .redownload-burgundy-shell .rgp-input-text:focus,
        .redownload-burgundy-shell .rgp-select-input:focus {
          border-color: #1E3A8A !important;
        }
        .redownload-burgundy-shell .po-dash-card-title,
        .redownload-burgundy-shell .po-dash-detail-title,
        .redownload-burgundy-shell .rgp-card-title,
        .redownload-burgundy-shell .rgp-detail-title {
          color: #1E3A8A !important;
        }
        .redownload-burgundy-shell .po-dash-stat-card,
        .redownload-burgundy-shell .po-dash-kpi-card,
        .redownload-burgundy-shell .rgp-kpi-card {
          border-color: #BFDBFE !important;
          border-top: 3px solid #1E3A8A !important;
          background: #F8FBFF !important;
        }
        .redownload-burgundy-shell .po-dash-panel,
        .redownload-burgundy-shell .rgp-panel {
          border-color: #BFDBFE !important;
        }
        .redownload-burgundy-shell .po-dash-table th,
        .redownload-burgundy-shell table thead tr {
          background: #1E3A8A !important;
          color: #F8FBFF !important;
        }
        .redownload-burgundy-shell table thead th {
          color: #F8FBFF !important;
        }
      `}</style>
      {/* Executive Header & Unified Tab Bar */}
      <div className="rd-header-card" style={{
        background: '#FFFFFF',
        border: '1px solid #BFDBFE',
        borderRadius: '14px',
        padding: '14px 20px',
        marginBottom: '14px',
        boxShadow: '0 2px 10px rgba(30, 58, 138, 0.05)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '14px'
      }}>
        {/* Title */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{
            width: '40px',
            height: '40px',
            borderRadius: '10px',
            background: 'linear-gradient(135deg, #1E3A8A 0%, #1E40AF 100%)',
            color: '#F8FBFF',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 3px 10px rgba(30, 58, 138, 0.2)'
          }}>
            <Download size={20} />
          </div>
          <div>
            <h2 style={{ fontSize: '18px', fontWeight: '800', margin: 0, color: '#1E40AF', letterSpacing: '-0.3px' }}>
              Re-Download &amp; Reports Center
            </h2>

          </div>
        </div>

        {/* Clean Single-Line Segmented Switcher */}
        <div className="rd-tab-switcher" style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          background: '#EFF6FF',
          border: '1px solid #BFDBFE',
          borderRadius: '10px',
          padding: '4px',
          gap: '4px'
        }}>
          {[
            { id: 'combined', label: 'All Combined Report', icon: <Layers size={15} /> },
            { id: 'po', label: 'Old PO', icon: <FileText size={15} /> },
            { id: 'rgp', label: 'Old RGP', icon: <Truck size={15} /> },
            { id: 'zip', label: 'Zip PO', icon: <Layers size={15} /> },
            { id: 'dori', label: 'Dori PO', icon: <Scissors size={15} /> }
          ].map(tab => {
            const isActive = activeSubTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                className={isActive ? 'rd-tab-active' : ''}
                onClick={() => setActiveSubTab(tab.id)}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '7px',
                  padding: '8px 15px',
                  borderRadius: '7px',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  transition: 'all 0.15s ease',
                  border: '1px solid transparent',
                  background: isActive ? 'linear-gradient(135deg, #1E3A8A 0%, #1E40AF 100%)' : 'transparent',
                  color: isActive ? '#FFFFFF' : '#5E4E48',
                  boxShadow: isActive ? '0 3px 10px rgba(30, 58, 138, 0.22)' : 'none'
                }}
                onMouseEnter={e => {
                  if (!isActive) {
                    e.currentTarget.style.color = '#1E40AF';
                    e.currentTarget.style.background = '#EDE7DF';
                  }
                }}
                onMouseLeave={e => {
                  if (!isActive) {
                    e.currentTarget.style.color = '#5E4E48';
                    e.currentTarget.style.background = 'transparent';
                  }
                }}
              >
                <span style={{ flexShrink: 0, display: 'inline-flex', color: isActive ? '#B8A896' : '#7C6A57' }}>{tab.icon}</span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Combined Transactions Hub */}
      {activeSubTab === 'combined' && (
        <CombinedTransactionsHubView
          currentUser={currentUser}
          currencySymbol={currencySymbol}
        />
      )}

      {/* Standard PO Tab Content (from po redownload.txt) */}
      {activeSubTab === 'po' && <StandardPoRedownload />}

      {/* Returnable Gate Pass Tab Content (from rgp-code.txt) */}
      {activeSubTab === 'rgp' && <RgpRedownload />}

      {/* Zip & Dori Purcharge Orders */}
      {(activeSubTab === 'zip' || activeSubTab === 'dori') && (
        <>
          {/* Loading & Error Boundary */}
          {loading && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '20px', color: 'var(--text-muted)' }}>
              <RefreshCw className="spin-animation" size={20} />
              <span>Refreshing database records...</span>
            </div>
          )}

          {error && (
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', padding: '16px', background: 'var(--danger-light)', border: '1px solid var(--danger)', borderRadius: '12px', color: 'var(--danger)', marginBottom: '20px' }}>
              <AlertCircle size={20} />
              <span>{error}</span>
              <button onClick={fetchDocuments} style={{ marginLeft: 'auto', background: 'none', border: 'none', color: 'inherit', textDecoration: 'underline', cursor: 'pointer', fontWeight: '600' }}>Retry</button>
            </div>
          )}

          {/* Zip & Dori Archive Filter & Report Bar */}
          {!loading && !error && (activeSubTab === 'zip' || activeSubTab === 'dori') && (() => {
            const activeFilteredList = activeSubTab === 'zip' ? filteredZipPOs : filteredDoriPOs;
            const archiveTitle = activeSubTab === 'zip' ? 'Zip PO Archive' : 'Dori PO Archive';
            const filePrefix = activeSubTab === 'zip' ? 'Zip_PO_Report' : 'Dori_PO_Report';

            const buildArchiveReportRows = () => {
              const rows = [];
              activeFilteredList.forEach(po => {
                const dateStr = normalizeArchiveDateKey(getArchivePoDate(po)) || String(getArchivePoDate(po) || '—');
                const lotNo = po.Lot_Number || '—';
                const style = po.Style || '—';
                const garment = po.Garment_Type || '—';
                const supervisor = po.Supervisor || '—';
                const supplier = po.Supplier_Name || '—';
                const qty = Number(po.Total_Pieces || po.Cutting_Qty || 0);

                if (po.Color_Breakdown) {
                  const parts = String(po.Color_Breakdown).split(';').map(p => p.trim()).filter(Boolean);
                  if (parts.length > 0) {
                    parts.forEach(part => {
                      const m = part.match(/^\s*([^:]+):\s*(\d+)\s*pcs/i);
                      rows.push({
                        lotNo,
                        dateStr,
                        style,
                        garment,
                        supervisor,
                        supplier,
                        description: m ? m[1].trim() : part,
                        qty: m ? Number(m[2]) : qty,
                        uom: 'PCS'
                      });
                    });
                    return;
                  }
                }

                rows.push({
                  lotNo,
                  dateStr,
                  style,
                  garment,
                  supervisor,
                  supplier,
                  description: po.Selected_Placements || (activeSubTab === 'zip' ? 'Zipper Trim' : 'Drawstring (Dori)'),
                  qty,
                  uom: 'PCS'
                });
              });
              return rows;
            };

            const getFilterSummaryText = () => {
              const parts = [];
              if (draftYears.length > 0) parts.push(`Years: ${draftYears.join(', ')}`);
              if (draftMonths.length > 0) parts.push(`Months: ${draftMonths.map(formatArchiveMonthLabel).join(', ')}`);
              if (draftFromDate) parts.push(`From: ${draftFromDate}`);
              if (draftToDate) parts.push(`To: ${draftToDate}`);
              if (searchQuery.trim()) parts.push(`Search: "${searchQuery.trim()}"`);
              return parts.length > 0 ? parts.join(' | ') : 'All Records';
            };

            const handleDownloadArchiveExcel = () => {
              if (activeFilteredList.length === 0) return;
              const reportRows = buildArchiveReportRows();
              const filterSummary = getFilterSummaryText();
              const totalQty = reportRows.reduce((s, r) => s + (Number(r.qty) || 0), 0);
              const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');

              const rowsHtml = reportRows.map((r, idx) => {
                const bg = idx % 2 === 0 ? '#FCE4D6' : '#FFFFFF';
                return `
                  <tr style="background-color: ${bg};">
                    <td style="border: 1px solid #F4B084; padding: 6px 8px; text-align: center;">${idx + 1}</td>
                    <td style="border: 1px solid #F4B084; padding: 6px 8px; font-weight: bold;">${esc(r.lotNo)}</td>
                    <td style="border: 1px solid #F4B084; padding: 6px 8px; text-align: center;">${esc(r.dateStr)}</td>
                    <td style="border: 1px solid #F4B084; padding: 6px 8px;">${esc(r.garment)}</td>
                    <td style="border: 1px solid #F4B084; padding: 6px 8px;">${esc(r.style)}</td>
                    <td style="border: 1px solid #F4B084; padding: 6px 8px;">${esc(r.description)}</td>
                    <td style="border: 1px solid #F4B084; padding: 6px 8px; text-align: right; font-weight: bold;">${r.qty} ${esc(r.uom)}</td>
                    <td style="border: 1px solid #F4B084; padding: 6px 8px;">${esc(r.supervisor)}</td>
                    <td style="border: 1px solid #F4B084; padding: 6px 8px;">${esc(r.supplier)}</td>
                  </tr>
                `;
              }).join('');

              const html = `
                <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
                <head><meta charset="utf-8" /></head>
                <body>
                  <table style="border-collapse: collapse; font-family: Calibri, Arial, sans-serif; font-size: 11pt;">
                    <tr>
                      <td colspan="9" style="background-color: #ED7D31; color: #FFFFFF; font-weight: bold; font-size: 14pt; padding: 10px 12px; border: 1px solid #C55A11;">
                        ${esc(archiveTitle)} Report &mdash; ${activeFilteredList.length} Lots (${reportRows.length} Rows)
                      </td>
                    </tr>
                    <tr>
                      <td colspan="9" style="background-color: #FFF2CC; color: #333333; font-size: 10pt; padding: 6px 12px; border: 1px solid #F4B084;">
                        <strong>Applied Filters:</strong> ${esc(filterSummary)} &nbsp;&nbsp;|&nbsp;&nbsp; <strong>Total Qty:</strong> ${totalQty.toLocaleString()} PCS &nbsp;&nbsp;|&nbsp;&nbsp; <strong>Generated:</strong> ${esc(new Date().toLocaleString('en-IN'))}
                      </td>
                    </tr>
                    <tr style="background-color: #F4B084; color: #000000; font-weight: bold;">
                      <th style="border: 1px solid #C55A11; padding: 8px;">#</th>
                      <th style="border: 1px solid #C55A11; padding: 8px;">Lot No</th>
                      <th style="border: 1px solid #C55A11; padding: 8px;">Date</th>
                      <th style="border: 1px solid #C55A11; padding: 8px;">Garment</th>
                      <th style="border: 1px solid #C55A11; padding: 8px;">Style</th>
                      <th style="border: 1px solid #C55A11; padding: 8px;">Description / Colour</th>
                      <th style="border: 1px solid #C55A11; padding: 8px;">Quantity</th>
                      <th style="border: 1px solid #C55A11; padding: 8px;">Supervisor</th>
                      <th style="border: 1px solid #C55A11; padding: 8px;">Supplier</th>
                    </tr>
                    ${rowsHtml}
                  </table>
                </body>
                </html>
              `;

              const blob = new Blob(['\ufeff', html], { type: 'application/vnd.ms-excel;charset=utf-8;' });
              const url = URL.createObjectURL(blob);
              const link = document.createElement('a');
              link.href = url;
              link.download = `${filePrefix}_${new Date().toISOString().slice(0, 10)}.xls`;
              document.body.appendChild(link);
              link.click();
              document.body.removeChild(link);
              URL.revokeObjectURL(url);
            };

            const handleDownloadArchivePdf = () => {
              if (activeFilteredList.length === 0) return;
              const reportRows = buildArchiveReportRows();
              const filterSummary = getFilterSummaryText();
              const totalQty = reportRows.reduce((s, r) => s + (Number(r.qty) || 0), 0);

              const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
              doc.setFont('helvetica', 'bold');
              doc.setFontSize(14);
              doc.setTextColor(15, 23, 42);
              doc.text(`${archiveTitle} Report`, 25, 30);

              doc.setFont('helvetica', 'normal');
              doc.setFontSize(8.5);
              doc.setTextColor(71, 85, 105);
              doc.text(
                `Lots: ${activeFilteredList.length} (${reportRows.length} Items)  |  Total Qty: ${totalQty.toLocaleString()} PCS  |  Filter: ${filterSummary}  |  Generated: ${new Date().toLocaleString('en-IN')}`,
                25,
                45,
                { maxWidth: doc.internal.pageSize.getWidth() - 50 }
              );

              autoTable(doc, {
                head: [['#', 'Lot No', 'Date', 'Garment', 'Style', 'Description / Colour', 'Quantity', 'Supervisor', 'Supplier']],
                body: reportRows.map((r, idx) => [
                  idx + 1,
                  r.lotNo,
                  r.dateStr,
                  r.garment,
                  r.style,
                  r.description,
                  `${r.qty} ${r.uom}`,
                  r.supervisor,
                  r.supplier
                ]),
                startY: 58,
                theme: 'grid',
                styles: { fontSize: 8, cellPadding: 4, textColor: [15, 23, 42], lineColor: [244, 176, 132], lineWidth: 0.5 },
                headStyles: { fillColor: [237, 125, 49], textColor: [255, 255, 255], fontStyle: 'bold' },
                alternateRowStyles: { fillColor: [252, 228, 214] },
                margin: { left: 25, right: 25, bottom: 25 }
              });

              doc.save(`${filePrefix}_${new Date().toISOString().slice(0, 10)}.pdf`);
            };

            return (
              <div
                className="rgp-filter-bar"
                style={{
                  background: '#ffffff',
                  border: '1px solid var(--border-color, #e2e8f0)',
                  borderRadius: '14px',
                  padding: '12px 16px',
                  marginBottom: '18px',
                  display: 'flex',
                  flexWrap: 'wrap',
                  alignItems: 'flex-end',
                  justifyContent: 'space-between',
                  gap: '12px',
                  boxShadow: '0 2px 10px rgba(0,0,0,0.02)'
                }}
              >
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-end', gap: '10px' }}>
                  {/* Year Multi-Select */}
                  <div ref={yearDropdownRef} style={{ display: 'flex', flexDirection: 'column', gap: '4px', position: 'relative' }}>
                    <label style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>
                      Year (Multi-Select)
                    </label>
                    <button
                      type="button"
                      className="rgp-select-input"
                      onClick={() => { setIsYearDropdownOpen(p => !p); setIsMonthDropdownOpen(false); }}
                      style={{
                        minWidth: '145px',
                        height: '36px',
                        padding: '0 10px',
                        borderRadius: '8px',
                        border: '1.5px solid #cbd5e1',
                        fontSize: '12.5px',
                        fontWeight: '600',
                        color: '#0f172a',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        cursor: 'pointer'
                      }}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {draftYears.length === 0
                          ? 'All Years'
                          : draftYears.length <= 2
                            ? draftYears.join(', ')
                            : `${draftYears.length} Years`}
                      </span>
                      <span style={{ fontSize: '10px', color: '#64748b' }}>▼</span>
                    </button>
                    {isYearDropdownOpen && (
                      <div
                        className="rgp-dropdown-menu"
                        style={{
                          position: 'absolute',
                          top: '100%',
                          left: 0,
                          marginTop: '4px',
                          width: '190px',
                          background: '#ffffff',
                          border: '1.5px solid #cbd5e1',
                          borderRadius: '10px',
                          boxShadow: '0 10px 25px rgba(0,0,0,0.12)',
                          zIndex: 1000,
                          overflow: 'hidden'
                        }}
                      >
                        <div className="rgp-dropdown-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderBottom: '1px solid #BFDBFE', background: '#F8FBFF' }}>
                          <button type="button" onClick={() => setDraftYears([])} style={{ border: 'none', background: 'none', color: '#1E3A8A', fontSize: '11.5px', fontWeight: '700', cursor: 'pointer' }}>
                            All Years (Clear)
                          </button>
                          <button type="button" onClick={() => setIsYearDropdownOpen(false)} style={{ border: 'none', background: '#1E3A8A', color: '#fff', fontSize: '11px', fontWeight: '700', padding: '3px 8px', borderRadius: '5px', cursor: 'pointer' }}>
                            Done
                          </button>
                        </div>
                        <div style={{ maxHeight: '220px', overflowY: 'auto', padding: '6px' }}>
                          {availableArchiveYears.map(yr => {
                            const checked = draftYears.includes(yr);
                            return (
                              <label key={yr} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 8px', borderRadius: '6px', cursor: 'pointer', fontSize: '12.5px', fontWeight: checked ? '700' : '500', background: checked ? '#EFF6FF' : 'transparent', color: checked ? '#1E3A8A' : '#24181A' }}>
                                <input type="checkbox" checked={checked} onChange={() => toggleDraftYear(yr)} style={{ accentColor: '#1E3A8A', cursor: 'pointer' }} />
                                <span>{yr}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Month Multi-Select */}
                  <div ref={monthDropdownRef} style={{ display: 'flex', flexDirection: 'column', gap: '4px', position: 'relative' }}>
                    <label style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>
                      Month Wise (Multi-Select)
                    </label>
                    <button
                      type="button"
                      className="rgp-select-input"
                      onClick={() => { setIsMonthDropdownOpen(p => !p); setIsYearDropdownOpen(false); }}
                      style={{
                        minWidth: '175px',
                        maxWidth: '240px',
                        height: '36px',
                        padding: '0 10px',
                        borderRadius: '8px',
                        border: '1.5px solid #cbd5e1',
                        fontSize: '12.5px',
                        fontWeight: '600',
                        color: '#0f172a',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '8px',
                        cursor: 'pointer'
                      }}
                    >
                      <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {draftMonths.length === 0
                          ? 'All Months'
                          : draftMonths.length <= 2
                            ? draftMonths.map(formatArchiveMonthLabel).join(', ')
                            : `${draftMonths.length} Months Selected`}
                      </span>
                      <span style={{ fontSize: '10px', color: '#64748b' }}>▼</span>
                    </button>
                    {isMonthDropdownOpen && (
                      <div
                        className="rgp-dropdown-menu"
                        style={{
                          position: 'absolute',
                          top: '100%',
                          left: 0,
                          marginTop: '4px',
                          width: '220px',
                          background: '#ffffff',
                          border: '1.5px solid #cbd5e1',
                          borderRadius: '10px',
                          boxShadow: '0 10px 25px rgba(0,0,0,0.12)',
                          zIndex: 1000,
                          overflow: 'hidden'
                        }}
                      >
                        <div className="rgp-dropdown-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', padding: '8px 10px', borderBottom: '1px solid #e2e8f0', background: '#f8fafc' }}>
                          <button type="button" onClick={() => setDraftMonths([])} style={{ border: 'none', background: 'none', color: '#0284c7', fontSize: '11.5px', fontWeight: '700', cursor: 'pointer' }}>
                            All Months (Clear)
                          </button>
                          <button type="button" onClick={() => setIsMonthDropdownOpen(false)} style={{ border: 'none', background: '#0284c7', color: '#fff', fontSize: '11px', fontWeight: '700', padding: '3px 8px', borderRadius: '5px', cursor: 'pointer' }}>
                            Done
                          </button>
                        </div>
                        <div style={{ maxHeight: '240px', overflowY: 'auto', padding: '6px' }}>
                          {availableArchiveMonths.map(m => {
                            const checked = draftMonths.includes(m);
                            return (
                              <label key={m} style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '6px 8px', borderRadius: '6px', cursor: 'pointer', fontSize: '12.5px', fontWeight: checked ? '700' : '500', background: checked ? '#eff6ff' : 'transparent', color: checked ? '#1d4ed8' : '#0f172a' }}>
                                <input type="checkbox" checked={checked} onChange={() => toggleDraftMonth(m)} style={{ accentColor: '#0284c7', cursor: 'pointer' }} />
                                <span>{formatArchiveMonthLabel(m)}</span>
                              </label>
                            );
                          })}
                        </div>
                      </div>
                    )}
                  </div>

                  {/* From Date */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <label style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>From Date</label>
                    <input
                      type="date"
                      value={draftFromDate}
                      onChange={e => setDraftFromDate(e.target.value)}
                      style={{ height: '36px', padding: '0 10px', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '12.5px', background: '#fff', color: '#0f172a' }}
                    />
                  </div>

                  {/* To Date */}
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                    <label style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>To Date</label>
                    <input
                      type="date"
                      value={draftToDate}
                      onChange={e => setDraftToDate(e.target.value)}
                      style={{ height: '36px', padding: '0 10px', borderRadius: '8px', border: '1.5px solid #cbd5e1', fontSize: '12.5px', background: '#fff', color: '#0f172a' }}
                    />
                  </div>

                  <button
                    type="button"
                    className="rgp-reset-btn"
                    onClick={handleResetArchiveFilters}
                    style={{ height: '36px', padding: '0 12px', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#f8fafc', color: '#475569', fontSize: '12.5px', fontWeight: '600', cursor: 'pointer' }}
                  >
                    Reset
                  </button>
                </div>

                {/* Excel & PDF Download Buttons */}
                <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
                  <button
                    type="button"
                    className="rgp-excel-btn"
                    onClick={handleDownloadArchiveExcel}
                    disabled={activeFilteredList.length === 0}
                    style={{
                      height: '36px',
                      padding: '0 14px',
                      borderRadius: '8px',
                      border: '1.5px solid #ea580c',
                      background: '#fff7ed',
                      color: '#c2410c',
                      fontSize: '12.5px',
                      fontWeight: '700',
                      cursor: activeFilteredList.length === 0 ? 'not-allowed' : 'pointer',
                      opacity: activeFilteredList.length === 0 ? 0.6 : 1,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <span>📊</span>
                    <span>Download Excel ({activeFilteredList.length})</span>
                  </button>

                  <button
                    type="button"
                    className="rgp-pdf-btn"
                    onClick={handleDownloadArchivePdf}
                    disabled={activeFilteredList.length === 0}
                    style={{
                      height: '36px',
                      padding: '0 14px',
                      borderRadius: '8px',
                      border: '1.5px solid #dc2626',
                      background: '#fef2f2',
                      color: '#b91c1c',
                      fontSize: '12.5px',
                      fontWeight: '700',
                      cursor: activeFilteredList.length === 0 ? 'not-allowed' : 'pointer',
                      opacity: activeFilteredList.length === 0 ? 0.6 : 1,
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <span>📄</span>
                    <span>PDF Report</span>
                  </button>
                </div>
              </div>
            );
          })()}

          {/* Main Split Layout */}
          {!loading && !error && (
            <div style={{ display: 'grid', gridTemplateColumns: '380px 1fr', gap: '24px', alignItems: 'start' }}>

              {/* LEFT COLUMN: Search & List Panel */}
              <div className="panel" style={{ padding: '20px', borderRadius: '16px', border: '1px solid var(--border-color)', boxShadow: '0 4px 20px rgba(0,0,0,0.01)' }}>
                <div style={{ position: 'relative', marginBottom: '16px' }}>
                  <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
                  <input
                    type="text"
                    placeholder={
                      activeSubTab === 'po' ? "Search PO No, Vendor or design..." :
                        activeSubTab === 'zip' ? "Search Lot No, Supervisor or style..." :
                          activeSubTab === 'dori' ? "Search Lot No, Supervisor or style..." :
                            "Search RGP No, Vendor or type..."
                    }
                    value={searchQuery}
                    onChange={e => setSearchQuery(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '10px 14px 10px 36px',
                      borderRadius: '10px',
                      border: '1.5px solid var(--border-color, #e2e8f0)',
                      background: 'var(--bg-primary, #f8fafc)',
                      fontSize: '14px',
                      outline: 'none'
                    }}
                  />
                </div>

                {activeSubTab === 'zip' && (
                  <div style={{ marginBottom: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap' }}>
                      <span style={{
                        padding: '5px 10px',
                        borderRadius: '8px',
                        background: 'var(--accent-color, #0284c7)',
                        color: '#fff',
                        fontSize: '11.5px',
                        fontWeight: '700'
                      }}>
                        Old Zip ({zipPoList.length})
                      </span>
                      <button
                        type="button"
                        className="rd-sync-sheet-btn"
                        onClick={handleSyncOldZip}
                        disabled={syncingOldZip}
                        title="Check Google Sheet updated_at and sync new/updated Old Zip records to database"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '5px 10px',
                          borderRadius: '8px',
                          border: '1px solid #0284c7',
                          background: '#f0f9ff',
                          color: '#0369a1',
                          fontSize: '11.5px',
                          fontWeight: '700',
                          cursor: syncingOldZip ? 'wait' : 'pointer'
                        }}
                      >
                        <RefreshCw size={12} className={syncingOldZip ? 'spin-animation' : ''} />
                        <span>{syncingOldZip ? 'Syncing...' : 'Sync Sheet'}</span>
                      </button>
                    </div>
                    {oldZipSyncMsg && (
                      <div style={{ marginTop: '6px', fontSize: '11.5px', fontWeight: '600', color: '#059669' }}>
                        {oldZipSyncMsg}
                      </div>
                    )}
                  </div>
                )}

                {activeSubTab === 'dori' && (
                  <div style={{ marginBottom: '12px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap' }}>
                      <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                        {[
                          { id: 'all', label: `All (${doriPoList.length})` },
                          { id: 'current', label: `Current (${doriPoList.filter(p => p.source !== 'old_doori').length})` },
                          { id: 'old', label: `Old Dori (${doriPoList.filter(p => p.source === 'old_doori').length})` }
                        ].map(f => (
                          <button
                            key={f.id}
                            type="button"
                            onClick={() => { setDoriSourceFilter(f.id); setSelectedDocId(null); }}
                            style={{
                              padding: '5px 9px',
                              borderRadius: '8px',
                              border: '1px solid',
                              borderColor: doriSourceFilter === f.id ? 'var(--accent-color, #0284c7)' : 'var(--border-color, #e2e8f0)',
                              background: doriSourceFilter === f.id ? 'var(--accent-color, #0284c7)' : 'var(--bg-primary, #f8fafc)',
                              color: doriSourceFilter === f.id ? '#fff' : 'var(--text-main)',
                              fontSize: '11.5px',
                              fontWeight: '700',
                              cursor: 'pointer'
                            }}
                          >
                            {f.label}
                          </button>
                        ))}
                      </div>
                      <button
                        type="button"
                        className="rd-sync-sheet-btn"
                        onClick={handleSyncOldDori}
                        disabled={syncingOldDori}
                        title="Check Google Sheet updated_at and sync new/updated Old Dori records to database"
                        style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '5px 10px',
                          borderRadius: '8px',
                          border: '1px solid #0284c7',
                          background: '#f0f9ff',
                          color: '#0369a1',
                          fontSize: '11.5px',
                          fontWeight: '700',
                          cursor: syncingOldDori ? 'wait' : 'pointer'
                        }}
                      >
                        <RefreshCw size={12} className={syncingOldDori ? 'spin-animation' : ''} />
                        <span>{syncingOldDori ? 'Syncing...' : 'Sync Sheet'}</span>
                      </button>
                    </div>
                    {oldDoriSyncMsg && (
                      <div style={{ marginTop: '6px', fontSize: '11.5px', fontWeight: '600', color: '#059669' }}>
                        {oldDoriSyncMsg}
                      </div>
                    )}
                  </div>
                )}

                {/* Scrollable list */}
                <div style={{ maxHeight: '550px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '8px', paddingRight: '4px' }}>
                  {activeSubTab === 'po' && (
                    filteredPOs.length === 0 ? (
                      <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>No Purchase Orders found.</div>
                    ) : (
                      filteredPOs.map(po => (
                        <div
                          key={po.poNumber}
                          onClick={() => setSelectedDocId(po.poNumber)}
                          style={{
                            padding: '12px 16px',
                            borderRadius: '12px',
                            border: '1.5px solid',
                            borderColor: selectedDocId === po.poNumber ? 'var(--accent-color, #6366f1)' : 'var(--border-color, #e2e8f0)',
                            background: selectedDocId === po.poNumber ? 'var(--accent-light, rgba(99, 102, 241, 0.04))' : 'var(--bg-secondary, #ffffff)',
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between'
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: '700', fontSize: '14px', color: selectedDocId === po.poNumber ? 'var(--accent-color, #6366f1)' : 'var(--text-main)' }}>
                              {po.poNumber}
                            </div>
                            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '240px' }}>
                              {po.vendorName}
                            </div>
                          </div>
                          <ChevronRight size={16} style={{ color: selectedDocId === po.poNumber ? 'var(--accent-color)' : 'var(--text-light)' }} />
                        </div>
                      ))
                    )
                  )}

                  {activeSubTab === 'zip' && (
                    filteredZipPOs.length === 0 ? (
                      <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>No Zip Purchase Orders found.</div>
                    ) : (
                      filteredZipPOs.map(po => {
                        const uid = po._uid || po.Lot_Number;
                        const isSelected = selectedDocId === uid;
                        return (
                          <div
                            key={uid}
                            onClick={() => setSelectedDocId(uid)}
                            style={{
                              padding: '12px 16px',
                              borderRadius: '12px',
                              border: '1.5px solid',
                              borderColor: isSelected ? 'var(--accent-color, #6366f1)' : 'var(--border-color, #e2e8f0)',
                              background: isSelected ? 'var(--accent-light, rgba(99, 102, 241, 0.04))' : 'var(--bg-secondary, #ffffff)',
                              cursor: 'pointer',
                              transition: 'all 0.2s',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between'
                            }}
                          >
                            <div style={{ minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                <span style={{ fontWeight: '700', fontSize: '14px', color: isSelected ? 'var(--accent-color, #6366f1)' : 'var(--text-main)' }}>
                                  Lot No: {po.Lot_Number}
                                </span>
                                {po.source === 'old_zip' && (
                                  <span style={{
                                    fontSize: '10px',
                                    fontWeight: '800',
                                    padding: '1px 6px',
                                    borderRadius: '6px',
                                    background: '#dbeafe',
                                    color: '#1d4ed8',
                                    border: '1px solid #bfdbfe'
                                  }}>
                                    OLD ZIP
                                  </span>
                                )}
                              </div>
                              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '240px' }}>
                                {po.Garment_Type} {po.Supervisor ? `• ${po.Supervisor}` : ''} {(po.Issue_Date || po.Date_of_Issue) ? `• ${po.Issue_Date || po.Date_of_Issue}` : ''}
                              </div>
                            </div>
                            <ChevronRight size={16} style={{ color: isSelected ? 'var(--accent-color)' : 'var(--text-light)', flexShrink: 0 }} />
                          </div>
                        );
                      })
                    )
                  )}

                  {activeSubTab === 'dori' && (
                    filteredDoriPOs.length === 0 ? (
                      <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>No Dori Purchase Orders found.</div>
                    ) : (
                      filteredDoriPOs.map(po => {
                        const uid = po._uid || po.Lot_Number;
                        const isSelected = selectedDocId === uid;
                        return (
                          <div
                            key={uid}
                            onClick={() => setSelectedDocId(uid)}
                            style={{
                              padding: '12px 16px',
                              borderRadius: '12px',
                              border: '1.5px solid',
                              borderColor: isSelected ? 'var(--accent-color, #6366f1)' : 'var(--border-color, #e2e8f0)',
                              background: isSelected ? 'var(--accent-light, rgba(99, 102, 241, 0.04))' : 'var(--bg-secondary, #ffffff)',
                              cursor: 'pointer',
                              transition: 'all 0.2s',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'space-between'
                            }}
                          >
                            <div style={{ minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                <span style={{ fontWeight: '700', fontSize: '14px', color: isSelected ? 'var(--accent-color, #6366f1)' : 'var(--text-main)' }}>
                                  Lot No: {po.Lot_Number}
                                </span>
                                {po.source === 'old_doori' && (
                                  <span style={{
                                    fontSize: '10px',
                                    fontWeight: '800',
                                    padding: '1px 6px',
                                    borderRadius: '6px',
                                    background: '#fef3c7',
                                    color: '#b45309',
                                    border: '1px solid #fde68a'
                                  }}>
                                    OLD DORI
                                  </span>
                                )}
                              </div>
                              <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '240px' }}>
                                {po.Garment_Type} {po.Supervisor ? `• ${po.Supervisor}` : ''} {po.Issue_Date ? `• ${po.Issue_Date}` : ''}
                              </div>
                            </div>
                            <ChevronRight size={16} style={{ color: isSelected ? 'var(--accent-color)' : 'var(--text-light)', flexShrink: 0 }} />
                          </div>
                        );
                      })
                    )
                  )}

                  {activeSubTab === 'rgp' && (
                    filteredRGPs.length === 0 ? (
                      <div style={{ padding: '24px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '13px' }}>No Returnable Gate Passes found.</div>
                    ) : (
                      filteredRGPs.map(rgp => (
                        <div
                          key={rgp.rgpNo}
                          onClick={() => setSelectedDocId(rgp.rgpNo)}
                          style={{
                            padding: '12px 16px',
                            borderRadius: '12px',
                            border: '1.5px solid',
                            borderColor: selectedDocId === rgp.rgpNo ? 'var(--accent-color, #6366f1)' : 'var(--border-color, #e2e8f0)',
                            background: selectedDocId === rgp.rgpNo ? 'var(--accent-light, rgba(99, 102, 241, 0.04))' : 'var(--bg-secondary, #ffffff)',
                            cursor: 'pointer',
                            transition: 'all 0.2s',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between'
                          }}
                        >
                          <div>
                            <div style={{ fontWeight: '700', fontSize: '14px', color: selectedDocId === rgp.rgpNo ? 'var(--accent-color, #6366f1)' : 'var(--text-main)' }}>
                              {rgp.rgpNo}
                            </div>
                            <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '240px' }}>
                              {rgp.vendor} ({rgp.rgpType})
                            </div>
                          </div>
                          <ChevronRight size={16} style={{ color: selectedDocId === rgp.rgpNo ? 'var(--accent-color)' : 'var(--text-light)' }} />
                        </div>
                      ))
                    )
                  )}
                </div>
              </div>

              {/* RIGHT COLUMN: Document Detail & Re-download panel */}
              <div className="panel" style={{ padding: '24px', borderRadius: '16px', border: '1px solid var(--border-color)', boxShadow: '0 4px 20px rgba(0,0,0,0.01)', minHeight: '500px' }}>
                {selectedDoc ? (
                  <div style={{ display: 'flex', flexDirection: 'column', height: '100%', justifyContent: 'space-between' }}>

                    {/* Upper Metadata area */}
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '16px', marginBottom: '20px' }}>
                        <div>
                          <h3 style={{ fontSize: '20px', fontWeight: '800', color: 'var(--text-main)' }}>
                            {activeSubTab === 'po' ? selectedDoc.poNumber :
                              activeSubTab === 'zip' || activeSubTab === 'dori' ? `Lot: ${selectedDoc.Lot_Number}` :
                                selectedDoc.rgpNo}
                          </h3>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '16px', marginTop: '6px', fontSize: '13px', color: 'var(--text-muted)' }}>
                            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <Calendar size={14} />
                              {activeSubTab === 'po' ? selectedDoc.date :
                                activeSubTab === 'zip' ? (selectedDoc.Date_of_Issue || selectedDoc.Saved_At) :
                                  activeSubTab === 'dori' ? (selectedDoc.Issue_Date || selectedDoc.Timestamp) :
                                    selectedDoc.date}
                            </span>
                            <span style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
                              <User size={14} />
                              Supervisor: {activeSubTab === 'po' ? (selectedDoc.supervisorName || selectedDoc.supervisor || selectedDoc.Supervisor || selectedDoc.approvedBy || selectedDoc.preparedBy || 'N/A') :
                                activeSubTab === 'zip' || activeSubTab === 'dori' ? (selectedDoc.Supervisor || 'N/A') :
                                  (selectedDoc.preparedBy || 'N/A')}
                            </span>
                          </div>
                        </div>

                        <div style={{
                          padding: '6px 14px',
                          borderRadius: '30px',
                          fontSize: '12px',
                          fontWeight: '700',
                          background: 'rgba(16, 185, 129, 0.08)',
                          color: 'var(--success, #10b981)',
                          border: '1.5px solid var(--success, #10b981)'
                        }}>
                          {activeSubTab === 'po' ? (selectedDoc.status || 'Issued') :
                            activeSubTab === 'zip' || activeSubTab === 'dori' ? 'Approved' : 'Outward'}
                        </div>
                      </div>

                      {/* Attributes Dashboard Grid */}
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px', marginBottom: '24px' }}>
                        <div style={{ padding: '14px', background: 'var(--bg-primary)', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: '700', textTransform: 'uppercase' }}>Article Style</div>
                          <div style={{ fontSize: '14px', fontWeight: '700', marginTop: '4px', color: 'var(--text-main)' }}>
                            {activeSubTab === 'po' ? selectedDoc.designName :
                              activeSubTab === 'zip' || activeSubTab === 'dori' ? selectedDoc.Style :
                                selectedDoc.purpose}
                          </div>
                        </div>
                        <div style={{ padding: '14px', background: 'var(--bg-primary)', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: '700', textTransform: 'uppercase' }}>
                            {activeSubTab === 'rgp' ? 'Gate Pass Type' : 'Garment Category'}
                          </div>
                          <div style={{ fontSize: '14px', fontWeight: '700', marginTop: '4px', color: 'var(--text-main)', textTransform: 'uppercase' }}>
                            {activeSubTab === 'po' ? selectedDoc.designCategory :
                              activeSubTab === 'zip' || activeSubTab === 'dori' ? selectedDoc.Garment_Type :
                                selectedDoc.rgpType}
                          </div>
                        </div>
                        <div style={{ padding: '14px', background: 'var(--bg-primary)', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
                          <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: '700', textTransform: 'uppercase' }}>
                            {activeSubTab === 'po' ? 'Grand Total' :
                              activeSubTab === 'zip' ? 'Cutting Qty' :
                                activeSubTab === 'dori' ? 'Total Pieces' : 'Items Count'}
                          </div>
                          <div style={{ fontSize: '14px', fontWeight: '700', marginTop: '4px', color: 'var(--text-main)' }}>
                            {activeSubTab === 'po' && `${currencySymbol} ${selectedDoc.total ? selectedDoc.total.toLocaleString(undefined, { minimumFractionDigits: 2 }) : '0.00'}`}
                            {activeSubTab === 'zip' && `${selectedDoc.Cutting_Qty || selectedDoc.Stitching_Issue_Qty || 0} Pcs`}
                            {activeSubTab === 'dori' && `${selectedDoc.Total_Pieces || 0} Pcs`}
                            {activeSubTab === 'rgp' && `${Array.isArray(selectedDoc.entries) ? selectedDoc.entries.length : 1} Line(s)`}
                          </div>
                        </div>
                      </div>

                      {/* Summary of Items list */}
                      <h4 style={{ fontSize: '14px', fontWeight: '800', marginBottom: '10px', color: 'var(--text-main)' }}>Document Material Items</h4>
                      <div style={{ border: '1px solid var(--border-color)', borderRadius: '12px', overflow: 'hidden', marginBottom: '24px' }}>
                        <table className="custom-table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                          <thead>
                            <tr style={{ background: 'var(--bg-primary)', borderBottom: '1px solid var(--border-color)', textAlign: 'left' }}>
                              <th style={{ padding: '10px 14px' }}>#</th>
                              <th style={{ padding: '10px 14px' }}>Description</th>
                              <th style={{ padding: '10px 14px', textAlign: 'right' }}>Qty</th>
                              <th style={{ padding: '10px 14px', textAlign: 'center' }}>UOM</th>
                              {activeSubTab === 'po' && <th style={{ padding: '10px 14px', textAlign: 'right' }}>Rate</th>}
                              {activeSubTab === 'po' && <th style={{ padding: '10px 14px', textAlign: 'right' }}>Amount</th>}
                            </tr>
                          </thead>
                          <tbody>
                            {activeSubTab === 'po' && (
                              Array.isArray(selectedDoc.items) && selectedDoc.items.map((it, idx) => (
                                <tr key={idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                                  <td style={{ padding: '10px 14px', color: 'var(--text-muted)' }}>{idx + 1}</td>
                                  <td style={{ padding: '10px 14px', fontWeight: '600' }}>
                                    {it.name} {it.description ? <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: '400' }}>({it.description})</span> : ''}
                                  </td>
                                  <td style={{ padding: '10px 14px', textAlign: 'right' }}>{it.qty}</td>
                                  <td style={{ padding: '10px 14px', textAlign: 'center', textTransform: 'uppercase' }}>{it.unit || 'PCS'}</td>
                                  <td style={{ padding: '10px 14px', textAlign: 'right' }}>{currencySymbol} {it.price ? it.price.toFixed(2) : '0.00'}</td>
                                  <td style={{ padding: '10px 14px', textAlign: 'right', fontWeight: '600' }}>{currencySymbol} {(it.qty * it.price).toFixed(2)}</td>
                                </tr>
                              ))
                            )}

                            {activeSubTab === 'zip' && (
                              activeMatrix && activeMatrix.rows ? (
                                activeMatrix.rows.map((row, idx) => (
                                  <tr key={idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                                    <td style={{ padding: '10px 14px', color: 'var(--text-muted)' }}>{idx + 1}</td>
                                    <td style={{ padding: '10px 14px', fontWeight: '600' }}>
                                      Zipper Trim - {row.color}
                                      <span style={{ display: 'block', fontSize: '11px', color: 'var(--text-muted)', fontWeight: '400', marginTop: '2px' }}>
                                        Placement: {selectedDoc.Sticker || 'DEFAULT'} • Fabric: {selectedDoc.Fabric || 'N/A'}
                                      </span>
                                    </td>
                                    <td style={{ padding: '10px 14px', textAlign: 'right' }}>{row.totalPcs || 0}</td>
                                    <td style={{ padding: '10px 14px', textAlign: 'center' }}>PCS</td>
                                  </tr>
                                ))
                              ) : (
                                <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                                  <td style={{ padding: '10px 14px', color: 'var(--text-muted)' }}>1</td>
                                  <td style={{ padding: '10px 14px', fontWeight: '600' }}>
                                    Zipper Trims (Lot Ref Matrix)
                                    <span style={{ display: 'block', fontSize: '11px', color: 'var(--text-muted)', fontWeight: '400', marginTop: '2px' }}>
                                      Placement: {selectedDoc.Sticker || 'DEFAULT'} • Fabric: {selectedDoc.Fabric}
                                    </span>
                                  </td>
                                  <td style={{ padding: '10px 14px', textAlign: 'right' }}>{selectedDoc.Cutting_Qty || 0}</td>
                                  <td style={{ padding: '10px 14px', textAlign: 'center' }}>PCS</td>
                                </tr>
                              )
                            )}

                            {activeSubTab === 'dori' && (
                              activeMatrix && activeMatrix.rows ? (
                                activeMatrix.rows.map((row, idx) => {
                                  let doriSelType = '';
                                  try {
                                    const sel = typeof selectedDoc.Dori_Selections === 'string'
                                      ? JSON.parse(selectedDoc.Dori_Selections)
                                      : selectedDoc.Dori_Selections;
                                    if (sel && typeof sel === 'object' && sel[row.color]) {
                                      doriSelType = sel[row.color];
                                    }
                                  } catch (_) { }
                                  return (
                                    <tr key={idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                                      <td style={{ padding: '10px 14px', color: 'var(--text-muted)' }}>{idx + 1}</td>
                                      <td style={{ padding: '10px 14px', fontWeight: '600' }}>
                                        {row.color}
                                        {(doriSelType || selectedDoc.Fabric) && (
                                          <span style={{ display: 'block', fontSize: '11px', color: 'var(--text-muted)', fontWeight: '400', marginTop: '2px' }}>
                                            {[doriSelType, selectedDoc.Fabric].filter(Boolean).join(' • ')}
                                          </span>
                                        )}
                                      </td>
                                      <td style={{ padding: '10px 14px', textAlign: 'right' }}>{row.totalPcs || 0}</td>
                                      <td style={{ padding: '10px 14px', textAlign: 'center' }}>PCS</td>
                                    </tr>
                                  );
                                })
                              ) : (
                                <tr style={{ borderBottom: '1px solid var(--border-color)' }}>
                                  <td style={{ padding: '10px 14px', color: 'var(--text-muted)' }}>1</td>
                                  <td style={{ padding: '10px 14px', fontWeight: '600' }}>
                                    {selectedDoc.Style || selectedDoc.Garment_Type || '—'}
                                    {selectedDoc.Fabric && (
                                      <span style={{ display: 'block', fontSize: '11px', color: 'var(--text-muted)', fontWeight: '400', marginTop: '2px' }}>
                                        {selectedDoc.Fabric}
                                      </span>
                                    )}
                                  </td>
                                  <td style={{ padding: '10px 14px', textAlign: 'right' }}>{selectedDoc.Total_Pieces || 0}</td>
                                  <td style={{ padding: '10px 14px', textAlign: 'center' }}>PCS</td>
                                </tr>
                              )
                            )}

                            {activeSubTab === 'rgp' && (
                              Array.isArray(selectedDoc.entries) && selectedDoc.entries.map((it, idx) => (
                                <tr key={idx} style={{ borderBottom: '1px solid var(--border-color)' }}>
                                  <td style={{ padding: '10px 14px', color: 'var(--text-muted)' }}>{idx + 1}</td>
                                  <td style={{ padding: '10px 14px', fontWeight: '600' }}>
                                    {it.itemDesc || `Lot No Reference: ${it.lotNo}`}
                                    {it.lotNo && it.itemDesc ? <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: '400' }}> (Lot: {it.lotNo})</span> : ''}
                                  </td>
                                  <td style={{ padding: '10px 14px', textAlign: 'right' }}>{it.qty1}</td>
                                  <td style={{ padding: '10px 14px', textAlign: 'center', textTransform: 'uppercase' }}>{it.uom || 'PCS'}</td>
                                </tr>
                              ))
                            )}
                          </tbody>
                        </table>
                      </div>
                    </div>

                    {/* Compile and Download Button */}
                    <button
                      className="btn btn-primary"
                      onClick={() => {
                        if (activeSubTab === 'po') handleDownloadPO(selectedDoc);
                        else if (activeSubTab === 'zip') handleDownloadZipPO(selectedDoc);
                        else if (activeSubTab === 'dori') handleDownloadDoriPO(selectedDoc);
                        else handleDownloadRGP(selectedDoc);
                      }}
                      disabled={downloadingId === (
                        activeSubTab === 'po' ? selectedDoc.poNumber :
                          activeSubTab === 'zip' || activeSubTab === 'dori' ? selectedDoc.Lot_Number :
                            selectedDoc.rgpNo
                      )}
                      style={{
                        width: '100%',
                        padding: '14px',
                        borderRadius: '12px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '10px',
                        fontSize: '15px',
                        fontWeight: '700',
                        cursor: 'pointer'
                      }}
                    >
                      {downloadingId === (
                        activeSubTab === 'po' ? selectedDoc.poNumber :
                          activeSubTab === 'zip' || activeSubTab === 'dori' ? selectedDoc.Lot_Number :
                            selectedDoc.rgpNo
                      ) ? (
                        <>
                          <RefreshCw className="spin-animation" size={18} />
                          <span>Generating PDF Document...</span>
                        </>
                      ) : (
                        <>
                          <Download size={18} />
                          <span>Re-Download Document PDF</span>
                        </>
                      )}
                    </button>
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '100%', color: 'var(--text-muted)', gap: '12px' }}>
                    <FileText size={48} style={{ opacity: 0.3 }} />
                    <span>Select a document from the list to view details and re-download.</span>
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* Local spinner rotation animation style */}
      <style>{`
        .spin-animation {
          animation: spin 1.2s linear infinite;
        }
        @keyframes spin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
      `}</style>
    </div>
  );
}
