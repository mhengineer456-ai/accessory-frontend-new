import React, { useState, useEffect, useMemo } from 'react';
import { getBackendUrl } from '../utils/api';
import {
  Search, RefreshCw, Package, CheckCircle2, User, Layers,
  Calendar, Printer, ArrowRight, FileText, Sparkles, AlertCircle
} from 'lucide-react';

const DEPARTMENTS = ['Stitching', 'Finishing', 'Cutting', 'Packing', 'Sampling', 'Main Store'];

const parseJsonSafe = (val) => {
  if (!val) return null;
  if (typeof val === 'object') return val;
  try {
    return JSON.parse(val);
  } catch {
    return null;
  }
};

const readResponseJsonSafe = async (res) => {
  if (!res) return null;
  const text = await res.text();
  const trimmed = (text || '').trim();
  if (!trimmed) return null;
  if (trimmed.startsWith('<')) {
    return { __isHtml: true };
  }
  try {
    return JSON.parse(trimmed);
  } catch {
    return null;
  }
};

const getPlacementsSummary = (order) => {
  const sel = parseJsonSafe(order.Selected_Placements);
  if (Array.isArray(sel) && sel.length > 0) return sel.join(', ');
  const payload = parseJsonSafe(order.zip_payload || order.dori_payload);
  if (payload && Array.isArray(payload.selectedPlacements) && payload.selectedPlacements.length > 0) {
    return payload.selectedPlacements.join(', ');
  }
  return order.Style || order.ch_style || '-';
};

