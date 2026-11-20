import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  RotateCcw, Search, RefreshCw, CheckCircle2, AlertCircle, ChevronDown,
  Clock, User, Building, FileText, Printer, X, Disc, ArrowDownLeft, Layers, Tag, MapPin
} from 'lucide-react';
import SearchableLocationSelect from '../SearchableLocationSelect';
import { getBackendUrl } from '../../utils/api';

export default function ConeMaterialReturnView({ currentUser }) {
  // Return Mode: 'item_code' (Item Code Wise - Default) vs 'issue_voucher' (Issue Voucher Wise)
  const [returnMode, setReturnMode] = useState('item_code');

  // Materials & Issues records available for returning
  const [materials, setMaterials] = useState([]);
  const [loadingMaterials, setLoadingMaterials] = useState(false);
  const [issues, setIssues] = useState([]);
  const [loadingIssues, setLoadingIssues] = useState(false);

  // Form Fields
  const [selectedItemCode, setSelectedItemCode] = useState('');
  const [selectedIssue, setSelectedIssue] = useState(null);
  const [returnByName, setReturnByName] = useState('');
  const [returnType, setReturnType] = useState('MIXED'); // 'MIXED' | 'EMPTY_ONLY' | 'PARTIAL_ONLY'
  const [emptyConePcs, setEmptyConePcs] = useState('');
  const [partialConePcs, setPartialConePcs] = useState('');
  const [returnConePcs, setReturnConePcs] = useState('');
  const [receivedBy, setReceivedBy] = useState(() => currentUser?.name || 'Store Person');
  const [returnDate, setReturnDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [returnLocation, setReturnLocation] = useState('');
  const [materialCondition, setMaterialCondition] = useState('Good / Empty Cones Reusable');
  const [remarks, setRemarks] = useState('');

  // Dropdown search states
  const [searchItemCodeQuery, setSearchItemCodeQuery] = useState('');
  const [isItemCodeDropdownOpen, setIsItemCodeDropdownOpen] = useState(false);
  const [searchIssueQuery, setSearchIssueQuery] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

  // Status & Feedback
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formSuccess, setFormSuccess] = useState('');
  const [formError, setFormError] = useState('');

  // Returns History Table
  const [returns, setReturns] = useState([]);
  const [loadingReturns, setLoadingReturns] = useState(false);
  const [historySearch, setHistorySearch] = useState('');

  // Printable Return Slip Modal
  const [printSlipModal, setPrintSlipModal] = useState(null);

  // Fetch cone materials
  const fetchMaterials = useCallback(async () => {
    try {
      setLoadingMaterials(true);
      const res = await fetch(`${getBackendUrl()}/api/cone/materials`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.materials)) {
          setMaterials(data.materials);
        }
      }
    } catch (err) {
      console.warn('Failed to fetch cone materials:', err);
    } finally {
      setLoadingMaterials(false);
    }
  }, []);

  // Fetch issue records with remaining returnable PCS
  const fetchIssues = useCallback(async () => {
    try {
      setLoadingIssues(true);
      const res = await fetch(`${getBackendUrl()}/api/cone/issue`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.issues)) {
          setIssues(data.issues);
        }
      }
    } catch (err) {
      console.warn('Failed to fetch issues for return:', err);
    } finally {
      setLoadingIssues(false);
    }
  }, []);

  // Fetch return history
  const fetchReturns = useCallback(async () => {
    try {
      setLoadingReturns(true);
      const res = await fetch(`${getBackendUrl()}/api/cone/return`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.returns)) {
          setReturns(data.returns);
        }
      }
    } catch (err) {
      console.warn('Failed to fetch cone returns:', err);
    } finally {
      setLoadingReturns(false);
    }
  }, []);

  // Fetch warehouse locations from database
  const [warehouseLocations, setWarehouseLocations] = useState([]);
  const [loadingLocations, setLoadingLocations] = useState(false);

  const fetchLocations = useCallback(async () => {
    try {
      setLoadingLocations(true);
      const res = await fetch(`${getBackendUrl()}/api/warehouse-locations`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.data)) {
          setWarehouseLocations(data.data);
        }
      }
    } catch (err) {
      console.warn('Failed to fetch warehouse locations:', err);
    } finally {
      setLoadingLocations(false);
    }
  }, []);

  useEffect(() => {
    fetchMaterials();
    fetchIssues();
    fetchReturns();
    fetchLocations();
  }, [fetchMaterials, fetchIssues, fetchReturns, fetchLocations]);

  // Combined location options: database warehouse locations + distinct locations from cone materials and returns
  const locationOptions = useMemo(() => {
    const list = [...warehouseLocations];
    const seen = new Set(
      list.map(l => (typeof l === 'string' ? l : (l.code || l.label || '')).trim().toLowerCase())
    );

    (materials || []).forEach(m => {
      const locStr = (m.location || '').trim();
      if (locStr && !seen.has(locStr.toLowerCase())) {
        seen.add(locStr.toLowerCase());
        list.push({
          code: locStr,
          label: locStr,
          warehouse: locStr.includes(' - ') ? locStr.split(' - ')[0].trim() : 'Yarn Store'
        });
      }
    });

    (returns || []).forEach(r => {
      const locStr = (r.return_location || '').trim();
      if (locStr && !seen.has(locStr.toLowerCase())) {
        seen.add(locStr.toLowerCase());
        list.push({
          code: locStr,
          label: locStr,
          warehouse: locStr.includes(' - ') ? locStr.split(' - ')[0].trim() : 'Yarn Store'
        });
      }
    });

    return list;
  }, [warehouseLocations, materials, returns]);

  // Filter issues for dropdown: show issues that have remaining returnable PCS > 0
  const returnableIssues = useMemo(() => {
    return issues.filter(i => {
      const remaining = parseFloat(i.remaining_returnable_pcs) || 0;
      return remaining > 0;
    });
  }, [issues]);

  // Group open issues and pending balances by Yarn Item Code
  const itemCodesSummary = useMemo(() => {
    const map = {};

    // First populate from registered cone materials
    (materials || []).forEach(m => {
      const code = (m.cone_item_code || '').trim().toUpperCase();
      if (!code) return;
      map[code] = {
        cone_item_code: code,
        cone_material_name: m.cone_material_name || '',
        unit: m.unit || 'CONE',
        totalIssued: 0,
        totalReturned: 0,
        totalPendingOnFloor: 0,
        openIssues: []
      };
    });

    // Then accumulate issues
    (issues || []).forEach(i => {
      const code = (i.cone_item_code || '').trim().toUpperCase();
      if (!code) return;
      if (!map[code]) {
        map[code] = {
          cone_item_code: code,
          cone_material_name: i.cone_material_name || '',
          unit: 'CONE',
          totalIssued: 0,
          totalReturned: 0,
          totalPendingOnFloor: 0,
          openIssues: []
        };
      }
      const issued = parseFloat(i.issue_cone_pcs) || 0;
      const returned = parseFloat(i.already_returned_pcs) || 0;
      const remaining = parseFloat(i.remaining_returnable_pcs) || 0;

      map[code].totalIssued += issued;
      map[code].totalReturned += returned;
      if (remaining > 0) {
        map[code].totalPendingOnFloor += remaining;
        map[code].openIssues.push(i);
      }
    });

    return Object.values(map);
  }, [materials, issues]);

  // Filtered item codes for search dropdown
  const filteredItemCodes = useMemo(() => {
    let list = itemCodesSummary;
    if (searchItemCodeQuery.trim()) {
      const q = searchItemCodeQuery.toLowerCase().trim();
      list = list.filter(item =>
        item.cone_item_code.toLowerCase().includes(q) ||
        item.cone_material_name.toLowerCase().includes(q)
      );
    }
    // Sort so items with pending cones on floor appear first
    return [...list].sort((a, b) => b.totalPendingOnFloor - a.totalPendingOnFloor);
  }, [itemCodesSummary, searchItemCodeQuery]);

  // Handle selecting Yarn Item Code
  const handleSelectItemCode = (item) => {
    setSelectedItemCode(item.cone_item_code);
    setIsItemCodeDropdownOpen(false);

    if (item.openIssues && item.openIssues.length > 0) {
      const firstIssue = item.openIssues[0];
      setSelectedIssue(firstIssue);
      setReturnByName(firstIssue.receiver_name || '');
    } else {
      setSelectedIssue(null);
    }
  };

  // Open issues for the currently selected item code
  const itemOpenIssues = useMemo(() => {
    if (!selectedItemCode) return [];
    return returnableIssues.filter(i => (i.cone_item_code || '').toUpperCase() === selectedItemCode.toUpperCase());
  }, [selectedItemCode, returnableIssues]);

  const filteredIssues = useMemo(() => {
    if (!searchIssueQuery.trim()) return returnableIssues;
    const q = searchIssueQuery.toLowerCase().trim();
    return returnableIssues.filter(i =>
      (i.issue_no || '').toLowerCase().includes(q) ||
      (i.cone_item_code || '').toLowerCase().includes(q) ||
      (i.cone_material_name || '').toLowerCase().includes(q) ||
      (i.receiver_name || '').toLowerCase().includes(q)
    );
  }, [returnableIssues, searchIssueQuery]);

  // Current material name display
  const currentMaterialName = useMemo(() => {
    if (selectedIssue?.cone_material_name) return selectedIssue.cone_material_name;
    if (selectedItemCode) {
      const it = itemCodesSummary.find(x => x.cone_item_code === selectedItemCode);
      return it?.cone_material_name || '';
    }
    return '';
  }, [selectedIssue, selectedItemCode, itemCodesSummary]);

  // Current registered material object
  const currentMaterial = useMemo(() => {
    const code = (selectedIssue?.cone_item_code || selectedItemCode || '').trim().toUpperCase();
    if (!code) return null;
    return (materials || []).find(m => (m.cone_item_code || '').trim().toUpperCase() === code) || null;
  }, [selectedIssue, selectedItemCode, materials]);

  // Auto-suggest registered storage location if returnLocation is empty
  useEffect(() => {
    if (currentMaterial?.location) {
      setReturnLocation(prev => prev || currentMaterial.location);
    }
  }, [currentMaterial]);

  // Max returnable PCS for selected issue / selected item code
  const maxReturnable = useMemo(() => {
    if (selectedIssue) return parseFloat(selectedIssue.remaining_returnable_pcs) || 0;
    if (selectedItemCode) {
      const it = itemCodesSummary.find(x => x.cone_item_code === selectedItemCode);
      return it ? it.totalPendingOnFloor : 0;
    }
    return 0;
  }, [selectedIssue, selectedItemCode, itemCodesSummary]);

  // Live Calculated Total Return Qty based on Empty & Partial
  const totalReturnCalculated = useMemo(() => {
    const emp = parseFloat(emptyConePcs) || 0;
    const part = parseFloat(partialConePcs) || 0;
    if (emp > 0 || part > 0) {
      return Math.round((emp + part) * 100) / 100;
    }
    return parseFloat(returnConePcs) || 0;
  }, [emptyConePcs, partialConePcs, returnConePcs]);

  // Outstanding remaining on floor after this return
  const liveRemainingOnFloor = useMemo(() => {
    if (!selectedIssue && !selectedItemCode) return 0;
    const rem = maxReturnable - totalReturnCalculated;
    return Math.round(rem * 100) / 100;
  }, [maxReturnable, totalReturnCalculated, selectedIssue, selectedItemCode]);

  // Handle Return Submit
  const handleReturnSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    if (!selectedIssue && !selectedItemCode) {
      setFormError('Please select a Yarn Item Code or Issue Number from the dropdown.');
      return;
    }

    const qty = totalReturnCalculated;
    if (isNaN(qty) || qty <= 0) {
      setFormError('Please enter return quantity greater than 0 (enter Empty Cones and/or Partial Cones).');
      return;
    }

    if (qty > maxReturnable) {
      setFormError(`Cannot return ${qty} CONE. Maximum returnable quantity is ${maxReturnable} CONE.`);
      return;
    }

    if (!receivedBy.trim()) {
      setFormError('Received By (Store Person Name) is required.');
      return;
    }

    if (!returnByName.trim()) {
      setFormError('Return By Name (Person Returning) is required.');
      return;
    }

    setIsSubmitting(true);
    try {
      const empQty = parseFloat(emptyConePcs) || 0;
      const partQty = parseFloat(partialConePcs) || 0;
      const effectiveIssueNo = selectedIssue ? selectedIssue.issue_no : 'AUTO';
      const effectiveItemCode = selectedItemCode || selectedIssue?.cone_item_code;
      const effectiveMaterialName = selectedIssue?.cone_material_name || currentMaterialName;

      const payload = {
        issue_no: effectiveIssueNo,
        cone_item_code: effectiveItemCode,
        return_cone_pcs: qty,
        empty_cone_pcs: empQty,
        partial_cone_pcs: partQty,
        return_type: returnType,
        returned_by: returnByName.trim(),
        return_by_name: returnByName.trim(),
        received_by: receivedBy.trim(),
        return_date: returnDate,
        return_location: returnLocation.trim(),
        material_condition: materialCondition,
        remarks: remarks.trim(),
        created_by: currentUser?.name || receivedBy.trim()
      };

      const res = await fetch(`${getBackendUrl()}/api/cone/return`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to record return');
      }

      const ret = data.returnEntry;
      setFormSuccess(
        `Cone Material Returned Successfully! Return No: ${ret.return_no} | Item: ${effectiveItemCode} | Total ${qty} CONE Restocked (${empQty} Empty + ${partQty} Partial).`
      );

      // Offer print slip
      setPrintSlipModal({
        ...ret,
        cone_item_code: effectiveItemCode,
        cone_material_name: effectiveMaterialName,
        original_issue_pcs: selectedIssue?.issue_cone_pcs || maxReturnable,
        empty_cone_pcs: empQty,
        partial_cone_pcs: partQty,
        return_type: returnType,
        material_condition: materialCondition,
        return_location: returnLocation.trim(),
        remarks: remarks.trim()
      });

      // Reset fields
      setEmptyConePcs('');
      setPartialConePcs('');
      setReturnConePcs('');
      setReturnLocation('');
      setRemarks('');
      setSelectedIssue(null);
      setSelectedItemCode('');

      // Refresh
      fetchMaterials();
      fetchIssues();
      fetchReturns();

      setTimeout(() => setFormSuccess(''), 7000);
    } catch (err) {
      setFormError(err.message || 'Error processing cone return');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filtered returns history
  const displayedReturns = useMemo(() => {
    if (!historySearch.trim()) return returns;
    const q = historySearch.toLowerCase().trim();
    return returns.filter(r =>
      (r.return_no || '').toLowerCase().includes(q) ||
      (r.issue_no || '').toLowerCase().includes(q) ||
      (r.cone_item_code || '').toLowerCase().includes(q) ||
      (r.cone_material_name || '').toLowerCase().includes(q) ||
      (r.receiver_name || '').toLowerCase().includes(q) ||
      (r.received_by || '').toLowerCase().includes(q)
    );
  }, [returns, historySearch]);

  // Trigger Print Voucher
  const handlePrintReturnSlip = (slip) => {
    const printWindow = window.open('', '_blank', 'width=650,height=600');
    if (!printWindow) return;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Cone Return Receipt - ${slip.return_no}</title>
          <style>
            @page { size: auto; margin: 10mm; }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
              color: #0f172a;
              padding: 20px;
            }
            .box {
              border: 2px solid #0f172a;
              border-radius: 12px;
              padding: 20px;
              max-width: 550px;
              margin: 0 auto;
            }
            .header {
              display: flex;
              justify-content: space-between;
              align-items: center;
              border-bottom: 2px solid #e2e8f0;
              padding-bottom: 12px;
              margin-bottom: 16px;
            }
            .title {
              font-size: 18px;
              font-weight: 800;
              color: #ea580c;
              text-transform: uppercase;
            }
            .ret-no {
              font-family: monospace;
              font-size: 16px;
              font-weight: 800;
              background: #fff7ed;
              padding: 4px 10px;
              border-radius: 6px;
              color: #ea580c;
            }
            .grid {
              display: grid;
              grid-template-columns: 1fr 1fr;
              gap: 12px;
              margin-bottom: 16px;
              font-size: 13px;
            }
            .label {
              font-size: 11px;
              color: #64748b;
              font-weight: 700;
              text-transform: uppercase;
            }
            .value {
              font-weight: 700;
              color: #0f172a;
            }
            .breakdown-box {
              background: #f8fafc;
              border: 1.5px solid #e2e8f0;
              border-radius: 8px;
              padding: 12px;
              margin-bottom: 14px;
              display: flex;
              justify-content: space-around;
              text-align: center;
            }
            .qty-box {
              background: #fff7ed;
              border: 1.5px solid #fed7aa;
              border-radius: 8px;
              padding: 12px;
              text-align: center;
              margin-bottom: 20px;
            }
            .qty-val {
              font-size: 24px;
              font-weight: 900;
              color: #c2410c;
            }
            .sig-row {
              display: flex;
              justify-content: space-between;
              margin-top: 40px;
              padding-top: 20px;
              border-top: 1px dashed #cbd5e1;
            }
            .sig-box {
              text-align: center;
              font-size: 12px;
              font-weight: 700;
              width: 140px;
              border-top: 1px solid #0f172a;
              padding-top: 6px;
            }
          </style>
        </head>
        <body>
          <div class="box">
            <div class="header">
              <div>
                <div class="title">MH STORE — CONE RETURN RECEIPT</div>
                <div style="font-size: 11px; color: #64748b;">Yarn & Thread Cone Inward In Restock</div>
              </div>
              <div class="ret-no">${slip.return_no}</div>
            </div>

            <div class="grid">
              <div style="grid-column: span 2;">
                <div class="label">Cone Material Name</div>
                <div class="value" style="font-size: 15px;">${slip.cone_material_name || 'N/A'}</div>
              </div>
              <div>
                <div class="label">Cone Item Code</div>
                <div class="value" style="font-family: monospace;">${slip.cone_item_code}</div>
              </div>
              <div>
                <div class="label">Reference Issue No</div>
                <div class="value" style="font-family: monospace;">${slip.issue_no}</div>
              </div>
              <div>
                <div class="label">Returned By (Original Receiver)</div>
                <div class="value">${slip.receiver_name}</div>
              </div>
              <div>
                <div class="label">Received By (Store)</div>
                <div class="value">${slip.received_by}</div>
              </div>
              <div>
                <div class="label">Material Condition</div>
                <div class="value">${slip.material_condition || 'Good'}</div>
              </div>
              <div>
                <div class="label">Return Date</div>
                <div class="value">${new Date(slip.return_date || Date.now()).toLocaleDateString('en-IN')}</div>
              </div>
              <div>
                <div class="label">Return Category</div>
                <div class="value">${slip.return_type === 'EMPTY_ONLY' ? 'Empty Cones Only' : slip.return_type === 'PARTIAL_ONLY' ? 'Partial Cones Only' : 'Mixed Return (Empty + Partial)'}</div>
              </div>
              <div>
                <div class="label">Original Issued Qty</div>
                <div class="value">${slip.original_issue_pcs || '—'} CONE</div>
              </div>
            </div>

            <!-- Breakdown: Empty Cones vs Partial Cones -->
            <div class="breakdown-box">
              <div>
                <div style="font-size: 10px; font-weight: 800; color: #15803d; text-transform: uppercase;">1. Empty Cones (Spool)</div>
                <div style="font-size: 18px; font-weight: 900; color: #16a34a;">${slip.empty_cone_pcs || 0} PCS</div>
                <div style="font-size: 10px; color: #64748b;">For spool reuse/recycle</div>
              </div>
              <div style="width: 1px; background: #cbd5e1;"></div>
              <div>
                <div style="font-size: 10px; font-weight: 800; color: #0369a1; text-transform: uppercase;">2. Partial Cones (Thread)</div>
                <div style="font-size: 18px; font-weight: 900; color: #0284c7;">${slip.partial_cone_pcs || 0} PCS</div>
                <div style="font-size: 10px; color: #64748b;">With thread remaining</div>
              </div>
            </div>

            <div class="qty-box">
              <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; color: #9a3412;">Total Quantity Restocked into Live Inventory</div>
              <div class="qty-val">+${slip.return_cone_pcs} CONE</div>
            </div>

            <div class="sig-row">
              <div class="sig-box">Store Receiver</div>
              <div class="sig-box">Returning Person</div>
            </div>
          </div>
          <script>
            window.onload = function() {
              window.print();
              setTimeout(function() { window.close(); }, 750);
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  return (
    <div className="yarn-tablet-container" style={{ maxWidth: '1440px', margin: '0 auto', color: 'var(--text-main, #0f172a)' }}>
      {/* ── HEADER ──────────────────────────────────────────────────────── */}
      <div className="yarn-tablet-header" style={{
        background: 'linear-gradient(135deg, rgba(234, 88, 12, 0.08) 0%, rgba(2, 132, 199, 0.06) 100%)',
        padding: '20px 24px',
        borderRadius: '16px',
        border: '1px solid rgba(234, 88, 12, 0.2)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{
            width: '52px',
            height: '52px',
            borderRadius: '14px',
            background: 'linear-gradient(135deg, #ea580c 0%, #0284c7 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            boxShadow: '0 8px 16px rgba(234, 88, 12, 0.25)',
            flexShrink: 0
          }}>
            <RotateCcw size={28} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <h1 style={{ fontSize: '1.45rem', fontWeight: '800', margin: 0 }}>
                Yarn Material Return (Restock from Floor)
              </h1>
              <span style={{
                fontSize: '11px',
                fontWeight: '800',
                padding: '3px 8px',
                borderRadius: '9999px',
                backgroundColor: '#ffedd5',
                color: '#c2410c',
                border: '1px solid #fed7aa'
              }}>
                Prevents Over-Returns
              </span>
            </div>
            <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--text-muted, #64748b)' }}>
              Return unused or partial cones against real dispatch records. Automatically replenishes live inventory stock.
            </p>
          </div>
        </div>

        <button
          onClick={() => { fetchIssues(); fetchReturns(); }}
          disabled={loadingIssues || loadingReturns}
          className="yarn-touch-btn"
          style={{
            padding: '8px 14px',
            borderRadius: '8px',
            border: '1px solid var(--border-color, #cbd5e1)',
            background: 'var(--card-bg, #fff)',
            fontSize: '13px',
            fontWeight: '600',
            cursor: 'pointer'
          }}
        >
          <RefreshCw size={15} className={loadingReturns ? 'spin-animation' : ''} />
          <span>Refresh</span>
        </button>
      </div>

      {/* ── RETURN FORM CARD ────────────────────────────────────────────── */}
      <div className="yarn-tablet-card">
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '20px',
          borderBottom: '1px solid var(--border-color, #e2e8f0)',
          paddingBottom: '14px'
        }}>
          <h2 style={{ fontSize: '1.15rem', fontWeight: '700', margin: 0 }}>
            Record Cone Return to Store
          </h2>
          <span style={{ fontSize: '12px', color: '#64748b' }}>
            Auto-generates Return No (e.g. <code>RTCN00001</code>)
          </span>
        </div>

        {formError && (
          <div style={{
            padding: '12px 16px',
            backgroundColor: '#fef2f2',
            border: '1px solid #fecaca',
            color: '#b91c1c',
            borderRadius: '8px',
            marginBottom: '18px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '13px'
          }}>
            <AlertCircle size={16} />
            <span>{formError}</span>
          </div>
        )}

        {formSuccess && (
          <div style={{
            padding: '12px 16px',
            backgroundColor: '#f0fdf4',
            border: '1px solid #bbf7d0',
            color: '#15803d',
            borderRadius: '8px',
            marginBottom: '18px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            fontSize: '13px'
          }}>
            <CheckCircle2 size={16} />
            <span>{formSuccess}</span>
          </div>
        )}

        {/* ── RETURN MODE TOGGLE BANNER (ITEM CODE WISE vs ISSUE VOUCHER) ── */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '16px',
          background: '#f8fafc',
          padding: '8px 12px',
          borderRadius: '12px',
          border: '1px solid #e2e8f0'
        }}>
          <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={() => {
                setReturnMode('item_code');
                setIsDropdownOpen(false);
              }}
              className="yarn-touch-btn"
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                border: 'none',
                background: returnMode === 'item_code' ? '#0284c7' : 'transparent',
                color: returnMode === 'item_code' ? '#ffffff' : '#475569',
                fontWeight: '800',
                fontSize: '12.5px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: returnMode === 'item_code' ? '0 2px 8px rgba(2, 132, 199, 0.25)' : 'none',
                transition: 'all 0.15s ease'
              }}
            >
              <Layers size={15} />
              <span>Return Item Code Wise (Recommended)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                setReturnMode('issue_voucher');
                setIsItemCodeDropdownOpen(false);
              }}
              className="yarn-touch-btn"
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                border: 'none',
                background: returnMode === 'issue_voucher' ? '#ea580c' : 'transparent',
                color: returnMode === 'issue_voucher' ? '#ffffff' : '#475569',
                fontWeight: '800',
                fontSize: '12.5px',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: returnMode === 'issue_voucher' ? '0 2px 8px rgba(234, 88, 12, 0.25)' : 'none',
                transition: 'all 0.15s ease'
              }}
            >
              <FileText size={15} />
              <span>Return by Issue Voucher No</span>
            </button>
          </div>

          <div style={{ fontSize: '11.5px', color: '#64748b', fontWeight: '600' }}>
            {returnMode === 'item_code'
              ? '🎯 Primary: Select Yarn Item Code first'
              : '📋 Primary: Select Issue Voucher No first'}
          </div>
        </div>

        {/* ── QUICK SELECT BY YARN ITEM CODE (CONES ON FLOOR) ── */}
        {itemCodesSummary.filter(it => it.totalPendingOnFloor > 0).length > 0 && (
          <div style={{
            marginBottom: '16px',
            padding: '10px 14px',
            background: '#f0fdf4',
            border: '1px solid #bbf7d0',
            borderRadius: '10px',
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            flexWrap: 'wrap'
          }}>
            <span style={{ fontSize: '12px', fontWeight: '800', color: '#166534', display: 'flex', alignItems: 'center', gap: '5px' }}>
              <Tag size={13} color="#16a34a" />
              Pending Cones on Floor:
            </span>
            {itemCodesSummary.filter(it => it.totalPendingOnFloor > 0).map(it => (
              <button
                key={it.cone_item_code}
                type="button"
                onClick={() => {
                  setReturnMode('item_code');
                  handleSelectItemCode(it);
                }}
                style={{
                  padding: '4px 10px',
                  borderRadius: '6px',
                  border: selectedItemCode === it.cone_item_code ? '1.5px solid #0284c7' : '1px solid #cbd5e1',
                  background: selectedItemCode === it.cone_item_code ? '#e0f2fe' : '#ffffff',
                  color: selectedItemCode === it.cone_item_code ? '#0369a1' : '#334155',
                  fontSize: '11.5px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <span style={{ fontFamily: 'monospace', fontWeight: '800' }}>{it.cone_item_code}</span>
                <span style={{ color: '#64748b', fontWeight: '500' }}>({it.cone_material_name})</span>
                <span style={{
                  color: '#15803d',
                  fontWeight: '800',
                  background: '#dcfce7',
                  padding: '1px 6px',
                  borderRadius: '3px',
                  fontSize: '10.5px'
                }}>
                  {it.totalPendingOnFloor} CONE
                </span>
              </button>
            ))}
          </div>
        )}

        <form onSubmit={handleReturnSubmit}>
          <div className="yarn-tablet-grid" style={{ marginBottom: '20px' }}>
            {returnMode === 'item_code' ? (
              <>
                {/* 1. PRIMARY: Searchable Yarn Item Code Dropdown */}
                <div style={{ position: 'relative' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px' }}>
                    Yarn Item Code <span style={{ color: '#0284c7' }}>(Item Code Wise)</span> <span style={{ color: '#dc2626' }}>*</span>
                  </label>
                  <div
                    onClick={() => setIsItemCodeDropdownOpen(!isItemCodeDropdownOpen)}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: '1.5px solid #0284c7',
                      background: '#fff',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      boxSizing: 'border-box'
                    }}
                  >
                    <span style={{ fontSize: '13px', fontWeight: selectedItemCode ? '800' : '500', color: selectedItemCode ? '#0284c7' : '#94a3b8' }}>
                      {selectedItemCode ? (
                        (() => {
                          const it = itemCodesSummary.find(x => x.cone_item_code === selectedItemCode);
                          return `${it?.cone_item_code || selectedItemCode} — ${it?.cone_material_name || ''}`;
                        })()
                      ) : '— Select Yarn Item Code —'}
                    </span>
                    <ChevronDown size={16} color="#0284c7" />
                  </div>

                  {isItemCodeDropdownOpen && (
                    <div style={{
                      position: 'absolute',
                      top: 'calc(100% + 4px)',
                      left: 0,
                      right: 0,
                      background: '#fff',
                      border: '1px solid #cbd5e1',
                      borderRadius: '10px',
                      boxShadow: '0 10px 25px rgba(0,0,0,0.15)',
                      zIndex: 100,
                      padding: '8px',
                      maxHeight: '260px',
                      overflowY: 'auto'
                    }}>
                      <input
                        type="text"
                        placeholder="Search by Yarn Code or Material Name..."
                        value={searchItemCodeQuery}
                        onChange={(e) => setSearchItemCodeQuery(e.target.value)}
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          width: '100%',
                          padding: '8px 10px',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          fontSize: '12px',
                          marginBottom: '6px',
                          boxSizing: 'border-box'
                        }}
                      />
                      {filteredItemCodes.length > 0 ? (
                        filteredItemCodes.map(item => (
                          <div
                            key={item.cone_item_code}
                            onClick={() => handleSelectItemCode(item)}
                            style={{
                              padding: '8px 10px',
                              borderRadius: '6px',
                              cursor: 'pointer',
                              fontSize: '13px',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              backgroundColor: selectedItemCode === item.cone_item_code ? '#e0f2fe' : 'transparent'
                            }}
                            onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f1f5f9'}
                            onMouseLeave={(e) => e.currentTarget.style.backgroundColor = selectedItemCode === item.cone_item_code ? '#e0f2fe' : 'transparent'}
                          >
                            <div>
                              <span style={{ fontFamily: 'monospace', fontWeight: '800', color: '#0284c7', marginRight: '8px' }}>
                                {item.cone_item_code}
                              </span>
                              <span style={{ fontWeight: '600', color: '#0f172a' }}>
                                {item.cone_material_name}
                              </span>
                            </div>
                            <span style={{
                              fontSize: '11px',
                              fontWeight: '800',
                              color: item.totalPendingOnFloor > 0 ? '#15803d' : '#64748b',
                              background: item.totalPendingOnFloor > 0 ? '#dcfce7' : '#f1f5f9',
                              padding: '2px 8px',
                              borderRadius: '4px'
                            }}>
                              {item.totalPendingOnFloor > 0 ? `${item.totalPendingOnFloor} CONE ON FLOOR` : '0 PENDING'}
                            </span>
                          </div>
                        ))
                      ) : (
                        <div style={{ padding: '12px', textAlign: 'center', color: '#94a3b8', fontSize: '12px' }}>
                          No matching yarn item codes found
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* 2. Auto-Fetched Yarn Material Name */}
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px' }}>
                    Yarn Material Name <span style={{ color: '#0284c7', fontSize: '11px' }}>(Auto-Fetched)</span>
                  </label>
                  <input
                    type="text"
                    value={currentMaterialName}
                    readOnly
                    disabled
                    placeholder="Auto-fetched on item code select"
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: '1.5px solid #cbd5e1',
                      background: '#f8fafc',
                      fontWeight: '700',
                      fontSize: '13px',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>

                {/* 3. Associated Issue Number (Reference) */}
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px' }}>
                    Issue Number Reference <span style={{ color: '#0284c7', fontSize: '11px' }}>(Auto-Linked)</span>
                  </label>
                  {itemOpenIssues.length > 0 ? (
                    <select
                      value={selectedIssue?.issue_no || ''}
                      onChange={(e) => {
                        const is = itemOpenIssues.find(x => x.issue_no === e.target.value);
                        setSelectedIssue(is || null);
                        if (is) setReturnByName(is.receiver_name || '');
                      }}
                      style={{
                        width: '100%',
                        padding: '10px 12px',
                        borderRadius: '8px',
                        border: '1.5px solid #cbd5e1',
                        background: '#fff',
                        fontWeight: '700',
                        fontSize: '13px',
                        boxSizing: 'border-box',
                        color: '#0f172a'
                      }}
                    >
                      {itemOpenIssues.map(i => (
                        <option key={i.id} value={i.issue_no}>
                          {i.issue_no} — {i.receiver_name} (Floor Pending: {i.remaining_returnable_pcs} CONE)
                        </option>
                      ))}
                    </select>
                  ) : (
                    <div style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: '1.5px solid #e2e8f0',
                      background: '#f8fafc',
                      fontSize: '12px',
                      color: selectedItemCode ? '#b45309' : '#94a3b8',
                      fontWeight: '600',
                      boxSizing: 'border-box'
                    }}>
                      {selectedItemCode ? 'Auto-FIFO Clearing against floor stock' : 'Select Item Code first'}
                    </div>
                  )}
                </div>
              </>
            ) : (
              <>
                {/* 1. Searchable Issue Number Dropdown (Issue Voucher Mode) */}
                <div style={{ position: 'relative' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px' }}>
                    Issue Number (Reference) <span style={{ color: '#dc2626' }}>*</span>
                  </label>
                  <div
                    onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                    style={{
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: '1.5px solid #ea580c',
                      background: '#fff',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      boxSizing: 'border-box'
                    }}
                  >
                    <span style={{ fontSize: '13px', fontWeight: selectedIssue ? '700' : '500', color: selectedIssue ? '#0f172a' : '#94a3b8' }}>
                      {selectedIssue ? `${selectedIssue.issue_no} — ${selectedIssue.cone_material_name} (${selectedIssue.receiver_name}${selectedIssue.supervisor_name || selectedIssue.material_cone_detail ? ` • Sup: ${selectedIssue.supervisor_name || selectedIssue.material_cone_detail}` : ''})` : '— Select Original Issue —'}
                    </span>
                    <ChevronDown size={16} color="#64748b" />
                  </div>

                  {isDropdownOpen && (
                    <div style={{
                      position: 'absolute',
                      top: 'calc(100% + 4px)',
                      left: 0,
                      right: 0,
                      background: '#fff',
                      border: '1px solid #cbd5e1',
                      borderRadius: '10px',
                      boxShadow: '0 10px 25px rgba(0,0,0,0.15)',
                      zIndex: 100,
                      padding: '8px',
                      maxHeight: '260px',
                      overflowY: 'auto'
                    }}>
                      <input
                        type="text"
                        placeholder="Search by issue no, code, receiver..."
                        value={searchIssueQuery}
                        onChange={(e) => setSearchIssueQuery(e.target.value)}
                        onClick={(e) => e.stopPropagation()}
                        style={{
                          width: '100%',
                          padding: '8px 10px',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          fontSize: '12px',
                          marginBottom: '6px',
                          boxSizing: 'border-box'
                        }}
                      />
                      {filteredIssues.length > 0 ? (
                        filteredIssues.map(i => (
                          <div
                            key={i.id}
                            onClick={() => {
                              setSelectedIssue(i);
                              setSelectedItemCode(i.cone_item_code);
                              setReturnByName(i.receiver_name || '');
                              setIsDropdownOpen(false);
                            }}
                            style={{
                              padding: '8px 10px',
                              borderRadius: '6px',
                              cursor: 'pointer',
                              fontSize: '13px',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              backgroundColor: selectedIssue?.id === i.id ? '#ffedd5' : 'transparent'
                            }}
                            onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f1f5f9'}
                            onMouseLeave={(e) => e.currentTarget.style.backgroundColor = selectedIssue?.id === i.id ? '#ffedd5' : 'transparent'}
                          >
                            <div>
                              <span style={{ fontFamily: 'monospace', fontWeight: '800', color: '#ea580c', marginRight: '8px' }}>
                                {i.issue_no}
                              </span>
                              <span style={{ fontWeight: '600', color: '#0f172a' }}>
                                {i.cone_material_name}
                              </span>
                              <span style={{ fontSize: '11px', color: '#64748b', marginLeft: '6px' }}>
                                ({i.receiver_name}{i.supervisor_name || i.material_cone_detail ? ` • Sup: ${i.supervisor_name || i.material_cone_detail}` : ''})
                              </span>
                            </div>
                            <span style={{ fontSize: '11px', fontWeight: '800', color: '#c2410c', background: '#ffedd5', padding: '2px 6px', borderRadius: '4px' }}>
                              Remaining: {i.remaining_returnable_pcs} CONE
                            </span>
                          </div>
                        ))
                      ) : (
                        <div style={{ padding: '12px', textAlign: 'center', color: '#94a3b8', fontSize: '12px' }}>
                          {returnableIssues.length === 0 ? 'No open issues with returnable cones found.' : 'No matching issues found.'}
                        </div>
                      )}
                    </div>
                  )}
                </div>

                {/* 2. Auto-Fetched Yarn Item Code */}
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px' }}>
                    Yarn Item Code <span style={{ color: '#0284c7', fontSize: '11px' }}>(Auto-Fetched)</span>
                  </label>
                  <input
                    type="text"
                    value={selectedIssue ? selectedIssue.cone_item_code : ''}
                    readOnly
                    disabled
                    placeholder="Auto-fetched on selection"
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: '1.5px solid #cbd5e1',
                      background: '#f8fafc',
                      fontFamily: 'monospace',
                      fontWeight: '800',
                      fontSize: '13px',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>

                {/* 3. Auto-Fetched Yarn Material Name */}
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px' }}>
                    Yarn Material Name <span style={{ color: '#0284c7', fontSize: '11px' }}>(Auto-Fetched)</span>
                  </label>
                  <input
                    type="text"
                    value={selectedIssue ? selectedIssue.cone_material_name : ''}
                    readOnly
                    disabled
                    placeholder="Auto-fetched on selection"
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: '1.5px solid #cbd5e1',
                      background: '#f8fafc',
                      fontWeight: '700',
                      fontSize: '13px',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>
              </>
            )}

            {/* 4. Return By Name (Person Returning the Cones) */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px' }}>
                Return By Name (Person Returning) <span style={{ color: '#dc2626' }}>*</span>
              </label>
              <input
                type="text"
                placeholder="Name of person returning yarn cones"
                value={returnByName}
                onChange={(e) => setReturnByName(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1.5px solid #ea580c',
                  background: '#fff',
                  fontWeight: '700',
                  fontSize: '13px',
                  boxSizing: 'border-box'
                }}
                required
              />
              {selectedIssue?.receiver_name && (
                <div style={{ fontSize: '11px', color: '#64748b', marginTop: '3px' }}>
                  Originally issued to: <strong style={{ color: '#0f172a' }}>{selectedIssue.receiver_name}</strong>
                </div>
              )}
            </div>

            {/* 5. Supervisor Name (Auto-Fetched from Issue) */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px' }}>
                Supervisor Name <span style={{ color: '#0284c7', fontSize: '11px' }}>(Auto-Fetched)</span>
              </label>
              <input
                type="text"
                value={selectedIssue ? (selectedIssue.supervisor_name || selectedIssue.material_cone_detail || '—') : '—'}
                readOnly
                disabled
                placeholder="Auto-fetched on selection"
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1.5px solid #cbd5e1',
                  background: '#f8fafc',
                  fontWeight: '700',
                  fontSize: '13px',
                  boxSizing: 'border-box',
                  color: '#0f172a'
                }}
              />
              {selectedIssue && (
                <div style={{ fontSize: '11px', color: '#64748b', marginTop: '3px' }}>
                  Floor Dept: <strong style={{ color: '#4f46e5' }}>{selectedIssue.department_location || 'Not Assigned'}</strong>
                </div>
              )}
            </div>

            {/* 6. Originally Issued PCS */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px' }}>
                Originally Issued PCS
              </label>
              <div style={{
                padding: '10px 12px',
                borderRadius: '8px',
                border: '1.5px solid #e2e8f0',
                background: '#f8fafc',
                fontWeight: '800',
                fontSize: '13px',
                color: '#dc2626',
                boxSizing: 'border-box'
              }}>
                {selectedIssue ? `${selectedIssue.issue_cone_pcs} CONE` : (selectedItemCode ? `${maxReturnable} CONE (Floor)` : '—')}
              </div>
            </div>

            {/* 7. Already Returned PCS */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px' }}>
                Already Returned PCS
              </label>
              <div style={{
                padding: '10px 12px',
                borderRadius: '8px',
                border: '1.5px solid #e2e8f0',
                background: '#f8fafc',
                fontWeight: '800',
                fontSize: '13px',
                color: '#ea580c',
                boxSizing: 'border-box'
              }}>
                {selectedIssue ? `${parseFloat(selectedIssue.already_returned_pcs || 0)} CONE` : '0 CONE'}
              </div>
            </div>

            {/* 8. Remaining Returnable PCS */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px' }}>
                Remaining Returnable PCS <span style={{ color: '#059669', fontSize: '11px' }}>(Max Limit)</span>
              </label>
              <div style={{
                padding: '10px 12px',
                borderRadius: '8px',
                border: '1.5px solid #a7f3d0',
                background: '#ecfdf5',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                boxSizing: 'border-box'
              }}>
                <span style={{ fontSize: '15px', fontWeight: '900', color: '#047857' }}>
                  {maxReturnable} CONE
                </span>
                <span style={{ fontSize: '10px', fontWeight: '800', background: '#d1fae5', color: '#065f46', padding: '2px 6px', borderRadius: '4px' }}>
                  {maxReturnable > 0 ? 'CAN RETURN' : 'ZERO ON FLOOR'}
                </span>
              </div>
            </div>

            {/* ── CONE RETURN TYPE & BREAKDOWN COMPONENT (EMPTY vs PARTIAL) ── */}
            <div style={{
              gridColumn: '1 / -1',
              background: '#f8fafc',
              border: '1.5px solid #e2e8f0',
              borderRadius: '12px',
              padding: '16px 20px',
              marginTop: '4px',
              marginBottom: '4px'
            }}>
              {/* Category / Mode selector tabs */}
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: '800', color: '#0f172a', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <Disc size={16} color="#ea580c" />
                    <span>Cone Return Category & Breakdown</span>
                  </div>
                  <div style={{ fontSize: '11px', color: '#64748b' }}>
                    Specify return quantities for empty spools (reusable) and cones with thread remaining.
                  </div>
                </div>

                {/* Return Mode Switcher Buttons */}
                <div style={{ display: 'flex', background: '#e2e8f0', padding: '3px', borderRadius: '8px', gap: '3px' }}>
                  <button
                    type="button"
                    onClick={() => setReturnType('MIXED')}
                    style={{
                      padding: '5px 12px',
                      borderRadius: '6px',
                      border: 'none',
                      background: returnType === 'MIXED' ? '#ea580c' : 'transparent',
                      color: returnType === 'MIXED' ? '#fff' : '#475569',
                      fontSize: '11.5px',
                      fontWeight: '700',
                      cursor: 'pointer'
                    }}
                  >
                    Both (Mixed Return)
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReturnType('EMPTY_ONLY');
                      setPartialConePcs('');
                    }}
                    style={{
                      padding: '5px 12px',
                      borderRadius: '6px',
                      border: 'none',
                      background: returnType === 'EMPTY_ONLY' ? '#16a34a' : 'transparent',
                      color: returnType === 'EMPTY_ONLY' ? '#fff' : '#475569',
                      fontSize: '11.5px',
                      fontWeight: '700',
                      cursor: 'pointer'
                    }}
                  >
                    Empty Cones Only
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setReturnType('PARTIAL_ONLY');
                      setEmptyConePcs('');
                    }}
                    style={{
                      padding: '5px 12px',
                      borderRadius: '6px',
                      border: 'none',
                      background: returnType === 'PARTIAL_ONLY' ? '#0284c7' : 'transparent',
                      color: returnType === 'PARTIAL_ONLY' ? '#fff' : '#475569',
                      fontSize: '11.5px',
                      fontWeight: '700',
                      cursor: 'pointer'
                    }}
                  >
                    Partial Cones Only
                  </button>
                </div>
              </div>

              {/* Side-by-Side Dual Breakdown Input Cards */}
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '14px', marginBottom: '14px' }}>
                {/* 1. Empty Cones Return Card */}
                <div style={{
                  background: '#f0fdf4',
                  border: '1.5px solid #86efac',
                  borderRadius: '10px',
                  padding: '14px',
                  opacity: returnType === 'PARTIAL_ONLY' ? 0.45 : 1,
                  pointerEvents: returnType === 'PARTIAL_ONLY' ? 'none' : 'auto'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <label style={{ fontSize: '12px', fontWeight: '800', color: '#166534', display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <span>🪡 Empty Cones (Full Empty Spool)</span>
                    </label>
                    <span style={{ fontSize: '10px', fontWeight: '800', background: '#dcfce7', color: '#15803d', padding: '2px 6px', borderRadius: '4px' }}>
                      REUSABLE SPOOL
                    </span>
                  </div>
                  <div style={{ fontSize: '11px', color: '#15803d', marginBottom: '8px' }}>
                    Thread completely consumed on floor, spool returned to store
                  </div>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      max={maxReturnable || undefined}
                      placeholder="e.g. 50"
                      value={emptyConePcs}
                      onChange={(e) => setEmptyConePcs(e.target.value)}
                      disabled={returnType === 'PARTIAL_ONLY'}
                      style={{
                        flex: 1,
                        padding: '9px 12px',
                        borderRadius: '6px',
                        border: '1.5px solid #86efac',
                        background: '#fff',
                        fontWeight: '800',
                        fontSize: '14px',
                        color: '#166534',
                        boxSizing: 'border-box'
                      }}
                    />
                    <button
                      type="button"
                      disabled={returnType === 'PARTIAL_ONLY' || !selectedIssue}
                      onClick={() => {
                        const curPart = parseFloat(partialConePcs) || 0;
                        setEmptyConePcs(String(Math.max(0, maxReturnable - curPart)));
                      }}
                      className="yarn-touch-btn"
                      style={{
                        minWidth: '48px',
                        minHeight: '40px',
                        padding: '0 12px',
                        borderRadius: '6px',
                        border: '1px solid #86efac',
                        background: '#dcfce7',
                        color: '#15803d',
                        fontSize: '12px',
                        fontWeight: '800',
                        cursor: 'pointer'
                      }}
                    >
                      All
                    </button>
                    {emptyConePcs && (
                      <button
                        type="button"
                        onClick={() => setEmptyConePcs('')}
                        className="yarn-touch-btn"
                        style={{
                          minWidth: '38px',
                          minHeight: '40px',
                          padding: '0 8px',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          background: '#fff',
                          color: '#64748b',
                          fontSize: '12px',
                          cursor: 'pointer'
                        }}
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>

                {/* 2. Partial Cones Return Card */}
                <div style={{
                  background: '#eff6ff',
                  border: '1.5px solid #93c5fd',
                  borderRadius: '10px',
                  padding: '14px',
                  opacity: returnType === 'EMPTY_ONLY' ? 0.45 : 1,
                  pointerEvents: returnType === 'EMPTY_ONLY' ? 'none' : 'auto'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                    <label style={{ fontSize: '12px', fontWeight: '800', color: '#1e40af', display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <span>🧵 Partial Cones (Thread Remaining)</span>
                    </label>
                    <span style={{ fontSize: '10px', fontWeight: '800', background: '#dbeafe', color: '#1d4ed8', padding: '2px 6px', borderRadius: '4px' }}>
                      THREAD BALANCE
                    </span>
                  </div>
                  <div style={{ fontSize: '11px', color: '#1d4ed8', marginBottom: '8px' }}>
                    Cone has remaining usable thread, restocked to re-issue
                  </div>
                  <div style={{ display: 'flex', gap: '6px' }}>
                    <input
                      type="number"
                      step="1"
                      min="0"
                      max={maxReturnable || undefined}
                      placeholder="e.g. 20"
                      value={partialConePcs}
                      onChange={(e) => setPartialConePcs(e.target.value)}
                      disabled={returnType === 'EMPTY_ONLY'}
                      style={{
                        flex: 1,
                        padding: '9px 12px',
                        borderRadius: '6px',
                        border: '1.5px solid #93c5fd',
                        background: '#fff',
                        fontWeight: '800',
                        fontSize: '14px',
                        color: '#1e40af',
                        boxSizing: 'border-box'
                      }}
                    />
                    <button
                      type="button"
                      disabled={returnType === 'EMPTY_ONLY' || !selectedIssue}
                      onClick={() => {
                        const curEmpty = parseFloat(emptyConePcs) || 0;
                        setPartialConePcs(String(Math.max(0, maxReturnable - curEmpty)));
                      }}
                      className="yarn-touch-btn"
                      style={{
                        minWidth: '48px',
                        minHeight: '40px',
                        padding: '0 12px',
                        borderRadius: '6px',
                        border: '1px solid #93c5fd',
                        background: '#dbeafe',
                        color: '#1d4ed8',
                        fontSize: '12px',
                        fontWeight: '800',
                        cursor: 'pointer'
                      }}
                    >
                      All
                    </button>
                    {partialConePcs && (
                      <button
                        type="button"
                        onClick={() => setPartialConePcs('')}
                        className="yarn-touch-btn"
                        style={{
                          minWidth: '38px',
                          minHeight: '40px',
                          padding: '0 8px',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          background: '#fff',
                          color: '#64748b',
                          fontSize: '12px',
                          cursor: 'pointer'
                        }}
                      >
                        ✕
                      </button>
                    )}
                  </div>
                </div>
              </div>

              {/* Dynamic Live Reconciliation Summary Strip */}
              <div style={{
                background: '#fff',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                padding: '10px 14px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                flexWrap: 'wrap',
                gap: '10px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
                  <div>
                    <span style={{ fontSize: '11px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase' }}>Total Returning:</span>{' '}
                    <strong style={{ fontSize: '15px', color: '#ea580c' }}>
                      {totalReturnCalculated} CONE
                    </strong>
                    <span style={{ fontSize: '11.5px', color: '#64748b', marginLeft: '6px' }}>
                      ({parseFloat(emptyConePcs) || 0} Empty + {parseFloat(partialConePcs) || 0} Partial)
                    </span>
                  </div>

                  <div style={{ borderLeft: '1px solid #e2e8f0', paddingLeft: '14px' }}>
                    <span style={{ fontSize: '11px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase' }}>Remaining on Floor:</span>{' '}
                    <strong style={{ fontSize: '14px', color: liveRemainingOnFloor > 0 ? '#b91c1c' : '#16a34a' }}>
                      {liveRemainingOnFloor} CONE
                    </strong>
                  </div>
                </div>

                <div>
                  {totalReturnCalculated > maxReturnable ? (
                    <span style={{ fontSize: '11px', fontWeight: '800', background: '#fee2e2', color: '#b91c1c', padding: '3px 8px', borderRadius: '4px' }}>
                      ⚠️ Exceeds Limit ({maxReturnable} CONE)
                    </span>
                  ) : totalReturnCalculated === maxReturnable && totalReturnCalculated > 0 ? (
                    <span style={{ fontSize: '11px', fontWeight: '800', background: '#dcfce7', color: '#15803d', padding: '3px 8px', borderRadius: '4px' }}>
                      ✅ 100% Floor Reconciliation
                    </span>
                  ) : totalReturnCalculated > 0 ? (
                    <span style={{ fontSize: '11px', fontWeight: '800', background: '#e0f2fe', color: '#0369a1', padding: '3px 8px', borderRadius: '4px' }}>
                      ⏳ Partial Floor Return
                    </span>
                  ) : (
                    <span style={{ fontSize: '11px', color: '#94a3b8' }}>
                      Enter quantities above
                    </span>
                  )}
                </div>
              </div>
            </div>

            {/* Received By (Store Person) */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px' }}>
                Received By (Store Person) <span style={{ color: '#dc2626' }}>*</span>
              </label>
              <input
                type="text"
                placeholder="Person accepting cones"
                value={receivedBy}
                onChange={(e) => setReceivedBy(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1.5px solid #cbd5e1',
                  fontSize: '13px',
                  boxSizing: 'border-box'
                }}
                required
              />
            </div>

            {/* Return Date */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px' }}>
                Return Date <span style={{ color: '#dc2626' }}>*</span>
              </label>
              <input
                type="date"
                value={returnDate}
                onChange={(e) => setReturnDate(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1.5px solid #cbd5e1',
                  fontSize: '13px',
                  boxSizing: 'border-box'
                }}
                required
              />
            </div>

            {/* Return Warehouse Location / Bin */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                  fontSize: '12px',
                  fontWeight: '700',
                  margin: 0
                }}>
                  <MapPin size={13} style={{ color: '#0284c7' }} />
                  <span>Return Warehouse Location / Bin</span>
                </label>
                {currentMaterial?.location && returnLocation !== currentMaterial.location && (
                  <button
                    type="button"
                    onClick={() => setReturnLocation(currentMaterial.location)}
                    style={{
                      border: 'none',
                      background: '#e0f2fe',
                      color: '#0369a1',
                      padding: '2px 8px',
                      borderRadius: '4px',
                      fontSize: '11px',
                      fontWeight: '700',
                      cursor: 'pointer'
                    }}
                    title="Click to use registered yarn location"
                  >
                    Default: {currentMaterial.location}
                  </button>
                )}
              </div>
              <SearchableLocationSelect
                locations={locationOptions}
                value={returnLocation}
                onChange={setReturnLocation}
                placeholder="-- Select Warehouse Rack / Bin --"
                allowCustom={true}
                buttonStyle={{
                  height: '42px',
                  minHeight: '42px',
                  borderRadius: '8px',
                  border: '1.5px solid #cbd5e1',
                  fontSize: '13px',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            {/* Material Condition */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px' }}>
                Material Condition
              </label>
              <select
                value={materialCondition}
                onChange={(e) => setMaterialCondition(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1.5px solid #cbd5e1',
                  fontSize: '13px',
                  background: '#fff',
                  boxSizing: 'border-box'
                }}
              >
                <option value="Good">Good (Full / Unopened)</option>
                <option value="Partial Used">Partial Used (Partial Balance)</option>
                <option value="Damaged">Damaged / Defective</option>
              </select>
            </div>

            {/* Remarks */}
            <div style={{ gridColumn: 'span 2' }}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px' }}>
                Remarks / Reason
              </label>
              <input
                type="text"
                placeholder="Optional notes e.g. Production lot completed, leftover cones returned"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1.5px solid #cbd5e1',
                  fontSize: '13px',
                  boxSizing: 'border-box'
                }}
              />
            </div>
          </div>

          {/* Form Actions */}
          <div className="yarn-tablet-footer-actions">
            <div className="yarn-tablet-btn-group" style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', width: '100%' }}>
              <button
                type="button"
                onClick={() => {
                  setSelectedIssue(null);
                  setSelectedItemCode('');
                  setReturnByName('');
                  setEmptyConePcs('');
                  setPartialConePcs('');
                  setReturnConePcs('');
                  setReturnLocation('');
                  setRemarks('');
                }}
                className="yarn-touch-btn"
                style={{
                  padding: '10px 20px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: 'transparent',
                  fontSize: '13px',
                  fontWeight: '600',
                  cursor: 'pointer',
                  color: '#64748b'
                }}
              >
                Reset
              </button>

              <button
                type="submit"
                disabled={isSubmitting || (!selectedIssue && !selectedItemCode) || maxReturnable <= 0 || totalReturnCalculated <= 0}
                className="yarn-touch-btn"
                style={{
                  padding: '10px 26px',
                  borderRadius: '8px',
                  border: 'none',
                  background: ((selectedIssue || selectedItemCode) && maxReturnable > 0 && totalReturnCalculated > 0) ? 'linear-gradient(135deg, #0284c7 0%, #ea580c 100%)' : '#cbd5e1',
                  color: '#fff',
                  fontSize: '14px',
                  fontWeight: '700',
                  cursor: (isSubmitting || (!selectedIssue && !selectedItemCode) || maxReturnable <= 0 || totalReturnCalculated <= 0) ? 'not-allowed' : 'pointer',
                  boxShadow: ((selectedIssue || selectedItemCode) && maxReturnable > 0 && totalReturnCalculated > 0) ? '0 4px 12px rgba(2, 132, 199, 0.25)' : 'none'
                }}
              >
                <RotateCcw size={18} />
                <span>{isSubmitting ? 'Recording Return...' : `Confirm Return (${totalReturnCalculated || 0} CONE)`}</span>
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* ── RETURN HISTORY TABLE ────────────────────────────────────────── */}
      <div style={{
        background: 'var(--card-bg, #fff)',
        borderRadius: '16px',
        border: '1px solid var(--border-color, #e2e8f0)',
        boxShadow: '0 4px 20px rgba(0, 0, 0, 0.04)',
        padding: '20px'
      }}>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '16px'
        }}>
          <div>
            <h2 style={{ fontSize: '1.15rem', fontWeight: '800', margin: 0 }}>
              Yarn Material Return Audit History
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748b' }}>
              Real-time audit log from <code>cone_return</code> table
            </p>
          </div>

          <div style={{ position: 'relative', width: '280px' }}>
            <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Search by return no, issue no, code..."
              value={historySearch}
              onChange={(e) => setHistorySearch(e.target.value)}
              className="yarn-touch-input"
              style={{
                width: '100%',
                padding: '8px 12px 8px 32px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '12px',
                boxSizing: 'border-box'
              }}
            />
          </div>
        </div>

        <div className="yarn-tablet-table-wrapper">
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#f8fafc', borderBottom: '1.5px solid #e2e8f0', color: '#475569', fontSize: '12px', fontWeight: '700' }}>
                <th style={{ padding: '10px 12px', width: '36px', textAlign: 'center' }}>#</th>
                <th style={{ padding: '10px 12px' }}>Return No</th>
                <th style={{ padding: '10px 12px' }}>Issue No (Ref)</th>
                <th style={{ padding: '10px 12px' }}>Yarn Item Code</th>
                <th style={{ padding: '10px 12px' }}>Yarn Material Name</th>
                <th style={{ padding: '10px 12px' }}>Return Date</th>
                <th style={{ padding: '10px 12px', textAlign: 'right' }}>Originally Issued</th>
                <th style={{ padding: '10px 12px', textAlign: 'right' }}>Total Returned</th>
                <th style={{ padding: '10px 12px' }}>Empty / Partial Breakdown</th>
                <th style={{ padding: '10px 12px' }}>Returned By</th>
                <th style={{ padding: '10px 12px' }}>Received By</th>
                <th style={{ padding: '10px 12px' }}>Condition</th>
                <th style={{ padding: '10px 12px', textAlign: 'center' }}>Receipt</th>
              </tr>
            </thead>
            <tbody>
              {displayedReturns.length > 0 ? (
                displayedReturns.map((r, idx) => (
                  <tr key={r.id || idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '10px 12px', textAlign: 'center', color: '#94a3b8' }}>{idx + 1}</td>
                    <td style={{ padding: '10px 12px' }}>
                      <span style={{ fontFamily: 'monospace', fontWeight: '800', color: '#ea580c', background: '#fff7ed', padding: '2px 6px', borderRadius: '4px' }}>
                        {r.return_no}
                      </span>
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <span style={{ fontFamily: 'monospace', color: '#4f46e5' }}>
                        {r.issue_no}
                      </span>
                    </td>
                    <td style={{ padding: '10px 12px', fontFamily: 'monospace', fontWeight: '700', color: '#0284c7' }}>
                      {r.cone_item_code}
                    </td>
                    <td style={{ padding: '10px 12px', fontWeight: '700' }}>{r.cone_material_name}</td>
                    <td style={{ padding: '10px 12px', fontSize: '12px', color: '#64748b' }}>
                      {r.return_date ? new Date(r.return_date).toLocaleDateString('en-IN') : '—'}
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'right', color: '#64748b' }}>
                      {r.original_issue_pcs} CONE
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '800', color: '#ea580c' }}>
                      +{r.return_cone_pcs} CONE
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap', alignItems: 'center' }}>
                        {parseFloat(r.empty_cone_pcs || 0) > 0 && (
                          <span style={{
                            fontSize: '11px',
                            fontWeight: '800',
                            background: '#dcfce7',
                            color: '#15803d',
                            padding: '2px 7px',
                            borderRadius: '4px',
                            border: '1px solid #bbf7d0'
                          }}>
                            {r.empty_cone_pcs} Empty
                          </span>
                        )}
                        {parseFloat(r.partial_cone_pcs || 0) > 0 && (
                          <span style={{
                            fontSize: '11px',
                            fontWeight: '800',
                            background: '#dbeafe',
                            color: '#1d4ed8',
                            padding: '2px 7px',
                            borderRadius: '4px',
                            border: '1px solid #bfdbfe'
                          }}>
                            {r.partial_cone_pcs} Partial
                          </span>
                        )}
                        {(!parseFloat(r.empty_cone_pcs || 0) && !parseFloat(r.partial_cone_pcs || 0)) && (
                          <span style={{ fontSize: '11px', color: '#94a3b8' }}>Standard</span>
                        )}
                      </div>
                    </td>
                    <td style={{ padding: '10px 12px' }}>{r.receiver_name}</td>
                    <td style={{ padding: '10px 12px' }}>{r.received_by}</td>
                    <td style={{ padding: '10px 12px' }}>
                      <span style={{
                        fontSize: '11px',
                        fontWeight: '700',
                        padding: '2px 6px',
                        borderRadius: '4px',
                        background: r.material_condition === 'Good' ? '#d1fae5' : '#fee2e2',
                        color: r.material_condition === 'Good' ? '#065f46' : '#991b1b'
                      }}>
                        {r.material_condition || 'Good'}
                      </span>
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                      <button
                        onClick={() => handlePrintReturnSlip(r)}
                        title="Print Return Receipt"
                        style={{
                          padding: '4px 8px',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          background: '#fff',
                          color: '#ea580c',
                          cursor: 'pointer'
                        }}
                      >
                        <Printer size={14} />
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="13" style={{ padding: '36px', textAlign: 'center', color: '#94a3b8' }}>
                    <Disc size={32} color="#cbd5e1" style={{ margin: '0 auto 8px', display: 'block' }} />
                    <div style={{ fontWeight: '600' }}>No Cone Returns Found</div>
                    <div style={{ fontSize: '12px' }}>Returns recorded against issues will appear here.</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── PRINT RETURN SLIP MODAL ──────────────────────────────────────── */}
      {printSlipModal && (
        <div style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
          backdropFilter: 'blur(4px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          zIndex: 9999,
          padding: '16px'
        }}>
          <div style={{
            background: 'var(--card-bg, #fff)',
            borderRadius: '16px',
            width: '100%',
            maxWidth: '500px',
            boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
            border: '1px solid var(--border-color, #e2e8f0)',
            padding: '24px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: '800', color: '#ea580c' }}>
                Cone Return Receipt Generated
              </h3>
              <button
                onClick={() => setPrintSlipModal(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{
              background: '#fff7ed',
              border: '1px solid #fed7aa',
              borderRadius: '12px',
              padding: '16px',
              marginBottom: '20px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '12px', color: '#64748b' }}>Return Number</span>
                <span style={{ fontFamily: 'monospace', fontWeight: '800', color: '#ea580c' }}>
                  {printSlipModal.return_no}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '12px', color: '#64748b' }}>Reference Issue No</span>
                <span style={{ fontFamily: 'monospace', fontWeight: '800', color: '#4f46e5' }}>
                  {printSlipModal.issue_no}
                </span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '12px', color: '#64748b' }}>Total Returned</span>
                <span style={{ fontWeight: '800', color: '#ea580c', fontSize: '15px' }}>
                  +{printSlipModal.return_cone_pcs} CONE
                </span>
              </div>

              {/* Breakdown box in modal */}
              <div style={{
                background: '#fff',
                borderRadius: '8px',
                border: '1.5px solid #fed7aa',
                padding: '10px 14px',
                margin: '10px 0',
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '8px',
                textAlign: 'center'
              }}>
                <div>
                  <div style={{ fontSize: '11px', color: '#166534', fontWeight: '800' }}>Empty Cones (Spool)</div>
                  <div style={{ fontSize: '16px', fontWeight: '900', color: '#15803d' }}>
                    {printSlipModal.empty_cone_pcs || 0} PCS
                  </div>
                </div>
                <div style={{ borderLeft: '1px solid #fed7aa' }}>
                  <div style={{ fontSize: '11px', color: '#1e40af', fontWeight: '800' }}>Partial Cones (Thread)</div>
                  <div style={{ fontSize: '16px', fontWeight: '900', color: '#1d4ed8' }}>
                    {printSlipModal.partial_cone_pcs || 0} PCS
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '12px', color: '#64748b' }}>Returned By (Floor)</span>
                <span style={{ fontWeight: '700' }}>{printSlipModal.receiver_name}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                <span style={{ fontSize: '12px', color: '#64748b' }}>Received By (Store)</span>
                <span style={{ fontWeight: '700' }}>{printSlipModal.received_by}</span>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '10px', justifyContent: 'flex-end' }}>
              <button
                onClick={() => setPrintSlipModal(null)}
                style={{
                  padding: '9px 18px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: 'transparent',
                  fontSize: '13px',
                  fontWeight: '600',
                  cursor: 'pointer'
                }}
              >
                Close
              </button>
              <button
                onClick={() => {
                  handlePrintReturnSlip(printSlipModal);
                  setPrintSlipModal(null);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '9px 20px',
                  borderRadius: '8px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #ea580c 0%, #0284c7 100%)',
                  color: '#fff',
                  fontSize: '13px',
                  fontWeight: '700',
                  cursor: 'pointer'
                }}
              >
                <Printer size={15} />
                <span>Print Receipt Now</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
