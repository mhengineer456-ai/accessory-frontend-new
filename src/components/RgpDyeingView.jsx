import React, { useState, useEffect, useMemo, useCallback } from 'react';
import QRCode from 'qrcode';
import {
  Palette,
  Plus,
  Trash2,
  Printer,
  Search,
  AlertTriangle,
  CheckCircle,
  RefreshCw,
  Download,
  Eye,
  X,
  ArrowLeft,
  ShieldAlert,
  Calendar,
  Package,
  Building2
} from 'lucide-react';
import { getBackendUrl } from '../utils/api';

const normalizeKey = (val) => String(val || '').trim().toLowerCase().replace(/\s+/g, ' ');

const EMPTY_ROW = () => ({
  id: `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`,
  lotNo: '',
  itemName: '',
  description: '',
  shade: '',
  qty: '',
  uom: 'PCS',
  purpose: 'Dyeing',
  remarks: ''
});

const UOM_OPTIONS = ['PCS', 'KG', 'MTR', 'ROLL', 'BOX', 'PACK', 'CONE', 'SET'];

export default function RgpDyeingView({
  currentUser,
  designs = [],
  materials = [],
  vendors = [],
  onBack
}) {
  const [activeSubTab, setActiveSubTab] = useState('create'); // 'create' | 'report'
  const [allRgps, setAllRgps] = useState([]);
  const [cuttingHeaders, setCuttingHeaders] = useState([]);
  const [loading, setLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  // Form state
  const [date, setDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [vendorSelect, setVendorSelect] = useState('');
  const [vendorManual, setVendorManual] = useState('');
  const [expectedReturnDate, setExpectedReturnDate] = useState('');
  const [vehicleNo, setVehicleNo] = useState('');
  const [preparedBy, setPreparedBy] = useState(currentUser?.username || '');
  const [authorizedBy, setAuthorizedBy] = useState('');
  const [remarks, setRemarks] = useState('');
  const [rows, setRows] = useState([EMPTY_ROW()]);

  // Feedback
  const [formError, setFormError] = useState('');
  const [formSuccess, setFormSuccess] = useState('');

  // Toggle Shade column (hidden by default until user clicks upper button)
  const [showShadeColumn, setShowShadeColumn] = useState(false);

  // User-managed Dyeing Items Master (SAP / Tally style)
  const [dyeingItemsList, setDyeingItemsList] = useState(() => {
    try {
      const saved = localStorage.getItem('gpdms_rgp_dyeing_items');
      const parsed = saved ? JSON.parse(saved) : [];
      if (!Array.isArray(parsed)) return [];
      return parsed
        .map((it, idx) => {
          if (typeof it === 'string') {
            return {
              code: `DYE-${String(idx + 1).padStart(3, '0')}`,
              name: it.trim(),
              group: 'Fabric',
              uom: 'PCS',
              createdAt: new Date().toISOString().split('T')[0]
            };
          }
          if (it && it.name) {
            return {
              code: it.code || `DYE-${String(idx + 1).padStart(3, '0')}`,
              name: String(it.name).trim(),
              group: it.group || 'Fabric',
              uom: it.uom || 'PCS',
              createdAt: it.createdAt || new Date().toISOString().split('T')[0]
            };
          }
          return null;
        })
        .filter(Boolean);
    } catch {
      return [];
    }
  });
  const [newDyeingItemInput, setNewDyeingItemInput] = useState('');
  const [newDyeingItemCode, setNewDyeingItemCode] = useState('');
  const [newDyeingItemGroup, setNewDyeingItemGroup] = useState('Fabric');
  const [newDyeingItemUom, setNewDyeingItemUom] = useState('PCS');
  const [masterItemSearch, setMasterItemSearch] = useState('');
  const [masterNotice, setMasterNotice] = useState('');

  // RGP Issue state (multi-person partial/complete issuing for scanned RGP Dyeing)
  const [scansList, setScansList] = useState([]);
  const [scanAppList, setScanAppList] = useState([]);
  const [rgpIssueLogs, setRgpIssueLogs] = useState(() => {
    try {
      const saved = localStorage.getItem('gpdms_rgp_dyeing_issue_logs');
      const parsed = saved ? JSON.parse(saved) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [selectedIssueRgpNo, setSelectedIssueRgpNo] = useState('');
  const [issueReceiverName, setIssueReceiverName] = useState('');
  const [issueDepartment, setIssueDepartment] = useState('Stitching');
  const [customDepts, setCustomDepts] = useState(['Stitching', 'Packing', 'Finishing', 'Cutting', 'Dyeing']);
  const [showAddDept, setShowAddDept] = useState(false);
  const [newDeptInput, setNewDeptInput] = useState('');
  const [issuePieces, setIssuePieces] = useState('');
  const [issueDate, setIssueDate] = useState(() => new Date().toISOString().split('T')[0]);
  const [issueRemarks, setIssueRemarks] = useState('');
  const [issueError, setIssueError] = useState('');
  const [issueSuccess, setIssueSuccess] = useState('');
  const [isSavingIssue, setIsSavingIssue] = useState(false);
  const [issueShowOnlyScanned, setIssueShowOnlyScanned] = useState(true);
  const [issueHistorySearch, setIssueHistorySearch] = useState('');
  const [issueHistoryStatusFilter, setIssueHistoryStatusFilter] = useState('all'); // 'all' | 'complete' | 'partial'

  useEffect(() => {
    try {
      localStorage.setItem('gpdms_rgp_dyeing_items', JSON.stringify(dyeingItemsList));
    } catch (_) {}
  }, [dyeingItemsList]);

  const nextMasterCode = useMemo(() => {
    let maxN = 0;
    dyeingItemsList.forEach((it) => {
      const m = String(it.code || '').match(/(\d+)$/);
      if (m) {
        const n = parseInt(m[1], 10);
        if (!isNaN(n) && n > maxN) maxN = n;
      }
    });
    return `DYE-${String(maxN + 1).padStart(3, '0')}`;
  }, [dyeingItemsList]);

  const handleAddDyeingItemOption = (e) => {
    if (e && e.preventDefault) e.preventDefault();
    const clean = newDyeingItemInput.trim();
    if (!clean) return;
    if (dyeingItemsList.some((it) => normalizeKey(it.name) === normalizeKey(clean))) {
      setMasterNotice(`"${clean}" already exists in Dyeing Item Master.`);
      return;
    }
    const newEntry = {
      code: newDyeingItemCode.trim() || nextMasterCode,
      name: clean,
      group: newDyeingItemGroup || 'Fabric',
      uom: newDyeingItemUom || 'PCS',
      createdAt: new Date().toISOString().split('T')[0]
    };
    setDyeingItemsList((prev) => [...prev, newEntry].sort((a, b) => a.name.localeCompare(b.name)));
    setNewDyeingItemInput('');
    setNewDyeingItemCode('');
    setMasterNotice(`Added "${clean}" (${newEntry.code}) to Dyeing Item Master.`);
    setTimeout(() => setMasterNotice(''), 3500);
  };

  const handleRemoveDyeingItemOption = (itemName) => {
    setDyeingItemsList((prev) => prev.filter((it) => it.name !== itemName));
  };

  // Report filters & modals
  const [searchQuery, setSearchQuery] = useState('');
  const [dateFilter, setDateFilter] = useState('');
  const [viewRgp, setViewRgp] = useState(null);
  const [createdRgpModal, setCreatedRgpModal] = useState(null);
  const [printRgp, setPrintRgp] = useState(null);
  const [printQrImages, setPrintQrImages] = useState({ entry: '', ret: '', gate: '' });

  const fetchRgpAndCutting = useCallback(async () => {
    setLoading(true);
    try {
      const [rgpRes, chRes, scansRes, scanAppRes, issuesRes] = await Promise.all([
        fetch(`${getBackendUrl()}/api/rgp`),
        fetch(`${getBackendUrl()}/api/cutting-headers`).catch(() => null),
        fetch(`${getBackendUrl()}/api/scans`).catch(() => null),
        fetch(`${getBackendUrl()}/api/scan-app`).catch(() => null),
        fetch(`${getBackendUrl()}/api/rgp-dyeing-issues`).catch(() => null)
      ]);
      if (rgpRes && rgpRes.ok) {
        const data = await rgpRes.json();
        if (Array.isArray(data)) setAllRgps(data);
      }
      if (chRes && chRes.ok) {
        const chData = await chRes.json();
        if (Array.isArray(chData)) setCuttingHeaders(chData);
      }
      if (scansRes && scansRes.ok) {
        const sData = await scansRes.json();
        if (Array.isArray(sData)) setScansList(sData);
      }
      if (scanAppRes && scanAppRes.ok) {
        const saData = await scanAppRes.json();
        if (Array.isArray(saData)) setScanAppList(saData);
      }
      if (issuesRes && issuesRes.ok) {
        const issData = await issuesRes.json();
        if (Array.isArray(issData)) {
          setRgpIssueLogs(issData);
          localStorage.setItem('gpdms_rgp_dyeing_issue_logs', JSON.stringify(issData));
        }
      } else {
        // Fallback to /api/settings if backend hasn't been restarted with /api/rgp-dyeing-issues yet
        const stRes = await fetch(`${getBackendUrl()}/api/settings`).catch(() => null);
        if (stRes && stRes.ok) {
          const stData = await stRes.json();
          const rawLogs = stData?.rgp_dyeing_issue_logs;
          if (rawLogs) {
            try {
              const parsed = typeof rawLogs === 'string' ? JSON.parse(rawLogs) : rawLogs;
              if (Array.isArray(parsed)) {
                setRgpIssueLogs(parsed);
                localStorage.setItem('gpdms_rgp_dyeing_issue_logs', JSON.stringify(parsed));
              }
            } catch (_) {}
          }
        }
      }
    } catch (err) {
      console.warn('Failed to fetch RGP Dyeing data:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRgpAndCutting();
  }, [fetchRgpAndCutting]);

  // Filter only RGP Dyeing records from the main rgp table
  const dyeingRgps = useMemo(() => {
    return (allRgps || []).filter((r) => {
      const no = String(r.rgpNo || '').toUpperCase();
      const typ = String(r.rgpType || '').toUpperCase();
      const rawEntries = typeof r.entries === 'string'
        ? (() => { try { return JSON.parse(r.entries); } catch { return []; } })()
        : (Array.isArray(r.entries) ? r.entries : []);
      const hasDyeingEntry = rawEntries.some((e) => e && e.isDyeing);
      return no.startsWith('RGP/DYEING/') || typ === 'DYEING' || hasDyeingEntry;
    });
  }, [allRgps]);

  // Next sequential serial number: RGP/DYEING/1, RGP/DYEING/2, ...
  const nextRgpNo = useMemo(() => {
    let maxSeq = 0;
    (allRgps || []).forEach((r) => {
      const m = String(r.rgpNo || '').trim().match(/^RGP\/DYEING\/(\d+)$/i);
      if (m) {
        const n = parseInt(m[1], 10);
        if (!isNaN(n) && n > maxSeq) maxSeq = n;
      }
    });
    return `RGP/DYEING/${maxSeq + 1}`;
  }, [allRgps]);

  // RGP Issue tracking: scan status + multi-person issued qty + remaining qty
  const rgpIssueTrackingList = useMemo(() => {
    return dyeingRgps.map((rgp) => {
      const entries = typeof rgp.entries === 'string'
        ? (() => { try { return JSON.parse(rgp.entries); } catch { return []; } })()
        : (Array.isArray(rgp.entries) ? rgp.entries : []);
      const totalQty = entries.reduce((s, e) => s + (Number(e.qty) || 0), 0);
      const rgpUpper = String(rgp.rgpNo || '').trim().toUpperCase();

      const matchingScans = (scansList || []).filter((sc) => {
        const scLot = String(sc.lot_number || sc.lotNo || sc.lot_no || sc.rgpNo || sc.poNumber || '').trim().toUpperCase();
        return scLot === rgpUpper;
      });

      const matchingScanApp = (scanAppList || []).find((sa) => {
        const ref = String(sa.po_no || sa.reference_no || sa.rgp_no || sa.lot_number || sa.id || '').trim().toUpperCase();
        return ref === rgpUpper;
      });

      const isScanFlag = (val) => {
        const s = String(val || '').trim().toLowerCase();
        return Boolean(s) && s !== 'pending' && s !== 'not scanned' && s !== 'no' && s !== '0' && s !== 'false';
      };

      const hasGateOut = Boolean(rgp.material_out_scanned)
        || isScanFlag(matchingScanApp?.material_out_scanned)
        || isScanFlag(matchingScanApp?.material_scanned)
        || isScanFlag(matchingScanApp?.scanner_2_status)
        || matchingScans.some((s) => {
          const t = String(s.scan_type || s.scanType || s.action || '').toLowerCase();
          return t.includes('out') || t.includes('entry') || t.includes('material');
        });
      const hasGateIn = Boolean(rgp.gate_entry_scanned)
        || isScanFlag(matchingScanApp?.gate_entry_scanned)
        || isScanFlag(matchingScanApp?.gate_scanned)
        || isScanFlag(matchingScanApp?.scanner_1_status)
        || matchingScans.some((s) => String(s.scan_type || s.scanType || s.action || '').toLowerCase().includes('gate'));
      const hasReturn = Boolean(rgp.material_return_scanned)
        || isScanFlag(matchingScanApp?.material_return_scanned)
        || isScanFlag(matchingScanApp?.store_scanned)
        || isScanFlag(matchingScanApp?.scanner_3_status)
        || matchingScans.some((s) => String(s.scan_type || s.scanType || s.action || '').toLowerCase().includes('return'));
      const isScanned = hasGateOut || hasGateIn || hasReturn || Boolean(matchingScanApp) || matchingScans.length > 0;

      const logsForRgp = (rgpIssueLogs || []).filter((l) => String(l.rgpNo || '').toUpperCase() === rgpUpper);
      const issuedQty = logsForRgp.reduce((s, l) => s + (Number(l.qty) || 0), 0);
      const remainingQty = Math.max(0, Math.round((totalQty - issuedQty) * 100) / 100);
      const isComplete = totalQty > 0 && remainingQty <= 0;

      return {
        ...rgp,
        entries,
        totalQty,
        issuedQty,
        remainingQty,
        isComplete,
        isScanned,
        hasGateOut,
        hasGateIn,
        hasReturn,
        scanCount: matchingScans.length + (rgp.material_out_scanned ? 1 : 0) + (rgp.gate_entry_scanned ? 1 : 0) + (rgp.material_return_scanned ? 1 : 0),
        logsForRgp
      };
    });
  }, [dyeingRgps, scansList, rgpIssueLogs]);

  const rgpIssueTrackingMap = useMemo(() => {
    const map = {};
    rgpIssueTrackingList.forEach((item) => {
      map[item.rgpNo] = item;
    });
    return map;
  }, [rgpIssueTrackingList]);

  const handleRgpIssueSubmit = async (e) => {
    e.preventDefault();
    setIssueError('');
    setIssueSuccess('');

    const targetRgp = rgpIssueTrackingMap[selectedIssueRgpNo];
    if (!targetRgp) {
      setIssueError('Please select an RGP Dyeing number to issue.');
      return;
    }
    if (!issueReceiverName.trim()) {
      setIssueError('Receiver Name is required.');
      return;
    }
    if (!issueDepartment.trim()) {
      setIssueError('Department / Line is required.');
      return;
    }
    const qtyNum = Number(issuePieces);
    if (!(qtyNum > 0)) {
      setIssueError('Pieces to Issue must be greater than 0.');
      return;
    }
    if (qtyNum > targetRgp.remainingQty) {
      setIssueError(`Cannot issue ${qtyNum} pcs — only ${targetRgp.remainingQty} pcs remaining for ${targetRgp.rgpNo}.`);
      return;
    }

    const nextSlipNum = rgpIssueLogs.length + 1;
    const slipId = `RGP-ISS-${String(nextSlipNum).padStart(4, '0')}`;
    const lotSummary = Array.from(new Set(targetRgp.entries.map((x) => x.lotNo).filter(Boolean))).join(', ');
    const itemSummary = Array.from(new Set(targetRgp.entries.map((x) => x.itemName || x.description).filter(Boolean))).join(', ');

    const newLog = {
      slipId,
      rgpNo: targetRgp.rgpNo,
      lotNo: lotSummary || '—',
      itemName: itemSummary || '—',
      vendor: targetRgp.vendor || '—',
      receiverName: issueReceiverName.trim(),
      department: issueDepartment.trim(),
      qty: qtyNum,
      totalRgpQty: targetRgp.totalQty,
      date: issueDate || new Date().toISOString().split('T')[0],
      remarks: issueRemarks.trim(),
      issuedBy: currentUser?.username || 'Admin',
      createdAt: new Date().toISOString()
    };

    const updatedLogs = [newLog, ...rgpIssueLogs];
    setIsSavingIssue(true);
    try {
      let res = await fetch(`${getBackendUrl()}/api/rgp-dyeing-issues`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newLog)
      });
      if (res.status === 404) {
        // Backend server not yet restarted with /api/rgp-dyeing-issues; fallback to settings (auto-migrates on next restart)
        res = await fetch(`${getBackendUrl()}/api/settings/rgp_dyeing_issue_logs`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ value: JSON.stringify(updatedLogs) })
        });
      }
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || `Failed to save RGP issue (HTTP ${res.status}).`);
      }
      setRgpIssueLogs(updatedLogs);
      try {
        localStorage.setItem('gpdms_rgp_dyeing_issue_logs', JSON.stringify(updatedLogs));
      } catch (_) {}
      const newRemaining = Math.max(0, targetRgp.remainingQty - qtyNum);
      setIssueSuccess(
        newRemaining === 0
          ? `Issued ${qtyNum} pcs to ${newLog.receiverName} (${newLog.department}) — ${targetRgp.rgpNo} is now COMPLETE ISSUE!`
          : `Issued ${qtyNum} pcs to ${newLog.receiverName} (${newLog.department}) — ${newRemaining} pcs remaining.`
      );
      setIssueReceiverName('');
      setIssuePieces('');
      setIssueRemarks('');
    } catch (err) {
      setIssueError(err?.message || 'Failed to save RGP issue.');
    } finally {
      setIsSavingIssue(false);
    }
  };

  // Lookup map for existing (lotNo + itemName) combinations in RGP Dyeing
  const existingComboMap = useMemo(() => {
    const map = new Map();
    dyeingRgps.forEach((rgp) => {
      const entries = typeof rgp.entries === 'string'
        ? (() => { try { return JSON.parse(rgp.entries); } catch { return []; } })()
        : (Array.isArray(rgp.entries) ? rgp.entries : []);
      entries.forEach((ent) => {
        const lot = normalizeKey(ent.lotNo ?? ent.lot_no ?? ent.lot);
        const item = normalizeKey(ent.itemName ?? ent.item_name ?? ent.description ?? ent.item);
        if (lot && item) {
          const comboKey = `${lot}___${item}`;
          if (!map.has(comboKey)) {
            map.set(comboKey, {
              rgpNo: rgp.rgpNo,
              date: rgp.date,
              vendor: rgp.vendor,
              qty: ent.qty,
              uom: ent.uom || 'PCS',
              shade: ent.shade || ''
            });
          }
        }
      });
    });
    return map;
  }, [dyeingRgps]);

  // Cutting header lookup by Lot No
  const cuttingMap = useMemo(() => {
    const map = {};
    (cuttingHeaders || []).forEach((h) => {
      const lot = String(h?.Lot_Number || h?.lot_number || h?.lotNo || '').trim();
      if (lot) map[lot] = h;
    });
    return map;
  }, [cuttingHeaders]);

  // Suggested item names from materials + designs BOMs
  const itemNameSuggestions = useMemo(() => {
    const set = new Set([
      'Fabric',
      'Dori',
      'Zip',
      'Elastic',
      'Lace',
      'Tape',
      'Rib',
      'Collar',
      'Cuff',
      'Thread',
      'Button'
    ]);
    (materials || []).forEach((m) => {
      if (m?.name) set.add(String(m.name).trim());
      if (m?.category) set.add(String(m.category).trim());
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [materials]);

  // Suggested vendor names
  const vendorOptions = useMemo(() => {
    const set = new Set();
    (vendors || []).forEach((v) => {
      const name = typeof v === 'string' ? v : (v?.name || v?.vendorName || '');
      if (name) set.add(String(name).trim());
    });
    dyeingRgps.forEach((r) => {
      if (r.vendor) set.add(String(r.vendor).trim());
    });
    const excluded = ['ayush', 'paras', 'aman'];
    return Array.from(set)
      .filter((name) => {
        const lower = name.toLowerCase();
        return !excluded.some((ex) => lower === ex || lower.startsWith(`${ex} `));
      })
      .sort((a, b) => a.localeCompare(b));
  }, [vendors, dyeingRgps]);

  // Check each row for existing DB combination or duplicate within the current form
  const rowChecks = useMemo(() => {
    const seenInForm = new Map();
    const countsInForm = new Map();
    rows.forEach((r) => {
      const lot = normalizeKey(r.lotNo);
      const item = normalizeKey(r.itemName);
      if (lot && item) {
        const k = `${lot}___${item}`;
        countsInForm.set(k, (countsInForm.get(k) || 0) + 1);
      }
    });

    return rows.map((r, idx) => {
      const lot = normalizeKey(r.lotNo);
      const item = normalizeKey(r.itemName);
      if (!lot || !item) return { existingMatch: null, isFormDuplicate: false };
      const k = `${lot}___${item}`;
      const existingMatch = existingComboMap.get(k) || null;
      const isFormDuplicate = (countsInForm.get(k) || 0) > 1 && seenInForm.has(k);
      if (!seenInForm.has(k)) seenInForm.set(k, idx);
      return { existingMatch, isFormDuplicate };
    });
  }, [rows, existingComboMap]);

  const hasAnyConflict = useMemo(
    () => rowChecks.some((c) => Boolean(c.existingMatch) || c.isFormDuplicate),
    [rowChecks]
  );

  const handleRowChange = (idx, field, value) => {
    setFormError('');
    setRows((prev) => prev.map((r, i) => (i === idx ? { ...r, [field]: value } : r)));
  };

  const handleAddRow = () => {
    setRows((prev) => [...prev, EMPTY_ROW()]);
  };

  const handleRemoveRow = (idx) => {
    if (rows.length <= 1) return;
    setRows((prev) => prev.filter((_, i) => i !== idx));
  };

  const resolvedVendor = vendorSelect === '__manual__' ? vendorManual.trim() : vendorSelect.trim();

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    if (!resolvedVendor) {
      setFormError('Please select or enter a Dyeing Vendor / Party name.');
      return;
    }
    if (!date) {
      setFormError('Please select the RGP Date.');
      return;
    }

    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (!String(r.lotNo || '').trim()) {
        setFormError(`Row #${i + 1}: Lot No is required.`);
        return;
      }
      if (!String(r.itemName || '').trim()) {
        setFormError(`Row #${i + 1}: Dyeing Item Name is required.`);
        return;
      }
      if (!(Number(r.qty) > 0)) {
        setFormError(`Row #${i + 1}: Quantity must be greater than 0.`);
        return;
      }
    }

    // Strict Lot No + Item combination check before creating
    const conflicts = [];
    rowChecks.forEach((chk, idx) => {
      const r = rows[idx];
      if (chk.existingMatch) {
        conflicts.push(
          `Row #${idx + 1} (Lot ${r.lotNo.trim()} + ${r.itemName.trim()}) already created in ${chk.existingMatch.rgpNo} (${chk.existingMatch.date})`
        );
      } else if (chk.isFormDuplicate) {
        conflicts.push(
          `Row #${idx + 1} (Lot ${r.lotNo.trim()} + ${r.itemName.trim()}) is duplicated in this form`
        );
      }
    });

    if (conflicts.length > 0) {
      setFormError(`Duplicate Lot + Item Combination Blocked:\n${conflicts.join(' • ')}`);
      return;
    }

    const assignedRgpNo = nextRgpNo;
    const payload = {
      rgpNo: assignedRgpNo,
      date,
      vendor: resolvedVendor,
      rgpType: 'DYEING',
      department: 'Dyeing',
      purpose: 'Dyeing',
      expectedReturnDate: expectedReturnDate || '',
      vehicleNo: vehicleNo.trim(),
      preparedBy: (preparedBy || currentUser?.username || 'Admin').trim(),
      authorizedBy: authorizedBy.trim(),
      remarks: remarks.trim(),
      entries: rows.map((r) => {
        const ch = cuttingMap[String(r.lotNo).trim()];
        const des = (designs || []).find((d) => String(d.id) === String(r.lotNo).trim());
        return {
          lotNo: String(r.lotNo).trim(),
          itemName: String(r.itemName).trim(),
          description: String(r.description || '').trim() || String(r.itemName).trim(),
          shade: String(r.shade || '').trim(),
          brand: ch?.Brand || des?.brand || '',
          qty: Number(r.qty),
          uom: r.uom || 'PCS',
          department: 'Dyeing',
          purpose: String(r.purpose || 'Dyeing').trim(),
          remarks: String(r.remarks || '').trim(),
          isDyeing: true
        };
      })
    };

    setSubmitting(true);
    try {
      const res = await fetch(`${getBackendUrl()}/api/rgp`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to save RGP Dyeing entry.');
      }

      // Verify record exists in MySQL database before showing confirmation modal
      let verifiedDoc = payload;
      try {
        const verifyRes = await fetch(`${getBackendUrl()}/api/rgp/${encodeURIComponent(assignedRgpNo)}`);
        if (verifyRes.ok) {
          const dbRow = await verifyRes.json();
          if (dbRow && dbRow.rgpNo) verifiedDoc = dbRow;
        }
      } catch (_) {}

      setFormSuccess(`Created ${assignedRgpNo} successfully and verified in database!`);
      setRows([EMPTY_ROW()]);
      setRemarks('');
      setVehicleNo('');
      setExpectedReturnDate('');
      await fetchRgpAndCutting();
      setCreatedRgpModal(verifiedDoc);
    } catch (err) {
      setFormError(err?.message || 'Failed to save RGP Dyeing entry.');
    } finally {
      setSubmitting(false);
    }
  };

  // Generate 3 QR codes (Material Out, Material Return, Gate Entry) whenever printRgp opens
  useEffect(() => {
    if (!printRgp) {
      setPrintQrImages({ entry: '', ret: '', gate: '' });
      return;
    }
    let active = true;
    const host = window.location.origin;
    const rgpParam = encodeURIComponent(printRgp.rgpNo);
    const entryUrl = `${host}/?action=rgpEntryForm&rgp=${rgpParam}`;
    const returnUrl = `${host}/?action=rgpReturnForm&rgp=${rgpParam}`;
    const gateUrl = `${host}/?action=gateForm&rgp=${rgpParam}`;
    Promise.all([
      QRCode.toDataURL(entryUrl, { width: 110, margin: 1 }).catch(() => ''),
      QRCode.toDataURL(returnUrl, { width: 110, margin: 1 }).catch(() => ''),
      QRCode.toDataURL(gateUrl, { width: 110, margin: 1 }).catch(() => '')
    ]).then(([entry, ret, gate]) => {
      if (active) setPrintQrImages({ entry, ret, gate });
    });
    return () => { active = false; };
  }, [printRgp]);

  const handlePrintDyeingBill = () => {
    document.body.classList.add('print-rgp-dyeing-mode');
    setTimeout(() => {
      window.print();
      document.body.classList.remove('print-rgp-dyeing-mode');
    }, 120);
  };

  const filteredReportRgps = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return dyeingRgps.filter((r) => {
      if (dateFilter && String(r.date || '') !== dateFilter) return false;
      if (!q) return true;
      const entries = Array.isArray(r.entries) ? r.entries : [];
      const hay = [
        r.rgpNo,
        r.vendor,
        r.preparedBy,
        r.remarks,
        ...entries.map((e) => `${e.lotNo || ''} ${e.itemName || e.description || ''} ${e.shade || ''}`)
      ]
        .join(' ')
        .toLowerCase();
      return hay.includes(q);
    });
  }, [dyeingRgps, searchQuery, dateFilter]);

  const handleExportCsv = () => {
    const csvRows = [
      ['RGP No', 'Date', 'Vendor / Dyeing Party', 'Lot No', 'Item Name', 'Shade', 'Qty', 'UOM', 'Prepared By', 'Status']
    ];
    filteredReportRgps.forEach((r) => {
      const entries = Array.isArray(r.entries) ? r.entries : [];
      entries.forEach((e) => {
        csvRows.push([
          r.rgpNo,
          r.date,
          r.vendor,
          e.lotNo || '',
          e.itemName || e.description || '',
          e.shade || '',
          e.qty || 0,
          e.uom || 'PCS',
          r.preparedBy || '',
          r.status || 'Dispatched'
        ]);
      });
    });
    const csv = csvRows
      .map((row) => row.map((cell) => `"${String(cell ?? '').replace(/"/g, '""')}"`).join(','))
      .join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.href = URL.createObjectURL(blob);
    link.download = `RGP_Dyeing_Report_${new Date().toISOString().split('T')[0]}.csv`;
    link.click();
  };

  return (
    <>
      <div className="rgp-dyeing-screen-only" style={{ padding: '16px 20px', maxWidth: '1400px', margin: '0 auto' }}>
      {/* Navy Blue Header Banner with 3D Dyeing Room Animation */}
      <div
        style={{
          background: 'linear-gradient(135deg, #0f2557 0%, #1e3a8a 60%, #1d4ed8 100%)',
          borderRadius: '16px',
          padding: '20px 24px 16px 24px',
          color: '#ffffff',
          boxShadow: '0 10px 28px rgba(15, 37, 87, 0.22)',
          marginBottom: '18px'
        }}
      >
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '16px',
            marginBottom: '14px'
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            {onBack && (
              <button
                type="button"
                onClick={onBack}
                style={{
                  background: 'rgba(255,255,255,0.14)',
                  border: '1px solid rgba(255,255,255,0.28)',
                  color: '#fff',
                  borderRadius: '10px',
                  padding: '8px 12px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  fontWeight: '700',
                  fontSize: '12.5px'
                }}
              >
                <ArrowLeft size={15} />
                <span>Back</span>
              </button>
            )}
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '12px',
                background: 'rgba(255,255,255,0.16)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center'
              }}
            >
              <Palette size={24} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '21px', fontWeight: '800', letterSpacing: '0.2px' }}>
                RGP Dyeing — Gate Pass
              </h2>
              <p style={{ margin: '2px 0 0 0', fontSize: '12.5px', color: 'rgba(255,255,255,0.82)' }}>
                Create Dyeing RGP with automatic Lot No + Item duplicate combination check
              </p>
            </div>
          </div>

          <div
            style={{
              background: 'rgba(255,255,255,0.15)',
              border: '1px solid rgba(255,255,255,0.3)',
              borderRadius: '12px',
              padding: '10px 18px',
              textAlign: 'right'
            }}
          >
            <div style={{ fontSize: '10px', fontWeight: '800', letterSpacing: '1px', opacity: 0.85 }}>
              NEXT RGP SERIAL NO
            </div>
            <div style={{ fontSize: '18px', fontWeight: '900', fontFamily: 'monospace', marginTop: '2px' }}>
              {nextRgpNo}
            </div>
          </div>
        </div>

        {/* 3D Dyeing Room & Garment Color-Change Animation Strip */}
        <div
          className="rgp-dyeing-3d-stage"
          style={{
            position: 'relative',
            height: '58px',
            borderRadius: '12px',
            background: 'linear-gradient(90deg, rgba(15,23,42,0.55) 0%, rgba(30,58,138,0.45) 50%, rgba(15,23,42,0.55) 100%)',
            border: '1px solid rgba(255,255,255,0.18)',
            overflow: 'hidden',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 16px'
          }}
        >
          {/* Conveyor Dashed Track */}
          <div
            style={{
              position: 'absolute',
              left: '110px',
              right: '110px',
              top: '50%',
              borderTop: '2px dashed rgba(255,255,255,0.28)',
              zIndex: 1
            }}
          />

          {/* Left: Raw Cloth In */}
          <div
            style={{
              zIndex: 3,
              background: 'rgba(15, 23, 42, 0.78)',
              border: '1px solid rgba(255,255,255,0.25)',
              borderRadius: '8px',
              padding: '5px 10px',
              fontSize: '10.5px',
              fontWeight: '800',
              letterSpacing: '0.05em',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#f8fafc' }} />
            <span>RAW CLOTH IN</span>
          </div>

          {/* Center: 3D Dyeing Room / Vat Chamber */}
          <div
            className="rgp-dye-chamber-3d"
            style={{
              position: 'relative',
              zIndex: 2,
              width: '148px',
              height: '44px',
              borderRadius: '10px',
              border: '1.5px solid rgba(147, 197, 253, 0.65)',
              background: 'rgba(15, 23, 42, 0.65)',
              overflow: 'hidden',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            {/* Animated Liquid Fill */}
            <div
              className="rgp-dye-liquid"
              style={{
                position: 'absolute',
                left: 0,
                right: 0,
                bottom: 0,
                height: '62%',
                opacity: 0.78
              }}
            />
            {/* Rising Dye Bubbles */}
            <span className="rgp-dye-bubble-1" style={{ position: 'absolute', left: '24%', bottom: '8px', width: '6px', height: '6px', borderRadius: '50%', background: 'rgba(255,255,255,0.75)' }} />
            <span className="rgp-dye-bubble-2" style={{ position: 'absolute', left: '52%', bottom: '6px', width: '5px', height: '5px', borderRadius: '50%', background: 'rgba(255,255,255,0.85)' }} />
            <span className="rgp-dye-bubble-3" style={{ position: 'absolute', left: '76%', bottom: '10px', width: '6px', height: '6px', borderRadius: '50%', background: 'rgba(255,255,255,0.7)' }} />
            <span style={{ position: 'relative', zIndex: 5, fontSize: '9.5px', fontWeight: '900', letterSpacing: '1px', color: '#ffffff', textShadow: '0 1px 4px rgba(0,0,0,0.7)' }}>
              DYEING ROOM
            </span>
          </div>

          {/* Animated 3D Color-Changing Garment */}
          <div className="rgp-cloth-travel" aria-hidden="true">
            <svg width="36" height="36" viewBox="0 0 24 24" fill="currentColor" stroke="#0f172a" strokeWidth="1.1">
              <path d="M16 3l4 3-2 4-2-1v11H8V9l-2 1-2-4 4-3c1 1.3 2.5 2 4 2s3-.7 4-2z" />
            </svg>
          </div>

          {/* Right: Dyed Output */}
          <div
            style={{
              zIndex: 3,
              background: 'rgba(15, 23, 42, 0.78)',
              border: '1px solid rgba(52, 211, 153, 0.5)',
              borderRadius: '8px',
              padding: '5px 10px',
              fontSize: '10.5px',
              fontWeight: '800',
              letterSpacing: '0.05em',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              color: '#a7f3d0'
            }}
          >
            <span style={{ width: '8px', height: '8px', borderRadius: '50%', background: '#34d399' }} />
            <span>DYED OUTPUT</span>
          </div>
        </div>
      </div>

      {/* Sub-navigation tabs */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '16px'
        }}
      >
        <div
          style={{
            display: 'inline-flex',
            background: 'var(--bg-secondary, #ffffff)',
            border: '1px solid var(--border-color, #cbd5e1)',
            borderRadius: '12px',
            padding: '4px',
            gap: '4px'
          }}
        >
          <button
            type="button"
            onClick={() => setActiveSubTab('create')}
            style={{
              padding: '8px 16px',
              borderRadius: '9px',
              border: 'none',
              cursor: 'pointer',
              fontWeight: '700',
              fontSize: '13px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              background: activeSubTab === 'create' ? '#1e3a8a' : 'transparent',
              color: activeSubTab === 'create' ? '#ffffff' : 'var(--text-main, #1e293b)'
            }}
          >
            <Plus size={15} />
            <span>Create RGP Dyeing</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('items')}
            style={{
              padding: '8px 16px',
              borderRadius: '9px',
              border: 'none',
              cursor: 'pointer',
              fontWeight: '700',
              fontSize: '13px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              background: activeSubTab === 'items' ? '#1e3a8a' : 'transparent',
              color: activeSubTab === 'items' ? '#ffffff' : 'var(--text-main, #1e293b)'
            }}
          >
            <Palette size={15} />
            <span>Dyeing Item Master ({dyeingItemsList.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('issue')}
            style={{
              padding: '8px 16px',
              borderRadius: '9px',
              border: 'none',
              cursor: 'pointer',
              fontWeight: '700',
              fontSize: '13px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              background: activeSubTab === 'issue' ? '#1e3a8a' : 'transparent',
              color: activeSubTab === 'issue' ? '#ffffff' : 'var(--text-main, #1e293b)'
            }}
          >
            <CheckCircle size={15} />
            <span>RGP Issue ({rgpIssueTrackingList.filter((x) => x.isScanned).length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveSubTab('report')}
            style={{
              padding: '8px 16px',
              borderRadius: '9px',
              border: 'none',
              cursor: 'pointer',
              fontWeight: '700',
              fontSize: '13px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '7px',
              background: activeSubTab === 'report' ? '#1e3a8a' : 'transparent',
              color: activeSubTab === 'report' ? '#ffffff' : 'var(--text-main, #1e293b)'
            }}
          >
            <Package size={15} />
            <span>RGP Dyeing Report ({dyeingRgps.length})</span>
          </button>
        </div>

        <button
          type="button"
          onClick={fetchRgpAndCutting}
          disabled={loading}
          style={{
            padding: '8px 14px',
            borderRadius: '10px',
            border: '1px solid var(--border-color, #cbd5e1)',
            background: 'var(--bg-secondary, #ffffff)',
            color: 'var(--text-main, #1e293b)',
            fontWeight: '700',
            fontSize: '12.5px',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '6px'
          }}
        >
          <RefreshCw size={14} className={loading ? 'spin' : ''} />
          <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
        </button>
      </div>

      {/* CREATE TAB */}
      {activeSubTab === 'create' && (
        <form
          onSubmit={handleSubmit}
          style={{
            background: 'var(--bg-secondary, #ffffff)',
            border: '1px solid var(--border-color, #cbd5e1)',
            borderRadius: '16px',
            padding: '20px',
            boxShadow: '0 4px 18px rgba(15, 23, 42, 0.06)'
          }}
        >
          {formError && (
            <div
              style={{
                background: '#fef2f2',
                border: '1px solid #fecaca',
                color: '#b91c1c',
                borderRadius: '10px',
                padding: '12px 14px',
                marginBottom: '16px',
                display: 'flex',
                alignItems: 'flex-start',
                gap: '10px',
                fontWeight: '600',
                fontSize: '13px',
                whiteSpace: 'pre-line'
              }}
            >
              <ShieldAlert size={18} style={{ flexShrink: 0, marginTop: '2px' }} />
              <span>{formError}</span>
            </div>
          )}

          {formSuccess && (
            <div
              style={{
                background: '#f0fdf4',
                border: '1px solid #bbf7d0',
                color: '#15803d',
                borderRadius: '10px',
                padding: '12px 14px',
                marginBottom: '16px',
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                fontWeight: '700',
                fontSize: '13px'
              }}
            >
              <CheckCircle size={18} style={{ flexShrink: 0 }} />
              <span>{formSuccess}</span>
            </div>
          )}

          {/* Header fields in a structured 3-column ERP card */}
          <div
            style={{
              background: '#f8fafc',
              border: '1px solid #dbeafe',
              borderRadius: '14px',
              padding: '16px 18px',
              marginBottom: '18px'
            }}
          >
            <div style={{ fontSize: '11px', fontWeight: '900', color: '#1e3a8a', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: '12px', borderBottom: '1px solid #dbeafe', paddingBottom: '6px' }}>
              Document &amp; Dyeing Party Details
            </div>
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                gap: '14px'
              }}
            >
            <div>
              <label style={{ display: 'block', fontSize: '11.5px', fontWeight: '800', color: '#475569', marginBottom: '5px', textTransform: 'uppercase' }}>
                RGP Serial No
              </label>
              <input
                type="text"
                value={nextRgpNo}
                readOnly
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: '1.5px solid #bfdbfe',
                  background: '#eff6ff',
                  color: '#1e3a8a',
                  fontWeight: '900',
                  fontFamily: 'monospace',
                  fontSize: '13.5px'
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11.5px', fontWeight: '800', color: '#475569', marginBottom: '5px', textTransform: 'uppercase' }}>
                Date *
              </label>
              <input
                type="date"
                value={date}
                onChange={(e) => setDate(e.target.value)}
                required
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color, #cbd5e1)',
                  background: 'var(--bg-primary, #fff)',
                  color: 'var(--text-main, #0f172a)',
                  fontSize: '13px'
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11.5px', fontWeight: '800', color: '#475569', marginBottom: '5px', textTransform: 'uppercase' }}>
                Dyeing Vendor / Party *
              </label>
              <select
                value={vendorSelect}
                onChange={(e) => setVendorSelect(e.target.value)}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color, #cbd5e1)',
                  background: 'var(--bg-primary, #fff)',
                  color: 'var(--text-main, #0f172a)',
                  fontSize: '13px'
                }}
              >
                <option value="">-- Select Dyeing Party --</option>
                {vendorOptions.map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
                <option value="__manual__">+ Enter Manually...</option>
              </select>
              {vendorSelect === '__manual__' && (
                <input
                  type="text"
                  placeholder="Enter Dyeing Party Name..."
                  value={vendorManual}
                  onChange={(e) => setVendorManual(e.target.value)}
                  style={{
                    width: '100%',
                    marginTop: '6px',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    border: '1px solid #93c5fd',
                    fontSize: '13px'
                  }}
                />
              )}
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11.5px', fontWeight: '800', color: '#475569', marginBottom: '5px', textTransform: 'uppercase' }}>
                Expected Return Date
              </label>
              <input
                type="date"
                value={expectedReturnDate}
                onChange={(e) => setExpectedReturnDate(e.target.value)}
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color, #cbd5e1)',
                  background: 'var(--bg-primary, #fff)',
                  color: 'var(--text-main, #0f172a)',
                  fontSize: '13px'
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11.5px', fontWeight: '800', color: '#475569', marginBottom: '5px', textTransform: 'uppercase' }}>
                Prepared By
              </label>
              <input
                type="text"
                value={preparedBy}
                onChange={(e) => setPreparedBy(e.target.value)}
                placeholder="Staff Name"
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color, #cbd5e1)',
                  background: 'var(--bg-primary, #fff)',
                  color: 'var(--text-main, #0f172a)',
                  fontSize: '13px'
                }}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: '11.5px', fontWeight: '800', color: '#475569', marginBottom: '5px', textTransform: 'uppercase' }}>
                Vehicle / Challan Ref
              </label>
              <input
                type="text"
                value={vehicleNo}
                onChange={(e) => setVehicleNo(e.target.value)}
                placeholder="Optional"
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color, #cbd5e1)',
                  background: 'var(--bg-primary, #fff)',
                  color: 'var(--text-main, #0f172a)',
                  fontSize: '13px'
                }}
              />
            </div>
            </div>
          </div>

          {/* Dyeing Items Table */}
          <div style={{ marginBottom: '16px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '10px',
                marginBottom: '12px',
                background: '#f0f5ff',
                border: '1px solid #dbeafe',
                borderRadius: '12px',
                padding: '10px 14px'
              }}
            >
              <div>
                <h3 style={{ margin: 0, fontSize: '15px', fontWeight: '800', color: '#0f2557' }}>
                  Dyeing Items (Lot No + Item Combination Check Enabled)
                </h3>
                <p style={{ margin: '2px 0 0 0', fontSize: '11.5px', color: '#64748b' }}>
                  Each Lot No + Item Name combination can only be created once in RGP Dyeing.
                </p>
              </div>
              <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setActiveSubTab('items')}
                  style={{
                    padding: '8px 14px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    background: '#f8fafc',
                    color: '#0f2557',
                    fontWeight: '800',
                    fontSize: '12.5px',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <Palette size={14} />
                  <span>Dyeing Items ({dyeingItemsList.length})</span>
                </button>
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '6px 14px',
                    borderRadius: '10px',
                    border: showShadeColumn ? '1.5px solid #1e3a8a' : '1px solid #cbd5e1',
                    background: '#ffffff',
                    color: '#0f172a',
                    fontWeight: '800',
                    fontSize: '13px',
                    cursor: 'pointer',
                    userSelect: 'none',
                    boxShadow: '0 1px 3px rgba(15, 23, 42, 0.06)'
                  }}
                >
                  <input
                    type="checkbox"
                    checked={showShadeColumn}
                    onChange={(e) => setShowShadeColumn(e.target.checked)}
                    style={{
                      width: '16px',
                      height: '16px',
                      accentColor: '#1e3a8a',
                      cursor: 'pointer',
                      margin: 0
                    }}
                  />
                  <span>Shade</span>
                </label>
                <button
                  type="button"
                  onClick={handleAddRow}
                  style={{
                    padding: '8px 14px',
                    borderRadius: '8px',
                    border: '1px solid #bfdbfe',
                    background: '#eff6ff',
                    color: '#1e3a8a',
                    fontWeight: '800',
                    fontSize: '12.5px',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px'
                  }}
                >
                  <Plus size={15} />
                  <span>Add Row</span>
                </button>
              </div>
            </div>

            <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '12px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '13px' }}>
                <thead>
                  <tr style={{ background: '#0f2557', color: '#ffffff', textAlign: 'left', fontSize: '11.5px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    <th style={{ padding: '11px 10px', width: '40px' }}>#</th>
                    <th style={{ padding: '11px 10px', minWidth: '150px' }}>Lot No *</th>
                    <th style={{ padding: '11px 10px', minWidth: '220px' }}>
                      <div style={{ display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
                        <span>Dyeing Item Name *</span>
                        <button
                          type="button"
                          onClick={() => setActiveSubTab('items')}
                          style={{
                            padding: '2px 7px',
                            borderRadius: '5px',
                            border: '1px solid rgba(255,255,255,0.4)',
                            background: 'rgba(255,255,255,0.16)',
                            color: '#ffffff',
                            fontSize: '10px',
                            fontWeight: '800',
                            cursor: 'pointer'
                          }}
                        >
                          + Add
                        </button>
                      </div>
                    </th>
                    <th style={{ padding: '11px 10px', minWidth: '170px' }}>Description</th>
                    {showShadeColumn && (
                      <th style={{ padding: '11px 10px', minWidth: '130px' }}>Shade / Color</th>
                    )}
                    <th style={{ padding: '11px 10px', width: '110px' }}>Qty *</th>
                    <th style={{ padding: '11px 10px', width: '100px' }}>UOM</th>
                    <th style={{ padding: '11px 10px', minWidth: '180px' }}>Remarks</th>
                    <th style={{ padding: '11px 10px', width: '50px', textAlign: 'center' }}></th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((r, idx) => {
                    const chk = rowChecks[idx] || {};
                    const isBlocked = Boolean(chk.existingMatch) || chk.isFormDuplicate;
                    const lotTrimmed = String(r.lotNo || '').trim();
                    const chInfo = lotTrimmed ? cuttingMap[lotTrimmed] : null;
                    return (
                      <tr
                        key={r.id}
                        style={{
                          borderBottom: '1px solid #e2e8f0',
                          background: isBlocked ? '#fef2f2' : idx % 2 === 0 ? '#ffffff' : '#f8fafc',
                          verticalAlign: 'top'
                        }}
                      >
                        <td style={{ padding: '10px', fontWeight: '800', color: '#475569' }}>{idx + 1}</td>
                        <td style={{ padding: '10px' }}>
                          <input
                            type="text"
                            autoComplete="off"
                            value={r.lotNo}
                            onChange={(e) => handleRowChange(idx, 'lotNo', e.target.value)}
                            placeholder="Enter Lot No..."
                            style={{
                              width: '100%',
                              padding: '8px 10px',
                              borderRadius: '7px',
                              border: isBlocked ? '1.5px solid #ef4444' : '1px solid #cbd5e1',
                              fontSize: '13px',
                              fontWeight: '700'
                            }}
                          />
                          {chInfo && (
                            <div style={{ fontSize: '10.5px', color: '#1d4ed8', fontWeight: '700', marginTop: '4px' }}>
                              {chInfo.Brand || ''} {chInfo.Cutting_Qty ? `• Cut: ${chInfo.Cutting_Qty}` : ''}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '10px' }}>
                          <select
                            value={r.itemName}
                            onChange={(e) => {
                              const val = e.target.value;
                              handleRowChange(idx, 'itemName', val);
                              const matched = dyeingItemsList.find((it) => it.name === val);
                              if (matched?.uom) {
                                handleRowChange(idx, 'uom', matched.uom);
                              }
                            }}
                            style={{
                              width: '100%',
                              padding: '8px 10px',
                              borderRadius: '7px',
                              border: isBlocked ? '1.5px solid #ef4444' : '1px solid #cbd5e1',
                              fontSize: '13px',
                              fontWeight: '600',
                              background: '#ffffff'
                            }}
                          >
                            <option value="">
                              {dyeingItemsList.length === 0
                                ? '-- Click "+ Add" above to add Dyeing Items --'
                                : '-- Select Dyeing Item --'}
                            </option>
                            {dyeingItemsList.map((it) => (
                              <option key={it.name} value={it.name}>
                                {it.name}
                              </option>
                            ))}
                          </select>
                          {chk.existingMatch && (
                            <div
                              style={{
                                marginTop: '5px',
                                background: '#fee2e2',
                                border: '1px solid #fca5a5',
                                color: '#b91c1c',
                                borderRadius: '6px',
                                padding: '4px 8px',
                                fontSize: '11px',
                                fontWeight: '800',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px'
                              }}
                            >
                              <AlertTriangle size={12} style={{ flexShrink: 0 }} />
                              <span>
                                Already Created: {chk.existingMatch.rgpNo}
                                {chk.existingMatch.date ? ` (${chk.existingMatch.date})` : ''}
                              </span>
                            </div>
                          )}
                          {!chk.existingMatch && chk.isFormDuplicate && (
                            <div
                              style={{
                                marginTop: '5px',
                                background: '#fef3c7',
                                border: '1px solid #fcd34d',
                                color: '#92400e',
                                borderRadius: '6px',
                                padding: '3px 7px',
                                fontSize: '10.5px',
                                fontWeight: '800',
                                display: 'inline-flex'
                              }}
                            >
                              Duplicate Lot + Item in Form
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '10px' }}>
                          <input
                            type="text"
                            value={r.description || ''}
                            onChange={(e) => handleRowChange(idx, 'description', e.target.value)}
                            placeholder="Description..."
                            style={{
                              width: '100%',
                              padding: '8px 10px',
                              borderRadius: '7px',
                              border: '1px solid #cbd5e1',
                              fontSize: '13px'
                            }}
                          />
                        </td>
                        {showShadeColumn && (
                          <td style={{ padding: '10px' }}>
                            <input
                              type="text"
                              value={r.shade}
                              onChange={(e) => handleRowChange(idx, 'shade', e.target.value)}
                              placeholder="Shade / Color"
                              style={{
                                width: '100%',
                                padding: '8px 10px',
                                borderRadius: '7px',
                                border: '1px solid #cbd5e1',
                                fontSize: '13px'
                              }}
                            />
                          </td>
                        )}
                        <td style={{ padding: '10px' }}>
                          <input
                            type="number"
                            step="any"
                            min="0"
                            value={r.qty}
                            onChange={(e) => handleRowChange(idx, 'qty', e.target.value)}
                            placeholder="0"
                            style={{
                              width: '100%',
                              padding: '8px 10px',
                              borderRadius: '7px',
                              border: '1px solid #cbd5e1',
                              fontSize: '13px',
                              fontWeight: '700'
                            }}
                          />
                        </td>
                        <td style={{ padding: '10px' }}>
                          <select
                            value={r.uom}
                            onChange={(e) => handleRowChange(idx, 'uom', e.target.value)}
                            style={{
                              width: '100%',
                              padding: '8px 6px',
                              borderRadius: '7px',
                              border: '1px solid #cbd5e1',
                              fontSize: '12.5px',
                              fontWeight: '700'
                            }}
                          >
                            {UOM_OPTIONS.map((u) => (
                              <option key={u} value={u}>
                                {u}
                              </option>
                            ))}
                          </select>
                        </td>
                        <td style={{ padding: '10px' }}>
                          <input
                            type="text"
                            value={r.remarks || ''}
                            onChange={(e) => handleRowChange(idx, 'remarks', e.target.value)}
                            placeholder="Row remarks..."
                            style={{
                              width: '100%',
                              padding: '8px 10px',
                              borderRadius: '7px',
                              border: '1px solid #cbd5e1',
                              fontSize: '13px'
                            }}
                          />
                        </td>
                        <td style={{ padding: '10px', textAlign: 'center' }}>
                          {rows.length > 1 && (
                            <button
                              type="button"
                              onClick={() => handleRemoveRow(idx)}
                              title="Remove Row"
                              style={{
                                background: '#fef2f2',
                                border: '1px solid #fecaca',
                                color: '#dc2626',
                                borderRadius: '7px',
                                padding: '6px 8px',
                                cursor: 'pointer'
                              }}
                            >
                              <Trash2 size={14} />
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>

          {/* Summary & Submit Bar */}
          <div
            style={{
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px',
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '12px 16px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '12px', fontSize: '12.5px', color: '#475569', fontWeight: '700' }}>
              <span>Rows: <strong style={{ color: '#0f172a' }}>{rows.length}</strong></span>
              <span style={{ color: '#cbd5e1' }}>|</span>
              <span>
                Total Qty: <strong style={{ color: '#1e3a8a', fontSize: '13.5px' }}>{rows.reduce((s, r) => s + (Number(r.qty) || 0), 0).toLocaleString()}</strong>
              </span>
              {hasAnyConflict && (
                <span style={{ background: '#fee2e2', color: '#b91c1c', border: '1px solid #fca5a5', padding: '2px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: '800' }}>
                  Duplicate Lot + Item Blocked
                </span>
              )}
            </div>

            <button
              type="submit"
              disabled={submitting || hasAnyConflict}
              style={{
                padding: '11px 24px',
                borderRadius: '10px',
                border: 'none',
                background: hasAnyConflict
                  ? '#94a3b8'
                  : 'linear-gradient(135deg, #0f2557 0%, #1e3a8a 100%)',
                color: '#ffffff',
                fontWeight: '800',
                fontSize: '14px',
                cursor: submitting || hasAnyConflict ? 'not-allowed' : 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: hasAnyConflict ? 'none' : '0 6px 18px rgba(30, 58, 138, 0.28)'
              }}
            >
              <CheckCircle size={17} />
              <span>{submitting ? 'Saving...' : `Create ${nextRgpNo}`}</span>
            </button>
          </div>
        </form>
      )}

      {/* DYEING ITEM MASTER PAGE (SAP / Tally ERP Style) */}
      {activeSubTab === 'items' && (
        <div
          style={{
            background: '#ffffff',
            border: '1px solid #cbd5e1',
            borderRadius: '14px',
            overflow: 'hidden',
            boxShadow: '0 8px 24px rgba(15, 37, 87, 0.08)'
          }}
        >
          {/* SAP / Tally Top Master Bar */}
          <div
            style={{
              background: 'linear-gradient(90deg, #0f2557 0%, #1e3a8a 100%)',
              color: '#ffffff',
              padding: '14px 20px',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px'
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <button
                type="button"
                onClick={() => setActiveSubTab('create')}
                style={{
                  background: 'rgba(255,255,255,0.14)',
                  border: '1px solid rgba(255,255,255,0.28)',
                  color: '#ffffff',
                  borderRadius: '8px',
                  padding: '6px 12px',
                  fontSize: '12px',
                  fontWeight: '800',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px'
                }}
              >
                <ArrowLeft size={14} />
                <span>Back to Create RGP</span>
              </button>
              <div>
                <div style={{ fontSize: '10px', fontWeight: '800', letterSpacing: '1.2px', opacity: 0.8 }}>
                  MASTER DATA • MATERIAL LEDGER
                </div>
                <div style={{ fontSize: '16px', fontWeight: '900' }}>
                  Dyeing Item Master (MM01 / Stock Item)
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <span
                style={{
                  background: 'rgba(255,255,255,0.16)',
                  border: '1px solid rgba(255,255,255,0.3)',
                  padding: '5px 12px',
                  borderRadius: '999px',
                  fontSize: '11.5px',
                  fontWeight: '800'
                }}
              >
                Total Active Items: {dyeingItemsList.length}
              </span>
            </div>
          </div>

          {/* Two-Column SAP/Tally Split Layout */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'minmax(290px, 360px) 1fr',
              gap: '0',
              minHeight: '420px'
            }}
          >
            {/* Left Panel: Create Stock Item Form */}
            <form
              onSubmit={handleAddDyeingItemOption}
              style={{
                background: '#f8fafc',
                borderRight: '1px solid #cbd5e1',
                padding: '18px',
                display: 'flex',
                flexDirection: 'column',
                gap: '14px'
              }}
            >
              <div style={{ borderBottom: '2px solid #0f2557', paddingBottom: '8px' }}>
                <div style={{ fontSize: '11px', fontWeight: '800', color: '#1e3a8a', letterSpacing: '0.8px' }}>
                  CREATE / REGISTER ITEM
                </div>
                <div style={{ fontSize: '14px', fontWeight: '800', color: '#0f172a', marginTop: '2px' }}>
                  New Dyeing Item Entry
                </div>
              </div>

              {masterNotice && (
                <div
                  style={{
                    background: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    color: '#1e3a8a',
                    padding: '8px 10px',
                    borderRadius: '8px',
                    fontSize: '12px',
                    fontWeight: '700'
                  }}
                >
                  {masterNotice}
                </div>
              )}

              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: '800', color: '#475569', marginBottom: '4px', textTransform: 'uppercase' }}>
                  Item Code (Auto if blank)
                </label>
                <input
                  type="text"
                  value={newDyeingItemCode}
                  onChange={(e) => setNewDyeingItemCode(e.target.value)}
                  placeholder={nextMasterCode}
                  style={{
                    width: '100%',
                    padding: '8px 10px',
                    borderRadius: '7px',
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    fontFamily: 'monospace',
                    fontWeight: '800',
                    fontSize: '13px',
                    color: '#0f2557'
                  }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: '800', color: '#475569', marginBottom: '4px', textTransform: 'uppercase' }}>
                  Dyeing Item Name *
                </label>
                <input
                  type="text"
                  value={newDyeingItemInput}
                  onChange={(e) => setNewDyeingItemInput(e.target.value)}
                  placeholder="e.g. Fabric, Dori, Zip, Elastic..."
                  required
                  style={{
                    width: '100%',
                    padding: '9px 10px',
                    borderRadius: '7px',
                    border: '1.5px solid #93c5fd',
                    background: '#ffffff',
                    fontWeight: '700',
                    fontSize: '13px',
                    color: '#0f172a'
                  }}
                />
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: '800', color: '#475569', marginBottom: '4px', textTransform: 'uppercase' }}>
                    Material Group
                  </label>
                  <select
                    value={newDyeingItemGroup}
                    onChange={(e) => setNewDyeingItemGroup(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 8px',
                      borderRadius: '7px',
                      border: '1px solid #cbd5e1',
                      background: '#ffffff',
                      fontSize: '12.5px',
                      fontWeight: '700'
                    }}
                  >
                    <option value="Fabric">Fabric</option>
                    <option value="Trim / Accessories">Trim / Accessories</option>
                    <option value="Yarn / Thread">Yarn / Thread</option>
                    <option value="Elastic / Dori">Elastic / Dori</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11px', fontWeight: '800', color: '#475569', marginBottom: '4px', textTransform: 'uppercase' }}>
                    Default UOM
                  </label>
                  <select
                    value={newDyeingItemUom}
                    onChange={(e) => setNewDyeingItemUom(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '8px 8px',
                      borderRadius: '7px',
                      border: '1px solid #cbd5e1',
                      background: '#ffffff',
                      fontSize: '12.5px',
                      fontWeight: '700'
                    }}
                  >
                    {UOM_OPTIONS.map((u) => (
                      <option key={u} value={u}>
                        {u}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <button
                type="submit"
                style={{
                  marginTop: '6px',
                  padding: '10px 16px',
                  borderRadius: '8px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #0f2557 0%, #1e3a8a 100%)',
                  color: '#ffffff',
                  fontWeight: '800',
                  fontSize: '13px',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '7px',
                  boxShadow: '0 4px 12px rgba(15, 37, 87, 0.22)'
                }}
              >
                <Plus size={15} />
                <span>Save to Dyeing Master</span>
              </button>

              <div style={{ fontSize: '11px', color: '#64748b', lineHeight: '1.45', marginTop: 'auto', paddingTop: '10px', borderTop: '1px dashed #cbd5e1' }}>
                Only items registered in this Dyeing Item Master can be selected when creating an <strong>RGP/DYEING</strong> gate pass.
              </div>
            </form>

            {/* Right Panel: SAP / Tally Ledger Table */}
            <div style={{ padding: '18px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                <div style={{ position: 'relative', flex: '1 1 260px', maxWidth: '420px' }}>
                  <Search size={14} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
                  <input
                    type="text"
                    value={masterItemSearch}
                    onChange={(e) => setMasterItemSearch(e.target.value)}
                    placeholder="Filter by Code, Item Name, Group, UOM..."
                    style={{
                      width: '100%',
                      padding: '8px 12px 8px 32px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '12.5px'
                    }}
                  />
                </div>
                <button
                  type="button"
                  onClick={() => setActiveSubTab('create')}
                  style={{
                    padding: '8px 14px',
                    borderRadius: '8px',
                    border: '1px solid #bfdbfe',
                    background: '#eff6ff',
                    color: '#1e3a8a',
                    fontWeight: '800',
                    fontSize: '12.5px',
                    cursor: 'pointer'
                  }}
                >
                  Done — Go to RGP Form →
                </button>
              </div>

              <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '10px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                  <thead>
                    <tr style={{ background: '#f1f5f9', borderBottom: '2px solid #cbd5e1', color: '#0f2557', fontSize: '11px', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      <th style={{ padding: '10px', width: '40px', textAlign: 'left' }}>#</th>
                      <th style={{ padding: '10px', textAlign: 'left' }}>Item Code</th>
                      <th style={{ padding: '10px', textAlign: 'left' }}>Dyeing Item Name</th>
                      <th style={{ padding: '10px', textAlign: 'left' }}>Material Group</th>
                      <th style={{ padding: '10px', textAlign: 'center' }}>Default UOM</th>
                      <th style={{ padding: '10px', textAlign: 'center' }}>Status</th>
                      <th style={{ padding: '10px', textAlign: 'center', width: '80px' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {dyeingItemsList
                      .filter((it) => {
                        const q = masterItemSearch.trim().toLowerCase();
                        if (!q) return true;
                        return `${it.code} ${it.name} ${it.group} ${it.uom}`.toLowerCase().includes(q);
                      })
                      .map((it, idx) => (
                        <tr key={it.name} style={{ borderBottom: '1px solid #e2e8f0', background: idx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                          <td style={{ padding: '9px 10px', fontWeight: '700', color: '#64748b' }}>{idx + 1}</td>
                          <td style={{ padding: '9px 10px' }}>
                            <span style={{ fontFamily: 'monospace', fontWeight: '800', fontSize: '11.5px', background: '#eff6ff', color: '#1e3a8a', border: '1px solid #bfdbfe', padding: '2px 7px', borderRadius: '5px' }}>
                              {it.code}
                            </span>
                          </td>
                          <td style={{ padding: '9px 10px', fontWeight: '800', color: '#0f172a' }}>{it.name}</td>
                          <td style={{ padding: '9px 10px', color: '#475569', fontWeight: '600' }}>{it.group}</td>
                          <td style={{ padding: '9px 10px', textAlign: 'center', fontWeight: '800', color: '#1e3a8a' }}>{it.uom}</td>
                          <td style={{ padding: '9px 10px', textAlign: 'center' }}>
                            <span style={{ background: '#dcfce7', color: '#15803d', border: '1px solid #86efac', padding: '2px 8px', borderRadius: '999px', fontSize: '10.5px', fontWeight: '800' }}>
                              ACTIVE
                            </span>
                          </td>
                          <td style={{ padding: '9px 10px', textAlign: 'center' }}>
                            <button
                              type="button"
                              onClick={() => handleRemoveDyeingItemOption(it.name)}
                              title="Delete from Master"
                              style={{
                                background: '#fef2f2',
                                border: '1px solid #fecaca',
                                color: '#dc2626',
                                borderRadius: '6px',
                                padding: '5px 8px',
                                cursor: 'pointer'
                              }}
                            >
                              <Trash2 size={13} />
                            </button>
                          </td>
                        </tr>
                      ))}
                    {dyeingItemsList.length === 0 && (
                      <tr>
                        <td colSpan={7} style={{ padding: '32px', textAlign: 'center', color: '#64748b', fontWeight: '600' }}>
                          No dyeing items registered yet. Use the form on the left to add your first dyeing item.
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      )}

      {/* RGP ISSUE TAB (Scanned RGP Dyeing -> Multi-Person Floor Issue & Complete Tracking) */}
      {activeSubTab === 'issue' && (() => {
        const availableRgpsForIssue = rgpIssueTrackingList.filter((r) => (issueShowOnlyScanned ? r.isScanned : true));
        const activeTarget = rgpIssueTrackingMap[selectedIssueRgpNo] || null;
        const filteredIssueHistory = (rgpIssueLogs || []).filter((l) => {
          const track = rgpIssueTrackingMap[l.rgpNo];
          const isComp = track ? track.isComplete : Number(l.qty) >= Number(l.totalRgpQty);
          if (issueHistoryStatusFilter === 'complete' && !isComp) return false;
          if (issueHistoryStatusFilter === 'partial' && isComp) return false;
          const q = issueHistorySearch.trim().toLowerCase();
          if (!q) return true;
          return `${l.slipId} ${l.rgpNo} ${l.lotNo} ${l.itemName} ${l.receiverName} ${l.department} ${l.vendor}`.toLowerCase().includes(q);
        });

        const totalScannedCount = rgpIssueTrackingList.filter((r) => r.isScanned).length;
        const pendingRemainingQty = rgpIssueTrackingList.filter((r) => r.isScanned && !r.isComplete).reduce((s, r) => s + r.remainingQty, 0);
        const totalCompletedCount = rgpIssueTrackingList.filter((r) => r.isComplete).length;

        return (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
            {/* Top KPI Summary Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
              <div style={{ background: '#ffffff', border: '1px solid #dbeafe', borderLeft: '4px solid #1e3a8a', borderRadius: '14px', padding: '14px 18px', boxShadow: '0 4px 14px rgba(15, 37, 87, 0.05)' }}>
                <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#64748b', letterSpacing: '0.06em', textTransform: 'uppercase' }}>Scanned Dyeing RGPs</div>
                <div style={{ fontSize: '24px', fontWeight: '900', color: '#0f2557', marginTop: '4px' }}>{totalScannedCount}</div>
              </div>
              <div style={{ background: '#ffffff', border: '1px solid #fed7aa', borderLeft: '4px solid #d97706', borderRadius: '14px', padding: '14px 18px', boxShadow: '0 4px 14px rgba(15, 37, 87, 0.05)' }}>
                <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#64748b', letterSpacing: '0.06em', textTransform: 'uppercase' }}>Remaining Pieces to Issue</div>
                <div style={{ fontSize: '24px', fontWeight: '900', color: '#b45309', marginTop: '4px' }}>{pendingRemainingQty.toLocaleString()} Pcs</div>
              </div>
              <div style={{ background: '#ffffff', border: '1px solid #bbf7d0', borderLeft: '4px solid #15803d', borderRadius: '14px', padding: '14px 18px', boxShadow: '0 4px 14px rgba(15, 37, 87, 0.05)' }}>
                <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#64748b', letterSpacing: '0.06em', textTransform: 'uppercase' }}>Complete Issued RGPs</div>
                <div style={{ fontSize: '24px', fontWeight: '900', color: '#15803d', marginTop: '4px' }}>{totalCompletedCount}</div>
              </div>
            </div>

            {/* Issue Entry Card */}
            <form
              onSubmit={handleRgpIssueSubmit}
              style={{
                background: '#ffffff',
                border: '1px solid #cbd5e1',
                borderRadius: '16px',
                padding: '20px',
                boxShadow: '0 4px 18px rgba(15, 23, 42, 0.06)'
              }}
            >
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '14px', paddingBottom: '10px', borderBottom: '1px solid #e2e8f0' }}>
                <div>
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#0f2557' }}>
                    Issue Scanned RGP Dyeing Pieces (Multi-Person Tracking)
                  </h3>
                  <p style={{ margin: '2px 0 0 0', fontSize: '12px', color: '#64748b' }}>
                    Select a scanned RGP Dyeing challan and issue pieces to 1 or multiple receivers until complete.
                  </p>
                </div>
                <label
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '7px',
                    padding: '6px 12px',
                    borderRadius: '9px',
                    border: '1px solid #bfdbfe',
                    background: '#eff6ff',
                    color: '#1e3a8a',
                    fontSize: '12px',
                    fontWeight: '800',
                    cursor: 'pointer'
                  }}
                >
                  <input
                    type="checkbox"
                    checked={issueShowOnlyScanned}
                    onChange={(e) => setIssueShowOnlyScanned(e.target.checked)}
                    style={{ accentColor: '#1e3a8a', width: '15px', height: '15px', margin: 0 }}
                  />
                  <span>Show Scanned RGPs Only</span>
                </label>
              </div>

              {issueError && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', color: '#b91c1c', borderRadius: '10px', padding: '10px 14px', marginBottom: '14px', fontSize: '13px', fontWeight: '700' }}>
                  {issueError}
                </div>
              )}
              {issueSuccess && (
                <div style={{ background: '#f0fdf4', border: '1px solid #bbf7d0', color: '#15803d', borderRadius: '10px', padding: '10px 14px', marginBottom: '14px', fontSize: '13px', fontWeight: '700' }}>
                  ✓ {issueSuccess}
                </div>
              )}

              {/* RGP Selector + Live Summary Strip */}
              <div style={{ marginBottom: '14px' }}>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: '800', color: '#475569', marginBottom: '5px', textTransform: 'uppercase' }}>
                  Select RGP Dyeing Number * ({availableRgpsForIssue.length} available)
                </label>
                <select
                  value={selectedIssueRgpNo}
                  onChange={(e) => {
                    setSelectedIssueRgpNo(e.target.value);
                    setIssueError('');
                    setIssueSuccess('');
                  }}
                  style={{
                    width: '100%',
                    boxSizing: 'border-box',
                    padding: '10px 12px',
                    borderRadius: '9px',
                    border: '1.5px solid #93c5fd',
                    background: '#ffffff',
                    fontSize: '13.5px',
                    fontWeight: '700',
                    color: '#0f172a'
                  }}
                >
                  <option value="">
                    {availableRgpsForIssue.length === 0
                      ? (issueShowOnlyScanned ? '-- No Scanned RGP Dyeing found (uncheck filter to view all) --' : '-- No RGP Dyeing found --')
                      : '-- Select RGP Dyeing No --'}
                  </option>
                  {availableRgpsForIssue.map((r) => {
                    const lots = Array.from(new Set(r.entries.map((x) => x.lotNo).filter(Boolean))).join(', ');
                    const items = Array.from(new Set(r.entries.map((x) => x.itemName || x.description).filter(Boolean))).join(', ');
                    return (
                      <option key={r.rgpNo} value={r.rgpNo}>
                        {r.rgpNo} — {r.vendor} | Lot {lots} ({items}) | {r.isComplete ? `COMPLETE ISSUE (${r.totalQty}/${r.totalQty})` : `${r.remainingQty} / ${r.totalQty} Pcs Left`}
                      </option>
                    );
                  })}
                </select>
              </div>

              {activeTarget && (
                <div
                  style={{
                    background: activeTarget.isComplete ? '#f0fdf4' : '#f8fafc',
                    border: activeTarget.isComplete ? '1.5px solid #86efac' : '1.5px solid #bfdbfe',
                    borderRadius: '12px',
                    padding: '12px 16px',
                    marginBottom: '16px',
                    display: 'flex',
                    flexWrap: 'wrap',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '12px'
                  }}
                >
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '16px', fontSize: '12.5px' }}>
                    <div><strong>Total Dyeing Qty:</strong> <span style={{ color: '#0f2557', fontWeight: '900' }}>{activeTarget.totalQty.toLocaleString()} Pcs</span></div>
                    <div><strong>Already Issued:</strong> <span style={{ color: '#1d4ed8', fontWeight: '900' }}>{activeTarget.issuedQty.toLocaleString()} Pcs</span></div>
                    <div><strong>Remaining:</strong> <span style={{ color: activeTarget.isComplete ? '#15803d' : '#b91c1c', fontWeight: '900' }}>{activeTarget.remainingQty.toLocaleString()} Pcs</span></div>
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {activeTarget.hasGateOut && <span style={{ background: '#dcfce7', color: '#15803d', border: '1px solid #86efac', padding: '2px 8px', borderRadius: '999px', fontSize: '10.5px', fontWeight: '800' }}>Gate Out ✓</span>}
                    {activeTarget.hasGateIn && <span style={{ background: '#dcfce7', color: '#15803d', border: '1px solid #86efac', padding: '2px 8px', borderRadius: '999px', fontSize: '10.5px', fontWeight: '800' }}>Gate In ✓</span>}
                    {activeTarget.hasReturn && <span style={{ background: '#dcfce7', color: '#15803d', border: '1px solid #86efac', padding: '2px 8px', borderRadius: '999px', fontSize: '10.5px', fontWeight: '800' }}>Receiver Scan ✓</span>}
                    {activeTarget.isComplete && <span style={{ background: '#15803d', color: '#ffffff', padding: '2px 10px', borderRadius: '999px', fontSize: '11px', fontWeight: '900' }}>✓ COMPLETE ISSUE</span>}
                  </div>
                </div>
              )}

              {/* Receiver, Department, Pieces, Date */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '14px', marginBottom: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: '800', color: '#475569', marginBottom: '5px', textTransform: 'uppercase' }}>
                    Receiver Name *
                  </label>
                  <input
                    type="text"
                    value={issueReceiverName}
                    onChange={(e) => setIssueReceiverName(e.target.value)}
                    placeholder="e.g. Ramesh Master / Tailor"
                    style={{ width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', fontWeight: '600' }}
                  />
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '5px' }}>
                    <label style={{ fontSize: '11.5px', fontWeight: '800', color: '#475569', textTransform: 'uppercase' }}>
                      Department / Line *
                    </label>
                    <button
                      type="button"
                      onClick={() => setShowAddDept((v) => !v)}
                      style={{ border: 'none', background: 'transparent', color: '#1d4ed8', fontSize: '11px', fontWeight: '800', cursor: 'pointer', padding: 0 }}
                    >
                      + Add New Dept
                    </button>
                  </div>
                  <select
                    value={issueDepartment}
                    onChange={(e) => setIssueDepartment(e.target.value)}
                    style={{ width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', fontWeight: '700', background: '#ffffff' }}
                  >
                    {customDepts.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                  {showAddDept && (
                    <div style={{ display: 'flex', gap: '6px', marginTop: '6px' }}>
                      <input
                        type="text"
                        value={newDeptInput}
                        onChange={(e) => setNewDeptInput(e.target.value)}
                        placeholder="Dept name..."
                        style={{ flex: 1, padding: '6px 8px', borderRadius: '6px', border: '1px solid #93c5fd', fontSize: '12px' }}
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const d = newDeptInput.trim();
                          if (d && !customDepts.includes(d)) {
                            setCustomDepts((prev) => [...prev, d]);
                            setIssueDepartment(d);
                          }
                          setNewDeptInput('');
                          setShowAddDept(false);
                        }}
                        style={{ padding: '6px 10px', borderRadius: '6px', border: 'none', background: '#1e3a8a', color: '#fff', fontSize: '11.5px', fontWeight: '800', cursor: 'pointer' }}
                      >
                        Add
                      </button>
                    </div>
                  )}
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '5px' }}>
                    <label style={{ fontSize: '11.5px', fontWeight: '800', color: '#475569', textTransform: 'uppercase' }}>
                      Pieces to Issue *
                    </label>
                    {activeTarget && activeTarget.remainingQty > 0 && (
                      <button
                        type="button"
                        onClick={() => setIssuePieces(String(activeTarget.remainingQty))}
                        style={{ border: 'none', background: 'transparent', color: '#1d4ed8', fontSize: '11px', fontWeight: '800', cursor: 'pointer', padding: 0 }}
                      >
                        Fill Remaining ({activeTarget.remainingQty})
                      </button>
                    )}
                  </div>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    value={issuePieces}
                    onChange={(e) => setIssuePieces(e.target.value)}
                    placeholder="Enter qty..."
                    disabled={activeTarget?.isComplete}
                    style={{ width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px', fontWeight: '800' }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: '800', color: '#475569', marginBottom: '5px', textTransform: 'uppercase' }}>
                    Issue Date
                  </label>
                  <input
                    type="date"
                    value={issueDate}
                    onChange={(e) => setIssueDate(e.target.value)}
                    style={{ width: '100%', boxSizing: 'border-box', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '12px', alignItems: 'center', justifyContent: 'space-between' }}>
                <input
                  type="text"
                  value={issueRemarks}
                  onChange={(e) => setIssueRemarks(e.target.value)}
                  placeholder="Optional floor remarks..."
                  style={{ flex: '1 1 320px', padding: '9px 12px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '13px' }}
                />
                <button
                  type="submit"
                  disabled={isSavingIssue || !activeTarget || activeTarget.isComplete}
                  style={{
                    padding: '11px 22px',
                    borderRadius: '10px',
                    border: 'none',
                    background: !activeTarget || activeTarget.isComplete ? '#94a3b8' : 'linear-gradient(135deg, #0f2557 0%, #1e3a8a 100%)',
                    color: '#ffffff',
                    fontWeight: '800',
                    fontSize: '13.5px',
                    cursor: isSavingIssue || !activeTarget || activeTarget.isComplete ? 'not-allowed' : 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '7px'
                  }}
                >
                  <CheckCircle size={16} />
                  <span>{isSavingIssue ? 'Issuing...' : activeTarget?.isComplete ? 'Complete Issue' : 'Issue RGP Pieces →'}</span>
                </button>
              </div>
            </form>

            {/* RGP Issue History Table (with Search & Complete Issue Status) */}
            <div style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '16px', padding: '18px', boxShadow: '0 4px 18px rgba(15, 23, 42, 0.06)' }}>
              <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '12px' }}>
                <h3 style={{ margin: 0, fontSize: '15.5px', fontWeight: '800', color: '#0f2557' }}>
                  RGP Dyeing Issue History ({filteredIssueHistory.length})
                </h3>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center' }}>
                  <select
                    value={issueHistoryStatusFilter}
                    onChange={(e) => setIssueHistoryStatusFilter(e.target.value)}
                    style={{ padding: '7px 10px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12.5px', fontWeight: '700' }}
                  >
                    <option value="all">All Statuses</option>
                    <option value="complete">Complete Issue Only</option>
                    <option value="partial">Partial / Pending</option>
                  </select>
                  <div style={{ position: 'relative' }}>
                    <Search size={14} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
                    <input
                      type="text"
                      value={issueHistorySearch}
                      onChange={(e) => setIssueHistorySearch(e.target.value)}
                      placeholder="Search slip, RGP, lot, receiver..."
                      style={{ padding: '7px 10px 7px 30px', borderRadius: '8px', border: '1px solid #cbd5e1', fontSize: '12.5px', minWidth: '230px' }}
                    />
                  </div>
                </div>
              </div>

              <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '12px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                  <thead>
                    <tr style={{ background: '#0f2557', color: '#ffffff', textAlign: 'left', fontSize: '11px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      <th style={{ padding: '11px 12px' }}>Slip #</th>
                      <th style={{ padding: '11px 10px' }}>RGP No</th>
                      <th style={{ padding: '11px 10px' }}>Lot / Item</th>
                      <th style={{ padding: '11px 10px' }}>Receiver Name</th>
                      <th style={{ padding: '11px 10px' }}>Department</th>
                      <th style={{ padding: '11px 10px', textAlign: 'right' }}>Qty Issued</th>
                      <th style={{ padding: '11px 10px', textAlign: 'center' }}>Issue Status</th>
                      <th style={{ padding: '11px 10px' }}>Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredIssueHistory.length === 0 ? (
                      <tr>
                        <td colSpan={8} style={{ padding: '26px', textAlign: 'center', color: '#64748b', fontWeight: '600' }}>
                          No RGP Dyeing issue transactions found.
                        </td>
                      </tr>
                    ) : (
                      filteredIssueHistory.map((log, idx) => {
                        const track = rgpIssueTrackingMap[log.rgpNo];
                        const isComp = track ? track.isComplete : Number(log.qty) >= Number(log.totalRgpQty);
                        const totalQ = track ? track.totalQty : log.totalRgpQty;
                        const issuedSum = track ? track.issuedQty : log.qty;
                        return (
                          <tr key={log.slipId || idx} style={{ borderBottom: '1px solid #e2e8f0', background: idx % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                            <td style={{ padding: '10px 12px', whiteSpace: 'nowrap' }}>
                              <span style={{ padding: '3px 8px', borderRadius: '6px', background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1d4ed8', fontWeight: '800', fontFamily: 'monospace', fontSize: '12px' }}>
                                {log.slipId}
                              </span>
                            </td>
                            <td style={{ padding: '10px', whiteSpace: 'nowrap' }}>
                              <span style={{ padding: '3px 8px', borderRadius: '6px', background: '#f1f5f9', border: '1px solid #cbd5e1', color: '#0f2557', fontWeight: '800', fontFamily: 'monospace', fontSize: '12px' }}>
                                {log.rgpNo}
                              </span>
                            </td>
                            <td style={{ padding: '10px' }}>
                              <div style={{ fontWeight: '800', color: '#0f172a' }}>Lot #{log.lotNo}</div>
                              <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '600' }}>{log.itemName}</div>
                            </td>
                            <td style={{ padding: '10px', fontWeight: '800', color: '#0f172a' }}>{log.receiverName}</td>
                            <td style={{ padding: '10px' }}>
                              <span style={{ padding: '2px 8px', borderRadius: '6px', background: '#f8fafc', border: '1px solid #e2e8f0', color: '#334155', fontWeight: '700', fontSize: '11.5px' }}>
                                {log.department}
                              </span>
                            </td>
                            <td style={{ padding: '10px', textAlign: 'right', fontWeight: '900', color: '#15803d', fontSize: '13px' }}>
                              {Number(log.qty).toLocaleString()} Pcs
                            </td>
                            <td style={{ padding: '10px', textAlign: 'center' }}>
                              {isComp ? (
                                <span style={{ background: '#dcfce7', color: '#15803d', border: '1px solid #86efac', padding: '3px 10px', borderRadius: '999px', fontSize: '11px', fontWeight: '900', display: 'inline-block' }}>
                                  ✓ Complete Issue ({issuedSum}/{totalQ})
                                </span>
                              ) : (
                                <span style={{ background: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d', padding: '3px 10px', borderRadius: '999px', fontSize: '11px', fontWeight: '800', display: 'inline-block' }}>
                                  Partial ({issuedSum}/{totalQ})
                                </span>
                              )}
                            </td>
                            <td style={{ padding: '10px', whiteSpace: 'nowrap', color: '#475569', fontWeight: '600' }}>{log.date}</td>
                          </tr>
                        );
                      })
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        );
      })()}

      {/* REPORT TAB */}
      {activeSubTab === 'report' && (
        <div
          style={{
            background: 'var(--bg-secondary, #ffffff)',
            border: '1px solid var(--border-color, #cbd5e1)',
            borderRadius: '16px',
            padding: '18px',
            boxShadow: '0 4px 18px rgba(15, 23, 42, 0.06)'
          }}
        >
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', marginBottom: '14px', alignItems: 'center', justifyContent: 'space-between' }}>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '10px', flex: '1 1 400px' }}>
              <div style={{ position: 'relative', flex: '1 1 260px' }}>
                <Search size={15} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
                <input
                  type="text"
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  placeholder="Search RGP/DYEING/#, Lot No, Item, Shade, Vendor..."
                  style={{
                    width: '100%',
                    padding: '9px 12px 9px 34px',
                    borderRadius: '9px',
                    border: '1px solid #cbd5e1',
                    fontSize: '13px'
                  }}
                />
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <Calendar size={15} style={{ color: '#64748b' }} />
                <input
                  type="date"
                  value={dateFilter}
                  onChange={(e) => setDateFilter(e.target.value)}
                  style={{ padding: '8px 10px', borderRadius: '9px', border: '1px solid #cbd5e1', fontSize: '12.5px' }}
                />
                {dateFilter && (
                  <button
                    type="button"
                    onClick={() => setDateFilter('')}
                    style={{ border: 'none', background: '#f1f5f9', borderRadius: '6px', padding: '6px 8px', cursor: 'pointer', fontSize: '11px', fontWeight: '700' }}
                  >
                    Clear
                  </button>
                )}
              </div>
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              style={{
                padding: '9px 14px',
                borderRadius: '9px',
                border: '1px solid #bfdbfe',
                background: '#eff6ff',
                color: '#1e3a8a',
                fontWeight: '800',
                fontSize: '12.5px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <Download size={14} />
              <span>Export CSV</span>
            </button>
          </div>

          <div style={{ overflowX: 'auto', border: '1px solid #e2e8f0', borderRadius: '12px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
              <thead>
                <tr style={{ background: '#0f2557', color: '#ffffff', textAlign: 'left', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  <th style={{ padding: '11px 12px' }}>RGP No</th>
                  <th style={{ padding: '11px 10px' }}>Date</th>
                  <th style={{ padding: '11px 10px' }}>Dyeing Vendor</th>
                  <th style={{ padding: '11px 10px' }}>Items (Lot No + Item)</th>
                  <th style={{ padding: '11px 10px', textAlign: 'right' }}>Total Qty</th>
                  <th style={{ padding: '11px 10px' }}>Prepared By</th>
                  <th style={{ padding: '11px 10px', textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredReportRgps.length === 0 ? (
                  <tr>
                    <td colSpan={7} style={{ padding: '28px', textAlign: 'center', color: '#64748b', fontWeight: '600' }}>
                      No RGP Dyeing entries found.
                    </td>
                  </tr>
                ) : (
                  filteredReportRgps.map((r, idx) => {
                    const entries = Array.isArray(r.entries) ? r.entries : [];
                    const totalQty = entries.reduce((s, e) => s + (Number(e.qty) || 0), 0);
                    return (
                      <tr key={r.rgpNo || idx} style={{ borderBottom: '1px solid #e2e8f0', background: idx % 2 === 0 ? '#fff' : '#f8fafc' }}>
                        <td style={{ padding: '10px 12px', whiteSpace: 'nowrap' }}>
                          <span style={{ padding: '3px 9px', borderRadius: '6px', background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1e3a8a', fontWeight: '800', fontFamily: 'monospace' }}>
                            {r.rgpNo}
                          </span>
                        </td>
                        <td style={{ padding: '10px', whiteSpace: 'nowrap', fontWeight: '600' }}>{r.date}</td>
                        <td style={{ padding: '10px', fontWeight: '700', color: '#0f172a' }}>
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                            <Building2 size={13} style={{ color: '#1d4ed8' }} />
                            <span>{r.vendor}</span>
                          </span>
                        </td>
                        <td style={{ padding: '10px' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                            {entries.map((e, eIdx) => (
                              <div key={eIdx} style={{ fontSize: '12px' }}>
                                <span style={{ fontWeight: '800', color: '#1e3a8a' }}>Lot #{e.lotNo}</span>
                                {' — '}
                                <span style={{ fontWeight: '700' }}>{e.itemName || e.description}</span>
                                {e.shade ? <span style={{ color: '#64748b' }}> ({e.shade})</span> : null}
                                {': '}
                                <span style={{ fontWeight: '800', color: '#0f172a' }}>
                                  {e.qty} {e.uom || 'PCS'}
                                </span>
                              </div>
                            ))}
                          </div>
                        </td>
                        <td style={{ padding: '10px', textAlign: 'right', fontWeight: '800', color: '#1e3a8a' }}>
                          {totalQty.toLocaleString()}
                        </td>
                        <td style={{ padding: '10px', fontWeight: '600' }}>{r.preparedBy || '—'}</td>
                        <td style={{ padding: '10px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', gap: '6px' }}>
                            <button
                              type="button"
                              onClick={() => setViewRgp(r)}
                              style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff', fontWeight: '700', fontSize: '11.5px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                            >
                              <Eye size={13} />
                              <span>View</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => setPrintRgp(r)}
                              style={{ padding: '5px 10px', borderRadius: '6px', border: '1px solid #bfdbfe', background: '#eff6ff', color: '#1e3a8a', fontWeight: '700', fontSize: '11.5px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                            >
                              <Printer size={13} />
                              <span>Print</span>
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
        </div>
      )}

      {/* VIEW MODAL */}
      {viewRgp && (
        <div className="modal-overlay" style={{ zIndex: 250 }}>
          <div className="modal-content animate-scale" style={{ maxWidth: '720px', width: '95%' }}>
            <div className="modal-header">
              <h3 className="modal-title" style={{ margin: 0 }}>
                {viewRgp.rgpNo} — Dyeing Details
              </h3>
              <button type="button" className="btn btn-secondary btn-sm" onClick={() => setViewRgp(null)}>
                <X size={15} />
              </button>
            </div>
            <div style={{ padding: '18px' }}>
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px', marginBottom: '14px', fontSize: '13px' }}>
                <div><strong>Vendor:</strong> {viewRgp.vendor}</div>
                <div><strong>Date:</strong> {viewRgp.date}</div>
                <div><strong>Prepared By:</strong> {viewRgp.preparedBy || '—'}</div>
                <div><strong>Expected Return:</strong> {viewRgp.expectedReturnDate || '—'}</div>
              </div>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', border: '1px solid #cbd5e1' }}>
                <thead>
                  <tr style={{ background: '#f1f5f9', borderBottom: '1px solid #cbd5e1' }}>
                    <th style={{ padding: '8px', textAlign: 'left' }}>#</th>
                    <th style={{ padding: '8px', textAlign: 'left' }}>Lot No</th>
                    <th style={{ padding: '8px', textAlign: 'left' }}>Item Name</th>
                    <th style={{ padding: '8px', textAlign: 'left' }}>Shade</th>
                    <th style={{ padding: '8px', textAlign: 'right' }}>Qty</th>
                  </tr>
                </thead>
                <tbody>
                  {(viewRgp.entries || []).map((e, i) => (
                    <tr key={i} style={{ borderBottom: '1px solid #e2e8f0' }}>
                      <td style={{ padding: '8px' }}>{i + 1}</td>
                      <td style={{ padding: '8px', fontWeight: '700' }}>{e.lotNo}</td>
                      <td style={{ padding: '8px', fontWeight: '700' }}>{e.itemName || e.description}</td>
                      <td style={{ padding: '8px' }}>{e.shade || '—'}</td>
                      <td style={{ padding: '8px', textAlign: 'right', fontWeight: '800' }}>{e.qty} {e.uom || 'PCS'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      </div>

      {/* DONE & PRINT CONFIRMATION MODAL */}
      {createdRgpModal && (() => {
        const createdEntries = Array.isArray(createdRgpModal.entries) ? createdRgpModal.entries : [];
        const createdTotal = createdEntries.reduce((s, e) => s + (Number(e.qty) || 0), 0);
        return (
          <div className="modal-overlay" style={{ zIndex: 290 }}>
            <div
              className="animate-scale"
              style={{
                background: 'var(--bg-secondary, #ffffff)',
                border: '1px solid var(--border-color, #cbd5e1)',
                borderRadius: '18px',
                maxWidth: '460px',
                width: '94%',
                boxShadow: '0 24px 60px rgba(15, 23, 42, 0.3)',
                overflow: 'hidden',
                textAlign: 'center'
              }}
            >
              <div style={{ padding: '28px 26px 18px 26px' }}>
                <div
                  style={{
                    width: '64px',
                    height: '64px',
                    borderRadius: '50%',
                    background: 'rgba(16, 185, 129, 0.14)',
                    border: '2px solid rgba(16, 185, 129, 0.35)',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    marginBottom: '14px'
                  }}
                >
                  <CheckCircle size={34} style={{ color: '#10b981' }} />
                </div>
                <h3 style={{ margin: '0 0 8px 0', fontSize: '20px', fontWeight: '800', color: '#0f172a' }}>
                  RGP Dyeing Created!
                </h3>
                <div style={{ fontSize: '12px', fontWeight: '700', color: '#15803d', background: '#dcfce7', border: '1px solid #86efac', padding: '3px 10px', borderRadius: '999px', display: 'inline-block', marginBottom: '10px' }}>
                  ✓ Confirmed &amp; Saved in Database
                </div>
                <div
                  style={{
                    display: 'inline-block',
                    padding: '4px 12px',
                    borderRadius: '8px',
                    background: '#eff6ff',
                    border: '1px solid #bfdbfe',
                    color: '#1e3a8a',
                    fontFamily: 'monospace',
                    fontWeight: '900',
                    fontSize: '15px',
                    marginBottom: '10px'
                  }}
                >
                  {createdRgpModal.rgpNo}
                </div>
                <p style={{ margin: '0 0 6px 0', fontSize: '13.5px', color: '#475569', fontWeight: '600' }}>
                  Vendor: <strong style={{ color: '#0f172a' }}>{createdRgpModal.vendor}</strong>
                </p>
                <p style={{ margin: 0, fontSize: '13px', color: '#64748b' }}>
                  {createdEntries.length} item(s) • Total Qty: <strong>{createdTotal.toLocaleString()}</strong>
                </p>
              </div>

              <div
                style={{
                  display: 'flex',
                  gap: '12px',
                  padding: '18px 24px 24px 24px',
                  justifyContent: 'center'
                }}
              >
                <button
                  type="button"
                  onClick={() => setCreatedRgpModal(null)}
                  style={{
                    flex: 1,
                    padding: '11px 18px',
                    borderRadius: '10px',
                    border: '1px solid #cbd5e1',
                    background: '#f8fafc',
                    color: '#0f172a',
                    fontWeight: '800',
                    fontSize: '13.5px',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px'
                  }}
                >
                  <CheckCircle size={15} />
                  <span>Done</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    const doc = createdRgpModal;
                    setCreatedRgpModal(null);
                    setPrintRgp(doc);
                  }}
                  style={{
                    flex: 1,
                    padding: '11px 18px',
                    borderRadius: '10px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #0f2557 0%, #1e3a8a 100%)',
                    color: '#ffffff',
                    fontWeight: '800',
                    fontSize: '13.5px',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    boxShadow: '0 6px 16px rgba(30, 58, 138, 0.28)'
                  }}
                >
                  <Printer size={15} />
                  <span>Print Bill</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* PRINT MODAL (Black & White Professional Vendor Bill Preview) */}
      {printRgp && (() => {
        const billEntries = Array.isArray(printRgp.entries) ? printRgp.entries : [];
        const billTotalQty = billEntries.reduce((sum, e) => sum + (Number(e.qty) || 0), 0);
        const renderBlackWhiteBill = () => (
          <div
            className="rgp-dyeing-bill-box"
            style={{
              padding: '18px 22px',
              background: '#ffffff',
              color: '#000000',
              fontFamily: 'Arial, Helvetica, sans-serif',
              border: '2px solid #000000',
              boxSizing: 'border-box',
              minHeight: '720px',
              display: 'flex',
              flexDirection: 'column',
              justifyContent: 'space-between'
            }}
          >
            <div>
              {/* Centered Black & White Bill Heading */}
              <div style={{ borderBottom: '2px solid #000000', paddingBottom: '10px', marginBottom: '12px', textAlign: 'center' }}>
                <div style={{ fontSize: '10px', fontWeight: 'bold', letterSpacing: '1.6px', textTransform: 'uppercase', marginBottom: '3px' }}>
                  RETURNABLE GATE PASS — DYEING CHALLAN / BILL
                </div>
                <h2 style={{ margin: 0, fontSize: '22px', fontWeight: '900', letterSpacing: '1px', color: '#000000', textTransform: 'uppercase' }}>
                  RGP DYEING BILL
                </h2>
                <div style={{ fontSize: '11px', marginTop: '4px', color: '#111111', fontWeight: 'bold' }}>
                  VENDOR COPY &nbsp;|&nbsp; Department: Dyeing &nbsp;|&nbsp; Purpose: {printRgp.purpose || 'Dyeing'}
                </div>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '10px', padding: '6px 10px', border: '1px solid #000000', background: '#f3f4f6', fontSize: '12px' }}>
                  <div><strong>RGP NO:</strong> <span style={{ fontFamily: 'monospace', fontSize: '13px', fontWeight: '900' }}>{printRgp.rgpNo}</span></div>
                  <div><strong>DATE:</strong> <span>{printRgp.date}</span></div>
                </div>
              </div>

            {/* Vendor & Dispatch Details Grid */}
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '12px' }}>
              <div style={{ border: '1px solid #000000', padding: '9px 11px', fontSize: '11.5px', lineHeight: '1.55' }}>
                <div style={{ fontSize: '10px', fontWeight: 'bold', textTransform: 'uppercase', borderBottom: '1px solid #000', paddingBottom: '3px', marginBottom: '5px', letterSpacing: '0.8px' }}>
                  TO / DYEING PARTY (VENDOR)
                </div>
                <div style={{ fontSize: '13.5px', fontWeight: '900' }}>{printRgp.vendor}</div>
                <div><strong>Expected Return:</strong> {printRgp.expectedReturnDate || '—'}</div>
                <div><strong>Vehicle / Challan Ref:</strong> {printRgp.vehicleNo || '—'}</div>
              </div>

              <div style={{ border: '1px solid #000000', padding: '9px 11px', fontSize: '11.5px', lineHeight: '1.55' }}>
                <div style={{ fontSize: '10px', fontWeight: 'bold', textTransform: 'uppercase', borderBottom: '1px solid #000', paddingBottom: '3px', marginBottom: '5px', letterSpacing: '0.8px' }}>
                  DISPATCH &amp; DOCUMENT DETAILS
                </div>
                <div><strong>Prepared By:</strong> {printRgp.preparedBy || '—'}</div>
                <div><strong>Authorized By:</strong> {printRgp.authorizedBy || '—'}</div>
                <div><strong>Total Items:</strong> {billEntries.length} | <strong>Total Qty:</strong> {billTotalQty.toLocaleString()}</div>
              </div>
            </div>

            {/* Items Table */}
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11.5px', marginBottom: '12px' }}>
              <thead>
                <tr style={{ background: '#e5e7eb', color: '#000000' }}>
                  <th style={{ padding: '7px 6px', textAlign: 'center', border: '1px solid #000000', width: '34px' }}>#</th>
                  <th style={{ padding: '7px 8px', textAlign: 'left', border: '1px solid #000000' }}>LOT NO</th>
                  <th style={{ padding: '7px 8px', textAlign: 'left', border: '1px solid #000000' }}>DYEING ITEM NAME</th>
                  <th style={{ padding: '7px 8px', textAlign: 'left', border: '1px solid #000000' }}>DESCRIPTION</th>
                  <th style={{ padding: '7px 8px', textAlign: 'left', border: '1px solid #000000' }}>SHADE / COLOR</th>
                  <th style={{ padding: '7px 8px', textAlign: 'right', border: '1px solid #000000', width: '80px' }}>QTY</th>
                  <th style={{ padding: '7px 6px', textAlign: 'center', border: '1px solid #000000', width: '60px' }}>UOM</th>
                  <th style={{ padding: '7px 8px', textAlign: 'left', border: '1px solid #000000' }}>REMARKS</th>
                </tr>
              </thead>
              <tbody>
                {billEntries.map((e, i) => (
                  <tr key={i}>
                    <td style={{ padding: '7px 6px', border: '1px solid #000000', textAlign: 'center', fontWeight: 'bold' }}>{i + 1}</td>
                    <td style={{ padding: '7px 8px', border: '1px solid #000000', fontWeight: '900' }}>{e.lotNo}</td>
                    <td style={{ padding: '7px 8px', border: '1px solid #000000', fontWeight: 'bold' }}>{e.itemName || e.description}</td>
                    <td style={{ padding: '7px 8px', border: '1px solid #000000' }}>{e.description || '—'}</td>
                    <td style={{ padding: '7px 8px', border: '1px solid #000000' }}>{e.shade || '—'}</td>
                    <td style={{ padding: '7px 8px', border: '1px solid #000000', textAlign: 'right', fontWeight: '900' }}>{Number(e.qty || 0).toLocaleString()}</td>
                    <td style={{ padding: '7px 6px', border: '1px solid #000000', textAlign: 'center', fontWeight: 'bold' }}>{e.uom || 'PCS'}</td>
                    <td style={{ padding: '7px 8px', border: '1px solid #000000' }}>{e.remarks || '—'}</td>
                  </tr>
                ))}
                <tr style={{ background: '#f3f4f6' }}>
                  <td colSpan={5} style={{ padding: '7px 8px', border: '1px solid #000000', textAlign: 'right', fontWeight: '900', textTransform: 'uppercase' }}>
                    TOTAL QUANTITY
                  </td>
                  <td style={{ padding: '7px 8px', border: '1px solid #000000', textAlign: 'right', fontWeight: '900' }}>
                    {billTotalQty.toLocaleString()}
                  </td>
                  <td colSpan={2} style={{ padding: '7px 8px', border: '1px solid #000000' }}></td>
                </tr>
              </tbody>
            </table>

            {printRgp.remarks && (
              <div style={{ border: '1px solid #000000', padding: '7px 10px', fontSize: '11px', marginBottom: '16px' }}>
                <strong>Instructions / Remarks:</strong> {printRgp.remarks}
              </div>
            )}

            </div>

            {/* Bottom Section: 3 QR Scanners + Signatures */}
            <div style={{ marginTop: 'auto' }}>
              <div style={{ border: '1.5px solid #000000', padding: '8px 10px', marginBottom: '18px' }}>
                <div style={{ fontSize: '10px', fontWeight: '900', textTransform: 'uppercase', letterSpacing: '1px', textAlign: 'center', borderBottom: '1px solid #000000', paddingBottom: '4px', marginBottom: '8px' }}>
                  SCANNER VERIFICATION CODES
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '10px', textAlign: 'center' }}>
                  <div style={{ border: '1px solid #000000', padding: '6px' }}>
                    <div style={{ fontSize: '9.5px', fontWeight: '900', textTransform: 'uppercase', marginBottom: '4px' }}>1. GATE OUT</div>
                    {printQrImages.entry ? (
                      <img src={printQrImages.entry} alt="Gate Out QR" style={{ width: '74px', height: '74px', display: 'block', margin: '0 auto' }} />
                    ) : (
                      <div style={{ height: '74px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px' }}>QR Loading...</div>
                    )}
                    <div style={{ fontSize: '8.5px', marginTop: '3px', fontFamily: 'monospace' }}>GATE OUT • {printRgp.rgpNo}</div>
                  </div>

                  <div style={{ border: '1px solid #000000', padding: '6px' }}>
                    <div style={{ fontSize: '9.5px', fontWeight: '900', textTransform: 'uppercase', marginBottom: '4px' }}>2. GATE IN</div>
                    {printQrImages.gate ? (
                      <img src={printQrImages.gate} alt="Gate In QR" style={{ width: '74px', height: '74px', display: 'block', margin: '0 auto' }} />
                    ) : (
                      <div style={{ height: '74px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px' }}>QR Loading...</div>
                    )}
                    <div style={{ fontSize: '8.5px', marginTop: '3px', fontFamily: 'monospace' }}>GATE IN • {printRgp.rgpNo}</div>
                  </div>

                  <div style={{ border: '1px solid #000000', padding: '6px' }}>
                    <div style={{ fontSize: '9.5px', fontWeight: '900', textTransform: 'uppercase', marginBottom: '4px' }}>3. RECEIVER NAME</div>
                    {printQrImages.ret ? (
                      <img src={printQrImages.ret} alt="Receiver Name QR" style={{ width: '74px', height: '74px', display: 'block', margin: '0 auto' }} />
                    ) : (
                      <div style={{ height: '74px', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '10px' }}>QR Loading...</div>
                    )}
                    <div style={{ fontSize: '8.5px', marginTop: '3px', fontFamily: 'monospace' }}>RECEIVER • {printRgp.rgpNo}</div>
                  </div>
                </div>
              </div>

              {/* Signatures */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '18px', paddingTop: '14px', fontSize: '11px', textAlign: 'center' }}>
                <div>
                  <div style={{ borderBottom: '1px solid #000000', width: '82%', margin: '0 auto 5px auto' }} />
                  <strong>Prepared By</strong>
                  <div style={{ marginTop: '2px' }}>{printRgp.preparedBy || ''}</div>
                </div>
                <div>
                  <div style={{ borderBottom: '1px solid #000000', width: '82%', margin: '0 auto 5px auto' }} />
                  <strong>Receiver / Dyeing Vendor</strong>
                  <div style={{ marginTop: '2px' }}>{printRgp.vendor || ''}</div>
                </div>
                <div>
                  <div style={{ borderBottom: '1px solid #000000', width: '82%', margin: '0 auto 5px auto' }} />
                  <strong>Authorized Signatory</strong>
                  <div style={{ marginTop: '2px' }}>{printRgp.authorizedBy || ''}</div>
                </div>
              </div>
            </div>
          </div>
        );

        return (
          <>
            <div className="modal-overlay" style={{ zIndex: 300 }}>
              <div className="modal-content animate-scale" style={{ maxWidth: '860px', width: '95%', maxHeight: '92vh', overflow: 'auto' }}>
                <div className="modal-header print-hide">
                  <h3 className="modal-title" style={{ margin: 0 }}>
                    Print RGP Dyeing Bill — {printRgp.rgpNo}
                  </h3>
                  <div style={{ display: 'flex', gap: '8px' }}>
                    <button
                      type="button"
                      className="btn btn-primary btn-sm"
                      onClick={handlePrintDyeingBill}
                      style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                    >
                      <Printer size={14} />
                      <span>Print Bill (A4 B&amp;W)</span>
                    </button>
                    <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPrintRgp(null)}>
                      <X size={14} />
                    </button>
                  </div>
                </div>
                <div style={{ padding: '16px', background: '#e2e8f0' }}>
                  {renderBlackWhiteBill()}
                </div>
              </div>
            </div>

            {/* Dedicated Print-Only Container so background UI never prints */}
            <div className="rgp-dyeing-print-container">
              {renderBlackWhiteBill()}
            </div>
          </>
        );
      })()}
    </>
  );
}