export default function ZipDoriIssueView({ currentUser }) {
  const [zipOrders, setZipOrders] = useState([]);
  const [doriOrders, setDoriOrders] = useState([]);
  const [oldZipOrders, setOldZipOrders] = useState([]);
  const [oldDoriOrders, setOldDoriOrders] = useState([]);
  const [scansList, setScansList] = useState([]);
  const [scanAppList, setScanAppList] = useState([]);
  const [scannerDetailsList, setScannerDetailsList] = useState([]);
  const [issues, setIssues] = useState([]);
  const [loading, setLoading] = useState(true);
  const [syncingSheet, setSyncingSheet] = useState(false);
  const [syncStatusMsg, setSyncStatusMsg] = useState('');
  const [lastSheetSyncAt, setLastSheetSyncAt] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  // PO Selection & Filtering
  const [poTypeFilter, setPoTypeFilter] = useState('ALL'); // ALL | LATEST | ZIP | DORI | OLD_ZIP | OLD_DORI
  const [poSearch, setPoSearch] = useState('');
  const [selectedPo, setSelectedPo] = useState(null);

  // Issue Form State
  const [receiverName, setReceiverName] = useState('');
  const [department, setDepartment] = useState('Stitching');
  const [customDepartments, setCustomDepartments] = useState(() => {
    try {
      const saved = localStorage.getItem('zip_dori_custom_departments');
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [addingManualDept, setAddingManualDept] = useState(false);
  const [manualDeptInput, setManualDeptInput] = useState('');
  const [piecesIssued, setPiecesIssued] = useState('');
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [remarks, setRemarks] = useState('');

  const allDepartments = useMemo(() => {
    const merged = [...DEPARTMENTS];
    customDepartments.forEach((d) => {
      const clean = String(d || '').trim();
      if (clean && !merged.some((m) => m.toLowerCase() === clean.toLowerCase())) {
        merged.push(clean);
      }
    });
    return merged;
  }, [customDepartments]);

  const handleSaveManualDepartment = () => {
    const clean = manualDeptInput.trim();
    if (!clean) return;
    if (!allDepartments.some((d) => d.toLowerCase() === clean.toLowerCase())) {
      const updated = [...customDepartments, clean];
      setCustomDepartments(updated);
      try {
        localStorage.setItem('zip_dori_custom_departments', JSON.stringify(updated));
      } catch { /* ignore storage errors */ }
    }
    setDepartment(clean);
    setManualDeptInput('');
    setAddingManualDept(false);
  };

  // History Search & Sheet Compare/Sync
  const [historySearch, setHistorySearch] = useState('');
  const [historyTypeFilter, setHistoryTypeFilter] = useState('ALL');
  const [showCompareModal, setShowCompareModal] = useState(false);
  const [comparingSheet, setComparingSheet] = useState(false);
  const [compareResult, setCompareResult] = useState(null);
  const [syncingMissing, setSyncingMissing] = useState(false);
  const [syncFeedbackMsg, setSyncFeedbackMsg] = useState('');

  const handleCompareWithSheet = async (clearFeedback = true) => {
    setShowCompareModal(true);
    setComparingSheet(true);
    if (clearFeedback) setSyncFeedbackMsg('');
    try {
      const res = await fetch(`${getBackendUrl()}/api/zip-dori-issues/compare-sheet`, { cache: 'no-store' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || 'Failed to compare MySQL & Google Sheet.');
      }
      setCompareResult(data);
    } catch (err) {
      setCompareResult({ ok: false, error: err.message, items: [] });
    } finally {
      setComparingSheet(false);
    }
  };

  const handleSyncMissingToSheet = async (ids = null) => {
    setSyncingMissing(true);
    setSyncFeedbackMsg('');
    try {
      const res = await fetch(`${getBackendUrl()}/api/zip-dori-issues/sync-missing`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(ids ? { ids } : {})
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || data.ok === false) {
        throw new Error(data.error || 'Sync failed.');
      }
      const firstErr = Array.isArray(data.details) ? data.details.find(d => !d.ok)?.error : '';
      if (data.synced === 0 && data.failed > 0) {
        setSyncFeedbackMsg(`Sync Error: 0 of ${data.attempted} synced — ${firstErr || 'Not matched in Google Sheet.'}`);
      } else {
        setSyncFeedbackMsg(
          `Synced ${data.synced} of ${data.attempted} issue(s) to Google Sheet` +
          (data.failed > 0 ? ` (${data.failed} failed${firstErr ? `: ${firstErr}` : ''})` : '.')
        );
      }
      await handleCompareWithSheet(false);
    } catch (err) {
      setSyncFeedbackMsg(`Sync Error: ${err.message}`);
    } finally {
      setSyncingMissing(false);
    }
  };

  const fetchAllData = async () => {
    setLoading(true);
    setError('');
    try {
      const base = getBackendUrl();
      const [zipRes, doriRes, oldZipRes, oldDoriRes, issRes, scansRes, scanAppRes, scannerDetailsRes] = await Promise.all([
        fetch(`${base}/api/zip-orders`),
        fetch(`${base}/api/doori-orders`),
        fetch(`${base}/api/old-zip`).catch(() => null),
        fetch(`${base}/api/old-doori`).catch(() => null),
        fetch(`${base}/api/zip-dori-issues`),
        fetch(`${base}/api/scans`).catch(() => null),
        fetch(`${base}/api/scan-app?limit=2000`).catch(() => null),
        fetch(`${base}/api/scanner-details-app?limit=2000`).catch(() => null)
      ]);

      const [zipData, doriData, oldZipData, oldDoriData, issData, scansData, scanAppData, scannerDetailsData] = await Promise.all([
        zipRes.ok ? readResponseJsonSafe(zipRes) : [],
        doriRes.ok ? readResponseJsonSafe(doriRes) : [],
        oldZipRes && oldZipRes.ok ? readResponseJsonSafe(oldZipRes) : [],
        oldDoriRes && oldDoriRes.ok ? readResponseJsonSafe(oldDoriRes) : [],
        issRes.ok ? readResponseJsonSafe(issRes) : [],
        scansRes && scansRes.ok ? readResponseJsonSafe(scansRes) : [],
        scanAppRes && scanAppRes.ok ? readResponseJsonSafe(scanAppRes) : [],
        scannerDetailsRes && scannerDetailsRes.ok ? readResponseJsonSafe(scannerDetailsRes) : []
      ]);

      const oldZipList = Array.isArray(oldZipData)
        ? oldZipData
        : (Array.isArray(oldZipData?.records) ? oldZipData.records : []);
      const oldDoriList = Array.isArray(oldDoriData)
        ? oldDoriData
        : (Array.isArray(oldDoriData?.records) ? oldDoriData.records : []);

      const zipUpdated = oldZipData?.lastUpdatedAt ? new Date(oldZipData.lastUpdatedAt).getTime() : 0;
      const doriUpdated = oldDoriData?.lastUpdatedAt ? new Date(oldDoriData.lastUpdatedAt).getTime() : 0;
      const latestSyncTs = Math.max(zipUpdated, doriUpdated);
      if (latestSyncTs > 0) {
        setLastSheetSyncAt(new Date(latestSyncTs).toLocaleString());
      }

      setZipOrders(Array.isArray(zipData) ? zipData : []);
      setDoriOrders(Array.isArray(doriData) ? doriData : []);
      setOldZipOrders(oldZipList);
      setOldDoriOrders(oldDoriList);
      setScansList(Array.isArray(scansData) ? scansData : []);
      setScanAppList(Array.isArray(scanAppData) ? scanAppData : (Array.isArray(scanAppData?.entries) ? scanAppData.entries : []));
      setScannerDetailsList(Array.isArray(scannerDetailsData) ? scannerDetailsData : (Array.isArray(scannerDetailsData?.entries) ? scannerDetailsData.entries : []));
      setIssues(Array.isArray(issData) ? issData : []);
    } catch (err) {
      setError(err.message || 'Failed to load Zip & Dori POs.');
    } finally {
      setLoading(false);
    }
  };

  // Sync Google Sheets -> MySQL (checks updated_at/hash), then reload from MySQL DB into frontend
  const handleSyncSheets = async () => {
    setSyncingSheet(true);
    setSyncStatusMsg('');
    setError('');
    try {
      const base = getBackendUrl();
      const [zipSyncRes, doriSyncRes] = await Promise.all([
        fetch(`${base}/api/old-zip/sync`, { method: 'POST' }),
        fetch(`${base}/api/old-doori/sync`, { method: 'POST' })
      ]);
      const [zipSyncData, doriSyncData] = await Promise.all([
        readResponseJsonSafe(zipSyncRes),
        readResponseJsonSafe(doriSyncRes)
      ]);
      if (!zipSyncRes.ok && !doriSyncRes.ok) {
        throw new Error(zipSyncData?.error || doriSyncData?.error || 'Google Sheet sync failed.');
      }
      const zNew = zipSyncData?.insertedCount || 0;
      const zUpd = zipSyncData?.updatedCount || 0;
      const dNew = doriSyncData?.insertedCount || 0;
      const dUpd = doriSyncData?.updatedCount || 0;
      setSyncStatusMsg(
        `Sheet Synced to DB: Zip (+${zNew} new, ${zUpd} updated) • Dori (+${dNew} new, ${dUpd} updated)`
      );
      await fetchAllData();
      setTimeout(() => setSyncStatusMsg(''), 6000);
    } catch (err) {
      setError(err.message || 'Failed to sync Google Sheets.');
    } finally {
      setSyncingSheet(false);
    }
  };

  useEffect(() => {
    fetchAllData();
  }, []);

  // Map issued pieces per PO key (poType + poNumber + orderId)
  const issuedByPoMap = useMemo(() => {
    const map = {};
    issues.forEach((iss) => {
      const key = `${String(iss.po_type || '').toUpperCase()}::${iss.po_number || ''}::${iss.order_id || ''}`;
      map[key] = (map[key] || 0) + (Number(iss.pieces_issued) || 0);
      if (iss.po_number) {
        const poKey = `${String(iss.po_type || '').toUpperCase()}::${iss.po_number}`;
        map[poKey] = (map[poKey] || 0) + (Number(iss.pieces_issued) || 0);
      }
    });
    return map;
  }, [issues]);

  // Unified list of Zip POs + Dori POs + Old Zip + Old Dori (with Gate/Store/App scan status)
  const combinedPos = useMemo(() => {
    const checkOrderScan = (o, poNumber, lotNumber) => {
      const pKey = String(poNumber || '').trim().toLowerCase();
      const lKey = String(lotNumber || '').trim().toLowerCase();

      const matchesRef = (val) => {
        const s = String(val || '').trim().toLowerCase();
        if (!s) return false;
        if (pKey && s === pKey) return true;
        if (lKey && s === lKey) return true;
        return false;
      };

      const orderGate = String(o.Gate_Entry_Person || '').trim();
      const orderStore = String(o.Material_Received_By || '').trim();
      const orderSup = String(o.Supplier_Entry_Person || '').trim();

      const matchingScans = scansList.filter((s) => matchesRef(s.lot_number) || matchesRef(s.po_number));
      const scanGate = matchingScans.find((s) => String(s.scan_type || '').toLowerCase().includes('gate'));
      const scanStore = matchingScans.find((s) => {
        const t = String(s.scan_type || '').toLowerCase();
        return t.includes('material') || t.includes('store');
      });

      const appEntry = scanAppList.find(
        (sa) => matchesRef(sa.po_no) || matchesRef(sa.reference_no) || matchesRef(sa.lot_number)
      );
      const detailEntry = scannerDetailsList.find(
        (sd) => matchesRef(sd.po_no) || matchesRef(sd.reference_no) || matchesRef(sd.lot_number)
      );

      const gatePerson =
        orderGate ||
        scanGate?.person_name ||
        appEntry?.scanner1_person ||
        appEntry?.gate_person ||
        detailEntry?.scanner1_person ||
        detailEntry?.gate_person ||
        '';
      const storePerson =
        orderStore ||
        scanStore?.person_name ||
        appEntry?.scanner2_person ||
        appEntry?.scanner3_person ||
        appEntry?.store_person ||
        detailEntry?.scanner2_person ||
        detailEntry?.store_person ||
        '';

      const appHasFlag = Boolean(
        appEntry &&
        (appEntry.gate_scanned || appEntry.material_scanned || appEntry.store_scanned ||
          appEntry.scanner1_person || appEntry.scanner2_person || appEntry.scanner3_person ||
          appEntry.person_name)
      );
      const detailHasFlag = Boolean(
        detailEntry &&
        (detailEntry.scanner1_person || detailEntry.scanner2_person || detailEntry.person_name || detailEntry.scan_type)
      );

      const isScanned = Boolean(
        gatePerson || storePerson || orderSup || matchingScans.length > 0 || appHasFlag || detailHasFlag
      );

      const parts = [];
      if (gatePerson) parts.push(`Gate: ${gatePerson}`);
      if (storePerson) parts.push(`Store: ${storePerson}`);
      if (!parts.length && orderSup) parts.push(`Supplier: ${orderSup}`);
      if (!parts.length && isScanned) parts.push('Scanned in App/Sheet');

      const toTimeMs = (val) => {
        if (!val) return 0;
        const t = new Date(val).getTime();
        return Number.isFinite(t) ? t : 0;
      };

      const scanTimestamps = [
        ...matchingScans.map((s) => toTimeMs(s.scanned_at || s.created_at || s.timestamp || s.date)),
        toTimeMs(appEntry?.gate_scanned_at),
        toTimeMs(appEntry?.material_scanned_at),
        toTimeMs(appEntry?.store_scanned_at),
        toTimeMs(appEntry?.updated_at),
        toTimeMs(appEntry?.created_at),
        toTimeMs(appEntry?.timestamp),
        toTimeMs(detailEntry?.updated_at),
        toTimeMs(detailEntry?.created_at),
        toTimeMs(detailEntry?.timestamp),
        toTimeMs(o.Gate_Entry_Time),
        toTimeMs(o.Material_Received_Time),
        toTimeMs(o.updated_at)
      ].filter((t) => t > 0);
      const latestScanTime = scanTimestamps.length > 0 ? Math.max(...scanTimestamps) : 0;

      return {
        isScanned,
        latestScanTime,
        gatePerson,
        storePerson,
        scanLabel: isScanned ? parts.join(' • ') : 'Not Scanned'
      };
    };

    const normalizeOrder = (o, poType, isOld = false) => {
      const poNumber = o.po_number || o.PO_Number || `${isOld ? 'OLD-' : ''}${poType}-${o.Lot_Number || o.id}`;
      const lotNumber = o.Lot_Number || '';
      const totalPieces = Number(o.Total_Pieces || o.Total_Pieces_CH || 0);
      const exactKey = `${poType}::${poNumber}::${o.id}`;
      const fallbackKey = `${poType}::${poNumber}`;
      const alreadyIssued = issuedByPoMap[exactKey] ?? issuedByPoMap[fallbackKey] ?? 0;
      const remainingPieces = Math.max(0, totalPieces - alreadyIssued);

      return {
        uid: `${isOld ? 'OLD-' : ''}${poType}-${o.id}-${poNumber}`,
        orderId: o.id,
        poType,
        isOld,
        poNumber,
        lotNumber,
        version: o.version ? `V${String(o.version).replace(/^v/i, '')}` : (isOld ? 'OLD' : 'V1'),
        garmentType: o.Garment_Type || o.ch_garment || '',
        style: o.Style || o.ch_style || '',
        fabric: o.Fabric || o.ch_fabric || '',
        supplierName: o.Supplier_Name || o.Brand || '',
        issueDate: o.Issue_Date || o.Timestamp || '',
        totalPieces,
        alreadyIssued,
        remainingPieces,
        placementsSummary: getPlacementsSummary(o),
        scanInfo: checkOrderScan(o, poNumber, lotNumber),
        raw: o
      };
    };

    const zList = zipOrders.map((o) => normalizeOrder(o, 'ZIP', false));
    const dList = doriOrders.map((o) => normalizeOrder(o, 'DORI', false));
    const ozList = oldZipOrders.map((o) => normalizeOrder(o, 'ZIP', true));
    const odList = oldDoriOrders.map((o) => normalizeOrder(o, 'DORI', true));

    // Latest scanned POs first (sorted by latest scan time desc), then non-old POs by id desc, then old POs by id desc; hide already-issued POs
    const allNormalized = [...zList, ...dList, ...ozList, ...odList].filter((po) => po.alreadyIssued <= 0);
    return allNormalized.sort((a, b) => {
      const aScanned = a.scanInfo?.isScanned ? 1 : 0;
      const bScanned = b.scanInfo?.isScanned ? 1 : 0;
      if (bScanned !== aScanned) return bScanned - aScanned;

      if (aScanned && bScanned) {
        const aTime = a.scanInfo?.latestScanTime || 0;
        const bTime = b.scanInfo?.latestScanTime || 0;
        if (bTime !== aTime) return bTime - aTime;
      }

      if (a.isOld !== b.isOld) return a.isOld ? 1 : -1;
      return (b.orderId || 0) - (a.orderId || 0);
    });
  }, [zipOrders, doriOrders, oldZipOrders, oldDoriOrders, issuedByPoMap, scansList, scanAppList, scannerDetailsList]);

  const filteredPos = useMemo(() => {
    const q = poSearch.trim().toLowerCase();
    return combinedPos.filter((po) => {
      if (poTypeFilter === 'LATEST' && po.isOld) return false;
      if (poTypeFilter === 'ZIP' && (po.poType !== 'ZIP' || po.isOld)) return false;
      if (poTypeFilter === 'DORI' && (po.poType !== 'DORI' || po.isOld)) return false;
      if (poTypeFilter === 'OLD_ZIP' && !(po.poType === 'ZIP' && po.isOld)) return false;
      if (poTypeFilter === 'OLD_DORI' && !(po.poType === 'DORI' && po.isOld)) return false;
      if (!q) return true;
      return (
        String(po.poNumber).toLowerCase().includes(q) ||
        String(po.lotNumber).toLowerCase().includes(q) ||
        String(po.style).toLowerCase().includes(q) ||
        String(po.garmentType).toLowerCase().includes(q) ||
        String(po.supplierName).toLowerCase().includes(q)
      );
    });
  }, [combinedPos, poTypeFilter, poSearch]);

  const filteredIssues = useMemo(() => {
    const q = historySearch.trim().toLowerCase();
    return issues.filter((iss) => {
      if (historyTypeFilter !== 'ALL' && String(iss.po_type).toUpperCase() !== historyTypeFilter) return false;
      if (!q) return true;
      return (
        String(iss.slip_no || '').toLowerCase().includes(q) ||
        String(iss.po_number || '').toLowerCase().includes(q) ||
        String(iss.lot_number || '').toLowerCase().includes(q) ||
        String(iss.receiver_name || '').toLowerCase().includes(q) ||
        String(iss.style || '').toLowerCase().includes(q)
      );
    });
  }, [issues, historySearch, historyTypeFilter]);

  const totalPiecesIssuedAll = useMemo(
    () => issues.reduce((sum, i) => sum + (Number(i.pieces_issued) || 0), 0),
    [issues]
  );

  const handleSelectPo = (po) => {
    setSelectedPo(po);
    setPoSearch('');
    setPiecesIssued(po.remainingPieces > 0 ? String(po.remainingPieces) : String(po.totalPieces || ''));
    setSuccessMsg('');
    setError('');
  };

  const handleIssueSubmit = async (e) => {
    e.preventDefault();
    if (!selectedPo) {
      setError('Please choose a Zip PO or Dori PO first.');
      return;
    }
    if (!receiverName.trim()) {
      setError('Please enter Receiver Name.');
      return;
    }
    const qty = Number(piecesIssued);
    if (!qty || qty <= 0) {
      setError('Please enter valid pieces to issue (greater than 0).');
      return;
    }

    setSubmitting(true);
    setError('');
    setSuccessMsg('');
    try {
      const payload = {
        po_type: selectedPo.poType,
        po_number: selectedPo.poNumber,
        order_id: selectedPo.orderId,
        lot_number: selectedPo.lotNumber,
        version: selectedPo.version,
        garment_type: selectedPo.garmentType,
        style: selectedPo.style,
        fabric: selectedPo.fabric,
        supplier_name: selectedPo.supplierName,
        receiver_name: receiverName.trim(),
        department: department.trim() || 'Stitching',
        issued_by: currentUser?.name || currentUser?.username || 'Store Admin',
        issue_date: issueDate,
        pieces_issued: qty,
        total_po_pieces: selectedPo.totalPieces,
        placements_summary: selectedPo.placementsSummary,
        remarks: remarks.trim()
      };

      const res = await fetch(`${getBackendUrl()}/api/zip-dori-issues`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      const json = await readResponseJsonSafe(res);
      if (json?.__isHtml) {
        throw new Error('Backend server needs a restart so /api/zip-dori-issues is active. Please restart the backend server and try again.');
      }
      if (!res.ok) {
        throw new Error(json?.error || `Failed to save issue (HTTP ${res.status}).`);
      }

      setSuccessMsg(
        `Issued ${qty.toLocaleString()} Pcs for ${selectedPo.poType} PO (${selectedPo.poNumber}) to ${receiverName.trim()} — Slip: ${json.data?.slip_no || 'Saved'}`
      );
      setSelectedPo(null);
      setPoSearch('');
      setReceiverName('');
      setDepartment('Stitching');
      setAddingManualDept(false);
      setManualDeptInput('');
      setPiecesIssued('');
      setIssueDate(new Date().toISOString().slice(0, 10));
      setRemarks('');
      await fetchAllData();
    } catch (err) {
      setError(err.message || 'Failed to issue PO.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteIssue = async (id) => {
    if (!window.confirm('Delete this Zip/Dori issue record?')) return;
    try {
      const res = await fetch(`${getBackendUrl()}/api/zip-dori-issues/${id}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Delete failed');
      setIssues((prev) => prev.filter((item) => item.id !== id));
    } catch (err) {
      setError(err.message || 'Failed to delete issue record.');
    }
  };

  const handlePrintSlip = (iss) => {
    const win = window.open('', '_blank', 'width=760,height=640');
    if (!win) return;
    win.document.write(`
      <html>
        <head>
          <title>Zip & Dori Issue Slip - ${iss.slip_no || ''}</title>
          <style>
            body { font-family: 'Segoe UI', Arial, sans-serif; padding: 28px; color: #0f172a; }
            .card { border: 1.5px solid #cbd5e1; border-radius: 12px; padding: 22px; }
            .hdr { display: flex; justify-content: space-between; align-items: center; border-bottom: 2px solid #e2e8f0; padding-bottom: 14px; margin-bottom: 18px; }
            .badge { background: ${iss.po_type === 'DORI' ? '#fef3c7' : '#ede9fe'}; color: ${iss.po_type === 'DORI' ? '#b45309' : '#5b21b6'}; padding: 4px 12px; border-radius: 999px; font-weight: 800; font-size: 12px; }
            .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; margin-bottom: 18px; }
            .box { background: #f8fafc; padding: 10px 14px; border-radius: 8px; border: 1px solid #e2e8f0; }
            .lbl { font-size: 11px; color: #64748b; text-transform: uppercase; font-weight: 700; }
            .val { font-size: 14px; font-weight: 700; margin-top: 3px; }
            .sigs { display: flex; justify-content: space-between; margin-top: 42px; padding-top: 16px; border-top: 1px dashed #cbd5e1; font-size: 12px; font-weight: 600; color: #475569; }
          </style>
        </head>
        <body>
          <div class="card">
            <div class="hdr">
              <div>
                <h2 style="margin:0;">Zip & Dori Material Issue Slip</h2>
                <div style="font-size:12px;color:#64748b;margin-top:4px;">Slip No: <strong>${iss.slip_no || '-'}</strong></div>
              </div>
              <span class="badge">${iss.po_type || 'ZIP'} PO ISSUE</span>
            </div>
            <div class="grid">
              <div class="box"><div class="lbl">PO Number</div><div class="val">${iss.po_number || '-'} (${iss.version || 'V1'})</div></div>
              <div class="box"><div class="lbl">Lot Number</div><div class="val">#${iss.lot_number || '-'}</div></div>
              <div class="box"><div class="lbl">Receiver Name</div><div class="val">${iss.receiver_name || '-'}</div></div>
              <div class="box"><div class="lbl">Department</div><div class="val">${iss.department || '-'}</div></div>
              <div class="box"><div class="lbl">Style / Garment</div><div class="val">${iss.style || '-'} (${iss.garment_type || '-'})</div></div>
              <div class="box"><div class="lbl">Pieces Issued</div><div class="val" style="color:#2563eb;font-size:17px;">${Number(iss.pieces_issued || 0).toLocaleString()} Pcs</div></div>
              <div class="box"><div class="lbl">Issue Date</div><div class="val">${iss.issue_date || '-'}</div></div>
              <div class="box"><div class="lbl">Issued By</div><div class="val">${iss.issued_by || '-'}</div></div>
            </div>
            ${iss.placements_summary ? `<div class="box" style="margin-bottom:12px;"><div class="lbl">Placements / Items</div><div class="val">${iss.placements_summary}</div></div>` : ''}
            ${iss.remarks ? `<div class="box"><div class="lbl">Remarks</div><div class="val">${iss.remarks}</div></div>` : ''}
            <div class="sigs">
              <span>Issued By: ${iss.issued_by || 'Store'}</span>
              <span>Received By: ${iss.receiver_name || ''}</span>
              <span>Authorized Signatory</span>
            </div>
          </div>
          <script>window.onload = function(){ window.print(); };</script>
        </body>
      </html>
    `);
    win.document.close();
  };

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '70px 20px', minHeight: '60vh' }}>
        <style>{`
          @keyframes zdSpin { 0% { transform: rotate(0deg); } 100% { transform: rotate(360deg); } }
          @keyframes zdSpinRev { 0% { transform: rotate(360deg); } 100% { transform: rotate(0deg); } }
        `}</style>
        <div style={{
          width: '100%',
          maxWidth: '400px',
          padding: '32px 26px',
          borderRadius: '16px',
          backgroundColor: '#ffffff',
          border: '1px solid #bfdbfe',
          boxShadow: '0 12px 32px rgba(37, 99, 235, 0.10)',
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          textAlign: 'center',
          gap: '14px'
        }}>
          <div style={{ position: 'relative', width: '60px', height: '60px' }}>
            <div style={{ position: 'absolute', inset: 0, borderRadius: '50%', border: '4px solid #dbeafe', borderTopColor: '#2563eb', borderRightColor: '#6d28d9', animation: 'zdSpin 0.95s linear infinite' }} />
            <div style={{ position: 'absolute', inset: '10px', borderRadius: '50%', border: '3px solid transparent', borderBottomColor: '#f59e0b', animation: 'zdSpinRev 1.2s linear infinite' }} />
          </div>
          <div>
            <div style={{ fontSize: '15.5px', fontWeight: 800, color: '#0f172a' }}>Loading Zip &amp; Dori POs...</div>
            <div style={{ fontSize: '12px', color: '#64748b', marginTop: '3px' }}>Fetching all Zip POs, Dori POs &amp; issue history</div>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="animate-fade zip-dori-issue-root" style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
      {/* Top Header & Animated Material-Filling Box Track */}
      <div style={{
        borderRadius: '14px',
        overflow: 'hidden',
        border: '1.5px solid #1e3a8a',
        boxShadow: '0 4px 16px rgba(30, 58, 138, 0.14)'
      }}>
        <style>{`
          @keyframes zdConveyorScroll {
            0% { background-position: 0 0; }
            100% { background-position: 40px 0; }
          }
          @keyframes zdDropZip {
            0%, 8% { transform: translate(-22px, -18px) scale(0.75); opacity: 0; }
            18% { transform: translate(-6px, -10px) scale(1); opacity: 1; }
            34% { transform: translate(0px, 6px) scale(0.8); opacity: 0; }
            100% { transform: translate(0px, 6px) scale(0.8); opacity: 0; }
          }
          @keyframes zdDropDori {
            0%, 26% { transform: translate(20px, -18px) scale(0.75); opacity: 0; }
            36% { transform: translate(6px, -10px) scale(1); opacity: 1; }
            52% { transform: translate(0px, 6px) scale(0.8); opacity: 0; }
            100% { transform: translate(0px, 6px) scale(0.8); opacity: 0; }
          }
          @keyframes zdBoxCycle {
            0% { left: 115px; opacity: 0; transform: scale(0.9); }
            10% { left: 115px; opacity: 1; transform: scale(1); }
            54% { left: 115px; opacity: 1; transform: scale(1); }
            88% { left: calc(100% - 210px); opacity: 1; transform: scale(1); }
            96% { left: calc(100% - 190px); opacity: 0; transform: scale(0.92); }
            100% { left: calc(100% - 190px); opacity: 0; }
          }
          @keyframes zdBoxFillBar {
            0%, 15% { width: 10%; background-color: #88BDF2; }
            35% { width: 55%; background-color: #BDDDFC; }
            52%, 100% { width: 100%; background-color: #34d399; }
          }
          body.dark-theme .zip-dori-issue-root .zd-card {
            background-color: #111a2b !important;
            border-color: #334155 !important;
            color: #e2e8f0 !important;
            box-shadow: 0 4px 16px rgba(0, 0, 0, 0.35) !important;
          }
          body.dark-theme .zip-dori-issue-root .zd-kpi-label {
            color: #94a3b8 !important;
          }
          body.dark-theme .zip-dori-issue-root .zd-kpi-val,
          body.dark-theme .zip-dori-issue-root .zd-title {
            color: #f1f5f9 !important;
          }
          body.dark-theme .zip-dori-issue-root .zd-filter-bar {
            background-color: #1e293b !important;
            border-color: #334155 !important;
          }
          body.dark-theme .zip-dori-issue-root .zd-filter-btn:not(.zd-active) {
            color: #cbd5e1 !important;
          }
          body.dark-theme .zip-dori-issue-root input,
          body.dark-theme .zip-dori-issue-root select,
          body.dark-theme .zip-dori-issue-root textarea {
            background-color: #1e293b !important;
            color: #f1f5f9 !important;
            border-color: #334155 !important;
          }
          body.dark-theme .zip-dori-issue-root input::placeholder {
            color: #64748b !important;
          }
          body.dark-theme .zip-dori-issue-root table tbody tr {
            background-color: #111a2b !important;
            border-bottom-color: #1e293b !important;
          }
          body.dark-theme .zip-dori-issue-root table tbody tr:hover {
            background-color: rgba(59, 130, 246, 0.1) !important;
          }
          body.dark-theme .zip-dori-issue-root table tbody td,
          body.dark-theme .zip-dori-issue-root table tbody td div:not([style*="color: rgb(4, 120, 87)"]) {
            color: #e2e8f0 !important;
            border-bottom-color: #1e293b !important;
          }
          body.dark-theme .zip-dori-issue-root table tbody button {
            background-color: #1e293b !important;
            color: #f1f5f9 !important;
            border-color: #475569 !important;
          }
          body.dark-theme .zip-dori-issue-root .zd-select-btn {
            background-color: #1e293b !important;
            color: #f1f5f9 !important;
            border-color: #475569 !important;
          }
          body.dark-theme .zip-dori-issue-root .zd-details-box {
            background: #162238 !important;
            border-color: #334155 !important;
          }
          body.dark-theme .zip-dori-issue-root .zd-details-cell {
            background-color: #111a2b !important;
            border-color: #334155 !important;
            color: #f1f5f9 !important;
          }
        `}</style>
        <div style={{
          background: 'linear-gradient(135deg, #1e3a8a 0%, #1d4ed8 100%)',
          padding: '18px 22px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '14px'
        }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{
            width: '46px',
            height: '46px',
            borderRadius: '12px',
            backgroundColor: '#ffffff',
            border: '1.5px solid #bfdbfe',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#1e3a8a',
            boxShadow: '0 4px 12px rgba(15, 23, 42, 0.14)'
          }}>
            <Package size={22} />
          </div>
          <div>
            <h2 style={{ margin: 0, fontSize: '19px', fontWeight: 800, color: '#ffffff' }}>
              Zip &amp; Dori PO Issue
            </h2>
            <div style={{ fontSize: '12.5px', color: '#dbeafe', marginTop: '2px', fontWeight: 500 }}>
              View all Zip &amp; Dori Purchase Orders, select a PO, enter receiver name &amp; issue pieces
              {lastSheetSyncAt && (
                <span style={{ marginLeft: '10px', fontSize: '11.5px', color: '#1e3a8a', fontWeight: 700, backgroundColor: '#ffffff', padding: '2px 8px', borderRadius: '999px' }}>
                  DB Updated: {lastSheetSyncAt}
                </span>
              )}
            </div>
            {syncStatusMsg && (
              <div style={{ marginTop: '5px', fontSize: '12px', fontWeight: 700, color: '#065f46', backgroundColor: '#ecfdf5', display: 'inline-block', padding: '3px 10px', borderRadius: '8px' }}>
                {syncStatusMsg}
              </div>
            )}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={handleSyncSheets}
            disabled={syncingSheet}
            title="Check Google Sheet updated_at and sync new/updated Old Zip & Old Dori records into MySQL database"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              padding: '9px 16px',
              borderRadius: '10px',
              border: '1.5px solid #ffffff',
              backgroundColor: 'rgba(255, 255, 255, 0.88)',
              color: '#0f2942',
              fontWeight: 700,
              fontSize: '12.5px',
              cursor: syncingSheet ? 'wait' : 'pointer',
              boxShadow: '0 2px 8px rgba(15, 41, 66, 0.08)'
            }}
          >
            <RefreshCw size={14} />
            {syncingSheet ? 'Syncing Sheet...' : 'Sync Sheet'}
          </button>

          <button
            type="button"
            onClick={() => {
              setPoTypeFilter('LATEST');
              setPoSearch('');
              fetchAllData();
            }}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              padding: '9px 16px',
              borderRadius: '10px',
              border: '1.5px solid #0f2942',
              backgroundColor: '#0f2942',
              color: '#ffffff',
              fontWeight: 700,
              fontSize: '12.5px',
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(15, 41, 66, 0.18)'
            }}
          >
            <Sparkles size={14} />
            Check Latest PO
          </button>

          <button
            type="button"
            onClick={fetchAllData}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              padding: '9px 16px',
              borderRadius: '10px',
              border: '1.5px solid #ffffff',
              backgroundColor: '#ffffff',
              color: '#0f2942',
              fontWeight: 700,
              fontSize: '12.5px',
              cursor: 'pointer',
              boxShadow: '0 2px 8px rgba(15, 41, 66, 0.08)'
            }}
          >
            <RefreshCw size={14} />
            Refresh POs
          </button>
        </div>
        </div>

        {/* Animated Material Filling Box Conveyor Under Header */}
        <div style={{
          position: 'relative',
          height: '44px',
          background: 'linear-gradient(90deg, #0f2942 0%, #1e3a5f 50%, #0f2942 100%)',
          borderTop: '1px solid rgba(189, 221, 252, 0.35)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '0 18px',
          overflow: 'hidden'
        }}>
          {/* Moving Conveyor Track Line */}
          <div style={{
            position: 'absolute',
            left: '105px',
            right: '115px',
            bottom: '9px',
            height: '2px',
            backgroundImage: 'repeating-linear-gradient(90deg, rgba(189,221,252,0.4) 0px, rgba(189,221,252,0.4) 10px, transparent 10px, transparent 20px)',
            animation: 'zdConveyorScroll 1.5s linear infinite',
            pointerEvents: 'none'
          }} />

          {/* Left Badge */}
          <span style={{
            position: 'relative',
            zIndex: 2,
            fontSize: '10.5px',
            fontWeight: 700,
            color: '#BDDDFC',
            backgroundColor: 'rgba(255, 255, 255, 0.08)',
            border: '1px solid rgba(136, 189, 242, 0.35)',
            padding: '3px 10px',
            borderRadius: '999px'
          }}>
            📦 Store Pack
          </span>

          {/* Animated Box Being Filled with Zip & Dori Material and Gliding to Issue */}
          <div style={{
            position: 'absolute',
            top: '50%',
            marginTop: '-15px',
            zIndex: 3,
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            animation: 'zdBoxCycle 7s ease-in-out infinite',
            pointerEvents: 'none'
          }}>
            <div style={{ position: 'relative', width: '32px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {/* Dropping Zip & Dori Material Pills */}
              <span style={{
                position: 'absolute',
                top: '0px',
                padding: '1px 4px',
                borderRadius: '4px',
                fontSize: '7.5px',
                fontWeight: 900,
                backgroundColor: '#BDDDFC',
                color: '#0f2942',
                animation: 'zdDropZip 7s ease-in-out infinite'
              }}>
                ZIP
              </span>
              <span style={{
                position: 'absolute',
                top: '0px',
                padding: '1px 4px',
                borderRadius: '4px',
                fontSize: '7.5px',
                fontWeight: 900,
                backgroundColor: '#fde68a',
                color: '#78350f',
                animation: 'zdDropDori 7s ease-in-out infinite'
              }}>
                DORI
              </span>
              {/* Carton Box SVG */}
              <svg width="28" height="24" viewBox="0 0 28 24" fill="none">
                <path d="M3 7L8 3H20L25 7H3Z" fill="#fbbf24" stroke="#fef3c7" strokeWidth="1" />
                <rect x="3" y="7" width="22" height="14" rx="2" fill="#f59e0b" stroke="#fef3c7" strokeWidth="1" />
                <line x1="14" y1="7" x2="14" y2="21" stroke="#b45309" strokeWidth="1.2" />
              </svg>
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <span style={{ fontSize: '9.5px', fontWeight: 700, color: '#e0f2fe', whiteSpace: 'nowrap' }}>
                Filling Zip &amp; Dori ➔
              </span>
              <div style={{ width: '58px', height: '4px', borderRadius: '999px', backgroundColor: 'rgba(255,255,255,0.18)', overflow: 'hidden' }}>
                <div style={{ height: '100%', borderRadius: '999px', animation: 'zdBoxFillBar 7s ease-in-out infinite' }} />
              </div>
            </div>
          </div>

          {/* Right Badge */}
          <span style={{
            position: 'relative',
            zIndex: 2,
            fontSize: '10.5px',
            fontWeight: 700,
            color: '#a7f3d0',
            backgroundColor: 'rgba(16, 185, 129, 0.14)',
            border: '1px solid rgba(52, 211, 153, 0.35)',
            padding: '3px 10px',
            borderRadius: '999px'
          }}>
            ✓ Floor Issue
          </span>
        </div>
      </div>

      {/* KPI Strip */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px' }}>
        {[
          { label: `Zip POs (${zipOrders.length} New / ${oldZipOrders.length} Old)`, value: zipOrders.length + oldZipOrders.length },
          { label: `Dori POs (${doriOrders.length} New / ${oldDoriOrders.length} Old)`, value: doriOrders.length + oldDoriOrders.length },
          { label: 'Issue Slips Logged', value: issues.length },
          { label: 'Total Pieces Issued', value: `${totalPiecesIssuedAll.toLocaleString()} Pcs` }
        ].map((kpi, i) => (
          <div key={i} className="zd-card" style={{
            backgroundColor: '#ffffff',
            border: '1.5px solid #bfdbfe',
            borderRadius: '12px',
            padding: '14px 16px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            boxShadow: '0 3px 10px rgba(30, 58, 138, 0.06)'
          }}>
            <div>
              <div className="zd-kpi-label" style={{ fontSize: '11px', fontWeight: 700, color: '#475569', textTransform: 'uppercase' }}>{kpi.label}</div>
              <div className="zd-kpi-val" style={{ fontSize: '20px', fontWeight: 800, color: '#1e3a8a', marginTop: '4px' }}>{kpi.value}</div>
            </div>
            <div style={{ width: '8px', height: '38px', borderRadius: '999px', background: 'linear-gradient(180deg, #1e3a8a 0%, #2563eb 100%)' }} />
          </div>
        ))}
      </div>

      {error && (
        <div style={{
          padding: '12px 16px',
          borderRadius: '10px',
          backgroundColor: '#fef2f2',
          border: '1px solid #fecaca',
          color: '#b91c1c',
          fontSize: '13px',
          fontWeight: 600,
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}>
          <AlertCircle size={16} />
          {error}
        </div>
      )}

      {successMsg && (
        <div style={{
          padding: '12px 16px',
          borderRadius: '10px',
          backgroundColor: '#ecfdf5',
          border: '1px solid #a7f3d0',
          color: '#047857',
          fontSize: '13px',
          fontWeight: 700,
          display: 'flex',
          alignItems: 'center',
          gap: '8px'
        }}>
          <CheckCircle2 size={16} />
          {successMsg}
        </div>
      )}

      {/* Step 1: Search & Select Zip / Dori PO */}
      <div className="zd-card" style={{
        backgroundColor: '#ffffff',
        border: '1.5px solid #bfdbfe',
        borderRadius: '16px',
        padding: '18px 20px',
        boxShadow: '0 4px 16px rgba(30, 58, 138, 0.06)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '14px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <span style={{
              width: '28px',
              height: '28px',
              borderRadius: '50%',
              background: '#1e3a8a',
              color: '#ffffff',
              fontSize: '12.5px',
              fontWeight: 800,
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              border: '1px solid #1e3a8a'
            }}>
              1
            </span>
            <div>
              <div className="zd-title" style={{ fontSize: '15px', fontWeight: 800, color: '#1e3a8a' }}>
                Search &amp; Select Zip or Dori PO ({filteredPos.length})
              </div>
              <div style={{ fontSize: '11.5px', color: '#475569' }}>
                Search by PO number, Lot number, Style, Garment or Supplier and choose one PO to issue
              </div>
            </div>
          </div>

          <div className="zd-filter-bar" style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', padding: '4px', borderRadius: '10px' }}>
            {[
              { key: 'ALL', label: `All (${combinedPos.length})` },
              { key: 'LATEST', label: `Latest (${combinedPos.filter((p) => !p.isOld).length})` },
              { key: 'ZIP', label: `Zip PO (${combinedPos.filter((p) => p.poType === 'ZIP' && !p.isOld).length})` },
              { key: 'DORI', label: `Dori PO (${combinedPos.filter((p) => p.poType === 'DORI' && !p.isOld).length})` },
              { key: 'OLD_ZIP', label: `Old Zip (${combinedPos.filter((p) => p.poType === 'ZIP' && p.isOld).length})` },
              { key: 'OLD_DORI', label: `Old Dori (${combinedPos.filter((p) => p.poType === 'DORI' && p.isOld).length})` }
            ].map((t) => {
              const active = poTypeFilter === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  className={`zd-filter-btn ${active ? 'zd-active' : ''}`}
                  onClick={() => setPoTypeFilter(t.key)}
                  style={{
                    padding: '6px 12px',
                    borderRadius: '8px',
                    border: active ? '1px solid #1e3a8a' : '1px solid transparent',
                    cursor: 'pointer',
                    fontSize: '12px',
                    fontWeight: 700,
                    background: active ? '#1e3a8a' : 'transparent',
                    color: active ? '#ffffff' : '#475569'
                  }}
                >
                  {t.label}
                </button>
              );
            })}
          </div>
        </div>

        {/* Prominent Search Bar */}
        <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap' }}>
          <div style={{ position: 'relative', flex: '1 1 320px' }}>
            <Search size={17} style={{ position: 'absolute', left: '14px', top: '50%', transform: 'translateY(-50%)', color: '#1e3a5f' }} />
            <input
              type="text"
              value={poSearch}
              onChange={(e) => setPoSearch(e.target.value)}
              placeholder="Search PO No, Lot No (e.g. 61351, ZIP-PO-0014), Style, Garment or Supplier..."
              style={{
                width: '100%',
                padding: '12px 14px 12px 42px',
                borderRadius: '12px',
                border: '1.5px solid #88BDF2',
                backgroundColor: '#f4f9ff',
                color: '#0f2942',
                fontSize: '14px',
                fontWeight: 500,
                outline: 'none',
                boxSizing: 'border-box'
              }}
            />
          </div>
          {poSearch && (
            <button
              type="button"
              onClick={() => setPoSearch('')}
              style={{
                padding: '11px 16px',
                borderRadius: '10px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#ffffff',
                color: '#475569',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              Clear Search
            </button>
          )}
          {selectedPo && (
            <button
              type="button"
              onClick={() => setSelectedPo(null)}
              style={{
                padding: '11px 16px',
                borderRadius: '10px',
                border: '1px solid #88BDF2',
                backgroundColor: '#BDDDFC',
                color: '#0f2942',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: 'pointer'
              }}
            >
              Change Selected PO
            </button>
          )}
        </div>

        {/* PO Search Results Table */}
        {(!selectedPo || poSearch.trim().length > 0) && (
          <div style={{ maxHeight: '340px', overflowY: 'auto', borderRadius: '12px', border: '1px solid #bfdbfe' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', textAlign: 'left' }}>
              <thead>
                <tr style={{ background: '#1e3a8a', position: 'sticky', top: 0, zIndex: 2 }}>
                  <th style={{ padding: '11px 12px', color: '#ffffff', fontSize: '11px', textTransform: 'uppercase' }}>Type</th>
                  <th style={{ padding: '11px 12px', color: '#ffffff', fontSize: '11px', textTransform: 'uppercase' }}>PO No</th>
                  <th style={{ padding: '11px 12px', color: '#ffffff', fontSize: '11px', textTransform: 'uppercase' }}>Lot No</th>
                  <th style={{ padding: '11px 12px', color: '#ffffff', fontSize: '11px', textTransform: 'uppercase' }}>Style / Garment</th>
                  <th style={{ padding: '11px 12px', color: '#ffffff', fontSize: '11px', textTransform: 'uppercase' }}>Fabric / Supplier</th>
                  <th style={{ padding: '11px 12px', color: '#ffffff', fontSize: '11px', textTransform: 'uppercase' }}>Gate / Store Scan</th>
                  <th style={{ padding: '11px 12px', color: '#ffffff', fontSize: '11px', textTransform: 'uppercase', textAlign: 'right' }}>PO Pcs</th>
                  <th style={{ padding: '11px 12px', color: '#ffffff', fontSize: '11px', textTransform: 'uppercase', textAlign: 'right' }}>Remaining</th>
                  <th style={{ padding: '11px 12px', color: '#ffffff', fontSize: '11px', textTransform: 'uppercase', textAlign: 'center' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {filteredPos.length === 0 ? (
                  <tr>
                    <td colSpan="9" style={{ padding: '30px', textAlign: 'center', color: '#64748b' }}>
                      No matching Zip or Dori POs found.
                    </td>
                  </tr>
                ) : (
                  filteredPos.slice(0, 100).map((po) => {
                    const isSelected = selectedPo?.uid === po.uid;
                    const isZip = po.poType === 'ZIP';
                    return (
                      <tr
                        key={po.uid}
                        onClick={() => handleSelectPo(po)}
                        style={{
                          cursor: 'pointer',
                          backgroundColor: isSelected ? '#eff6ff' : '#ffffff',
                          borderBottom: '1px solid #f1f5f9',
                          transition: 'background-color 0.15s ease'
                        }}
                      >
                        <td style={{ padding: '10px 12px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexWrap: 'wrap' }}>
                            <span style={{
                              padding: '3px 9px',
                              borderRadius: '999px',
                              fontSize: '10.5px',
                              fontWeight: 800,
                              backgroundColor: isZip ? '#f5f3ff' : '#fffbeb',
                              color: isZip ? '#6d28d9' : '#b45309',
                              border: `1px solid ${isZip ? '#ddd6fe' : '#fde68a'}`
                            }}>
                              {po.poType}
                            </span>
                            {po.isOld && (
                              <span style={{
                                padding: '2px 6px',
                                borderRadius: '999px',
                                fontSize: '9.5px',
                                fontWeight: 800,
                                backgroundColor: '#f1f5f9',
                                color: '#475569',
                                border: '1px solid #cbd5e1'
                              }}>
                                OLD
                              </span>
                            )}
                          </div>
                        </td>
                        <td style={{ padding: '10px 12px', fontWeight: 700, color: '#0f172a', whiteSpace: 'nowrap' }}>
                          {po.poNumber}
                          <span style={{ marginLeft: '5px', fontSize: '10.5px', color: '#64748b' }}>{po.version}</span>
                        </td>
                        <td style={{ padding: '10px 12px', fontWeight: 700, color: '#1d4ed8' }}>
                          #{po.lotNumber || '-'}
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          <div style={{ fontWeight: 700, color: '#1e293b' }}>{po.style || '-'}</div>
                          <div style={{ fontSize: '11px', color: '#64748b' }}>{po.garmentType || '-'}</div>
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          <div style={{ fontWeight: 600, color: '#334155' }}>{po.fabric || '-'}</div>
                          <div style={{ fontSize: '11px', color: '#64748b' }}>{po.supplierName || '-'}</div>
                        </td>
                        <td style={{ padding: '10px 12px' }}>
                          {po.scanInfo?.isScanned ? (
                            <span style={{
                              display: 'inline-block',
                              padding: '3px 9px',
                              borderRadius: '999px',
                              fontSize: '10.5px',
                              fontWeight: 700,
                              backgroundColor: '#ecfdf5',
                              color: '#047857',
                              border: '1px solid #a7f3d0'
                            }}>
                              ✓ {po.scanInfo.scanLabel}
                            </span>
                          ) : (
                            <span style={{
                              display: 'inline-block',
                              padding: '3px 9px',
                              borderRadius: '999px',
                              fontSize: '10.5px',
                              fontWeight: 700,
                              backgroundColor: '#fef2f2',
                              color: '#dc2626',
                              border: '1px solid #fecaca'
                            }}>
                              ⚠ Not Scanned
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 700, color: '#334155' }}>
                          {po.totalPieces.toLocaleString()}
                        </td>
                        <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: 800, color: po.remainingPieces > 0 ? '#2563eb' : '#059669' }}>
                          {po.remainingPieces.toLocaleString()}
                        </td>
                        <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                          <button
                            type="button"
                            onClick={(e) => { e.stopPropagation(); handleSelectPo(po); }}
                            style={{
                              padding: '6px 14px',
                              borderRadius: '8px',
                              border: isSelected ? '1.5px solid #2563eb' : '1px solid #cbd5e1',
                              backgroundColor: isSelected ? '#2563eb' : '#ffffff',
                              color: isSelected ? '#ffffff' : '#1e293b',
                              fontSize: '11.5px',
                              fontWeight: 700,
                              cursor: 'pointer'
                            }}
                          >
                            {isSelected ? 'Selected ✓' : 'Select PO'}
                          </button>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Step 2: All Selected PO Details + Receiver Name + Department + Issue Pieces */}
      {selectedPo && (
        <div className="zd-card" style={{
          backgroundColor: '#ffffff',
          border: '1.5px solid #88BDF2',
          borderRadius: '16px',
          padding: '20px 22px',
          boxShadow: '0 8px 24px rgba(136, 189, 242, 0.18)'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', paddingBottom: '14px', borderBottom: '1.5px solid #BDDDFC', marginBottom: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span style={{
                width: '28px',
                height: '28px',
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #BDDDFC 0%, #88BDF2 100%)',
                color: '#0f2942',
                fontSize: '12.5px',
                fontWeight: 800,
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                border: '1px solid #88BDF2'
              }}>
                2
              </span>
              <div>
                <div style={{ fontSize: '15.5px', fontWeight: 800, color: '#0f2942' }}>
                  {selectedPo.poNumber} — All PO Details &amp; Material Issue
                </div>
                <div style={{ fontSize: '11.5px', color: '#475569' }}>
                  Verify complete PO details below, enter Receiver Name &amp; Department, and issue pieces
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <span style={{
                padding: '4px 12px',
                borderRadius: '999px',
                fontSize: '11.5px',
                fontWeight: 800,
                backgroundColor: '#BDDDFC',
                color: '#0f2942',
                border: '1px solid #88BDF2'
              }}>
                {selectedPo.poType} PO
              </span>
              {selectedPo.isOld && (
                <span style={{
                  padding: '4px 10px',
                  borderRadius: '999px',
                  fontSize: '11px',
                  fontWeight: 800,
                  backgroundColor: '#eef6ff',
                  color: '#1e3a5f',
                  border: '1px solid #BDDDFC'
                }}>
                  OLD RECORD
                </span>
              )}
            </div>
          </div>

          {/* Complete PO Details Grid */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
            gap: '10px',
            marginBottom: '18px',
            padding: '14px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, rgba(189, 221, 252, 0.35) 0%, rgba(136, 189, 242, 0.22) 100%)',
            border: '1px solid #BDDDFC'
          }}>
            {[
              { label: 'PO Number', value: `${selectedPo.poNumber} (${selectedPo.version})` },
              { label: 'Lot Number', value: `#${selectedPo.lotNumber || '-'}` },
              { label: 'Style', value: selectedPo.style || '-' },
              { label: 'Garment Type', value: selectedPo.garmentType || '-' },
              { label: 'Fabric', value: selectedPo.fabric || '-' },
              { label: 'Supplier / Brand', value: selectedPo.supplierName || '-' },
              { label: 'PO Date', value: selectedPo.issueDate || '-' },
              { label: 'Total PO Pieces', value: `${selectedPo.totalPieces.toLocaleString()} Pcs`, color: '#0f172a' },
              { label: 'Already Issued', value: `${selectedPo.alreadyIssued.toLocaleString()} Pcs`, color: '#b45309' },
              { label: 'Remaining Pieces', value: `${selectedPo.remainingPieces.toLocaleString()} Pcs`, color: '#2563eb' },
              {
                label: 'Gate / Store Scan',
                value: selectedPo.scanInfo?.isScanned ? `✓ ${selectedPo.scanInfo.scanLabel}` : '⚠ Not Scanned Yet',
                color: selectedPo.scanInfo?.isScanned ? '#047857' : '#dc2626'
              }
            ].map((item, idx) => (
              <div key={idx} style={{ backgroundColor: '#ffffff', padding: '9px 12px', borderRadius: '9px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '10px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.4px' }}>{item.label}</div>
                <div style={{ fontSize: '13px', fontWeight: 800, color: item.color || '#0f172a', marginTop: '3px', wordBreak: 'break-word' }}>{item.value}</div>
              </div>
            ))}
            {selectedPo.placementsSummary && selectedPo.placementsSummary !== '-' && (
              <div style={{ gridColumn: '1 / -1', backgroundColor: '#ffffff', padding: '9px 12px', borderRadius: '9px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '10px', fontWeight: 700, color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.4px' }}>Placements / Zip &amp; Dori Details</div>
                <div style={{ fontSize: '13px', fontWeight: 700, color: '#1e293b', marginTop: '3px' }}>{selectedPo.placementsSummary}</div>
              </div>
            )}
          </div>

          {/* Scan Status Info Notice (Non-blocking) */}
          {!selectedPo.scanInfo?.isScanned && (
            <div style={{
              marginBottom: '16px',
              padding: '10px 14px',
              borderRadius: '10px',
              backgroundColor: '#fffbeb',
              border: '1px solid #fde68a',
              color: '#92400e',
              fontSize: '12.5px',
              fontWeight: 700,
              display: 'flex',
              alignItems: 'center',
              gap: '8px'
            }}>
              <AlertCircle size={16} style={{ flexShrink: 0 }} />
              <span>
                Not scanned at Gate / Store yet — you can still issue this {selectedPo.poType} PO directly.
              </span>
            </div>
          )}

          {/* Issue Form */}
          <form onSubmit={handleIssueSubmit} style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
              {/* Receiver Name */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  Receiver Name <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <div style={{ position: 'relative' }}>
                  <User size={15} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
                  <input
                    type="text"
                    required
                    value={receiverName}
                    onChange={(e) => setReceiverName(e.target.value)}
                    placeholder="e.g. Ramesh Master / Tailor"
                    style={{
                      width: '100%',
                      padding: '10px 12px 10px 36px',
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      fontSize: '13.5px',
                      outline: 'none',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>
              </div>

              {/* Department */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <label style={{ fontSize: '12px', fontWeight: 700, color: '#334155' }}>
                    Department / Line <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  <button
                    type="button"
                    onClick={() => {
                      setAddingManualDept((prev) => !prev);
                      setManualDeptInput('');
                    }}
                    style={{
                      border: 'none',
                      background: 'none',
                      color: '#2563eb',
                      fontSize: '11.5px',
                      fontWeight: 700,
                      cursor: 'pointer',
                      padding: 0
                    }}
                  >
                    {addingManualDept ? 'Cancel' : '+ Add New Dept'}
                  </button>
                </div>

                {addingManualDept ? (
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <input
                      type="text"
                      value={manualDeptInput}
                      onChange={(e) => setManualDeptInput(e.target.value)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          e.preventDefault();
                          handleSaveManualDepartment();
                        }
                      }}
                      placeholder="Enter new department..."
                      autoFocus
                      style={{
                        flex: 1,
                        padding: '10px 12px',
                        borderRadius: '10px',
                        border: '1.5px solid #2563eb',
                        fontSize: '13.5px',
                        outline: 'none',
                        boxSizing: 'border-box'
                      }}
                    />
                    <button
                      type="button"
                      onClick={handleSaveManualDepartment}
                      style={{
                        padding: '0 14px',
                        borderRadius: '10px',
                        border: 'none',
                        backgroundColor: '#2563eb',
                        color: '#ffffff',
                        fontSize: '12.5px',
                        fontWeight: 700,
                        cursor: 'pointer'
                      }}
                    >
                      Add
                    </button>
                  </div>
                ) : (
                  <select
                    value={department}
                    onChange={(e) => {
                      if (e.target.value === '__ADD_MANUAL__') {
                        setAddingManualDept(true);
                        setManualDeptInput('');
                      } else {
                        setDepartment(e.target.value);
                      }
                    }}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      fontSize: '13.5px',
                      fontWeight: 600,
                      backgroundColor: '#ffffff',
                      outline: 'none',
                      boxSizing: 'border-box'
                    }}
                  >
                    {allDepartments.map((dept) => (
                      <option key={dept} value={dept}>{dept}</option>
                    ))}
                    <option value="__ADD_MANUAL__">+ Add New Department (Manual)...</option>
                  </select>
                )}
              </div>

              {/* Pieces to Issue */}
              <div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                  <label style={{ fontSize: '12px', fontWeight: 700, color: '#334155' }}>
                    Pieces to Issue <span style={{ color: '#ef4444' }}>*</span>
                  </label>
                  {selectedPo.remainingPieces > 0 && (
                    <button
                      type="button"
                      onClick={() => setPiecesIssued(String(selectedPo.remainingPieces))}
                      style={{
                        border: 'none',
                        background: 'none',
                        color: '#2563eb',
                        fontSize: '11.5px',
                        fontWeight: 700,
                        cursor: 'pointer',
                        padding: 0
                      }}
                    >
                      Fill Remaining ({selectedPo.remainingPieces})
                    </button>
                  )}
                </div>
                <input
                  type="number"
                  min="1"
                  step="any"
                  required
                  value={piecesIssued}
                  onChange={(e) => setPiecesIssued(e.target.value)}
                  placeholder="Enter pieces"
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '13.5px',
                    fontWeight: 700,
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              {/* Issue Date */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  Issue Date
                </label>
                <div style={{ position: 'relative' }}>
                  <Calendar size={14} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
                  <input
                    type="date"
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '10px 12px 10px 34px',
                      borderRadius: '10px',
                      border: '1px solid #cbd5e1',
                      fontSize: '13.5px',
                      outline: 'none',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>
              </div>
            </div>

            {/* Remarks & Submit */}
            <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-end', flexWrap: 'wrap' }}>
              <div style={{ flex: '1 1 280px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, color: '#334155', marginBottom: '6px' }}>
                  Remarks / Notes (Optional)
                </label>
                <input
                  type="text"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  placeholder="Optional floor remarks..."
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    fontSize: '13.5px',
                    outline: 'none',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                style={{
                  padding: '12px 26px',
                  borderRadius: '10px',
                  border: '1.5px solid #1e3a8a',
                  background: 'linear-gradient(135deg, #1e3a8a 0%, #1d4ed8 100%)',
                  color: '#ffffff',
                  fontSize: '14px',
                  fontWeight: 800,
                  cursor: submitting ? 'not-allowed' : 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  boxShadow: '0 4px 14px rgba(30, 58, 138, 0.25)',
                  opacity: submitting ? 0.75 : 1,
                  whiteSpace: 'nowrap'
                }}
              >
                {submitting ? 'Saving Issue...' : `Issue ${selectedPo.poType} PO Pieces`}
                <ArrowRight size={16} />
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Bottom: Zip & Dori Issue History */}
      <div className="zd-card" style={{
        backgroundColor: '#ffffff',
        border: '1.5px solid #88BDF2',
        borderRadius: '14px',
        padding: '16px',
        boxShadow: '0 4px 16px rgba(136, 189, 242, 0.14)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '12px' }}>
          <div className="zd-title" style={{ fontSize: '14.5px', fontWeight: 800, color: '#0f2942', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Layers size={17} style={{ color: '#1e3a5f' }} />
            Zip &amp; Dori Issue History ({filteredIssues.length})
          </div>

          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleCompareWithSheet}
              style={{
                padding: '7px 13px',
                borderRadius: '8px',
                border: '1px solid #1e3a8a',
                background: 'linear-gradient(135deg, #1e3a8a 0%, #1d4ed8 100%)',
                color: '#ffffff',
                fontSize: '12.5px',
                fontWeight: 700,
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px'
              }}
              title="Compare MySQL issues with Zip & Dori Google Sheets and sync missing rows"
            >
              <RefreshCw size={13} className={comparingSheet ? 'animate-spin' : ''} />
              <span>Compare &amp; Sync Sheet</span>
            </button>
            <select
              value={historyTypeFilter}
              onChange={(e) => setHistoryTypeFilter(e.target.value)}
              style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid #88BDF2', backgroundColor: '#f4f9ff', color: '#0f2942', fontSize: '12.5px', fontWeight: 600 }}
            >
              <option value="ALL">All Types</option>
              <option value="ZIP">Zip PO Only</option>
              <option value="DORI">Dori PO Only</option>
            </select>
            <input
              type="text"
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              placeholder="Search slip, PO, lot, receiver..."
              style={{ padding: '7px 12px', borderRadius: '8px', border: '1px solid #88BDF2', backgroundColor: '#f4f9ff', color: '#0f2942', fontSize: '12.5px', minWidth: '220px' }}
            />
          </div>
        </div>

        <div style={{ overflowX: 'auto', borderRadius: '10px', border: '1px solid #BDDDFC' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', textAlign: 'left' }}>
            <thead>
              <tr style={{ background: 'linear-gradient(135deg, #BDDDFC 0%, #88BDF2 100%)' }}>
                <th style={{ padding: '10px', color: '#0f2942', fontSize: '11px', textTransform: 'uppercase' }}>Slip #</th>
                <th style={{ padding: '10px', color: '#0f2942', fontSize: '11px', textTransform: 'uppercase' }}>Type</th>
                <th style={{ padding: '10px', color: '#0f2942', fontSize: '11px', textTransform: 'uppercase' }}>PO No</th>
                <th style={{ padding: '10px', color: '#0f2942', fontSize: '11px', textTransform: 'uppercase' }}>Lot / Style</th>
                <th style={{ padding: '10px', color: '#0f2942', fontSize: '11px', textTransform: 'uppercase' }}>Receiver Name</th>
                <th style={{ padding: '10px', color: '#0f2942', fontSize: '11px', textTransform: 'uppercase' }}>Department</th>
                <th style={{ padding: '10px', color: '#0f2942', fontSize: '11px', textTransform: 'uppercase', textAlign: 'right' }}>Pieces Issued</th>
                <th style={{ padding: '10px', color: '#0f2942', fontSize: '11px', textTransform: 'uppercase' }}>Date</th>
                <th style={{ padding: '10px', color: '#0f2942', fontSize: '11px', textTransform: 'uppercase', textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredIssues.length === 0 ? (
                <tr>
                  <td colSpan="9" style={{ padding: '26px', textAlign: 'center', color: '#64748b' }}>
                    No Zip or Dori PO issues recorded yet.
                  </td>
                </tr>
              ) : (
                filteredIssues.map((iss) => {
                  const isZip = String(iss.po_type).toUpperCase() === 'ZIP';
                  return (
                    <tr key={iss.id} style={{ borderBottom: '1px solid #f1f5f9' }}>
                      <td style={{ padding: '10px', fontWeight: 700, color: '#1d4ed8' }}>{iss.slip_no}</td>
                      <td style={{ padding: '10px' }}>
                        <span style={{
                          padding: '3px 9px',
                          borderRadius: '999px',
                          fontSize: '10.5px',
                          fontWeight: 800,
                          backgroundColor: isZip ? '#f5f3ff' : '#fffbeb',
                          color: isZip ? '#6d28d9' : '#b45309'
                        }}>
                          {iss.po_type}
                        </span>
                      </td>
                      <td style={{ padding: '10px', fontWeight: 700, color: '#0f172a' }}>{iss.po_number}</td>
                      <td style={{ padding: '10px' }}>
                        <div style={{ fontWeight: 700 }}>Lot #{iss.lot_number || '-'}</div>
                        <div style={{ fontSize: '11px', color: '#64748b' }}>{iss.style || iss.garment_type || '-'}</div>
                      </td>
                      <td style={{ padding: '10px', fontWeight: 700, color: '#0f172a' }}>{iss.receiver_name}</td>
                      <td style={{ padding: '10px', color: '#475569' }}>{iss.department || '-'}</td>
                      <td style={{ padding: '10px', textAlign: 'right', fontWeight: 800, color: '#047857' }}>
                        {Number(iss.pieces_issued || 0).toLocaleString()} Pcs
                      </td>
                      <td style={{ padding: '10px', color: '#64748b', whiteSpace: 'nowrap' }}>{iss.issue_date || '-'}</td>
                      <td style={{ padding: '10px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          onClick={() => handlePrintSlip(iss)}
                          title="Print Issue Slip"
                          style={{
                            padding: '5px 10px',
                            borderRadius: '6px',
                            border: '1px solid #88BDF2',
                            backgroundColor: '#BDDDFC',
                            color: '#0f2942',
                            cursor: 'pointer'
                          }}
                        >
                          <Printer size={13} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Compare MySQL vs Google Sheet & Sync Missing Modal */}
      {showCompareModal && (
        <div
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.6)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
          onClick={() => setShowCompareModal(false)}
        >
          <div
            className="zd-card"
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '14px',
              border: '1.5px solid #bfdbfe',
              maxWidth: '960px',
              width: '100%',
              maxHeight: '88vh',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              boxShadow: '0 20px 50px rgba(15, 23, 42, 0.25)'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            <div style={{
              padding: '14px 20px',
              background: 'linear-gradient(135deg, #1e3a8a 0%, #1d4ed8 100%)',
              color: '#ffffff',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              gap: '12px'
            }}>
              <div>
                <div style={{ fontSize: '15.5px', fontWeight: 800 }}>
                  Compare MySQL vs Google Sheet (Zip &amp; Dori Issues)
                </div>
                <div style={{ fontSize: '12px', color: '#dbeafe', marginTop: '2px' }}>
                  Checks ZIP ISSUED TO / DATE &amp; DORI Material Received By / Date in Google Sheets
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowCompareModal(false)}
                style={{
                  background: 'rgba(255,255,255,0.18)',
                  color: '#ffffff',
                  border: 'none',
                  borderRadius: '8px',
                  padding: '6px 12px',
                  fontWeight: 800,
                  cursor: 'pointer'
                }}
              >
                ✕ Close
              </button>
            </div>

            <div style={{ padding: '16px 20px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              {comparingSheet ? (
                <div style={{ padding: '40px', textAlign: 'center', fontWeight: 700, color: '#1e3a8a' }}>
                  Comparing MySQL records with Zip &amp; Dori Google Sheets...
                </div>
              ) : compareResult?.error ? (
                <div style={{ padding: '14px', borderRadius: '8px', background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontWeight: 700 }}>
                  {compareResult.error}
                </div>
              ) : compareResult ? (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                    <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap' }}>
                      <span style={{ padding: '5px 12px', borderRadius: '8px', background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1e3a8a', fontWeight: 800, fontSize: '12px' }}>
                        MySQL Total: {compareResult.totalMysql}
                      </span>
                      <span style={{ padding: '5px 12px', borderRadius: '8px', background: '#ecfdf5', border: '1px solid #a7f3d0', color: '#047857', fontWeight: 800, fontSize: '12px' }}>
                        ✓ Synced: {compareResult.syncedCount}
                      </span>
                      <span style={{ padding: '5px 12px', borderRadius: '8px', background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', fontWeight: 800, fontSize: '12px' }}>
                        ⚠ Missing in Sheet: {compareResult.missingCount}
                      </span>
                    </div>

                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={handleCompareWithSheet}
                        disabled={comparingSheet || syncingMissing}
                        style={{
                          padding: '7px 12px',
                          borderRadius: '8px',
                          border: '1px solid #cbd5e1',
                          background: '#ffffff',
                          color: '#0f172a',
                          fontSize: '12px',
                          fontWeight: 700,
                          cursor: 'pointer'
                        }}
                      >
                        Re-Compare
                      </button>
                      {compareResult.missingCount > 0 && (
                        <button
                          type="button"
                          onClick={() => handleSyncMissingToSheet(null)}
                          disabled={syncingMissing}
                          style={{
                            padding: '7px 16px',
                            borderRadius: '8px',
                            border: 'none',
                            background: 'linear-gradient(135deg, #16a34a 0%, #15803d 100%)',
                            color: '#ffffff',
                            fontSize: '12.5px',
                            fontWeight: 800,
                            cursor: syncingMissing ? 'not-allowed' : 'pointer'
                          }}
                        >
                          {syncingMissing ? 'Syncing Missing...' : `Sync All Missing (${compareResult.missingCount})`}
                        </button>
                      )}
                    </div>
                  </div>

                  {syncFeedbackMsg && (
                    <div style={{
                      padding: '10px 14px',
                      borderRadius: '8px',
                      background: syncFeedbackMsg.startsWith('Sync Error') ? '#fef2f2' : '#ecfdf5',
                      border: `1px solid ${syncFeedbackMsg.startsWith('Sync Error') ? '#fecaca' : '#a7f3d0'}`,
                      color: syncFeedbackMsg.startsWith('Sync Error') ? '#b91c1c' : '#047857',
                      fontSize: '12.5px',
                      fontWeight: 700
                    }}>
                      {syncFeedbackMsg}
                    </div>
                  )}

                  <div style={{ overflowX: 'auto', border: '1px solid #bfdbfe', borderRadius: '10px' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
                      <thead>
                        <tr style={{ background: '#1e3a8a', color: '#ffffff' }}>
                          <th style={{ padding: '9px 10px' }}>Slip #</th>
                          <th style={{ padding: '9px 10px' }}>Type</th>
                          <th style={{ padding: '9px 10px' }}>PO / Lot</th>
                          <th style={{ padding: '9px 10px' }}>MySQL Issued To &amp; Date</th>
                          <th style={{ padding: '9px 10px' }}>Google Sheet Value</th>
                          <th style={{ padding: '9px 10px', textAlign: 'center' }}>Status</th>
                          <th style={{ padding: '9px 10px', textAlign: 'center' }}>Sync</th>
                        </tr>
                      </thead>
                      <tbody>
                        {(compareResult.items || []).map(row => (
                          <tr key={row.id} style={{ borderBottom: '1px solid #e2e8f0' }}>
                            <td style={{ padding: '9px 10px', fontWeight: 800, color: '#1d4ed8' }}>{row.slip_no}</td>
                            <td style={{ padding: '9px 10px', fontWeight: 700 }}>{row.po_type}</td>
                            <td style={{ padding: '9px 10px' }}>
                              <div style={{ fontWeight: 700 }}>{row.po_number}</div>
                              <div style={{ fontSize: '11px', color: '#64748b' }}>Lot #{row.lot_number || '-'}</div>
                            </td>
                            <td style={{ padding: '9px 10px' }}>
                              <div style={{ fontWeight: 700 }}>{row.receiver_name}</div>
                              <div style={{ fontSize: '11px', color: '#64748b' }}>{row.issue_date} • {row.pieces_issued} Pcs</div>
                            </td>
                            <td style={{ padding: '9px 10px' }}>
                              {row.sheetFound ? (
                                row.sheetIssuedTo ? (
                                  <div>
                                    <div style={{ fontWeight: 700 }}>{row.sheetIssuedTo}</div>
                                    <div style={{ fontSize: '11px', color: '#64748b' }}>{row.sheetIssuedDate || 'No date'}</div>
                                  </div>
                                ) : (
                                  <span style={{ color: '#dc2626', fontWeight: 700 }}>Blank in Sheet</span>
                                )
                              ) : (
                                <span style={{ color: '#b45309', fontWeight: 700 }}>Row not found in Sheet</span>
                              )}
                            </td>
                            <td style={{ padding: '9px 10px', textAlign: 'center' }}>
                              {row.isSynced ? (
                                <span style={{ padding: '2px 8px', borderRadius: '999px', background: '#dcfce7', color: '#15803d', fontWeight: 800, fontSize: '11px' }}>
                                  ✓ Synced
                                </span>
                              ) : (
                                <span style={{ padding: '2px 8px', borderRadius: '999px', background: '#fee2e2', color: '#b91c1c', fontWeight: 800, fontSize: '11px' }}>
                                  ⚠ Missing
                                </span>
                              )}
                            </td>
                            <td style={{ padding: '9px 10px', textAlign: 'center' }}>
                              {!row.isSynced && (
                                <button
                                  type="button"
                                  disabled={syncingMissing}
                                  onClick={() => handleSyncMissingToSheet([row.id])}
                                  style={{
                                    padding: '4px 10px',
                                    borderRadius: '6px',
                                    border: 'none',
                                    background: '#1e3a8a',
                                    color: '#ffffff',
                                    fontSize: '11px',
                                    fontWeight: 700,
                                    cursor: syncingMissing ? 'not-allowed' : 'pointer'
                                  }}
                                >
                                  Sync
                                </button>
                              )}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : null}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
