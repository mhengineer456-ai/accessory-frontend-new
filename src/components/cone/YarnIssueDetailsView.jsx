import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  RotateCcw, Search, RefreshCw, CheckCircle2, AlertCircle, ChevronDown,
  Clock, User, Building, FileText, Printer, X, Disc, ArrowDownLeft,
  ArrowUpRight, Download, Filter, Check, TrendingUp, Layers, AlertTriangle,
  Send, ShieldCheck, Sparkles, Scale, Info, MapPin
} from 'lucide-react';
import SearchableLocationSelect from '../SearchableLocationSelect';
import * as XLSX from 'xlsx';
import { getBackendUrl } from '../../utils/api';

export default function YarnIssueDetailsView({ currentUser }) {
  // Data States
  const [issues, setIssues] = useState([]);
  const [returns, setReturns] = useState([]);
  const [loading, setLoading] = useState(false);

  // View Mode: 'ledger' | 'supervisors' | 'departments'
  const [activeView, setActiveView] = useState('ledger');

  // Filters & Search
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSupervisor, setSelectedSupervisor] = useState('ALL');
  const [selectedDepartment, setSelectedDepartment] = useState('ALL');
  const [statusFilter, setStatusFilter] = useState('ALL'); // 'ALL' | 'PENDING' | 'PARTIAL' | 'RECONCILED'

  // Quick Return Modal State
  const [returnModalIssue, setReturnModalIssue] = useState(null);
  const [returnedByName, setReturnedByName] = useState('');
  const [returnType, setReturnType] = useState('MIXED'); // 'MIXED' | 'EMPTY_ONLY' | 'PARTIAL_ONLY'
  const [emptyReturnQty, setEmptyReturnQty] = useState('');
  const [partialReturnQty, setPartialReturnQty] = useState('');
  const [returnQty, setReturnQty] = useState('');
  const [receivedBy, setReceivedBy] = useState(() => currentUser?.name || 'Store Person');
  const [returnDate, setReturnDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [returnLocation, setReturnLocation] = useState('');
  const [materialCondition, setMaterialCondition] = useState('Good / Empty Cone Reusable');
  const [returnRemarks, setReturnRemarks] = useState('');
  const [submittingReturn, setSubmittingReturn] = useState(false);
  const [returnError, setReturnError] = useState('');
  const [returnSuccess, setReturnSuccess] = useState('');

  // Return History Modal State
  const [historyModalIssue, setHistoryModalIssue] = useState(null);

  // Warehouse Locations State
  const [warehouseLocations, setWarehouseLocations] = useState([]);

  // Fetch all issues, returns & warehouse locations
  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [issueRes, returnRes, locationRes] = await Promise.all([
        fetch(`${getBackendUrl()}/api/cone/issue`),
        fetch(`${getBackendUrl()}/api/cone/return`),
        fetch(`${getBackendUrl()}/api/warehouse-locations`)
      ]);

      if (issueRes.ok) {
        const issueData = await issueRes.json();
        if (issueData.success && Array.isArray(issueData.issues)) {
          setIssues(issueData.issues);
        }
      }

      if (returnRes.ok) {
        const returnData = await returnRes.json();
        if (returnData.success && Array.isArray(returnData.returns)) {
          setReturns(returnData.returns);
        }
      }

      if (locationRes.ok) {
        const locData = await locationRes.json();
        if (locData.success && Array.isArray(locData.data)) {
          setWarehouseLocations(locData.data);
        }
      }
    } catch (err) {
      console.error('Failed to load yarn issue & return details:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Combined Location Options for SearchableLocationSelect
  const locationOptions = useMemo(() => {
    const list = [...warehouseLocations];
    const seen = new Set(
      list.map(l => (typeof l === 'string' ? l : (l.code || l.label || '')).trim().toLowerCase())
    );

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
  }, [warehouseLocations, returns]);

  // ── FILTERING & COMPUTATIONS (DYNAMIC TO FILTERS) ──────────────────────

  // Distinct Lists for Dropdowns (always from complete dataset)
  const distinctSupervisors = useMemo(() => {
    const s = new Set();
    issues.forEach(i => {
      const name = (i.supervisor_name || i.material_cone_detail || '').trim();
      if (name) s.add(name);
    });
    return Array.from(s).sort();
  }, [issues]);

  const distinctDepartments = useMemo(() => {
    const s = new Set();
    issues.forEach(i => {
      const d = (i.department_location || '').trim();
      if (d) s.add(d);
    });
    return Array.from(s).sort();
  }, [issues]);

  // 1. Base Filtered Issues: Filtered by Search, Supervisor, Department
  const baseFilteredIssues = useMemo(() => {
    return issues.filter(i => {
      const sup = (i.supervisor_name || i.material_cone_detail || '').trim();
      const dept = (i.department_location || '').trim();

      // Supervisor filter
      if (selectedSupervisor !== 'ALL' && sup !== selectedSupervisor) return false;

      // Department filter
      if (selectedDepartment !== 'ALL' && dept !== selectedDepartment) return false;

      // Search query
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase().trim();
        const match =
          (i.issue_no || '').toLowerCase().includes(q) ||
          (i.cone_item_code || '').toLowerCase().includes(q) ||
          (i.cone_material_name || '').toLowerCase().includes(q) ||
          (i.receiver_name || '').toLowerCase().includes(q) ||
          (sup || '').toLowerCase().includes(q) ||
          (dept || '').toLowerCase().includes(q) ||
          (i.remarks || '').toLowerCase().includes(q);
        if (!match) return false;
      }

      return true;
    });
  }, [issues, selectedSupervisor, selectedDepartment, searchTerm]);

  // 2. Status Counts computed on baseFilteredIssues (dynamically reflecting selected supervisor/dept/search)
  const statusCounts = useMemo(() => {
    let pending = 0;
    let partial = 0;
    let reconciled = 0;

    baseFilteredIssues.forEach(i => {
      const returned = parseFloat(i.already_returned_pcs || 0);
      const remaining = Math.max(0, parseFloat(i.remaining_returnable_pcs || 0));

      if (remaining === 0 && returned > 0) {
        reconciled++;
      } else if (returned > 0 && remaining > 0) {
        partial++;
      } else {
        pending++;
      }
    });

    return {
      all: baseFilteredIssues.length,
      pending,
      partial,
      reconciled
    };
  }, [baseFilteredIssues]);

  // 3. Fully Filtered Issues (Applying statusFilter on top of baseFilteredIssues)
  const filteredIssues = useMemo(() => {
    if (statusFilter === 'ALL') return baseFilteredIssues;

    return baseFilteredIssues.filter(i => {
      const returned = parseFloat(i.already_returned_pcs || 0);
      const remaining = Math.max(0, parseFloat(i.remaining_returnable_pcs || 0));

      if (statusFilter === 'RECONCILED') return (remaining === 0 && returned > 0);
      if (statusFilter === 'PARTIAL') return (returned > 0 && remaining > 0);
      if (statusFilter === 'PENDING') return (returned === 0);
      return true;
    });
  }, [baseFilteredIssues, statusFilter]);

  // 4. Dynamic KPI Metrics computed directly from filteredIssues
  const metrics = useMemo(() => {
    let totalIssued = 0;
    let totalReturned = 0;
    let totalPending = 0;
    let reconciledCount = 0;
    let partialCount = 0;
    let pendingCount = 0;

    filteredIssues.forEach(i => {
      const issued = parseFloat(i.issue_cone_pcs || 0);
      const returned = parseFloat(i.already_returned_pcs || 0);
      const pending = Math.max(0, parseFloat(i.remaining_returnable_pcs || 0));

      totalIssued += issued;
      totalReturned += returned;
      totalPending += pending;

      if (pending === 0 && returned > 0) {
        reconciledCount++;
      } else if (returned > 0 && pending > 0) {
        partialCount++;
      } else {
        pendingCount++;
      }
    });

    const recoveryRate = totalIssued > 0 ? ((totalReturned / totalIssued) * 100).toFixed(1) : (filteredIssues.length === 0 ? '0.0' : '100.0');

    return {
      totalVouchers: filteredIssues.length,
      totalIssued: Math.round(totalIssued * 100) / 100,
      totalReturned: Math.round(totalReturned * 100) / 100,
      totalPending: Math.round(totalPending * 100) / 100,
      recoveryRate,
      reconciledCount,
      partialCount,
      pendingCount
    };
  }, [filteredIssues]);

  // 5. Grouped by Supervisor (from filteredIssues for summaries)
  const supervisorGroups = useMemo(() => {
    const map = {};
    filteredIssues.forEach(i => {
      const sup = (i.supervisor_name || i.material_cone_detail || 'Unassigned Supervisor').trim();
      if (!map[sup]) {
        map[sup] = {
          supervisor: sup,
          voucherCount: 0,
          totalIssued: 0,
          totalReturned: 0,
          totalPending: 0,
          receivers: new Set(),
          departments: new Set()
        };
      }
      const issued = parseFloat(i.issue_cone_pcs || 0);
      const returned = parseFloat(i.already_returned_pcs || 0);
      const pending = Math.max(0, parseFloat(i.remaining_returnable_pcs || 0));

      map[sup].voucherCount += 1;
      map[sup].totalIssued += issued;
      map[sup].totalReturned += returned;
      map[sup].totalPending += pending;
      if (i.receiver_name) map[sup].receivers.add(i.receiver_name);
      if (i.department_location) map[sup].departments.add(i.department_location);
    });

    return Object.values(map).map(item => ({
      ...item,
      totalIssued: Math.round(item.totalIssued * 100) / 100,
      totalReturned: Math.round(item.totalReturned * 100) / 100,
      totalPending: Math.round(item.totalPending * 100) / 100,
      recoveryRate: item.totalIssued > 0 ? ((item.totalReturned / item.totalIssued) * 100).toFixed(1) : '100.0',
      receiverList: Array.from(item.receivers),
      departmentList: Array.from(item.departments)
    })).sort((a, b) => b.totalPending - a.totalPending);
  }, [filteredIssues]);

  // 6. Supervisor Snapshot Cards: Show all supervisors within current search & department scope
  const supervisorSnapshotList = useMemo(() => {
    const map = {};
    issues.forEach(i => {
      const dept = (i.department_location || '').trim();
      if (selectedDepartment !== 'ALL' && dept !== selectedDepartment) return;

      if (searchTerm.trim()) {
        const sup = (i.supervisor_name || i.material_cone_detail || '').trim();
        const q = searchTerm.toLowerCase().trim();
        const match =
          (i.issue_no || '').toLowerCase().includes(q) ||
          (i.cone_item_code || '').toLowerCase().includes(q) ||
          (i.cone_material_name || '').toLowerCase().includes(q) ||
          (i.receiver_name || '').toLowerCase().includes(q) ||
          (sup || '').toLowerCase().includes(q) ||
          (dept || '').toLowerCase().includes(q) ||
          (i.remarks || '').toLowerCase().includes(q);
        if (!match) return;
      }

      const sup = (i.supervisor_name || i.material_cone_detail || 'Unassigned Supervisor').trim();
      if (!map[sup]) {
        map[sup] = {
          supervisor: sup,
          voucherCount: 0,
          totalIssued: 0,
          totalReturned: 0,
          totalPending: 0,
          receivers: new Set(),
          departments: new Set()
        };
      }
      const issued = parseFloat(i.issue_cone_pcs || 0);
      const returned = parseFloat(i.already_returned_pcs || 0);
      const pending = Math.max(0, parseFloat(i.remaining_returnable_pcs || 0));

      map[sup].voucherCount += 1;
      map[sup].totalIssued += issued;
      map[sup].totalReturned += returned;
      map[sup].totalPending += pending;
      if (i.receiver_name) map[sup].receivers.add(i.receiver_name);
      if (i.department_location) map[sup].departments.add(i.department_location);
    });

    return Object.values(map).map(item => ({
      ...item,
      totalIssued: Math.round(item.totalIssued * 100) / 100,
      totalReturned: Math.round(item.totalReturned * 100) / 100,
      totalPending: Math.round(item.totalPending * 100) / 100,
      recoveryRate: item.totalIssued > 0 ? ((item.totalReturned / item.totalIssued) * 100).toFixed(1) : '100.0',
      receiverList: Array.from(item.receivers),
      departmentList: Array.from(item.departments)
    })).sort((a, b) => b.totalPending - a.totalPending);
  }, [issues, selectedDepartment, searchTerm]);

  // 7. Grouped by Department (from filteredIssues for summaries)
  const departmentGroups = useMemo(() => {
    const map = {};
    filteredIssues.forEach(i => {
      const dept = (i.department_location || 'Unassigned Floor').trim();
      if (!map[dept]) {
        map[dept] = {
          department: dept,
          voucherCount: 0,
          totalIssued: 0,
          totalReturned: 0,
          totalPending: 0,
          supervisors: new Set()
        };
      }
      const issued = parseFloat(i.issue_cone_pcs || 0);
      const returned = parseFloat(i.already_returned_pcs || 0);
      const pending = Math.max(0, parseFloat(i.remaining_returnable_pcs || 0));

      map[dept].voucherCount += 1;
      map[dept].totalIssued += issued;
      map[dept].totalReturned += returned;
      map[dept].totalPending += pending;
      if (i.supervisor_name || i.material_cone_detail) {
        map[dept].supervisors.add((i.supervisor_name || i.material_cone_detail).trim());
      }
    });

    return Object.values(map).map(item => ({
      ...item,
      totalIssued: Math.round(item.totalIssued * 100) / 100,
      totalReturned: Math.round(item.totalReturned * 100) / 100,
      totalPending: Math.round(item.totalPending * 100) / 100,
      recoveryRate: item.totalIssued > 0 ? ((item.totalReturned / item.totalIssued) * 100).toFixed(1) : '100.0',
      supervisorList: Array.from(item.supervisors)
    })).sort((a, b) => b.totalPending - a.totalPending);
  }, [filteredIssues]);

  // Active filter flag
  const isFilterActive = searchTerm.trim() !== '' || selectedSupervisor !== 'ALL' || selectedDepartment !== 'ALL' || statusFilter !== 'ALL';

  // Live Calculated Quick Return Modal Quantity based on Empty + Partial breakdown
  const totalModalReturnQty = useMemo(() => {
    const emp = parseFloat(emptyReturnQty) || 0;
    const part = parseFloat(partialReturnQty) || 0;
    if (emp > 0 || part > 0) return Math.round((emp + part) * 100) / 100;
    return parseFloat(returnQty) || 0;
  }, [emptyReturnQty, partialReturnQty, returnQty]);

  // Outstanding remaining on floor after this quick return
  const modalRemainingOnFloor = useMemo(() => {
    if (!returnModalIssue) return 0;
    const maxPending = parseFloat(returnModalIssue.remaining_returnable_pcs || 0);
    return Math.max(0, Math.round((maxPending - totalModalReturnQty) * 100) / 100);
  }, [returnModalIssue, totalModalReturnQty]);

  // Handle Quick Return Submission
  const handleRecordReturn = async (e) => {
    e.preventDefault();
    if (!returnModalIssue) return;
    setReturnError('');
    setReturnSuccess('');

    const qty = totalModalReturnQty;
    const maxPending = parseFloat(returnModalIssue.remaining_returnable_pcs || 0);

    if (isNaN(qty) || qty <= 0) {
      setReturnError('Please enter return quantity greater than 0 (enter Empty Cones and/or Partial Cones).');
      return;
    }

    if (qty > maxPending) {
      setReturnError(`Cannot return ${qty} CONE. Maximum outstanding cones on floor for this issue is ${maxPending} CONE.`);
      return;
    }

    if (!receivedBy.trim()) {
      setReturnError('Store Receiver name is required.');
      return;
    }

    if (!returnedByName.trim()) {
      setReturnError('Return By Name (Person Returning) is required.');
      return;
    }

    try {
      setSubmittingReturn(true);
      const empQty = parseFloat(emptyReturnQty) || 0;
      const partQty = parseFloat(partialReturnQty) || 0;

      const payload = {
        issue_no: returnModalIssue.issue_no,
        return_cone_pcs: qty,
        empty_cone_pcs: empQty,
        partial_cone_pcs: partQty,
        return_type: returnType,
        returned_by: returnedByName.trim(),
        return_by_name: returnedByName.trim(),
        received_by: receivedBy.trim(),
        return_date: returnDate,
        return_location: returnLocation.trim(),
        material_condition: materialCondition,
        remarks: returnRemarks.trim(),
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

      setReturnSuccess(
        `Successfully returned ${qty} CONE (${empQty} Empty + ${partQty} Partial)! Return Slip No: ${data.returnEntry?.return_no || 'Recorded'}. Live stock updated.`
      );
      
      // Refresh live records
      await fetchData();

      setTimeout(() => {
        setReturnModalIssue(null);
        setReturnedByName('');
        setEmptyReturnQty('');
        setPartialReturnQty('');
        setReturnQty('');
        setReturnRemarks('');
        setReturnSuccess('');
      }, 1500);
    } catch (err) {
      setReturnError(err.message || 'Error recording cone return');
    } finally {
      setSubmittingReturn(false);
    }
  };

  // Export to Excel
  const handleExportExcel = () => {
    try {
      const dataToExport = filteredIssues.map((i, index) => {
        const issued = parseFloat(i.issue_cone_pcs || 0);
        const returned = parseFloat(i.already_returned_pcs || 0);
        const pending = Math.max(0, parseFloat(i.remaining_returnable_pcs || 0));
        let status = 'Pending Return';
        if (pending === 0 && returned > 0) status = '100% Reconciled';
        else if (returned > 0 && pending > 0) status = 'Partially Returned';

        return {
          'S.No': index + 1,
          'Issue No': i.issue_no,
          'Issue Date': i.issue_date ? new Date(i.issue_date).toLocaleDateString('en-IN') : '',
          'Supervisor Name': i.supervisor_name || i.material_cone_detail || '—',
          'Receiver (Floor Staff)': i.receiver_name,
          'Department': i.department_location || '—',
          'Yarn Item Code': i.cone_item_code,
          'Yarn Material Name': i.cone_material_name,
          'Issued Cones (PCS)': issued,
          'Returned Cones (PCS)': returned,
          'Pending Cones (PCS)': pending,
          'Recovery %': issued > 0 ? `${((returned / issued) * 100).toFixed(1)}%` : '0%',
          'Reconciliation Status': status,
          'Issued By': i.issue_name,
          'Remarks': i.remarks || ''
        };
      });

      const ws = XLSX.utils.json_to_sheet(dataToExport);
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Yarn Issue Reconciliation');
      XLSX.writeFile(wb, `Yarn_Cone_Issue_Reconciliation_${new Date().toISOString().slice(0, 10)}.xlsx`);
    } catch (err) {
      alert('Failed to export Excel: ' + err.message);
    }
  };

  // Returns for the History Modal
  const issueReturnsHistory = useMemo(() => {
    if (!historyModalIssue) return [];
    return returns.filter(r => r.issue_no === historyModalIssue.issue_no);
  }, [historyModalIssue, returns]);

  return (
    <div className="yarn-tablet-container" style={{ maxWidth: '1480px', margin: '0 auto', color: 'var(--text-main, #0f172a)' }}>
      {/* ── HEADER ──────────────────────────────────────────────────────── */}
      <div className="yarn-tablet-header" style={{
        background: 'linear-gradient(135deg, rgba(14, 165, 233, 0.08) 0%, rgba(99, 102, 241, 0.07) 100%)',
        padding: '22px 28px',
        borderRadius: '16px',
        border: '1px solid rgba(14, 165, 233, 0.25)',
        boxShadow: '0 4px 14px rgba(14, 165, 233, 0.06)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
          <div style={{
            width: '56px',
            height: '56px',
            borderRadius: '14px',
            background: 'linear-gradient(135deg, #0284c7 0%, #4f46e5 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            boxShadow: '0 8px 18px rgba(2, 132, 199, 0.28)',
            flexShrink: 0
          }}>
            <Scale size={28} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h1 style={{ fontSize: '1.5rem', fontWeight: '800', margin: 0, letterSpacing: '-0.02em' }}>
                Yarn Issue Details & Cone Reconciliation
              </h1>
              <span style={{
                fontSize: '11px',
                fontWeight: '800',
                padding: '4px 10px',
                borderRadius: '9999px',
                backgroundColor: '#dcfce7',
                color: '#15803d',
                border: '1px solid #bbf7d0',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px'
              }}>
                <Sparkles size={13} />
                Issued Yarn = Return Yarn (100% Reuse Target)
              </span>
            </div>
            <p style={{ margin: '4px 0 0', fontSize: '0.86rem', color: 'var(--text-muted, #64748b)' }}>
              Supervisor-wise floor tracking & cone return balance. Cones hold yarn for stitching/packing; empty spools must return to store for reuse.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button
            onClick={handleExportExcel}
            className="yarn-touch-btn"
            style={{
              padding: '9px 16px',
              borderRadius: '10px',
              border: '1px solid #059669',
              background: '#ecfdf5',
              color: '#047857',
              fontSize: '13px',
              fontWeight: '700',
              cursor: 'pointer',
              transition: 'all 0.15s ease'
            }}
          >
            <Download size={15} />
            <span>Export Excel</span>
          </button>

          <button
            onClick={fetchData}
            disabled={loading}
            className="yarn-touch-btn"
            style={{
              padding: '9px 16px',
              borderRadius: '10px',
              border: '1px solid var(--border-color, #cbd5e1)',
              background: 'var(--card-bg, #fff)',
              fontSize: '13px',
              fontWeight: '700',
              cursor: 'pointer',
              boxShadow: '0 1px 3px rgba(0,0,0,0.05)'
            }}
          >
            <RefreshCw size={15} className={loading ? 'spin-animation' : ''} />
            <span>Refresh</span>
          </button>
        </div>
      </div>

      {/* ── 1. VIEW SELECTOR & FILTERS TOOLBAR (TOP CONSOLE) ───────────────── */}
      <div style={{
        background: 'var(--card-bg, #fff)',
        padding: '16px 20px',
        borderRadius: '16px',
        border: '1px solid var(--border-color, #e2e8f0)',
        marginBottom: '16px',
        boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
      }}>
        {/* Top bar: View Modes + Quick Status Filter Tabs */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          borderBottom: '1px solid var(--border-color, #f1f5f9)',
          paddingBottom: '14px',
          marginBottom: '14px'
        }}>
          {/* Main View Mode Selector */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <button
              onClick={() => setActiveView('ledger')}
              className="yarn-touch-btn"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 14px',
                borderRadius: '8px',
                border: 'none',
                background: activeView === 'ledger' ? '#0284c7' : '#f1f5f9',
                color: activeView === 'ledger' ? '#fff' : '#475569',
                fontSize: '12.5px',
                fontWeight: '700',
                cursor: 'pointer'
              }}
            >
              <FileText size={15} />
              <span>Issue Voucher Ledger ({filteredIssues.length})</span>
            </button>

            <button
              onClick={() => setActiveView('supervisors')}
              className="yarn-touch-btn"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 14px',
                borderRadius: '8px',
                border: 'none',
                background: activeView === 'supervisors' ? '#0284c7' : '#f1f5f9',
                color: activeView === 'supervisors' ? '#fff' : '#475569',
                fontSize: '12.5px',
                fontWeight: '700',
                cursor: 'pointer'
              }}
            >
              <User size={15} />
              <span>Supervisor Summary ({supervisorGroups.length})</span>
            </button>

            <button
              onClick={() => setActiveView('departments')}
              className="yarn-touch-btn"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 14px',
                borderRadius: '8px',
                border: 'none',
                background: activeView === 'departments' ? '#0284c7' : '#f1f5f9',
                color: activeView === 'departments' ? '#fff' : '#475569',
                fontSize: '12.5px',
                fontWeight: '700',
                cursor: 'pointer'
              }}
            >
              <Building size={15} />
              <span>Department Summary ({departmentGroups.length})</span>
            </button>
          </div>

          {/* Quick Status Filter Pill Buttons */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
            <button
              onClick={() => setStatusFilter('ALL')}
              className="yarn-touch-btn"
              style={{
                fontSize: '11.5px',
                fontWeight: '700',
                padding: '5px 12px',
                borderRadius: '9999px',
                border: statusFilter === 'ALL' ? '1px solid #0284c7' : '1px solid #e2e8f0',
                background: statusFilter === 'ALL' ? '#e0f2fe' : 'transparent',
                color: statusFilter === 'ALL' ? '#0369a1' : '#64748b',
                cursor: 'pointer'
              }}
            >
              All Vouchers ({statusCounts.all})
            </button>

            <button
              onClick={() => setStatusFilter('PENDING')}
              className="yarn-touch-btn"
              style={{
                fontSize: '11.5px',
                fontWeight: '700',
                padding: '5px 12px',
                borderRadius: '9999px',
                border: statusFilter === 'PENDING' ? '1px solid #ef4444' : '1px solid #e2e8f0',
                background: statusFilter === 'PENDING' ? '#fee2e2' : 'transparent',
                color: statusFilter === 'PENDING' ? '#b91c1c' : '#64748b',
                cursor: 'pointer'
              }}
            >
              Pending Return ({statusCounts.pending})
            </button>

            <button
              onClick={() => setStatusFilter('PARTIAL')}
              className="yarn-touch-btn"
              style={{
                fontSize: '11.5px',
                fontWeight: '700',
                padding: '5px 12px',
                borderRadius: '9999px',
                border: statusFilter === 'PARTIAL' ? '1px solid #f59e0b' : '1px solid #e2e8f0',
                background: statusFilter === 'PARTIAL' ? '#fef3c7' : 'transparent',
                color: statusFilter === 'PARTIAL' ? '#b45309' : '#64748b',
                cursor: 'pointer'
              }}
            >
              Partially Returned ({statusCounts.partial})
            </button>

            <button
              onClick={() => setStatusFilter('RECONCILED')}
              className="yarn-touch-btn"
              style={{
                fontSize: '11.5px',
                fontWeight: '700',
                padding: '5px 12px',
                borderRadius: '9999px',
                border: statusFilter === 'RECONCILED' ? '1px solid #16a34a' : '1px solid #e2e8f0',
                background: statusFilter === 'RECONCILED' ? '#dcfce7' : 'transparent',
                color: statusFilter === 'RECONCILED' ? '#15803d' : '#64748b',
                cursor: 'pointer'
              }}
            >
              100% Reconciled ({statusCounts.reconciled})
            </button>
          </div>
        </div>

        {/* Search & Dropdown Filters Row */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '12px',
          alignItems: 'center'
        }}>
          {/* Search Input */}
          <div style={{ position: 'relative' }}>
            <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Search voucher, supervisor, receiver, code..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="yarn-touch-input"
              style={{
                width: '100%',
                height: '40px',
                paddingLeft: '38px',
                paddingRight: '12px',
                borderRadius: '8px',
                border: '1px solid var(--border-color, #cbd5e1)',
                background: 'var(--card-bg, #fff)',
                color: 'var(--text-main, #0f172a)',
                fontSize: '13px',
                boxSizing: 'border-box'
              }}
            />
          </div>

          {/* Supervisor Filter */}
          <div>
            <select
              value={selectedSupervisor}
              onChange={(e) => setSelectedSupervisor(e.target.value)}
              className="yarn-touch-input"
              style={{
                width: '100%',
                height: '40px',
                padding: '0 12px',
                borderRadius: '8px',
                border: selectedSupervisor !== 'ALL' ? '1.5px solid #0284c7' : '1px solid var(--border-color, #cbd5e1)',
                background: selectedSupervisor !== 'ALL' ? '#f0f9ff' : 'var(--card-bg, #fff)',
                color: selectedSupervisor !== 'ALL' ? '#0369a1' : 'var(--text-main, #0f172a)',
                fontSize: '13px',
                fontWeight: selectedSupervisor !== 'ALL' ? '700' : 'normal',
                boxSizing: 'border-box'
              }}
            >
              <option value="ALL">All Supervisors ({distinctSupervisors.length})</option>
              {distinctSupervisors.map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          {/* Department Filter */}
          <div>
            <select
              value={selectedDepartment}
              onChange={(e) => setSelectedDepartment(e.target.value)}
              className="yarn-touch-input"
              style={{
                width: '100%',
                height: '40px',
                padding: '0 12px',
                borderRadius: '8px',
                border: selectedDepartment !== 'ALL' ? '1.5px solid #0284c7' : '1px solid var(--border-color, #cbd5e1)',
                background: selectedDepartment !== 'ALL' ? '#f0f9ff' : 'var(--card-bg, #fff)',
                color: selectedDepartment !== 'ALL' ? '#0369a1' : 'var(--text-main, #0f172a)',
                fontSize: '13px',
                fontWeight: selectedDepartment !== 'ALL' ? '700' : 'normal',
                boxSizing: 'border-box'
              }}
            >
              <option value="ALL">All Departments ({distinctDepartments.length})</option>
              {distinctDepartments.map(d => (
                <option key={d} value={d}>{d}</option>
              ))}
            </select>
          </div>

          {/* Reset Filters Button */}
          {isFilterActive && (
            <div>
              <button
                onClick={() => {
                  setSearchTerm('');
                  setSelectedSupervisor('ALL');
                  setSelectedDepartment('ALL');
                  setStatusFilter('ALL');
                }}
                className="yarn-touch-btn"
                style={{
                  height: '40px',
                  padding: '0 16px',
                  borderRadius: '8px',
                  border: '1px solid #fca5a5',
                  background: '#fef2f2',
                  color: '#b91c1c',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <X size={14} />
                <span>Reset Filters</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* ── 2. ACTIVE FILTERS BADGE STRIP ──────────────────────────────────── */}
      {isFilterActive && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '8px',
          padding: '10px 16px',
          borderRadius: '10px',
          background: 'linear-gradient(90deg, #eff6ff 0%, #f0fdf4 100%)',
          border: '1px solid #bfdbfe',
          marginBottom: '16px',
          fontSize: '12px'
        }}>
          <span style={{ fontWeight: '800', color: '#1e40af', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
            <Filter size={14} /> Filtered View: Showing {filteredIssues.length} of {issues.length} records
          </span>

          {selectedSupervisor !== 'ALL' && (
            <span style={{
              background: '#fff',
              border: '1px solid #93c5fd',
              borderRadius: '6px',
              padding: '3px 8px',
              fontWeight: '700',
              color: '#1d4ed8',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px'
            }}>
              Supervisor: {selectedSupervisor}
              <X size={12} style={{ cursor: 'pointer', color: '#ef4444' }} onClick={() => setSelectedSupervisor('ALL')} />
            </span>
          )}

          {selectedDepartment !== 'ALL' && (
            <span style={{
              background: '#fff',
              border: '1px solid #93c5fd',
              borderRadius: '6px',
              padding: '3px 8px',
              fontWeight: '700',
              color: '#1d4ed8',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px'
            }}>
              Dept: {selectedDepartment}
              <X size={12} style={{ cursor: 'pointer', color: '#ef4444' }} onClick={() => setSelectedDepartment('ALL')} />
            </span>
          )}

          {statusFilter !== 'ALL' && (
            <span style={{
              background: '#fff',
              border: '1px solid #93c5fd',
              borderRadius: '6px',
              padding: '3px 8px',
              fontWeight: '700',
              color: '#1d4ed8',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px'
            }}>
              Status: {statusFilter}
              <X size={12} style={{ cursor: 'pointer', color: '#ef4444' }} onClick={() => setStatusFilter('ALL')} />
            </span>
          )}

          {searchTerm.trim() && (
            <span style={{
              background: '#fff',
              border: '1px solid #93c5fd',
              borderRadius: '6px',
              padding: '3px 8px',
              fontWeight: '700',
              color: '#1d4ed8',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px'
            }}>
              Search: "{searchTerm}"
              <X size={12} style={{ cursor: 'pointer', color: '#ef4444' }} onClick={() => setSearchTerm('')} />
            </span>
          )}

          <button
            onClick={() => {
              setSearchTerm('');
              setSelectedSupervisor('ALL');
              setSelectedDepartment('ALL');
              setStatusFilter('ALL');
            }}
            style={{
              marginLeft: 'auto',
              border: 'none',
              background: 'transparent',
              color: '#ef4444',
              fontSize: '11.5px',
              fontWeight: '800',
              cursor: 'pointer',
              textDecoration: 'underline'
            }}
          >
            Clear All
          </button>
        </div>
      )}

      {/* ── MOTIVE & FORMULA BANNER ───────────────────────────────────────── */}
      <div style={{
        marginBottom: '20px',
        padding: '14px 20px',
        borderRadius: '12px',
        background: 'linear-gradient(90deg, #f0fdf4 0%, #eff6ff 100%)',
        border: '1px solid #bbf7d0',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '12px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div style={{
            width: '34px',
            height: '34px',
            borderRadius: '50%',
            background: '#16a34a',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}>
            <RotateCcw size={18} />
          </div>
          <div>
            <div style={{ fontSize: '13px', fontWeight: '800', color: '#166534' }}>
              CONE RECYCLING & REUSE MOTIVE:
            </div>
            <div style={{ fontSize: '12px', color: '#334155', marginTop: '2px' }}>
              Thread is consumed on sewing & packing lines. The plastic/paper <strong>Cones are strictly reusable</strong> and must be returned to the store: 
              <span style={{ fontWeight: '700', color: '#0369a1', marginLeft: '6px' }}>
                Issued Cones ({metrics.totalIssued}) = Returned Cones ({metrics.totalReturned}) + Outstanding on Floor ({metrics.totalPending})
              </span>
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{
            fontSize: '11px',
            fontWeight: '700',
            padding: '4px 10px',
            borderRadius: '6px',
            background: '#dbeafe',
            color: '#1d4ed8'
          }}>
            Unit: CONE (Fixed)
          </span>
          <span style={{
            fontSize: '11px',
            fontWeight: '700',
            padding: '4px 10px',
            borderRadius: '6px',
            background: metrics.totalPending === 0 ? '#dcfce7' : '#fee2e2',
            color: metrics.totalPending === 0 ? '#15803d' : '#b91c1c'
          }}>
            {metrics.totalPending === 0 ? '✓ 100% Floor Recovered' : `⚠ ${metrics.totalPending} Cones On Floor`}
          </span>
        </div>
      </div>

      {/* ── KPI METRICS CARDS ───────────────────────────────────────────── */}
      <div className="yarn-tablet-kpis" style={{ marginBottom: '24px' }}>
        {/* Total Issued */}
        <div style={{
          background: 'var(--card-bg, #fff)',
          padding: '18px 20px',
          borderRadius: '14px',
          border: '1px solid var(--border-color, #e2e8f0)',
          boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
          position: 'relative',
          overflow: 'hidden'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-muted, #64748b)', textTransform: 'uppercase' }}>
                Total Cones Issued
              </div>
              <div style={{ fontSize: '26px', fontWeight: '900', color: '#0284c7', marginTop: '6px' }}>
                {metrics.totalIssued} <span style={{ fontSize: '13px', fontWeight: '700', color: '#64748b' }}>CONE</span>
              </div>
              <div style={{ fontSize: '11.5px', color: '#64748b', marginTop: '4px' }}>
                Across {metrics.totalVouchers} issue vouchers
              </div>
            </div>
            <div style={{
              width: '42px',
              height: '42px',
              borderRadius: '10px',
              background: '#e0f2fe',
              color: '#0284c7',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Send size={20} />
            </div>
          </div>
          <div style={{ height: '3px', background: '#0284c7', position: 'absolute', bottom: 0, left: 0, right: 0 }} />
        </div>

        {/* Total Returned */}
        <div style={{
          background: 'var(--card-bg, #fff)',
          padding: '18px 20px',
          borderRadius: '14px',
          border: '1px solid var(--border-color, #e2e8f0)',
          boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
          position: 'relative',
          overflow: 'hidden'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-muted, #64748b)', textTransform: 'uppercase' }}>
                Cones Returned (Store)
              </div>
              <div style={{ fontSize: '26px', fontWeight: '900', color: '#16a34a', marginTop: '6px' }}>
                {metrics.totalReturned} <span style={{ fontSize: '13px', fontWeight: '700', color: '#64748b' }}>CONE</span>
              </div>
              <div style={{ fontSize: '11.5px', color: '#16a34a', fontWeight: '700', marginTop: '4px' }}>
                ✓ Recovered & Ready for Reuse
              </div>
            </div>
            <div style={{
              width: '42px',
              height: '42px',
              borderRadius: '10px',
              background: '#dcfce7',
              color: '#16a34a',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <RotateCcw size={20} />
            </div>
          </div>
          <div style={{ height: '3px', background: '#16a34a', position: 'absolute', bottom: 0, left: 0, right: 0 }} />
        </div>

        {/* Outstanding Pending on Floor */}
        <div style={{
          background: 'var(--card-bg, #fff)',
          padding: '18px 20px',
          borderRadius: '14px',
          border: '1px solid var(--border-color, #e2e8f0)',
          boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
          position: 'relative',
          overflow: 'hidden'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-muted, #64748b)', textTransform: 'uppercase' }}>
                Cones Pending on Floor
              </div>
              <div style={{ fontSize: '26px', fontWeight: '900', color: metrics.totalPending > 0 ? '#ea580c' : '#16a34a', marginTop: '6px' }}>
                {metrics.totalPending} <span style={{ fontSize: '13px', fontWeight: '700', color: '#64748b' }}>CONE</span>
              </div>
              <div style={{ fontSize: '11.5px', color: metrics.totalPending > 0 ? '#c2410c' : '#16a34a', fontWeight: '700', marginTop: '4px' }}>
                {metrics.totalPending > 0 ? `⚠ Due from supervisors & lines` : `All issued cones returned!`}
              </div>
            </div>
            <div style={{
              width: '42px',
              height: '42px',
              borderRadius: '10px',
              background: metrics.totalPending > 0 ? '#ffedd5' : '#dcfce7',
              color: metrics.totalPending > 0 ? '#ea580c' : '#16a34a',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <AlertTriangle size={20} />
            </div>
          </div>
          <div style={{ height: '3px', background: metrics.totalPending > 0 ? '#ea580c' : '#16a34a', position: 'absolute', bottom: 0, left: 0, right: 0 }} />
        </div>

        {/* Recovery Rate */}
        <div style={{
          background: 'var(--card-bg, #fff)',
          padding: '18px 20px',
          borderRadius: '14px',
          border: '1px solid var(--border-color, #e2e8f0)',
          boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
          position: 'relative',
          overflow: 'hidden'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-muted, #64748b)', textTransform: 'uppercase' }}>
                Cone Recovery Rate
              </div>
              <div style={{ fontSize: '26px', fontWeight: '900', color: '#4f46e5', marginTop: '6px' }}>
                {metrics.recoveryRate}%
              </div>
              <div style={{
                marginTop: '6px',
                height: '6px',
                width: '120px',
                borderRadius: '3px',
                backgroundColor: '#e2e8f0',
                overflow: 'hidden'
              }}>
                <div style={{
                  height: '100%',
                  width: `${Math.min(100, parseFloat(metrics.recoveryRate))}%`,
                  backgroundColor: parseFloat(metrics.recoveryRate) >= 90 ? '#16a34a' : (parseFloat(metrics.recoveryRate) >= 50 ? '#f59e0b' : '#ef4444'),
                  transition: 'width 0.4s ease'
                }} />
              </div>
            </div>
            <div style={{
              width: '42px',
              height: '42px',
              borderRadius: '10px',
              background: '#e0e7ff',
              color: '#4f46e5',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <TrendingUp size={20} />
            </div>
          </div>
          <div style={{ height: '3px', background: '#4f46e5', position: 'absolute', bottom: 0, left: 0, right: 0 }} />
        </div>
      </div>

      {/* ── SUPERVISOR BALANCE SNAPSHOT CARDS ───────────────────────────── */}
      <div style={{
        marginBottom: '24px',
        background: 'var(--card-bg, #fff)',
        padding: '20px 24px',
        borderRadius: '16px',
        border: '1px solid var(--border-color, #e2e8f0)',
        boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
      }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '8px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <User size={18} color="#0284c7" />
            <h2 style={{ fontSize: '15px', fontWeight: '800', margin: 0 }}>
              Supervisor Floor Accountability (Floor Cones Holding)
            </h2>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)' }}>
            Click any supervisor to filter the ledger below
          </div>
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
          gap: '12px'
        }}>
          {supervisorSnapshotList.length === 0 ? (
            <div style={{ padding: '16px', color: '#94a3b8', fontStyle: 'italic', fontSize: '13px' }}>
              No supervisor records found matching criteria.
            </div>
          ) : (
            supervisorSnapshotList.map(sg => {
              const isSelected = selectedSupervisor === sg.supervisor;
              const isFullyReconciled = sg.totalPending === 0;

              return (
                <div
                  key={sg.supervisor}
                  onClick={() => {
                    setSelectedSupervisor(isSelected ? 'ALL' : sg.supervisor);
                    setActiveView('ledger');
                  }}
                  style={{
                    padding: '14px 16px',
                    borderRadius: '12px',
                    border: isSelected
                      ? '2px solid #0284c7'
                      : (isFullyReconciled ? '1px solid #bbf7d0' : '1px solid #fed7aa'),
                    background: isSelected
                      ? '#f0f9ff'
                      : (isFullyReconciled ? '#fcfdfd' : '#fffdf9'),
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                    boxShadow: isSelected ? '0 4px 12px rgba(2, 132, 199, 0.12)' : 'none'
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      <div style={{
                        width: '28px',
                        height: '28px',
                        borderRadius: '50%',
                        background: isSelected ? '#0284c7' : '#e2e8f0',
                        color: isSelected ? '#fff' : '#475569',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        fontSize: '12px',
                        fontWeight: '800'
                      }}>
                        {sg.supervisor.charAt(0).toUpperCase()}
                      </div>
                      <span style={{ fontWeight: '800', fontSize: '14px' }}>
                        {sg.supervisor}
                      </span>
                    </div>

                    <span style={{
                      fontSize: '10.5px',
                      fontWeight: '800',
                      padding: '2px 8px',
                      borderRadius: '9999px',
                      background: isFullyReconciled ? '#dcfce7' : '#fee2e2',
                      color: isFullyReconciled ? '#15803d' : '#b91c1c'
                    }}>
                      {isFullyReconciled ? '100% Reconciled' : `${sg.totalPending} Pending`}
                    </span>
                  </div>

                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: '4px',
                    background: 'rgba(0,0,0,0.02)',
                    padding: '8px',
                    borderRadius: '8px',
                    fontSize: '11px',
                    textAlign: 'center'
                  }}>
                    <div>
                      <div style={{ color: '#64748b' }}>Issued</div>
                      <div style={{ fontWeight: '800', color: '#0284c7', fontSize: '13px' }}>{sg.totalIssued}</div>
                    </div>
                    <div>
                      <div style={{ color: '#64748b' }}>Returned</div>
                      <div style={{ fontWeight: '800', color: '#16a34a', fontSize: '13px' }}>{sg.totalReturned}</div>
                    </div>
                    <div>
                      <div style={{ color: '#64748b' }}>Pending</div>
                      <div style={{ fontWeight: '800', color: sg.totalPending > 0 ? '#ea580c' : '#16a34a', fontSize: '13px' }}>
                        {sg.totalPending}
                      </div>
                    </div>
                  </div>

                  {/* Micro Progress Bar */}
                  <div style={{ marginTop: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <div style={{ flex: 1, height: '4px', backgroundColor: '#e2e8f0', borderRadius: '2px', overflow: 'hidden' }}>
                      <div style={{
                        height: '100%',
                        width: `${Math.min(100, parseFloat(sg.recoveryRate))}%`,
                        backgroundColor: isFullyReconciled ? '#16a34a' : '#f59e0b'
                      }} />
                    </div>
                    <span style={{ fontSize: '10px', fontWeight: '700', color: '#64748b' }}>
                      {sg.recoveryRate}%
                    </span>
                  </div>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* ── VIEW 1: DETAILED VOUCHER LEDGER TABLE ───────────────────────── */}
      {activeView === 'ledger' && (
        <div style={{
          background: 'var(--card-bg, #fff)',
          borderRadius: '16px',
          border: '1px solid var(--border-color, #e2e8f0)',
          overflow: 'hidden',
          boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
        }}>
          <div style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--border-color, #e2e8f0)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: 'var(--card-bg-header, #f8fafc)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <FileText size={17} color="#0284c7" />
              <span style={{ fontWeight: '800', fontSize: '14px' }}>
                Yarn Issue & Return Vouchers Ledger
              </span>
              <span style={{
                fontSize: '11px',
                fontWeight: '700',
                padding: '2px 8px',
                borderRadius: '9999px',
                background: '#e2e8f0',
                color: '#475569'
              }}>
                Showing {filteredIssues.length} of {issues.length} records
              </span>
            </div>

            <div style={{ fontSize: '12px', color: '#64748b' }}>
              Unit: <strong>CONE</strong>
            </div>
          </div>

          <div className="yarn-tablet-table-wrapper">
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0', color: '#475569', fontSize: '11.5px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  <th style={{ padding: '12px 16px', fontWeight: '800' }}>Issue Voucher</th>
                  <th style={{ padding: '12px 16px', fontWeight: '800' }}>Supervisor Name</th>
                  <th style={{ padding: '12px 16px', fontWeight: '800' }}>Receiver & Dept</th>
                  <th style={{ padding: '12px 16px', fontWeight: '800' }}>Yarn Material</th>
                  <th style={{ padding: '12px 16px', fontWeight: '800', textAlign: 'right' }}>Issued (PCS)</th>
                  <th style={{ padding: '12px 16px', fontWeight: '800', textAlign: 'right' }}>Returned (PCS)</th>
                  <th style={{ padding: '12px 16px', fontWeight: '800', textAlign: 'right' }}>Pending (PCS)</th>
                  <th style={{ padding: '12px 16px', fontWeight: '800', textAlign: 'center' }}>Reconciliation</th>
                  <th style={{ padding: '12px 16px', fontWeight: '800', textAlign: 'center' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredIssues.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: 'center', padding: '40px 16px', color: '#94a3b8' }}>
                      <AlertCircle size={32} style={{ margin: '0 auto 8px', opacity: 0.5 }} />
                      <div>No yarn issue records found matching your filters.</div>
                    </td>
                  </tr>
                ) : (
                  filteredIssues.map((i, idx) => {
                    const issued = parseFloat(i.issue_cone_pcs || 0);
                    const returned = parseFloat(i.already_returned_pcs || 0);
                    const pending = Math.max(0, parseFloat(i.remaining_returnable_pcs || 0));
                    const isFullyReconciled = pending === 0 && returned > 0;
                    const isPartial = returned > 0 && pending > 0;
                    const recoveryPct = issued > 0 ? ((returned / issued) * 100).toFixed(0) : 0;
                    const supName = i.supervisor_name || i.material_cone_detail || '—';

                    return (
                      <tr
                        key={i.id || i.issue_no || idx}
                        style={{
                          borderBottom: '1px solid #f1f5f9',
                          background: idx % 2 === 0 ? 'transparent' : 'rgba(248, 250, 252, 0.6)',
                          transition: 'background 0.15s ease'
                        }}
                      >
                        {/* Issue Voucher & Date */}
                        <td style={{ padding: '14px 16px' }}>
                          <div style={{ fontWeight: '800', color: '#0284c7', fontFamily: 'monospace', fontSize: '13.5px' }}>
                            {i.issue_no}
                          </div>
                          <div style={{ fontSize: '11px', color: '#94a3b8', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
                            <Clock size={11} />
                            {i.issue_date ? new Date(i.issue_date).toLocaleDateString('en-IN') : '—'}
                          </div>
                        </td>

                        {/* Supervisor Name */}
                        <td style={{ padding: '14px 16px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <div style={{
                              width: '28px',
                              height: '28px',
                              borderRadius: '50%',
                              background: '#e0f2fe',
                              color: '#0369a1',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '11px',
                              fontWeight: '800',
                              flexShrink: 0
                            }}>
                              {supName.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div style={{ fontWeight: '800', color: '#0f172a' }}>{supName}</div>
                              <div style={{ fontSize: '11px', color: '#64748b' }}>Floor Incharge</div>
                            </div>
                          </div>
                        </td>

                        {/* Receiver & Dept */}
                        <td style={{ padding: '14px 16px' }}>
                          <div style={{ fontWeight: '700', color: '#334155' }}>
                            {i.receiver_name}
                          </div>
                          <div style={{ fontSize: '11px', color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: '4px', marginTop: '2px' }}>
                            <Building size={11} />
                            {i.department_location || 'Production'}
                          </div>
                        </td>

                        {/* Yarn Material */}
                        <td style={{ padding: '14px 16px' }}>
                          <div style={{ fontWeight: '700', color: '#0f172a' }}>
                            {i.cone_material_name || 'Yarn Material'}
                          </div>
                          <div style={{ fontSize: '11px', fontFamily: 'monospace', color: '#0369a1', marginTop: '2px' }}>
                            {i.cone_item_code}
                          </div>
                        </td>

                        {/* Issued PCS */}
                        <td style={{ padding: '14px 16px', textAlign: 'right' }}>
                          <div style={{ fontWeight: '800', color: '#0284c7', fontSize: '14px' }}>
                            {issued}
                          </div>
                          <div style={{ fontSize: '10.5px', color: '#64748b' }}>CONE</div>
                        </td>

                        {/* Returned PCS */}
                        <td style={{ padding: '14px 16px', textAlign: 'right' }}>
                          <div style={{ fontWeight: '800', color: '#16a34a', fontSize: '14px' }}>
                            {returned}
                          </div>
                          <div style={{ fontSize: '10.5px', color: '#64748b' }}>CONE</div>
                        </td>

                        {/* Pending PCS */}
                        <td style={{ padding: '14px 16px', textAlign: 'right' }}>
                          <div style={{
                            fontWeight: '900',
                            color: pending > 0 ? '#ea580c' : '#16a34a',
                            fontSize: '14.5px'
                          }}>
                            {pending}
                          </div>
                          <div style={{ fontSize: '10.5px', color: pending > 0 ? '#c2410c' : '#16a34a', fontWeight: '700' }}>
                            {pending > 0 ? 'ON FLOOR' : 'RECOVERED'}
                          </div>
                        </td>

                        {/* Reconciliation Status Badge & Progress */}
                        <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                          {isFullyReconciled ? (
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '3px 10px',
                              borderRadius: '9999px',
                              background: '#dcfce7',
                              color: '#15803d',
                              fontSize: '11px',
                              fontWeight: '800'
                            }}>
                              <CheckCircle2 size={12} />
                              100% Reconciled
                            </span>
                          ) : isPartial ? (
                            <div>
                              <span style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '3px 10px',
                                borderRadius: '9999px',
                                background: '#fef3c7',
                                color: '#b45309',
                                fontSize: '11px',
                                fontWeight: '800'
                              }}>
                                <Clock size={12} />
                                {recoveryPct}% Returned
                              </span>
                              <div style={{ width: '80px', height: '4px', backgroundColor: '#e2e8f0', borderRadius: '2px', margin: '4px auto 0', overflow: 'hidden' }}>
                                <div style={{ width: `${recoveryPct}%`, height: '100%', backgroundColor: '#f59e0b' }} />
                              </div>
                            </div>
                          ) : (
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '3px 10px',
                              borderRadius: '9999px',
                              background: '#fee2e2',
                              color: '#b91c1c',
                              fontSize: '11px',
                              fontWeight: '800'
                            }}>
                              <AlertTriangle size={12} />
                              Pending Return
                            </span>
                          )}
                        </td>

                        {/* Actions */}
                        <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            {pending > 0 ? (
                              <button
                                onClick={() => {
                                  setReturnModalIssue(i);
                                  setReturnedByName(i.receiver_name || '');
                                  setReturnQty(String(pending));
                                  setEmptyReturnQty('');
                                  setPartialReturnQty('');
                                  setReturnError('');
                                  setReturnSuccess('');
                                }}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '6px 12px',
                                  borderRadius: '8px',
                                  border: '1px solid #16a34a',
                                  background: '#16a34a',
                                  color: '#fff',
                                  fontSize: '11.5px',
                                  fontWeight: '800',
                                  cursor: 'pointer',
                                  boxShadow: '0 2px 4px rgba(22, 163, 74, 0.2)'
                                }}
                                title="Record empty cone return from floor"
                              >
                                <RotateCcw size={12} />
                                <span>Return Cones</span>
                              </button>
                            ) : (
                              <span style={{
                                fontSize: '11px',
                                color: '#16a34a',
                                fontWeight: '700',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px'
                              }}>
                                <Check size={13} /> Complete
                              </span>
                            )}

                            {returned > 0 && (
                              <button
                                onClick={() => setHistoryModalIssue(i)}
                                style={{
                                  padding: '6px 10px',
                                  borderRadius: '8px',
                                  border: '1px solid var(--border-color, #cbd5e1)',
                                  background: 'var(--card-bg, #fff)',
                                  color: '#475569',
                                  fontSize: '11.5px',
                                  fontWeight: '700',
                                  cursor: 'pointer'
                                }}
                                title="View return receipts for this issue"
                              >
                                History
                              </button>
                            )}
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

      {/* ── VIEW 2: SUPERVISOR SUMMARY MATRIX ────────────────────────────── */}
      {activeView === 'supervisors' && (
        <div style={{
          background: 'var(--card-bg, #fff)',
          borderRadius: '16px',
          border: '1px solid var(--border-color, #e2e8f0)',
          overflow: 'hidden',
          boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
        }}>
          <div style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--border-color, #e2e8f0)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: 'var(--card-bg-header, #f8fafc)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <User size={17} color="#0284c7" />
              <span style={{ fontWeight: '800', fontSize: '14px' }}>
                Supervisor Floor Accountability Matrix
              </span>
            </div>
            <div style={{ fontSize: '12px', color: '#64748b' }}>
              Formula: <strong>Outstanding Cones = Issued Cones - Returned Cones</strong>
            </div>
          </div>

          <div className="yarn-tablet-table-wrapper">
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0', color: '#475569', fontSize: '11.5px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  <th style={{ padding: '12px 16px', fontWeight: '800' }}>Supervisor</th>
                  <th style={{ padding: '12px 16px', fontWeight: '800' }}>Vouchers</th>
                  <th style={{ padding: '12px 16px', fontWeight: '800' }}>Departments Served</th>
                  <th style={{ padding: '12px 16px', fontWeight: '800', textAlign: 'right' }}>Total Issued</th>
                  <th style={{ padding: '12px 16px', fontWeight: '800', textAlign: 'right' }}>Total Returned</th>
                  <th style={{ padding: '12px 16px', fontWeight: '800', textAlign: 'right' }}>Outstanding Pending</th>
                  <th style={{ padding: '12px 16px', fontWeight: '800', textAlign: 'center' }}>Recovery %</th>
                  <th style={{ padding: '12px 16px', fontWeight: '800', textAlign: 'center' }}>Floor Status</th>
                  <th style={{ padding: '12px 16px', fontWeight: '800', textAlign: 'center' }}>Filter</th>
                </tr>
              </thead>
              <tbody>
                {supervisorGroups.length === 0 ? (
                  <tr>
                    <td colSpan={9} style={{ textAlign: 'center', padding: '40px 16px', color: '#94a3b8' }}>
                      No supervisors found.
                    </td>
                  </tr>
                ) : (
                  supervisorGroups.map((sg, idx) => {
                    const isFullyReconciled = sg.totalPending === 0;

                    return (
                      <tr
                        key={sg.supervisor}
                        style={{
                          borderBottom: '1px solid #f1f5f9',
                          background: idx % 2 === 0 ? 'transparent' : 'rgba(248, 250, 252, 0.6)'
                        }}
                      >
                        <td style={{ padding: '14px 16px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <div style={{
                              width: '32px',
                              height: '32px',
                              borderRadius: '50%',
                              background: '#e0f2fe',
                              color: '#0369a1',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '12px',
                              fontWeight: '800'
                            }}>
                              {sg.supervisor.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div style={{ fontWeight: '800', color: '#0f172a' }}>{sg.supervisor}</div>
                              <div style={{ fontSize: '11px', color: '#64748b' }}>Floor Supervisor</div>
                            </div>
                          </div>
                        </td>

                        <td style={{ padding: '14px 16px', fontWeight: '700' }}>
                          {sg.voucherCount} Vouchers
                        </td>

                        <td style={{ padding: '14px 16px' }}>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                            {sg.departmentList.map(dept => (
                              <span key={dept} style={{
                                fontSize: '10.5px',
                                padding: '2px 6px',
                                borderRadius: '4px',
                                background: '#f1f5f9',
                                color: '#475569'
                              }}>
                                {dept}
                              </span>
                            ))}
                          </div>
                        </td>

                        <td style={{ padding: '14px 16px', textAlign: 'right', fontWeight: '800', color: '#0284c7' }}>
                          {sg.totalIssued} CONE
                        </td>

                        <td style={{ padding: '14px 16px', textAlign: 'right', fontWeight: '800', color: '#16a34a' }}>
                          {sg.totalReturned} CONE
                        </td>

                        <td style={{
                          padding: '14px 16px',
                          textAlign: 'right',
                          fontWeight: '900',
                          color: sg.totalPending > 0 ? '#ea580c' : '#16a34a',
                          fontSize: '14px'
                        }}>
                          {sg.totalPending} CONE
                        </td>

                        <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                          <div style={{ fontWeight: '800', color: isFullyReconciled ? '#16a34a' : '#ea580c' }}>
                            {sg.recoveryRate}%
                          </div>
                          <div style={{ width: '70px', height: '4px', backgroundColor: '#e2e8f0', borderRadius: '2px', margin: '4px auto 0', overflow: 'hidden' }}>
                            <div style={{ width: `${sg.recoveryRate}%`, height: '100%', backgroundColor: isFullyReconciled ? '#16a34a' : '#f59e0b' }} />
                          </div>
                        </td>

                        <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                          <span style={{
                            padding: '3px 10px',
                            borderRadius: '9999px',
                            fontSize: '11px',
                            fontWeight: '800',
                            background: isFullyReconciled ? '#dcfce7' : '#fee2e2',
                            color: isFullyReconciled ? '#15803d' : '#b91c1c'
                          }}>
                            {isFullyReconciled ? '✓ Clean Ledger' : `⚠ ${sg.totalPending} Cones Due`}
                          </span>
                        </td>

                        <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                          <button
                            onClick={() => {
                              setSelectedSupervisor(sg.supervisor);
                              setActiveView('ledger');
                            }}
                            style={{
                              padding: '5px 10px',
                              borderRadius: '6px',
                              border: '1px solid #cbd5e1',
                              background: '#fff',
                              fontSize: '11px',
                              fontWeight: '700',
                              cursor: 'pointer'
                            }}
                          >
                            View Issues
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
      )}

      {/* ── VIEW 3: DEPARTMENT BREAKDOWN MATRIX ─────────────────────────── */}
      {activeView === 'departments' && (
        <div style={{
          background: 'var(--card-bg, #fff)',
          borderRadius: '16px',
          border: '1px solid var(--border-color, #e2e8f0)',
          overflow: 'hidden',
          boxShadow: '0 2px 8px rgba(0,0,0,0.03)'
        }}>
          <div style={{
            padding: '16px 20px',
            borderBottom: '1px solid var(--border-color, #e2e8f0)',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            background: 'var(--card-bg-header, #f8fafc)'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Building size={17} color="#0284c7" />
              <span style={{ fontWeight: '800', fontSize: '14px' }}>
                Department / Floor Location Balance
              </span>
            </div>
            <div style={{ fontSize: '12px', color: '#64748b' }}>
              Stitching, Packing, Overlock, Kangbutton, etc.
            </div>
          </div>

          <div className="yarn-tablet-table-wrapper">
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
              <thead>
                <tr style={{ background: '#f8fafc', borderBottom: '2px solid #e2e8f0', color: '#475569', fontSize: '11.5px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  <th style={{ padding: '12px 16px', fontWeight: '800' }}>Department</th>
                  <th style={{ padding: '12px 16px', fontWeight: '800' }}>Vouchers</th>
                  <th style={{ padding: '12px 16px', fontWeight: '800' }}>Supervisors Operating</th>
                  <th style={{ padding: '12px 16px', fontWeight: '800', textAlign: 'right' }}>Total Issued</th>
                  <th style={{ padding: '12px 16px', fontWeight: '800', textAlign: 'right' }}>Total Returned</th>
                  <th style={{ padding: '12px 16px', fontWeight: '800', textAlign: 'right' }}>Outstanding Pending</th>
                  <th style={{ padding: '12px 16px', fontWeight: '800', textAlign: 'center' }}>Recovery %</th>
                  <th style={{ padding: '12px 16px', fontWeight: '800', textAlign: 'center' }}>Filter</th>
                </tr>
              </thead>
              <tbody>
                {departmentGroups.length === 0 ? (
                  <tr>
                    <td colSpan={8} style={{ textAlign: 'center', padding: '40px 16px', color: '#94a3b8' }}>
                      No department records found.
                    </td>
                  </tr>
                ) : (
                  departmentGroups.map((dg, idx) => {
                    const isFullyReconciled = dg.totalPending === 0;

                    return (
                      <tr
                        key={dg.department}
                        style={{
                          borderBottom: '1px solid #f1f5f9',
                          background: idx % 2 === 0 ? 'transparent' : 'rgba(248, 250, 252, 0.6)'
                        }}
                      >
                        <td style={{ padding: '14px 16px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <Building size={16} color="#0284c7" />
                            <span style={{ fontWeight: '800', color: '#0f172a' }}>{dg.department}</span>
                          </div>
                        </td>

                        <td style={{ padding: '14px 16px', fontWeight: '700' }}>
                          {dg.voucherCount} Vouchers
                        </td>

                        <td style={{ padding: '14px 16px' }}>
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px' }}>
                            {dg.supervisorList.map(sup => (
                              <span key={sup} style={{
                                fontSize: '10.5px',
                                padding: '2px 6px',
                                borderRadius: '4px',
                                background: '#f1f5f9',
                                color: '#475569'
                              }}>
                                {sup}
                              </span>
                            ))}
                          </div>
                        </td>

                        <td style={{ padding: '14px 16px', textAlign: 'right', fontWeight: '800', color: '#0284c7' }}>
                          {dg.totalIssued} CONE
                        </td>

                        <td style={{ padding: '14px 16px', textAlign: 'right', fontWeight: '800', color: '#16a34a' }}>
                          {dg.totalReturned} CONE
                        </td>

                        <td style={{
                          padding: '14px 16px',
                          textAlign: 'right',
                          fontWeight: '900',
                          color: dg.totalPending > 0 ? '#ea580c' : '#16a34a',
                          fontSize: '14px'
                        }}>
                          {dg.totalPending} CONE
                        </td>

                        <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                          <div style={{ fontWeight: '800', color: isFullyReconciled ? '#16a34a' : '#ea580c' }}>
                            {dg.recoveryRate}%
                          </div>
                          <div style={{ width: '70px', height: '4px', backgroundColor: '#e2e8f0', borderRadius: '2px', margin: '4px auto 0', overflow: 'hidden' }}>
                            <div style={{ width: `${dg.recoveryRate}%`, height: '100%', backgroundColor: isFullyReconciled ? '#16a34a' : '#f59e0b' }} />
                          </div>
                        </td>

                        <td style={{ padding: '14px 16px', textAlign: 'center' }}>
                          <button
                            onClick={() => {
                              setSelectedDepartment(dg.department);
                              setActiveView('ledger');
                            }}
                            style={{
                              padding: '5px 10px',
                              borderRadius: '6px',
                              border: '1px solid #cbd5e1',
                              background: '#fff',
                              fontSize: '11px',
                              fontWeight: '700',
                              cursor: 'pointer'
                            }}
                          >
                            View Issues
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
      )}

      {/* ── MODAL: QUICK RETURN CONES ────────────────────────────────────── */}
      {returnModalIssue && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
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
            maxWidth: '540px',
            boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
            border: '1px solid var(--border-color, #e2e8f0)',
            overflow: 'hidden'
          }}>
            {/* Modal Header */}
            <div style={{
              padding: '18px 24px',
              borderBottom: '1px solid #e2e8f0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: '#f8fafc'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '10px',
                  background: '#16a34a',
                  color: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <RotateCcw size={18} />
                </div>
                <div>
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800' }}>
                    Record Empty Cone Return
                  </h3>
                  <div style={{ fontSize: '11.5px', color: '#64748b' }}>
                    Issue #{returnModalIssue.issue_no} | Supervisor: {returnModalIssue.supervisor_name || returnModalIssue.material_cone_detail || '—'}
                  </div>
                </div>
              </div>
              <button
                onClick={() => setReturnModalIssue(null)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#64748b',
                  cursor: 'pointer',
                  padding: '4px'
                }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Modal Body / Form */}
            <form onSubmit={handleRecordReturn} style={{ padding: '24px' }}>
              {returnError && (
                <div style={{
                  padding: '10px 14px',
                  borderRadius: '8px',
                  backgroundColor: '#fee2e2',
                  border: '1px solid #fecaca',
                  color: '#b91c1c',
                  fontSize: '12px',
                  marginBottom: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}>
                  <AlertCircle size={16} />
                  <span>{returnError}</span>
                </div>
              )}

              {returnSuccess && (
                <div style={{
                  padding: '10px 14px',
                  borderRadius: '8px',
                  backgroundColor: '#dcfce7',
                  border: '1px solid #bbf7d0',
                  color: '#15803d',
                  fontSize: '12px',
                  marginBottom: '16px',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px'
                }}>
                  <CheckCircle2 size={16} />
                  <span>{returnSuccess}</span>
                </div>
              )}

              {/* Readonly Issue Summary Box */}
              <div style={{
                padding: '12px 16px',
                borderRadius: '10px',
                background: '#f1f5f9',
                marginBottom: '18px',
                fontSize: '12px',
                display: 'grid',
                gridTemplateColumns: 'repeat(2, 1fr)',
                gap: '8px'
              }}>
                <div>
                  <span style={{ color: '#64748b' }}>Material: </span>
                  <strong>{returnModalIssue.cone_material_name}</strong>
                </div>
                <div>
                  <span style={{ color: '#64748b' }}>Item Code: </span>
                  <strong style={{ fontFamily: 'monospace' }}>{returnModalIssue.cone_item_code}</strong>
                </div>
                <div>
                  <span style={{ color: '#64748b' }}>Originally Issued: </span>
                  <strong>{returnModalIssue.issue_cone_pcs} CONE</strong>
                </div>
                <div>
                  <span style={{ color: '#64748b' }}>Already Returned: </span>
                  <strong style={{ color: '#16a34a' }}>{returnModalIssue.already_returned_pcs || 0} CONE</strong>
                </div>
                <div style={{ gridColumn: 'span 2', paddingTop: '4px', borderTop: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between' }}>
                  <span style={{ color: '#b91c1c', fontWeight: '700' }}>Outstanding on Floor:</span>
                  <strong style={{ color: '#b91c1c', fontSize: '13px' }}>
                    {returnModalIssue.remaining_returnable_pcs} CONE
                  </strong>
                </div>
              </div>

              {/* ── RETURN BREAKDOWN SECTION (EMPTY vs PARTIAL) ── */}
              <div style={{
                background: '#f8fafc',
                border: '1.5px solid #e2e8f0',
                borderRadius: '12px',
                padding: '14px 16px',
                marginBottom: '16px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '12px' }}>
                  <div style={{ fontSize: '12px', fontWeight: '800', color: '#0f172a' }}>
                    Cone Return Type & Breakdown:
                  </div>

                  <div style={{ display: 'flex', background: '#e2e8f0', padding: '2px', borderRadius: '6px', gap: '2px' }}>
                    <button
                      type="button"
                      onClick={() => setReturnType('MIXED')}
                      style={{
                        padding: '4px 10px',
                        borderRadius: '5px',
                        border: 'none',
                        background: returnType === 'MIXED' ? '#16a34a' : 'transparent',
                        color: returnType === 'MIXED' ? '#fff' : '#475569',
                        fontSize: '11px',
                        fontWeight: '700',
                        cursor: 'pointer'
                      }}
                    >
                      Both (Mixed)
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReturnType('EMPTY_ONLY');
                        setPartialReturnQty('');
                      }}
                      style={{
                        padding: '4px 10px',
                        borderRadius: '5px',
                        border: 'none',
                        background: returnType === 'EMPTY_ONLY' ? '#16a34a' : 'transparent',
                        color: returnType === 'EMPTY_ONLY' ? '#fff' : '#475569',
                        fontSize: '11px',
                        fontWeight: '700',
                        cursor: 'pointer'
                      }}
                    >
                      Empty Cones
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setReturnType('PARTIAL_ONLY');
                        setEmptyReturnQty('');
                      }}
                      style={{
                        padding: '4px 10px',
                        borderRadius: '5px',
                        border: 'none',
                        background: returnType === 'PARTIAL_ONLY' ? '#0284c7' : 'transparent',
                        color: returnType === 'PARTIAL_ONLY' ? '#fff' : '#475569',
                        fontSize: '11px',
                        fontWeight: '700',
                        cursor: 'pointer'
                      }}
                    >
                      Partial Cones
                    </button>
                  </div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '10px', marginBottom: '10px' }}>
                  {/* Empty Cones Card */}
                  <div style={{
                    background: '#f0fdf4',
                    border: '1px solid #86efac',
                    borderRadius: '8px',
                    padding: '10px',
                    opacity: returnType === 'PARTIAL_ONLY' ? 0.45 : 1,
                    pointerEvents: returnType === 'PARTIAL_ONLY' ? 'none' : 'auto'
                  }}>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: '800', color: '#166534', marginBottom: '4px' }}>
                      🪡 Empty Cones (Spool)
                    </label>
                    <div style={{ display: 'flex', gap: '4px' }}>
                      <input
                        type="number"
                        step="1"
                        min="0"
                        max={returnModalIssue.remaining_returnable_pcs}
                        value={emptyReturnQty}
                        onChange={(e) => setEmptyReturnQty(e.target.value)}
                        placeholder="e.g. 50"
                        disabled={returnType === 'PARTIAL_ONLY'}
                        style={{
                          flex: 1,
                          height: '36px',
                          padding: '0 8px',
                          borderRadius: '6px',
                          border: '1px solid #86efac',
                          fontSize: '13px',
                          fontWeight: '800',
                          color: '#166534',
                          boxSizing: 'border-box'
                        }}
                      />
                      <button
                        type="button"
                        disabled={returnType === 'PARTIAL_ONLY'}
                        onClick={() => {
                          const curPart = parseFloat(partialReturnQty) || 0;
                          const maxP = parseFloat(returnModalIssue.remaining_returnable_pcs || 0);
                          setEmptyReturnQty(String(Math.max(0, maxP - curPart)));
                        }}
                        style={{
                          padding: '0 8px',
                          borderRadius: '6px',
                          border: '1px solid #86efac',
                          background: '#dcfce7',
                          color: '#15803d',
                          fontSize: '10px',
                          fontWeight: '800',
                          cursor: 'pointer'
                        }}
                      >
                        All
                      </button>
                    </div>
                  </div>

                  {/* Partial Cones Card */}
                  <div style={{
                    background: '#eff6ff',
                    border: '1px solid #93c5fd',
                    borderRadius: '8px',
                    padding: '10px',
                    opacity: returnType === 'EMPTY_ONLY' ? 0.45 : 1,
                    pointerEvents: returnType === 'EMPTY_ONLY' ? 'none' : 'auto'
                  }}>
                    <label style={{ display: 'block', fontSize: '11px', fontWeight: '800', color: '#1e40af', marginBottom: '4px' }}>
                      🧵 Partial Cones (Thread)
                    </label>
                    <div style={{ display: 'flex', gap: '4px' }}>
                      <input
                        type="number"
                        step="1"
                        min="0"
                        max={returnModalIssue.remaining_returnable_pcs}
                        value={partialReturnQty}
                        onChange={(e) => setPartialReturnQty(e.target.value)}
                        placeholder="e.g. 20"
                        disabled={returnType === 'EMPTY_ONLY'}
                        style={{
                          flex: 1,
                          height: '36px',
                          padding: '0 8px',
                          borderRadius: '6px',
                          border: '1px solid #93c5fd',
                          fontSize: '13px',
                          fontWeight: '800',
                          color: '#1e40af',
                          boxSizing: 'border-box'
                        }}
                      />
                      <button
                        type="button"
                        disabled={returnType === 'EMPTY_ONLY'}
                        onClick={() => {
                          const curEmp = parseFloat(emptyReturnQty) || 0;
                          const maxP = parseFloat(returnModalIssue.remaining_returnable_pcs || 0);
                          setPartialReturnQty(String(Math.max(0, maxP - curEmp)));
                        }}
                        style={{
                          padding: '0 8px',
                          borderRadius: '6px',
                          border: '1px solid #93c5fd',
                          background: '#dbeafe',
                          color: '#1d4ed8',
                          fontSize: '10px',
                          fontWeight: '800',
                          cursor: 'pointer'
                        }}
                      >
                        All
                      </button>
                    </div>
                  </div>
                </div>

                {/* Live Modal Summary Bar */}
                <div style={{
                  background: '#fff',
                  border: '1px solid #cbd5e1',
                  borderRadius: '6px',
                  padding: '8px 12px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  fontSize: '11.5px'
                }}>
                  <div>
                    <span style={{ color: '#64748b' }}>Returning: </span>
                    <strong style={{ color: '#16a34a', fontSize: '13px' }}>
                      {totalModalReturnQty} CONE
                    </strong>
                    <span style={{ color: '#64748b', marginLeft: '4px', fontSize: '10.5px' }}>
                      ({parseFloat(emptyReturnQty) || 0} Empty + {parseFloat(partialReturnQty) || 0} Partial)
                    </span>
                  </div>

                  <div>
                    <span style={{ color: '#64748b' }}>Floor Balance: </span>
                    <strong style={{ color: modalRemainingOnFloor > 0 ? '#b91c1c' : '#16a34a' }}>
                      {modalRemainingOnFloor} CONE
                    </strong>
                  </div>
                </div>
              </div>

              {/* Form Inputs */}
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px' }}>
                    Return By Name (Person Returning) *
                  </label>
                  <input
                    type="text"
                    value={returnedByName}
                    onChange={(e) => setReturnedByName(e.target.value)}
                    placeholder="Name of person returning yarn"
                    required
                    style={{
                      width: '100%',
                      height: '40px',
                      padding: '0 12px',
                      borderRadius: '8px',
                      border: '1.5px solid #16a34a',
                      fontSize: '13px',
                      fontWeight: '700',
                      boxSizing: 'border-box'
                    }}
                  />
                  {returnModalIssue?.receiver_name && (
                    <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                      Issued to: <strong>{returnModalIssue.receiver_name}</strong>
                    </div>
                  )}
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px' }}>
                    Received By (Store Staff) *
                  </label>
                  <input
                    type="text"
                    value={receivedBy}
                    onChange={(e) => setReceivedBy(e.target.value)}
                    required
                    style={{
                      width: '100%',
                      height: '40px',
                      padding: '0 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '13px',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px' }}>
                    Return Date *
                  </label>
                  <input
                    type="date"
                    value={returnDate}
                    onChange={(e) => setReturnDate(e.target.value)}
                    required
                    style={{
                      width: '100%',
                      height: '40px',
                      padding: '0 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '13px',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px' }}>
                    Cone Condition
                  </label>
                  <select
                    value={materialCondition}
                    onChange={(e) => setMaterialCondition(e.target.value)}
                    style={{
                      width: '100%',
                      height: '40px',
                      padding: '0 12px',
                      borderRadius: '8px',
                      border: '1px solid #cbd5e1',
                      fontSize: '13px',
                      boxSizing: 'border-box'
                    }}
                  >
                    <option value="Good / Empty Cone Reusable">Good / Empty Cone Reusable</option>
                    <option value="Partial Thread Remaining">Partial Thread Remaining</option>
                    <option value="Mixed (Empty & Partial)">Mixed (Empty & Partial)</option>
                    <option value="Damaged Spool">Damaged Spool</option>
                  </select>
                </div>
              </div>

              <div style={{ marginBottom: '14px' }}>
                <label style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                  fontSize: '12px',
                  fontWeight: '700',
                  marginBottom: '6px'
                }}>
                  <MapPin size={13} style={{ color: '#0284c7' }} />
                  <span>Return Warehouse Location / Bin (Optional)</span>
                </label>
                <SearchableLocationSelect
                  locations={locationOptions}
                  value={returnLocation}
                  onChange={setReturnLocation}
                  placeholder="-- Select Warehouse Rack / Bin --"
                  allowCustom={true}
                  buttonStyle={{
                    height: '40px',
                    minHeight: '40px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '13px',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              <div style={{ marginBottom: '20px' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px' }}>
                  Remarks / Notes (Optional)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Empty cones returned after stitching complete"
                  value={returnRemarks}
                  onChange={(e) => setReturnRemarks(e.target.value)}
                  style={{
                    width: '100%',
                    height: '40px',
                    padding: '0 12px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    fontSize: '13px',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setReturnModalIssue(null)}
                  disabled={submittingReturn}
                  style={{
                    padding: '10px 18px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    background: '#f8fafc',
                    color: '#64748b',
                    fontSize: '13px',
                    fontWeight: '700',
                    cursor: 'pointer'
                  }}
                >
                  Cancel
                </button>

                <button
                  type="submit"
                  disabled={submittingReturn || totalModalReturnQty <= 0}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    padding: '10px 22px',
                    borderRadius: '8px',
                    border: 'none',
                    background: totalModalReturnQty > 0 ? '#16a34a' : '#cbd5e1',
                    color: '#fff',
                    fontSize: '13px',
                    fontWeight: '800',
                    cursor: (submittingReturn || totalModalReturnQty <= 0) ? 'not-allowed' : 'pointer',
                    boxShadow: totalModalReturnQty > 0 ? '0 2px 6px rgba(22, 163, 74, 0.3)' : 'none'
                  }}
                >
                  {submittingReturn ? <RefreshCw size={15} className="spin-animation" /> : <RotateCcw size={15} />}
                  <span>{submittingReturn ? 'Recording...' : `Confirm Return (${totalModalReturnQty || 0} CONE)`}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── MODAL: ISSUE RETURN HISTORY ─────────────────────────────────── */}
      {historyModalIssue && (
        <div style={{
          position: 'fixed',
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.65)',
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
            maxWidth: '650px',
            boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
            border: '1px solid var(--border-color, #e2e8f0)',
            overflow: 'hidden'
          }}>
            <div style={{
              padding: '18px 24px',
              borderBottom: '1px solid #e2e8f0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              background: '#f8fafc'
            }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800' }}>
                  Return Vouchers for Issue #{historyModalIssue.issue_no}
                </h3>
                <div style={{ fontSize: '11.5px', color: '#64748b', marginTop: '2px' }}>
                  Supervisor: {historyModalIssue.supervisor_name || historyModalIssue.material_cone_detail || '—'} | Total Returned: {historyModalIssue.already_returned_pcs || 0} CONE
                </div>
              </div>
              <button
                onClick={() => setHistoryModalIssue(null)}
                style={{
                  background: 'transparent',
                  border: 'none',
                  color: '#64748b',
                  cursor: 'pointer',
                  padding: '4px'
                }}
              >
                <X size={20} />
              </button>
            </div>

            <div style={{ padding: '20px', maxHeight: '400px', overflowY: 'auto' }}>
              {issueReturnsHistory.length === 0 ? (
                <div style={{ textAlign: 'center', padding: '30px', color: '#94a3b8', fontSize: '13px' }}>
                  No return receipts recorded for this issue.
                </div>
              ) : (
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '12.5px' }}>
                  <thead>
                    <tr style={{ borderBottom: '2px solid #e2e8f0', color: '#475569', fontSize: '11px', textTransform: 'uppercase' }}>
                      <th style={{ padding: '8px 10px', fontWeight: '800' }}>Return Slip No</th>
                      <th style={{ padding: '8px 10px', fontWeight: '800' }}>Date</th>
                      <th style={{ padding: '8px 10px', fontWeight: '800', textAlign: 'right' }}>Total Returned</th>
                      <th style={{ padding: '8px 10px', fontWeight: '800' }}>Breakdown</th>
                      <th style={{ padding: '8px 10px', fontWeight: '800' }}>Received By</th>
                      <th style={{ padding: '8px 10px', fontWeight: '800' }}>Condition</th>
                    </tr>
                  </thead>
                  <tbody>
                    {issueReturnsHistory.map(rh => (
                      <tr key={rh.id || rh.return_no} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '10px', fontWeight: '800', color: '#16a34a', fontFamily: 'monospace' }}>
                          {rh.return_no}
                        </td>
                        <td style={{ padding: '10px', color: '#64748b' }}>
                          {rh.return_date ? new Date(rh.return_date).toLocaleDateString('en-IN') : '—'}
                        </td>
                        <td style={{ padding: '10px', textAlign: 'right', fontWeight: '800', color: '#16a34a' }}>
                          +{rh.return_cone_pcs} CONE
                        </td>
                        <td style={{ padding: '10px' }}>
                          <div style={{ display: 'flex', gap: '4px', flexWrap: 'wrap' }}>
                            {parseFloat(rh.empty_cone_pcs || 0) > 0 && (
                              <span style={{ fontSize: '10.5px', fontWeight: '800', background: '#dcfce7', color: '#15803d', padding: '1px 6px', borderRadius: '4px', border: '1px solid #bbf7d0' }}>
                                {rh.empty_cone_pcs} Empty
                              </span>
                            )}
                            {parseFloat(rh.partial_cone_pcs || 0) > 0 && (
                              <span style={{ fontSize: '10.5px', fontWeight: '800', background: '#dbeafe', color: '#1d4ed8', padding: '1px 6px', borderRadius: '4px', border: '1px solid #bfdbfe' }}>
                                {rh.partial_cone_pcs} Partial
                              </span>
                            )}
                            {(!parseFloat(rh.empty_cone_pcs || 0) && !parseFloat(rh.partial_cone_pcs || 0)) && (
                              <span style={{ fontSize: '10.5px', color: '#94a3b8' }}>Standard</span>
                            )}
                          </div>
                        </td>
                        <td style={{ padding: '10px' }}>
                          {rh.received_by}
                        </td>
                        <td style={{ padding: '10px' }}>
                          <span style={{
                            padding: '2px 8px',
                            borderRadius: '4px',
                            background: '#f1f5f9',
                            fontSize: '11px',
                            fontWeight: '700'
                          }}>
                            {rh.material_condition || 'Good'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              )}
            </div>

            <div style={{ padding: '14px 20px', background: '#f8fafc', borderTop: '1px solid #e2e8f0', textAlign: 'right' }}>
              <button
                onClick={() => setHistoryModalIssue(null)}
                style={{
                  padding: '8px 16px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#fff',
                  fontSize: '12px',
                  fontWeight: '700',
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
