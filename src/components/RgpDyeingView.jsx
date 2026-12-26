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
  const [printRgp, setPrintRgp] = useState(null);
  const [printQrUrl, setPrintQrUrl] = useState('');

  const fetchRgpAndCutting = useCallback(async () => {
    setLoading(true);
    try {
      const [rgpRes, chRes] = await Promise.all([
        fetch(`${getBackendUrl()}/api/rgp-dyeing`),
        fetch(`${getBackendUrl()}/api/cutting-headers`).catch(() => null)
      ]);
      if (rgpRes && rgpRes.ok) {
        const data = await rgpRes.json();
        if (Array.isArray(data)) setAllRgps(data);
      }
      if (chRes && chRes.ok) {
        const chData = await chRes.json();
        if (Array.isArray(chData)) setCuttingHeaders(chData);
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

  // All rows from dedicated rgp_dyeing table
  const dyeingRgps = useMemo(() => {
    return Array.isArray(allRgps) ? allRgps : [];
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
          description: String(r.itemName).trim(),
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
      const res = await fetch(`${getBackendUrl()}/api/rgp-dyeing`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to save RGP Dyeing entry.');
      }

      setFormSuccess(`Created ${assignedRgpNo} successfully with ${payload.entries.length} dyeing item(s)!`);
      setRows([EMPTY_ROW()]);
      setRemarks('');
      setVehicleNo('');
      setExpectedReturnDate('');
      await fetchRgpAndCutting();
      setPrintRgp(payload);
    } catch (err) {
      setFormError(err?.message || 'Failed to save RGP Dyeing entry.');
    } finally {
      setSubmitting(false);
    }
  };

  // Generate QR code whenever printRgp opens
  useEffect(() => {
    if (!printRgp) {
      setPrintQrUrl('');
      return;
    }
    const url = `${window.location.origin}/?rgp=${encodeURIComponent(printRgp.rgpNo)}`;
    QRCode.toDataURL(url, { width: 120, margin: 1 })
      .then((dataUrl) => setPrintQrUrl(dataUrl))
      .catch(() => setPrintQrUrl(''));
  }, [printRgp]);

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
    <div style={{ padding: '16px 20px', maxWidth: '1400px', margin: '0 auto' }}>
      {/* Navy Blue Header Banner */}
      <div
        style={{
          background: 'linear-gradient(135deg, #0f2557 0%, #1e3a8a 60%, #1d4ed8 100%)',
          borderRadius: '16px',
          padding: '20px 24px',
          color: '#ffffff',
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '16px',
          boxShadow: '0 10px 28px rgba(15, 37, 87, 0.22)',
          marginBottom: '18px'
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

          {/* Header fields */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
              gap: '14px',
              marginBottom: '20px'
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

          {/* Dyeing Items Table */}
          <div style={{ marginBottom: '16px' }}>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '10px', marginBottom: '10px' }}>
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

          {/* Remarks & Submit */}
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '14px', alignItems: 'flex-end', justifyContent: 'space-between' }}>
            <div style={{ flex: '1 1 320px' }}>
              <label style={{ display: 'block', fontSize: '11.5px', fontWeight: '800', color: '#475569', marginBottom: '5px', textTransform: 'uppercase' }}>
                Remarks / Dyeing Instructions
              </label>
              <input
                type="text"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                placeholder="Optional dyeing notes..."
                style={{
                  width: '100%',
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: '1px solid var(--border-color, #cbd5e1)',
                  fontSize: '13px'
                }}
              />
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

      {/* PRINT MODAL */}
      {printRgp && (
        <div className="modal-overlay" style={{ zIndex: 300 }}>
          <div className="modal-content animate-scale" style={{ maxWidth: '820px', width: '95%', maxHeight: '92vh', overflow: 'auto' }}>
            <div className="modal-header print-hide">
              <h3 className="modal-title" style={{ margin: 0 }}>
                Print RGP Dyeing Slip — {printRgp.rgpNo}
              </h3>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => window.print()}
                  style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                >
                  <Printer size={14} />
                  <span>Print Slip</span>
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setPrintRgp(null)}>
                  <X size={14} />
                </button>
              </div>
            </div>

            <div style={{ padding: '24px', background: '#fff', color: '#000', fontFamily: 'Arial, sans-serif' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2px solid #0f2557', paddingBottom: '12px', marginBottom: '14px' }}>
                <div>
                  <h2 style={{ margin: 0, fontSize: '18px', fontWeight: 'bold', color: '#0f2557' }}>
                    RETURNABLE GATE PASS — DYEING
                  </h2>
                  <div style={{ fontSize: '12px', color: '#475569', marginTop: '2px' }}>
                    RGP No: <strong>{printRgp.rgpNo}</strong> | Date: <strong>{printRgp.date}</strong>
                  </div>
                </div>
                {printQrUrl && (
                  <img src={printQrUrl} alt="QR" style={{ width: '76px', height: '76px', border: '1px solid #cbd5e1', padding: '2px' }} />
                )}
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px', border: '1px solid #000', padding: '10px', borderRadius: '4px', marginBottom: '14px', fontSize: '12px' }}>
                <div><strong>Dyeing Vendor:</strong> {printRgp.vendor}</div>
                <div><strong>Department:</strong> Dyeing</div>
                <div><strong>Prepared By:</strong> {printRgp.preparedBy || '—'}</div>
                <div><strong>Expected Return:</strong> {printRgp.expectedReturnDate || '—'}</div>
                {printRgp.vehicleNo && <div><strong>Vehicle / Ref:</strong> {printRgp.vehicleNo}</div>}
                {printRgp.remarks && <div style={{ gridColumn: 'span 2' }}><strong>Remarks:</strong> {printRgp.remarks}</div>}
              </div>

              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', marginBottom: '24px' }}>
                <thead>
                  <tr style={{ background: '#0f2557', color: '#fff' }}>
                    <th style={{ padding: '7px', textAlign: 'left', border: '1px solid #0f2557' }}>#</th>
                    <th style={{ padding: '7px', textAlign: 'left', border: '1px solid #0f2557' }}>Lot No</th>
                    <th style={{ padding: '7px', textAlign: 'left', border: '1px solid #0f2557' }}>Dyeing Item</th>
                    <th style={{ padding: '7px', textAlign: 'left', border: '1px solid #0f2557' }}>Shade</th>
                    <th style={{ padding: '7px', textAlign: 'right', border: '1px solid #0f2557' }}>Qty</th>
                    <th style={{ padding: '7px', textAlign: 'center', border: '1px solid #0f2557' }}>UOM</th>
                  </tr>
                </thead>
                <tbody>
                  {(printRgp.entries || []).map((e, i) => (
                    <tr key={i}>
                      <td style={{ padding: '7px', border: '1px solid #cbd5e1' }}>{i + 1}</td>
                      <td style={{ padding: '7px', border: '1px solid #cbd5e1', fontWeight: 'bold' }}>{e.lotNo}</td>
                      <td style={{ padding: '7px', border: '1px solid #cbd5e1', fontWeight: 'bold' }}>{e.itemName || e.description}</td>
                      <td style={{ padding: '7px', border: '1px solid #cbd5e1' }}>{e.shade || '—'}</td>
                      <td style={{ padding: '7px', border: '1px solid #cbd5e1', textAlign: 'right', fontWeight: 'bold' }}>{e.qty}</td>
                      <td style={{ padding: '7px', border: '1px solid #cbd5e1', textAlign: 'center' }}>{e.uom || 'PCS'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: '16px', paddingTop: '24px', fontSize: '11.5px', textAlign: 'center' }}>
                <div>
                  <div style={{ borderBottom: '1px solid #000', width: '80%', margin: '0 auto 6px auto' }} />
                  <strong>Prepared By</strong>
                </div>
                <div>
                  <div style={{ borderBottom: '1px solid #000', width: '80%', margin: '0 auto 6px auto' }} />
                  <strong>Receiver / Dyeing Party</strong>
                </div>
                <div>
                  <div style={{ borderBottom: '1px solid #000', width: '80%', margin: '0 auto 6px auto' }} />
                  <strong>Authorized Signatory</strong>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
