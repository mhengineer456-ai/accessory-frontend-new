import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  RotateCcw, Search, RefreshCw, CheckCircle2, AlertCircle, ChevronDown,
  Clock, User, Building, FileText, Printer, X, Disc, ArrowDownLeft,
  ArrowUpRight, Download, Filter, Check, TrendingUp, Layers, AlertTriangle,
  Send, ShieldCheck, Sparkles, Scale, Info, MapPin, Tag
} from 'lucide-react';
import SearchableLocationSelect from '../SearchableLocationSelect';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { getBackendUrl } from '../../utils/api';

/**
 * Reusable Multi-Select Checkbox Dropdown with Search, Select All & Counts
 */
function FilterMultiSelectDropdown({
  title,
  icon: Icon,
  options = [],
  selectedValues = [],
  onChange,
  placeholder = 'Search...',
  totalRecordCount = 0
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const dropdownRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target)) {
        setIsOpen(false);
      }
    };
    if (isOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isOpen]);

  const filteredOptions = useMemo(() => {
    if (!searchTerm.trim()) return options;
    const q = searchTerm.toLowerCase().trim();
    return options.filter(o =>
      (o.name || '').toLowerCase().includes(q) ||
      (o.subtext || '').toLowerCase().includes(q)
    );
  }, [options, searchTerm]);

  const handleToggle = (id) => {
    const isSelected = selectedValues.includes(id);
    const next = isSelected
      ? selectedValues.filter(v => v !== id)
      : [...selectedValues, id];
    onChange(next);
  };

  const getButtonLabel = () => {
    if (selectedValues.length === 0) return `All ${title} (${options.length})`;
    if (selectedValues.length === 1) {
      const match = options.find(o => o.id === selectedValues[0]);
      return match ? match.name : selectedValues[0];
    }
    if (selectedValues.length === 2) {
      const m1 = options.find(o => o.id === selectedValues[0])?.name || selectedValues[0];
      const m2 = options.find(o => o.id === selectedValues[1])?.name || selectedValues[1];
      return `${m1}, ${m2}`;
    }
    const m1 = options.find(o => o.id === selectedValues[0])?.name || selectedValues[0];
    const m2 = options.find(o => o.id === selectedValues[1])?.name || selectedValues[1];
    return `${m1}, ${m2} +${selectedValues.length - 2}`;
  };

  const isSelectedActive = selectedValues.length > 0;

  return (
    <div ref={dropdownRef} style={{ position: 'relative', width: '100%' }}>
      <button
        type="button"
        onClick={() => setIsOpen(prev => !prev)}
        className="yarn-touch-input"
        style={{
          width: '100%',
          height: '40px',
          padding: '0 12px',
          borderRadius: '8px',
          border: isSelectedActive ? '1.5px solid #0284c7' : '1px solid var(--border-color, #cbd5e1)',
          background: isSelectedActive ? '#f0f9ff' : 'var(--card-bg, #fff)',
          color: isSelectedActive ? '#0369a1' : 'var(--text-main, #0f172a)',
          fontSize: '13px',
          fontWeight: isSelectedActive ? '700' : '500',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '8px',
          cursor: 'pointer',
          boxSizing: 'border-box',
          boxShadow: isSelectedActive ? '0 1px 3px rgba(2, 132, 199, 0.15)' : 'none',
          transition: 'all 0.15s ease'
        }}
        title={`Filter by ${title}`}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', overflow: 'hidden', minWidth: 0 }}>
          {Icon && <Icon size={14} style={{ color: isSelectedActive ? '#0284c7' : '#64748b', flexShrink: 0 }} />}
          <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
            {getButtonLabel()}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexShrink: 0 }}>
          {isSelectedActive && (
            <span style={{
              background: '#0284c7',
              color: '#ffffff',
              fontSize: '10px',
              fontWeight: '800',
              padding: '1px 7px',
              borderRadius: '10px'
            }}>
              {selectedValues.length}
            </span>
          )}
          <ChevronDown
            size={14}
            style={{
              transform: isOpen ? 'rotate(180deg)' : 'none',
              transition: 'transform 0.15s ease',
              color: isSelectedActive ? '#0284c7' : '#64748b'
            }}
          />
        </div>
      </button>

      {isOpen && (
        <div
          className="yarn-filter-dropdown"
          style={{
            position: 'absolute',
            top: 'calc(100% + 5px)',
            left: 0,
            zIndex: 1000,
            minWidth: '290px',
            maxWidth: '380px',
            width: '100%',
            background: '#ffffff',
            borderRadius: '10px',
            border: '1.5px solid #cbd5e1',
            boxShadow: '0 12px 28px -4px rgba(15, 23, 42, 0.2), 0 8px 12px -6px rgba(15, 23, 42, 0.12)',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column'
          }}
        >
          {/* Header: Search and Action Buttons */}
          <div className="yarn-filter-dropdown-header" style={{ padding: '10px 12px', borderBottom: '1px solid #f1f5f9', background: '#f8fafc' }}>
            <div style={{ position: 'relative', marginBottom: '8px' }}>
              <input
                type="text"
                placeholder={placeholder}
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                autoFocus
                style={{
                  width: '100%',
                  padding: '6px 26px 6px 28px',
                  fontSize: '12px',
                  border: '1px solid #cbd5e1',
                  borderRadius: '6px',
                  boxSizing: 'border-box',
                  outline: 'none'
                }}
              />
              <Search size={13} style={{ position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              {searchTerm && (
                <X
                  size={13}
                  style={{ position: 'absolute', right: '8px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8', cursor: 'pointer' }}
                  onClick={() => setSearchTerm('')}
                />
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '11px' }}>
              <button
                type="button"
                onClick={() => onChange(options.map(o => o.id))}
                style={{ border: 'none', background: 'transparent', color: '#0284c7', fontWeight: '800', cursor: 'pointer', padding: '2px 4px' }}
              >
                Select All ({options.length})
              </button>
              <button
                type="button"
                onClick={() => onChange([])}
                style={{ border: 'none', background: 'transparent', color: '#64748b', fontWeight: '700', cursor: 'pointer', padding: '2px 4px' }}
              >
                Clear Selection
              </button>
            </div>
          </div>

          {/* Scrollable Items List */}
          <div style={{ maxHeight: '230px', overflowY: 'auto', padding: '4px 6px' }}>
            {/* "All (No Filter)" row */}
            <div
              className="yarn-filter-dropdown-row"
              data-selected={selectedValues.length === 0 ? 'true' : 'false'}
              onClick={() => onChange([])}
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '7px 10px',
                borderRadius: '6px',
                cursor: 'pointer',
                background: selectedValues.length === 0 ? '#f1f5f9' : 'transparent',
                transition: 'background 0.1s ease',
                fontSize: '12px'
              }}
              onMouseEnter={(e) => { if (selectedValues.length !== 0) e.currentTarget.style.background = '#f8fafc'; }}
              onMouseLeave={(e) => { if (selectedValues.length !== 0) e.currentTarget.style.background = 'transparent'; }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input
                  type="checkbox"
                  checked={selectedValues.length === 0}
                  onChange={() => onChange([])}
                  style={{ cursor: 'pointer', accentColor: '#0284c7' }}
                />
                <span className="yarn-filter-dropdown-label" style={{ fontWeight: selectedValues.length === 0 ? '800' : '600', color: selectedValues.length === 0 ? '#0f172a' : '#334155' }}>
                  All {title} (No Filter)
                </span>
              </div>
              <span className="yarn-filter-dropdown-count" style={{ fontSize: '10.5px', color: '#64748b', background: '#e2e8f0', padding: '1px 6px', borderRadius: '8px', fontWeight: '700' }}>
                {totalRecordCount}
              </span>
            </div>

            {filteredOptions.length === 0 ? (
              <div style={{ padding: '16px', textAlign: 'center', color: '#94a3b8', fontSize: '12px' }}>
                No {title.toLowerCase()} found matching "{searchTerm}"
              </div>
            ) : (
              filteredOptions.map(item => {
                const isChecked = selectedValues.includes(item.id);
                return (
                  <div
                    key={item.id}
                    className="yarn-filter-dropdown-row"
                    data-selected={isChecked ? 'true' : 'false'}
                    onClick={() => handleToggle(item.id)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      padding: '6px 10px',
                      borderRadius: '6px',
                      cursor: 'pointer',
                      background: isChecked ? '#eff6ff' : 'transparent',
                      transition: 'background 0.1s ease',
                      fontSize: '12px'
                    }}
                    onMouseEnter={(e) => { if (!isChecked) e.currentTarget.style.background = '#f8fafc'; }}
                    onMouseLeave={(e) => { if (!isChecked) e.currentTarget.style.background = 'transparent'; }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', minWidth: 0, overflow: 'hidden' }}>
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onChange={() => { }}
                        style={{ cursor: 'pointer', accentColor: '#0284c7' }}
                      />
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0, overflow: 'hidden' }}>
                        <span className="yarn-filter-dropdown-label" style={{
                          fontWeight: isChecked ? '800' : '600',
                          color: isChecked ? '#0284c7' : '#0f172a',
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }}>
                          {item.name}
                        </span>
                        {item.subtext && (
                          <span style={{ fontSize: '11px', color: '#64748b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            ({item.subtext})
                          </span>
                        )}
                      </div>
                    </div>

                    <span style={{
                      fontSize: '10px',
                      color: isChecked ? '#0284c7' : '#64748b',
                      background: isChecked ? '#dbeafe' : '#f1f5f9',
                      padding: '1px 6px',
                      borderRadius: '8px',
                      fontWeight: '700',
                      marginLeft: '8px',
                      flexShrink: 0
                    }}>
                      {item.count ?? 0}
                    </span>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}

export default function YarnIssueDetailsView({ currentUser, onNavigateToReturn }) {
  // Clean Yarn title helper
  const cleanYarnTitle = (rawName) => {
    if (!rawName) return '—';
    let str = String(rawName).trim();
    str = str.replace(/\s*\((?:Shade:\s*)?[^)]+\)/gi, '');
    const dashParts = str.split(/\s*[-—–]\s*/);
    if (dashParts.length === 2) {
      const [p1, p2] = dashParts.map(p => p.trim());
      if (p1.toLowerCase() === p2.toLowerCase()) {
        str = p1;
      } else if (p1.toLowerCase().includes(p2.toLowerCase())) {
        str = p1;
      } else if (p2.toLowerCase().includes(p1.toLowerCase())) {
        str = p2;
      } else if (/^\d+$/.test(p2) && p1.includes(p2)) {
        str = p1;
      }
    }
    str = str.replace(/\b(\w+)\s+\1\b/gi, '$1');
    return str.replace(/\s+/g, ' ').trim() || '—';
  };

  const extractShade = (i) => {
    if (!i) return '';
    if (i.shade && String(i.shade).trim()) return String(i.shade).trim();
    const raw = i.cone_material_name || i.material_name || '';
    const m = raw.match(/\(Shade:\s*([^)]+)\)/i);
    if (m && m[1]) return m[1].trim();
    return '';
  };

  const getShadeBadgeStyle = (shadeName) => {
    const s = String(shadeName || '').toLowerCase().trim();
    if (!s) return { background: '#f1f5f9', color: '#64748b', border: '1px solid #e2e8f0' };
    if (s === 'white' || s === 'rfd' || s === 'off white') {
      return { background: '#ffffff', color: '#1e293b', border: '1.5px solid #cbd5e1', boxShadow: '0 1px 2px rgba(0,0,0,0.04)' };
    }
    if (s === 'black') {
      return { background: '#0f172a', color: '#ffffff', border: '1px solid #000000' };
    }
    if (s.includes('grey') || s.includes('gray')) {
      return { background: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1' };
    }
    if (s.includes('navy') || s.includes('blue')) {
      return { background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe' };
    }
    if (s.includes('red') || s.includes('maroon')) {
      return { background: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca' };
    }
    if (s.includes('green') || s.includes('olive')) {
      return { background: '#f0fdf4', color: '#15803d', border: '1px solid #bbf7d0' };
    }
    if (s.includes('yellow') || s.includes('amber') || s.includes('gold')) {
      return { background: '#fefce8', color: '#854d0e', border: '1px solid #fef08a' };
    }
    if (s.includes('begie') || s.includes('beige') || s.includes('cream')) {
      return { background: '#fdf8ee', color: '#78350f', border: '1px solid #fde68a' };
    }
    return { background: '#f5f3ff', color: '#6d28d9', border: '1px solid #ddd6fe' };
  };

  // Data States
  const [issues, setIssues] = useState([]);
  const [returns, setReturns] = useState([]);
  const [loading, setLoading] = useState(false);

  // View Mode: 'ledger' | 'supervisors' | 'departments'
  const [activeView, setActiveView] = useState('ledger');

  // Filters & Search (Multi-Select Arrays: empty means ALL / no filter)
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedSupervisors, setSelectedSupervisors] = useState([]);
  const [selectedDepartments, setSelectedDepartments] = useState([]);
  const [selectedYarnCodes, setSelectedYarnCodes] = useState([]);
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

  // Combined Location Options for SearchableLocationSelect (Yarn Store ONLY)
  const locationOptions = useMemo(() => {
    const yarnLocsFromDb = (warehouseLocations || [])
      .filter(l => {
        const wh = typeof l === 'string' ? '' : (l.warehouse || '');
        const code = typeof l === 'string' ? l : (l.code || l.label || '');
        return /^yarn(\s*store)?$/i.test(wh) || /^yarn(\s*store)?\s*[-–]/i.test(code);
      })
      .map(l => {
        const code = typeof l === 'string' ? l : (l.code || l.label || '');
        const cleanCode = code.replace(/^yarn\s*-\s*/i, 'Yarn Store - ');
        return { code: cleanCode, label: cleanCode, warehouse: 'Yarn Store' };
      });

    const seen = new Set(yarnLocsFromDb.map(l => l.code.toLowerCase()));
    const list = [...yarnLocsFromDb];

    if (list.length === 0) {
      for (let i = 1; i <= 10; i++) {
        const defCode = `Yarn Store - RACK ${i}`;
        list.push({ code: defCode, label: defCode, warehouse: 'Yarn Store' });
        seen.add(defCode.toLowerCase());
      }
      list.push({ code: 'Yarn Store - RACK FLOOR', label: 'Yarn Store - RACK FLOOR', warehouse: 'Yarn Store' });
      seen.add('yarn store - rack floor');
    }

    (returns || []).forEach(r => {
      let locStr = (r.return_location || '').trim();
      if (!locStr) return;
      let cleanLoc = locStr.replace(/^(?:main\s*store|yarn)\s*[-–]\s*/i, 'Yarn Store - ');
      if (!cleanLoc.toLowerCase().startsWith('yarn store - ')) cleanLoc = `Yarn Store - ${cleanLoc}`;
      if (!seen.has(cleanLoc.toLowerCase())) {
        seen.add(cleanLoc.toLowerCase());
        list.push({
          code: cleanLoc,
          label: cleanLoc,
          warehouse: 'Yarn Store'
        });
      }
    });

    return list;
  }, [warehouseLocations, returns]);

  // ── FILTERING & COMPUTATIONS (DYNAMIC TO FILTERS) ──────────────────────

  // 1. Supervisors with issue counts
  const supervisorOptions = useMemo(() => {
    const counts = {};
    issues.forEach(i => {
      const sup = (i.supervisor_name || i.material_cone_detail || '').trim();
      if (!sup) return;
      counts[sup] = (counts[sup] || 0) + 1;
    });
    return Object.keys(counts).sort().map(name => ({
      id: name,
      name,
      count: counts[name]
    }));
  }, [issues]);

  // 2. Departments with issue counts
  const departmentOptions = useMemo(() => {
    const counts = {};
    issues.forEach(i => {
      const dept = (i.department_location || '').trim();
      if (!dept) return;
      counts[dept] = (counts[dept] || 0) + 1;
    });
    return Object.keys(counts).sort().map(name => ({
      id: name,
      name,
      count: counts[name]
    }));
  }, [issues]);

  // 3. Yarn Item Codes / Materials with issue counts
  const yarnCodeOptions = useMemo(() => {
    const map = {};
    issues.forEach(i => {
      const code = (i.cone_item_code || '').trim().toUpperCase();
      if (!code) return;
      if (!map[code]) {
        map[code] = {
          id: code,
          name: code,
          subtext: (i.cone_material_name || '').trim(),
          count: 0
        };
      }
      map[code].count += 1;
    });
    return Object.values(map).sort((a, b) => b.count - a.count);
  }, [issues]);

  // Distinct Lists for backwards compatibility
  const distinctSupervisors = useMemo(() => supervisorOptions.map(s => s.name), [supervisorOptions]);
  const distinctDepartments = useMemo(() => departmentOptions.map(d => d.name), [departmentOptions]);

  // 1. Base Filtered Issues: Filtered by Search, Multi-Supervisor, Multi-Department, Multi-Yarn
  const baseFilteredIssues = useMemo(() => {
    return issues.filter(i => {
      const sup = (i.supervisor_name || i.material_cone_detail || '').trim();
      const dept = (i.department_location || '').trim();
      const code = (i.cone_item_code || '').trim().toUpperCase();

      // Multi-select Supervisor filter
      if (selectedSupervisors.length > 0 && !selectedSupervisors.includes(sup)) {
        return false;
      }

      // Multi-select Department filter
      if (selectedDepartments.length > 0 && !selectedDepartments.includes(dept)) {
        return false;
      }

      // Multi-select Yarn Material filter
      if (selectedYarnCodes.length > 0 && !selectedYarnCodes.includes(code)) {
        return false;
      }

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
  }, [issues, selectedSupervisors, selectedDepartments, selectedYarnCodes, searchTerm]);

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

  // 6. Supervisor Snapshot Cards: Show all supervisors within current search, supervisor, department & yarn scope
  const supervisorSnapshotList = useMemo(() => {
    const map = {};
    issues.forEach(i => {
      const sup = (i.supervisor_name || i.material_cone_detail || 'Unassigned Supervisor').trim();
      if (selectedSupervisors.length > 0 && !selectedSupervisors.includes(sup)) return;

      const dept = (i.department_location || '').trim();
      if (selectedDepartments.length > 0 && !selectedDepartments.includes(dept)) return;

      const code = (i.cone_item_code || '').trim().toUpperCase();
      if (selectedYarnCodes.length > 0 && !selectedYarnCodes.includes(code)) return;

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
        if (!match) return;
      }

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
  }, [issues, selectedSupervisors, selectedDepartments, selectedYarnCodes, searchTerm]);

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
  const isFilterActive =
    searchTerm.trim() !== '' ||
    selectedSupervisors.length > 0 ||
    selectedDepartments.length > 0 ||
    selectedYarnCodes.length > 0 ||
    statusFilter !== 'ALL';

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

  // Download PDF Audit Report
  const handleDownloadPDFAudit = () => {
    try {
      if (!filteredIssues || filteredIssues.length === 0) {
        alert('No yarn issue records available to download.');
        return;
      }

      const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();

      // Title & Header Information (Crisp Black & White Print)
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(16);
      doc.setTextColor(0, 0, 0);
      doc.text('YARN ISSUE & CONE RECONCILIATION AUDIT REPORT', 28, 34);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(40, 40, 40);
      const generatedAt = new Date().toLocaleString('en-IN');
      doc.text(`Generated: ${generatedAt}  |  Total Records: ${filteredIssues.length}  |  Unit: CONE`, 28, 50);

      // KPI Totals across filtered set
      const totalIssued = filteredIssues.reduce((sum, it) => sum + (parseFloat(it.issue_cone_pcs) || 0), 0);
      const totalReturned = filteredIssues.reduce((sum, it) => sum + (parseFloat(it.already_returned_pcs) || 0), 0);
      const totalPending = filteredIssues.reduce((sum, it) => sum + Math.max(0, parseFloat(it.remaining_returnable_pcs) || 0), 0);
      const recoveryRate = totalIssued > 0 ? ((totalReturned / totalIssued) * 100).toFixed(1) + '%' : '0%';

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(0, 0, 0);
      doc.text(`Total Issued: ${totalIssued} CONE   |   Returned: ${totalReturned} CONE   |   Pending on Floor: ${totalPending} CONE   |   Recovery Rate: ${recoveryRate}`, 28, 66);

      // Crisp Black Divider Line
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(1);
      doc.line(28, 74, pageWidth - 28, 74);

      // 1. Supervisor-wise Summary Table (Issued, Returned, Pending)
      const supSummaryMap = {};
      filteredIssues.forEach(i => {
        const sup = (i.supervisor_name || i.material_cone_detail || 'Unassigned Supervisor').trim();
        if (!supSummaryMap[sup]) {
          supSummaryMap[sup] = {
            supervisor: sup,
            voucherCount: 0,
            totalIssued: 0,
            totalReturned: 0,
            totalPending: 0
          };
        }
        const issued = parseFloat(i.issue_cone_pcs || 0);
        const returned = parseFloat(i.already_returned_pcs || 0);
        const pending = Math.max(0, parseFloat(i.remaining_returnable_pcs || 0));
        supSummaryMap[sup].voucherCount += 1;
        supSummaryMap[sup].totalIssued += issued;
        supSummaryMap[sup].totalReturned += returned;
        supSummaryMap[sup].totalPending += pending;
      });

      const supervisorSummaryRows = Object.values(supSummaryMap)
        .map(item => {
          const ti = Math.round(item.totalIssued * 100) / 100;
          const tr = Math.round(item.totalReturned * 100) / 100;
          const tp = Math.round(item.totalPending * 100) / 100;
          const rr = ti > 0 ? ((tr / ti) * 100).toFixed(1) + '%' : '100.0%';
          return { ...item, totalIssued: ti, totalReturned: tr, totalPending: tp, recoveryRate: rr };
        })
        .sort((a, b) => b.totalPending - a.totalPending || b.totalIssued - a.totalIssued);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(10.5);
      doc.setTextColor(0, 0, 0);
      doc.text('SUPERVISOR-WISE CONE SUMMARY (ISSUED / RETURNED / PENDING)', 28, 90);

      autoTable(doc, {
        head: [['#', 'Supervisor Name', 'Vouchers', 'Issued (CONE)', 'Returned (CONE)', 'Pending (CONE)', 'Recovery %']],
        body: supervisorSummaryRows.map((sg, idx) => [
          idx + 1,
          sg.supervisor,
          sg.voucherCount,
          sg.totalIssued,
          sg.totalReturned,
          sg.totalPending,
          sg.recoveryRate
        ]),
        foot: [[
          '',
          'TOTAL',
          filteredIssues.length,
          Math.round(totalIssued * 100) / 100,
          Math.round(totalReturned * 100) / 100,
          Math.round(totalPending * 100) / 100,
          recoveryRate
        ]],
        startY: 96,
        margin: { left: 28, right: 28, bottom: 32 },
        theme: 'grid',
        showFoot: 'lastPage',
        styles: {
          fontSize: 8.5,
          cellPadding: 4.5,
          textColor: [0, 0, 0],
          fillColor: [255, 255, 255],
          font: 'helvetica',
          lineWidth: 0.5,
          lineColor: [60, 60, 60]
        },
        headStyles: {
          fillColor: [0, 0, 0],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 8.5,
          lineWidth: 0.6,
          lineColor: [0, 0, 0]
        },
        footStyles: {
          fillColor: [230, 230, 230],
          textColor: [0, 0, 0],
          fontStyle: 'bold',
          fontSize: 9,
          lineWidth: 0.6,
          lineColor: [0, 0, 0]
        },
        alternateRowStyles: {
          fillColor: [244, 244, 244]
        },
        columnStyles: {
          0: { halign: 'center', cellWidth: 32 },
          1: { fontStyle: 'bold', cellWidth: 230 },
          2: { halign: 'center', cellWidth: 80 },
          3: { halign: 'right', fontStyle: 'bold', cellWidth: 110 },
          4: { halign: 'right', fontStyle: 'bold', cellWidth: 110 },
          5: { halign: 'right', fontStyle: 'bold', cellWidth: 110 },
          6: { halign: 'center', fontStyle: 'bold', cellWidth: 92 }
        },
        didDrawPage: () => {
          const pageStr = `Page ${doc.internal.getNumberOfPages()}`;
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(50, 50, 50);
          doc.text(pageStr, doc.internal.pageSize.width - 60, doc.internal.pageSize.height - 16);
          doc.text('Confidential - Internal Yarn Production & Floor Stock Audit', 28, doc.internal.pageSize.height - 16);
        }
      });

      doc.save(`Yarn_Issue_Reconciliation_Audit_${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch (err) {
      console.error('PDF export failed:', err);
      alert('Failed to generate PDF: ' + err.message);
    }
  };

  // Export Filtered Transactions Ledger as Crisp Black & White PDF
  const handleExportTransactionsBwPdf = () => {
    try {
      if (!filteredIssues || filteredIssues.length === 0) {
        alert('No transactions found to export.');
        return;
      }

      const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(15);
      doc.setTextColor(0, 0, 0);
      doc.text('YARN ISSUE & RETURN VOUCHERS LEDGER (TRANSACTIONS)', 28, 34);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(9);
      doc.setTextColor(40, 40, 40);
      doc.text(`Generated: ${new Date().toLocaleString('en-IN')}  |  Showing: ${filteredIssues.length} of ${issues.length} records  |  Unit: CONE`, 28, 50);

      const totalIssued = Math.round(filteredIssues.reduce((sum, it) => sum + (parseFloat(it.issue_cone_pcs) || 0), 0) * 100) / 100;
      const totalReturned = Math.round(filteredIssues.reduce((sum, it) => sum + (parseFloat(it.already_returned_pcs) || 0), 0) * 100) / 100;
      const totalPending = Math.round(filteredIssues.reduce((sum, it) => sum + Math.max(0, parseFloat(it.remaining_returnable_pcs) || 0), 0) * 100) / 100;

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9.5);
      doc.setTextColor(0, 0, 0);
      doc.text(`Total Issued: ${totalIssued} CONE   |   Total Returned: ${totalReturned} CONE   |   Total Pending: ${totalPending} CONE`, 28, 66);

      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(1);
      doc.line(28, 74, pageWidth - 28, 74);

      const headers = [
        ['#', 'Issue Voucher', 'Date', 'Supervisor', 'Receiver', 'Dept', 'Item Code', 'Yarn Material', 'Colour / Shade', 'Issued', 'Meter', 'Returned', 'Pending', 'Status']
      ];

      const bodyData = filteredIssues.map((i, idx) => {
        const issued = parseFloat(i.issue_cone_pcs || 0);
        const returned = parseFloat(i.already_returned_pcs || 0);
        const pending = Math.max(0, parseFloat(i.remaining_returnable_pcs || 0));
        let status = 'Pending Return';
        if (pending === 0 && returned > 0) status = '100% Reconciled';
        else if (returned > 0 && pending > 0) status = 'Partially Returned';

        return [
          idx + 1,
          i.issue_no || '—',
          i.issue_date ? new Date(i.issue_date).toLocaleDateString('en-IN') : '—',
          i.supervisor_name || i.material_cone_detail || '—',
          i.receiver_name || '—',
          i.department_location || '—',
          i.cone_item_code || '—',
          cleanYarnTitle(i.cone_material_name || i.material_name),
          extractShade(i) || '—',
          `${issued}`,
          i.meter || '—',
          `${returned}`,
          `${pending}`,
          status
        ];
      });

      autoTable(doc, {
        head: headers,
        body: bodyData,
        foot: [['', 'TOTAL', '', '', '', '', '', `${filteredIssues.length} Vouchers`, '', `${totalIssued}`, '', `${totalReturned}`, `${totalPending}`, '']],
        startY: 82,
        margin: { left: 28, right: 28, bottom: 32 },
        theme: 'grid',
        showFoot: 'lastPage',
        styles: {
          fontSize: 8.5,
          cellPadding: 4.5,
          textColor: [0, 0, 0],
          fillColor: [255, 255, 255],
          font: 'helvetica',
          lineWidth: 0.5,
          lineColor: [60, 60, 60],
          overflow: 'linebreak'
        },
        headStyles: {
          fillColor: [0, 0, 0],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 8.5,
          lineWidth: 0.6,
          lineColor: [0, 0, 0]
        },
        footStyles: {
          fillColor: [230, 230, 230],
          textColor: [0, 0, 0],
          fontStyle: 'bold',
          fontSize: 8.5,
          lineWidth: 0.6,
          lineColor: [0, 0, 0]
        },
        alternateRowStyles: {
          fillColor: [244, 244, 244]
        },
        columnStyles: {
          0: { halign: 'center', cellWidth: 22 },
          1: { fontStyle: 'bold', cellWidth: 62 },
          2: { halign: 'center', cellWidth: 54 },
          3: { fontStyle: 'bold', cellWidth: 62 },
          4: { cellWidth: 58 },
          5: { cellWidth: 64 },
          6: { halign: 'center', cellWidth: 52 },
          7: { cellWidth: 88 },
          8: { halign: 'center', cellWidth: 58 },
          9: { halign: 'right', fontStyle: 'bold', cellWidth: 40 },
          10: { halign: 'center', cellWidth: 48 },
          11: { halign: 'right', fontStyle: 'bold', cellWidth: 44 },
          12: { halign: 'right', fontStyle: 'bold', cellWidth: 44 },
          13: { halign: 'center', fontStyle: 'bold', cellWidth: 68 }
        },
        didDrawPage: () => {
          const pageStr = `Page ${doc.internal.getNumberOfPages()}`;
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(50, 50, 50);
          doc.text(pageStr, doc.internal.pageSize.width - 60, doc.internal.pageSize.height - 16);
          doc.text('Yarn Issue & Return Vouchers Ledger (Black & White Print)', 28, doc.internal.pageSize.height - 16);
        }
      });

      doc.save(`Yarn_Issue_Transactions_${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch (err) {
      console.error('Transactions PDF export failed:', err);
      alert('Failed to generate PDF: ' + err.message);
    }
  };

  // Print Filtered Transactions Ledger in Crisp Black & White
  const handlePrintTransactionsBw = () => {
    if (!filteredIssues || filteredIssues.length === 0) {
      alert('No transactions found to print.');
      return;
    }

    const totalIssued = Math.round(filteredIssues.reduce((sum, it) => sum + (parseFloat(it.issue_cone_pcs) || 0), 0) * 100) / 100;
    const totalReturned = Math.round(filteredIssues.reduce((sum, it) => sum + (parseFloat(it.already_returned_pcs) || 0), 0) * 100) / 100;
    const totalPending = Math.round(filteredIssues.reduce((sum, it) => sum + Math.max(0, parseFloat(it.remaining_returnable_pcs) || 0), 0) * 100) / 100;

    const rowsHtml = filteredIssues.map((i, idx) => {
      const issued = parseFloat(i.issue_cone_pcs || 0);
      const returned = parseFloat(i.already_returned_pcs || 0);
      const pending = Math.max(0, parseFloat(i.remaining_returnable_pcs || 0));
      let status = 'Pending Return';
      if (pending === 0 && returned > 0) status = '100% Reconciled';
      else if (returned > 0 && pending > 0) status = 'Partially Returned';

      return `
        <tr>
          <td style="text-align:center;">${idx + 1}</td>
          <td style="font-weight:700;">${i.issue_no || '—'}</td>
          <td style="text-align:center;">${i.issue_date ? new Date(i.issue_date).toLocaleDateString('en-IN') : '—'}</td>
          <td style="font-weight:700;">${i.supervisor_name || i.material_cone_detail || '—'}</td>
          <td>${i.receiver_name || '—'}</td>
          <td>${i.department_location || '—'}</td>
          <td style="text-align:center;">${i.cone_item_code || '—'}</td>
          <td>${cleanYarnTitle(i.cone_material_name || i.material_name)}</td>
          <td style="text-align:center;">${extractShade(i) || '—'}</td>
          <td style="text-align:right;font-weight:700;">${issued}</td>
          <td style="text-align:center;">${i.meter || '—'}</td>
          <td style="text-align:right;font-weight:700;">${returned}</td>
          <td style="text-align:right;font-weight:700;">${pending}</td>
          <td style="text-align:center;font-weight:700;">${status}</td>
        </tr>
      `;
    }).join('');

    const win = window.open('', '_blank');
    if (!win) {
      alert('Please allow pop-ups to print.');
      return;
    }

    win.document.write(`
      <!doctype html>
      <html>
        <head>
          <title>Yarn Issue & Return Vouchers Ledger</title>
          <style>
            @page { size: A4 landscape; margin: 10mm; }
            body { font-family: Arial, Helvetica, sans-serif; color: #000; background: #fff; margin: 0; padding: 0; }
            .header { border-bottom: 2px solid #000; padding-bottom: 8px; margin-bottom: 10px; }
            .title { font-size: 16px; font-weight: 800; margin: 0 0 4px 0; text-transform: uppercase; }
            .meta { font-size: 11px; color: #222; margin: 0 0 4px 0; }
            .kpis { font-size: 11.5px; font-weight: 700; margin: 0; }
            table { width: 100%; border-collapse: collapse; font-size: 10.5px; }
            th, td { border: 1px solid #333; padding: 5px 6px; text-align: left; color: #000; }
            th { background: #000 !important; color: #fff !important; font-weight: 700; text-transform: uppercase; font-size: 9.5px; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            tbody tr:nth-child(even) { background: #f3f3f3 !important; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
            tfoot td { background: #e5e5e5 !important; font-weight: 800; border-top: 2px solid #000; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
          </style>
        </head>
        <body>
          <div class="header">
            <div class="title">Yarn Issue &amp; Return Vouchers Ledger</div>
            <div class="meta">Generated: ${new Date().toLocaleString('en-IN')} &nbsp;|&nbsp; Showing: ${filteredIssues.length} of ${issues.length} records &nbsp;|&nbsp; Unit: CONE</div>
            <div class="kpis">Total Issued: ${totalIssued} CONE &nbsp;|&nbsp; Total Returned: ${totalReturned} CONE &nbsp;|&nbsp; Total Pending: ${totalPending} CONE</div>
          </div>
          <table>
            <thead>
              <tr>
                <th style="text-align:center;">#</th>
                <th>Issue Voucher</th>
                <th style="text-align:center;">Date</th>
                <th>Supervisor</th>
                <th>Receiver</th>
                <th>Dept</th>
                <th style="text-align:center;">Code</th>
                <th>Yarn Material</th>
                <th style="text-align:center;">Shade</th>
                <th style="text-align:right;">Issued</th>
                <th style="text-align:center;">Meter</th>
                <th style="text-align:right;">Returned</th>
                <th style="text-align:right;">Pending</th>
                <th style="text-align:center;">Status</th>
              </tr>
            </thead>
            <tbody>${rowsHtml}</tbody>
            <tfoot>
              <tr>
                <td colspan="9" style="text-align:right;">TOTAL (${filteredIssues.length} Vouchers)</td>
                <td style="text-align:right;">${totalIssued}</td>
                <td></td>
                <td style="text-align:right;">${totalReturned}</td>
                <td style="text-align:right;">${totalPending}</td>
                <td></td>
              </tr>
            </tfoot>
          </table>
          <script>window.onload = function() { window.print(); };</script>
        </body>
      </html>
    `);
    win.document.close();
  };

  // Export to Styled Excel with #FFEEB3 & White Alternate Row Color Scheme
  const handleExportStyledAuditExcel = () => {
    try {
      const rowsHtml = filteredIssues.map((i, index) => {
        const issued = parseFloat(i.issue_cone_pcs || 0);
        const returned = parseFloat(i.already_returned_pcs || 0);
        const pending = Math.max(0, parseFloat(i.remaining_returnable_pcs || 0));
        let status = 'Pending Return';
        if (pending === 0 && returned > 0) status = '100% Reconciled';
        else if (returned > 0 && pending > 0) status = 'Partially Returned';

        return `
          <tr style="background-color: ${index % 2 === 0 ? '#ffffff' : '#FFEEB3'};">
            <td style="text-align: center; border: 1px solid #d1d5db; padding: 6px;">${index + 1}</td>
            <td style="border: 1px solid #d1d5db; padding: 6px; font-weight: bold; color: #0284c7;">${i.issue_no || ''}</td>
            <td style="border: 1px solid #d1d5db; padding: 6px; text-align: center;">${i.issue_date ? new Date(i.issue_date).toLocaleDateString('en-IN') : ''}</td>
            <td style="border: 1px solid #d1d5db; padding: 6px; font-weight: bold;">${i.supervisor_name || i.material_cone_detail || '—'}</td>
            <td style="border: 1px solid #d1d5db; padding: 6px;">${i.receiver_name || ''}</td>
            <td style="border: 1px solid #d1d5db; padding: 6px;">${i.department_location || '—'}</td>
            <td style="border: 1px solid #d1d5db; padding: 6px; font-family: monospace;">${i.cone_item_code || ''}</td>
            <td style="border: 1px solid #d1d5db; padding: 6px; font-weight: bold;">${i.cone_material_name || ''}</td>
            <td style="border: 1px solid #d1d5db; padding: 6px; text-align: right; font-weight: bold;">${issued}</td>
            <td style="border: 1px solid #d1d5db; padding: 6px; text-align: right; font-weight: bold; color: #16a34a;">${returned}</td>
            <td style="border: 1px solid #d1d5db; padding: 6px; text-align: right; font-weight: bold; color: ${pending > 0 ? '#dc2626' : '#16a34a'};">${pending}</td>
            <td style="border: 1px solid #d1d5db; padding: 6px; text-align: center; font-weight: bold;">${issued > 0 ? ((returned / issued) * 100).toFixed(1) + '%' : '0%'}</td>
            <td style="border: 1px solid #d1d5db; padding: 6px; text-align: center; font-weight: bold;">${status}</td>
            <td style="border: 1px solid #d1d5db; padding: 6px;">${i.issue_name || ''}</td>
            <td style="border: 1px solid #d1d5db; padding: 6px;">${i.remarks || ''}</td>
          </tr>
        `;
      }).join('');

      const excelHtml = `
        <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
        <head>
          <meta charset="utf-8">
          <!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>Cone Audit</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
        </head>
        <body style="font-family: Arial, sans-serif;">
          <table style="border-collapse: collapse; width: 100%;">
            <tr>
              <th colspan="15" style="background-color: #ea580c; color: #ffffff; font-size: 16px; font-weight: bold; text-align: center; padding: 14px; border: 1px solid #c2410c;">
                YARN ISSUE & CONE RECONCILIATION AUDIT REPORT
              </th>
            </tr>
            <tr style="background-color: #f59e0b; color: #ffffff; font-size: 11px; font-weight: bold; text-align: left;">
              <th style="padding: 10px; border: 1px solid #d97706; text-align: center;">#</th>
              <th style="padding: 10px; border: 1px solid #d97706;">ISSUE VOUCHER</th>
              <th style="padding: 10px; border: 1px solid #d97706; text-align: center;">ISSUE DATE</th>
              <th style="padding: 10px; border: 1px solid #d97706;">SUPERVISOR NAME</th>
              <th style="padding: 10px; border: 1px solid #d97706;">RECEIVER (STAFF)</th>
              <th style="padding: 10px; border: 1px solid #d97706;">DEPARTMENT</th>
              <th style="padding: 10px; border: 1px solid #d97706;">YARN ITEM CODE</th>
              <th style="padding: 10px; border: 1px solid #d97706;">YARN MATERIAL NAME</th>
              <th style="padding: 10px; border: 1px solid #d97706; text-align: right;">ISSUED (PCS)</th>
              <th style="padding: 10px; border: 1px solid #d97706; text-align: right;">RETURNED (PCS)</th>
              <th style="padding: 10px; border: 1px solid #d97706; text-align: right;">PENDING (PCS)</th>
              <th style="padding: 10px; border: 1px solid #d97706; text-align: center;">RECOVERY %</th>
              <th style="padding: 10px; border: 1px solid #d97706; text-align: center;">RECONCILIATION</th>
              <th style="padding: 10px; border: 1px solid #d97706;">ISSUED BY</th>
              <th style="padding: 10px; border: 1px solid #d97706;">REMARKS</th>
            </tr>
            ${rowsHtml}
          </table>
        </body>
        </html>
      `;

      const blob = new Blob([excelHtml], { type: 'application/vnd.ms-excel;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `Yarn_Cone_Audit_Report_${new Date().toISOString().slice(0, 10)}.xls`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      alert('Error exporting audit report: ' + err.message);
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
        padding: '16px 20px',
        borderRadius: '16px',
        border: '1px solid rgba(14, 165, 233, 0.25)',
        boxShadow: '0 4px 14px rgba(14, 165, 233, 0.06)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div className="yarn-header-icon-box" style={{
            background: 'linear-gradient(135deg, #0284c7 0%, #4f46e5 100%)',
            color: '#fff',
            boxShadow: '0 6px 14px rgba(2, 132, 199, 0.28)'
          }}>
            <Scale size={24} />
          </div>
          <div>
            <h1 className="yarn-header-title">
              Yarn Issue Details & Cone Reconciliation
            </h1>
          </div>
        </div>

        <div className="yarn-tablet-header-actions">
          <button
            onClick={handleDownloadPDFAudit}
            className="yarn-touch-btn"
            style={{
              border: '1.5px solid #dc2626',
              background: '#fef2f2',
              color: '#b91c1c',
              boxShadow: '0 1px 3px rgba(220, 38, 38, 0.1)'
            }}
            title="Download PDF Audit Report"
          >
            <FileText size={14} />
            <span>PDF Download</span>
          </button>

          <button
            onClick={handleExportExcel}
            className="yarn-touch-btn"
            style={{
              border: '1px solid #059669',
              background: '#ecfdf5',
              color: '#047857'
            }}
          >
            <Download size={14} />
            <span>Export Excel</span>
          </button>

          <button
            onClick={fetchData}
            disabled={loading}
            className="yarn-touch-btn"
            style={{
              border: '1px solid var(--border-color, #cbd5e1)',
              background: 'var(--card-bg, #fff)'
            }}
          >
            <RefreshCw size={14} className={loading ? 'spin-animation' : ''} />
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
        {/* Top bar: Quick Status Filter Tabs */}
        <div style={{
          display: 'flex',
          justifyContent: 'flex-start',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          borderBottom: '1px solid var(--border-color, #f1f5f9)',
          paddingBottom: '14px',
          marginBottom: '14px'
        }}>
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

        {/* Search & Multi-Select Dropdown Filters Row */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '12px',
          alignItems: 'center'
        }}>
          {/* Search Input */}
          <div style={{ position: 'relative' }}>
            <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Search voucher, receiver, remarks..."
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

          {/* Supervisor Multi-Select Filter */}
          <FilterMultiSelectDropdown
            title="Supervisors"
            icon={User}
            options={supervisorOptions}
            selectedValues={selectedSupervisors}
            onChange={setSelectedSupervisors}
            placeholder="Search supervisors..."
            totalRecordCount={issues.length}
          />

          {/* Department Multi-Select Filter */}
          <FilterMultiSelectDropdown
            title="Departments"
            icon={Building}
            options={departmentOptions}
            selectedValues={selectedDepartments}
            onChange={setSelectedDepartments}
            placeholder="Search departments..."
            totalRecordCount={issues.length}
          />

          {/* Yarn Material Multi-Select Filter */}
          <FilterMultiSelectDropdown
            title="Yarn Materials"
            icon={Disc}
            options={yarnCodeOptions}
            selectedValues={selectedYarnCodes}
            onChange={setSelectedYarnCodes}
            placeholder="Search code or yarn..."
            totalRecordCount={issues.length}
          />

          {/* Reset Filters Button */}
          {isFilterActive && (
            <div>
              <button
                onClick={() => {
                  setSearchTerm('');
                  setSelectedSupervisors([]);
                  setSelectedDepartments([]);
                  setSelectedYarnCodes([]);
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

          {selectedSupervisors.map(sup => (
            <span key={sup} style={{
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
              Supervisor: {sup}
              <X size={12} style={{ cursor: 'pointer', color: '#ef4444' }} onClick={() => setSelectedSupervisors(prev => prev.filter(x => x !== sup))} />
            </span>
          ))}

          {selectedDepartments.map(dept => (
            <span key={dept} style={{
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
              Dept: {dept}
              <X size={12} style={{ cursor: 'pointer', color: '#ef4444' }} onClick={() => setSelectedDepartments(prev => prev.filter(x => x !== dept))} />
            </span>
          ))}

          {selectedYarnCodes.map(code => (
            <span key={code} style={{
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
              Yarn: {code}
              <X size={12} style={{ cursor: 'pointer', color: '#ef4444' }} onClick={() => setSelectedYarnCodes(prev => prev.filter(x => x !== code))} />
            </span>
          ))}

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
              setSelectedSupervisors([]);
              setSelectedDepartments([]);
              setSelectedYarnCodes([]);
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



      {/* ── KPI METRICS CARDS ───────────────────────────────────────────── */}
      <div className="yarn-tablet-kpis" style={{ marginBottom: '20px' }}>
        {/* Total Issued */}
        <div style={{
          background: 'var(--card-bg, #fff)',
          padding: '14px 18px',
          borderRadius: '12px',
          border: '1px solid var(--border-color, #e2e8f0)',
          boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
          position: 'relative',
          overflow: 'hidden'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Total Cones Issued
              </div>
              <div style={{ fontSize: '22px', fontWeight: '700', color: '#0284c7', marginTop: '4px', lineHeight: '1.2' }}>
                {metrics.totalIssued} <span style={{ fontSize: '12px', fontWeight: '600', color: '#64748b' }}>CONE</span>
              </div>
            </div>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: '9px',
              background: '#eff6ff',
              color: '#0284c7',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Send size={18} />
            </div>
          </div>
          <div style={{ height: '2.5px', background: '#0284c7', position: 'absolute', bottom: 0, left: 0, right: 0 }} />
        </div>

        {/* Total Returned */}
        <div style={{
          background: 'var(--card-bg, #fff)',
          padding: '14px 18px',
          borderRadius: '12px',
          border: '1px solid var(--border-color, #e2e8f0)',
          boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
          position: 'relative',
          overflow: 'hidden'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Cones Returned (Store)
              </div>
              <div style={{ fontSize: '22px', fontWeight: '700', color: '#16a34a', marginTop: '4px', lineHeight: '1.2' }}>
                {metrics.totalReturned} <span style={{ fontSize: '12px', fontWeight: '600', color: '#64748b' }}>CONE</span>
              </div>
            </div>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: '9px',
              background: '#f0fdf4',
              color: '#16a34a',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <RotateCcw size={18} />
            </div>
          </div>
          <div style={{ height: '2.5px', background: '#16a34a', position: 'absolute', bottom: 0, left: 0, right: 0 }} />
        </div>

        {/* Outstanding Pending on Floor */}
        <div style={{
          background: 'var(--card-bg, #fff)',
          padding: '14px 18px',
          borderRadius: '12px',
          border: '1px solid var(--border-color, #e2e8f0)',
          boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
          position: 'relative',
          overflow: 'hidden'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Cones Pending on Floor
              </div>
              <div style={{ fontSize: '22px', fontWeight: '700', color: metrics.totalPending > 0 ? '#ea580c' : '#16a34a', marginTop: '4px', lineHeight: '1.2' }}>
                {metrics.totalPending} <span style={{ fontSize: '12px', fontWeight: '600', color: '#64748b' }}>CONE</span>
              </div>
            </div>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: '9px',
              background: metrics.totalPending > 0 ? '#fff7ed' : '#f0fdf4',
              color: metrics.totalPending > 0 ? '#ea580c' : '#16a34a',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <AlertTriangle size={18} />
            </div>
          </div>
          <div style={{ height: '2.5px', background: metrics.totalPending > 0 ? '#ea580c' : '#16a34a', position: 'absolute', bottom: 0, left: 0, right: 0 }} />
        </div>

        {/* Recovery Rate */}
        <div style={{
          background: 'var(--card-bg, #fff)',
          padding: '14px 18px',
          borderRadius: '12px',
          border: '1px solid var(--border-color, #e2e8f0)',
          boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
          position: 'relative',
          overflow: 'hidden'
        }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <div>
              <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                Cone Recovery Rate
              </div>
              <div style={{ fontSize: '22px', fontWeight: '700', color: '#4f46e5', marginTop: '4px', lineHeight: '1.2' }}>
                {metrics.recoveryRate}%
              </div>
              <div style={{
                marginTop: '6px',
                height: '4px',
                width: '100px',
                borderRadius: '2px',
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
              width: '38px',
              height: '38px',
              borderRadius: '9px',
              background: '#f5f3ff',
              color: '#4f46e5',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <TrendingUp size={18} />
            </div>
          </div>
          <div style={{ height: '2.5px', background: '#4f46e5', position: 'absolute', bottom: 0, left: 0, right: 0 }} />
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
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <User size={18} color="#0284c7" />
            <h2 style={{ fontSize: '15px', fontWeight: '800', margin: 0 }}>
              Supervisor Floor Accountability (Floor Cones Holding)
            </h2>
            {selectedSupervisors.length > 0 && (
              <span style={{
                fontSize: '11px',
                fontWeight: '800',
                padding: '2px 8px',
                borderRadius: '9999px',
                background: '#e0f2fe',
                color: '#0369a1',
                border: '1px solid #bae6fd'
              }}>
                Filtered: {supervisorSnapshotList.length} Selected
              </span>
            )}
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)' }}>
            {selectedSupervisors.length > 0 ? 'Showing cards for selected supervisors' : 'Click any supervisor to filter the ledger below'}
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
              const isSelected = selectedSupervisors.includes(sg.supervisor);
              const isFullyReconciled = sg.totalPending === 0;

              return (
                <div
                  key={sg.supervisor}
                  className="yarn-sup-card"
                  data-selected={isSelected ? 'true' : 'false'}
                  data-reconciled={isFullyReconciled ? 'true' : 'false'}
                  onClick={() => {
                    setSelectedSupervisors(prev =>
                      prev.includes(sg.supervisor)
                        ? prev.filter(x => x !== sg.supervisor)
                        : [...prev, sg.supervisor]
                    );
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
                      <span className="yarn-sup-name" style={{ fontWeight: '800', fontSize: '14px', color: '#0f172a' }}>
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

                  <div className="yarn-sup-stats" style={{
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
                    <div className="yarn-sup-progress-track" style={{ flex: 1, height: '4px', backgroundColor: '#e2e8f0', borderRadius: '2px', overflow: 'hidden' }}>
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
          <div className="yarn-ledger-header" style={{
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
              <span className="yarn-ledger-count-pill" style={{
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

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <div style={{ fontSize: '12px', color: '#64748b' }}>
                Unit: <strong>CONE</strong>
              </div>
              <button
                type="button"
                className="yarn-bw-btn"
                onClick={handleExportTransactionsBwPdf}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '6px 12px',
                  borderRadius: '8px',
                  border: '1px solid #0f172a',
                  background: '#ffffff',
                  color: '#0f172a',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: 'pointer'
                }}
                title="Download filtered transactions in Black & White PDF"
              >
                <Download size={13} />
                <span>Download PDF (B&amp;W)</span>
              </button>
              <button
                type="button"
                className="yarn-bw-btn-solid"
                onClick={handlePrintTransactionsBw}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  padding: '6px 12px',
                  borderRadius: '8px',
                  border: '1px solid #0f172a',
                  background: '#0f172a',
                  color: '#ffffff',
                  fontSize: '12px',
                  fontWeight: '700',
                  cursor: 'pointer'
                }}
                title="Print filtered transactions in Black & White"
              >
                <Printer size={13} />
                <span>Print (B&amp;W)</span>
              </button>
            </div>
          </div>

          <div className="yarn-tablet-table-wrapper" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%', border: '1.5px solid #f59e0b', borderRadius: '10px' }}>
            <table className="yarn-staged-table" style={{ width: '100%', minWidth: '1320px', borderCollapse: 'collapse', textAlign: 'left', fontSize: '12px' }}>
              <thead>
                <tr style={{ background: 'linear-gradient(180deg, #fef3c7 0%, #fde68a 100%)', borderBottom: '2px solid #f59e0b', color: '#78350f', fontSize: '11.5px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  <th style={{ padding: '8px 10px', fontWeight: '800', borderRight: '1px solid #fde68a', whiteSpace: 'nowrap', fontSize: '11px' }}>Issue Voucher</th>
                  <th style={{ padding: '8px 10px', fontWeight: '800', borderRight: '1px solid #fde68a', whiteSpace: 'nowrap', fontSize: '11px' }}>Supervisor Name</th>
                  <th style={{ padding: '8px 10px', fontWeight: '800', borderRight: '1px solid #fde68a', whiteSpace: 'nowrap', fontSize: '11px' }}>Receiver & Dept</th>
                  <th style={{ padding: '8px 10px', fontWeight: '800', borderRight: '1px solid #fde68a', whiteSpace: 'nowrap', fontSize: '11px' }}>Yarn Material</th>
                  <th style={{ padding: '8px 10px', fontWeight: '800', borderRight: '1px solid #fde68a', width: '120px', whiteSpace: 'nowrap', fontSize: '11px' }}>Colour / Shade</th>
                  <th style={{ padding: '8px 10px', fontWeight: '800', textAlign: 'right', borderRight: '1px solid #fde68a', whiteSpace: 'nowrap', fontSize: '11px' }}>Issued (PCS)</th>
                  <th style={{ padding: '8px 10px', fontWeight: '800', textAlign: 'right', borderRight: '1px solid #fde68a', whiteSpace: 'nowrap', fontSize: '11px' }}>Returned (PCS)</th>
                  <th style={{ padding: '8px 10px', fontWeight: '800', textAlign: 'right', borderRight: '1px solid #fde68a', whiteSpace: 'nowrap', fontSize: '11px' }}>Pending (PCS)</th>
                  <th style={{ padding: '8px 10px', fontWeight: '800', textAlign: 'center', borderRight: '1px solid #fde68a', whiteSpace: 'nowrap', fontSize: '11px' }}>Reconciliation</th>
                  <th style={{ padding: '8px 10px', fontWeight: '800', textAlign: 'center', whiteSpace: 'nowrap', fontSize: '11px' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredIssues.length === 0 ? (
                  <tr>
                    <td colSpan={10} style={{ textAlign: 'center', padding: '40px 16px', color: '#94a3b8' }}>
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
                          borderBottom: '1px solid #fed7aa',
                          background: idx % 2 === 0 ? '#ffffff' : '#FFEEB3',
                          transition: 'background-color 0.15s ease'
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#fef08a'}
                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = idx % 2 === 0 ? '#ffffff' : '#FFEEB3'}
                      >
                        {/* Issue Voucher & Date */}
                        <td style={{ padding: '8px 12px', borderRight: '1px solid #fed7aa', whiteSpace: 'nowrap' }}>
                          <div style={{ fontWeight: '600', color: '#1e293b', fontSize: '12px' }}>
                            {i.issue_no}
                          </div>
                          <div style={{ fontSize: '11px', color: '#64748b', display: 'flex', alignItems: 'center', gap: '4px', marginTop: '1px' }}>
                            <Clock size={11} />
                            {i.issue_date ? new Date(i.issue_date).toLocaleDateString('en-IN') : '—'}
                          </div>
                        </td>

                        {/* Supervisor Name */}
                        <td style={{ padding: '8px 12px', borderRight: '1px solid #fed7aa', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <div style={{
                              width: '24px',
                              height: '24px',
                              borderRadius: '50%',
                              background: '#f1f5f9',
                              color: '#475569',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              fontSize: '11px',
                              fontWeight: '600',
                              flexShrink: 0
                            }}>
                              {supName.charAt(0).toUpperCase()}
                            </div>
                            <div>
                              <div style={{ fontWeight: '600', color: '#1e293b', fontSize: '12px' }}>{supName}</div>
                              <div style={{ fontSize: '10.5px', color: '#64748b' }}>Floor Incharge</div>
                            </div>
                          </div>
                        </td>

                        {/* Receiver & Dept */}
                        <td style={{ padding: '8px 12px', borderRight: '1px solid #fed7aa', whiteSpace: 'nowrap' }}>
                          <div style={{ fontWeight: '600', color: '#1e293b', fontSize: '12px' }}>
                            {i.receiver_name}
                          </div>
                          <div style={{ fontSize: '10.5px', color: '#64748b', display: 'inline-flex', alignItems: 'center', gap: '4px', marginTop: '1px' }}>
                            <Building size={11} />
                            {i.department_location || 'Production'}
                          </div>
                        </td>

                        {/* Yarn Material */}
                        <td style={{ padding: '8px 12px', borderRight: '1px solid #fed7aa', whiteSpace: 'nowrap' }}>
                          <div style={{ fontWeight: '600', color: '#1e293b', fontSize: '12px' }}>
                            {cleanYarnTitle(i.cone_material_name || i.material_name)}
                          </div>
                          <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '500', marginTop: '1px' }}>
                            {i.cone_item_code}
                          </div>
                        </td>

                        {/* Colour / Shade */}
                        <td style={{ padding: '8px 12px', borderRight: '1px solid #fed7aa', whiteSpace: 'nowrap' }}>
                          {(() => {
                            const sh = extractShade(i);
                            if (!sh) return <span style={{ color: '#94a3b8', fontSize: '11.5px' }}>—</span>;
                            const s = sh.toLowerCase();
                            const dotColor = (s === 'white' || s === 'rfd' || s === 'off white')
                              ? '#94a3b8'
                              : (s === 'black' ? '#0f172a' : (s.includes('blue') ? '#2563eb' : (s.includes('grey') || s.includes('gray') ? '#64748b' : (s.includes('red') ? '#dc2626' : (s.includes('green') ? '#16a34a' : '#475569')))));
                            return (
                              <div style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '6px',
                                fontSize: '12px',
                                fontWeight: '600',
                                color: '#1e293b'
                              }}>
                                <span style={{
                                  width: '8px',
                                  height: '8px',
                                  borderRadius: '50%',
                                  backgroundColor: dotColor,
                                  border: (s === 'white' || s === 'rfd' || s === 'off white') ? '1px solid #cbd5e1' : '1px solid rgba(0,0,0,0.15)',
                                  flexShrink: 0
                                }} />
                                <span>{sh}</span>
                              </div>
                            );
                          })()}
                        </td>

                        {/* Issued PCS */}
                        <td style={{ padding: '8px 12px', textAlign: 'right', borderRight: '1px solid #fed7aa', whiteSpace: 'nowrap' }}>
                          <div style={{ fontWeight: '600', color: '#1e293b', fontSize: '12px' }}>
                            {issued}
                          </div>
                          <div style={{ fontSize: '10.5px', color: '#64748b' }}>
                            CONE {i.meter ? `• ${i.meter}` : ''}
                          </div>
                        </td>

                        {/* Returned PCS */}
                        <td style={{ padding: '8px 12px', textAlign: 'right', borderRight: '1px solid #fed7aa', whiteSpace: 'nowrap' }}>
                          <div style={{ fontWeight: '600', color: '#1e293b', fontSize: '12px' }}>
                            {returned}
                          </div>
                          <div style={{ fontSize: '10.5px', color: '#64748b' }}>CONE</div>
                        </td>

                        {/* Pending PCS */}
                        <td style={{ padding: '8px 12px', textAlign: 'right', borderRight: '1px solid #fed7aa', whiteSpace: 'nowrap' }}>
                          <div style={{
                            fontWeight: '600',
                            color: pending > 0 ? '#b45309' : '#15803d',
                            fontSize: '12px'
                          }}>
                            {pending}
                          </div>
                          <div style={{ fontSize: '10.5px', color: '#64748b', fontWeight: '500' }}>
                            {pending > 0 ? 'ON FLOOR' : 'RECOVERED'}
                          </div>
                        </td>

                        {/* Reconciliation Status Badge & Progress */}
                        <td style={{ padding: '8px 12px', textAlign: 'center', borderRight: '1px solid #fed7aa', whiteSpace: 'nowrap' }}>
                          {isFullyReconciled ? (
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '2px 8px',
                              borderRadius: '4px',
                              background: '#dcfce7',
                              color: '#15803d',
                              fontSize: '11px',
                              fontWeight: '600'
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
                                padding: '2px 8px',
                                borderRadius: '4px',
                                background: '#fef3c7',
                                color: '#b45309',
                                fontSize: '11px',
                                fontWeight: '600'
                              }}>
                                <Clock size={12} />
                                {recoveryPct}% Returned
                              </span>
                              <div style={{ width: '70px', height: '3px', backgroundColor: '#e2e8f0', borderRadius: '2px', margin: '3px auto 0', overflow: 'hidden' }}>
                                <div style={{ width: `${recoveryPct}%`, height: '100%', backgroundColor: '#f59e0b' }} />
                              </div>
                            </div>
                          ) : (
                            <span style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              padding: '2px 8px',
                              borderRadius: '4px',
                              background: '#fee2e2',
                              color: '#b91c1c',
                              fontSize: '11px',
                              fontWeight: '600'
                            }}>
                              <AlertTriangle size={12} />
                              Pending Return
                            </span>
                          )}
                        </td>

                        {/* Actions */}
                        <td style={{ padding: '8px 12px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            {pending > 0 ? (
                              <button
                                onClick={() => {
                                  if (onNavigateToReturn) {
                                    onNavigateToReturn(i);
                                  } else {
                                    setReturnModalIssue(i);
                                    setReturnedByName(i.receiver_name || '');
                                    setReturnQty(String(pending));
                                    setEmptyReturnQty('');
                                    setPartialReturnQty('');
                                    setReturnError('');
                                    setReturnSuccess('');
                                  }
                                }}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '4px 9px',
                                  borderRadius: '6px',
                                  border: '1px solid #16a34a',
                                  background: '#16a34a',
                                  color: '#fff',
                                  fontSize: '11px',
                                  fontWeight: '600',
                                  cursor: 'pointer'
                                }}
                                title="Record empty cone return from floor"
                              >
                                <RotateCcw size={11} />
                                <span>Return Cones</span>
                              </button>
                            ) : (
                              <span style={{
                                fontSize: '11px',
                                color: '#16a34a',
                                fontWeight: '600',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px'
                              }}>
                                <Check size={12} /> Complete
                              </span>
                            )}

                            {returned > 0 && (
                              <button
                                onClick={() => setHistoryModalIssue(i)}
                                style={{
                                  padding: '4px 8px',
                                  borderRadius: '6px',
                                  border: '1px solid #cbd5e1',
                                  background: '#fff',
                                  color: '#475569',
                                  fontSize: '11px',
                                  fontWeight: '600',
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
                <tr style={{ background: 'linear-gradient(180deg, #fef3c7 0%, #fde68a 100%)', borderBottom: '2px solid #f59e0b', color: '#78350f', fontSize: '11.5px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  <th style={{ padding: '12px 14px', fontWeight: '800', borderRight: '1px solid #fde68a' }}>Supervisor</th>
                  <th style={{ padding: '12px 14px', fontWeight: '800', borderRight: '1px solid #fde68a' }}>Vouchers</th>
                  <th style={{ padding: '12px 14px', fontWeight: '800', borderRight: '1px solid #fde68a' }}>Departments Served</th>
                  <th style={{ padding: '12px 14px', fontWeight: '800', textAlign: 'right', borderRight: '1px solid #fde68a' }}>Total Issued</th>
                  <th style={{ padding: '12px 14px', fontWeight: '800', textAlign: 'right', borderRight: '1px solid #fde68a' }}>Total Returned</th>
                  <th style={{ padding: '12px 14px', fontWeight: '800', textAlign: 'right', borderRight: '1px solid #fde68a' }}>Outstanding Pending</th>
                  <th style={{ padding: '12px 14px', fontWeight: '800', textAlign: 'center', borderRight: '1px solid #fde68a' }}>Recovery %</th>
                  <th style={{ padding: '12px 14px', fontWeight: '800', textAlign: 'center', borderRight: '1px solid #fde68a' }}>Floor Status</th>
                  <th style={{ padding: '12px 14px', fontWeight: '800', textAlign: 'center' }}>Filter</th>
                </tr>
              </thead>
              <tbody>
                {supervisorGroups.length === 0 ? (
                  <tr>
                    <td colSpan={10} style={{ textAlign: 'center', padding: '40px 16px', color: '#94a3b8' }}>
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
                          borderBottom: '1px solid #fed7aa',
                          background: idx % 2 === 0 ? '#ffffff' : '#FFEEB3',
                          transition: 'background-color 0.15s ease'
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#fef08a'}
                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = idx % 2 === 0 ? '#ffffff' : '#FFEEB3'}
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
                              setSelectedSupervisors([sg.supervisor]);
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
                <tr style={{ background: 'linear-gradient(180deg, #fef3c7 0%, #fde68a 100%)', borderBottom: '2px solid #f59e0b', color: '#78350f', fontSize: '11.5px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  <th style={{ padding: '12px 14px', fontWeight: '800', borderRight: '1px solid #fde68a' }}>Department</th>
                  <th style={{ padding: '12px 14px', fontWeight: '800', borderRight: '1px solid #fde68a' }}>Vouchers</th>
                  <th style={{ padding: '12px 14px', fontWeight: '800', borderRight: '1px solid #fde68a' }}>Supervisors Operating</th>
                  <th style={{ padding: '12px 14px', fontWeight: '800', textAlign: 'right', borderRight: '1px solid #fde68a' }}>Total Issued</th>
                  <th style={{ padding: '12px 14px', fontWeight: '800', textAlign: 'right', borderRight: '1px solid #fde68a' }}>Total Returned</th>
                  <th style={{ padding: '12px 14px', fontWeight: '800', textAlign: 'right', borderRight: '1px solid #fde68a' }}>Outstanding Pending</th>
                  <th style={{ padding: '12px 14px', fontWeight: '800', textAlign: 'center', borderRight: '1px solid #fde68a' }}>Recovery %</th>
                  <th style={{ padding: '12px 14px', fontWeight: '800', textAlign: 'center' }}>Filter</th>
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
                          borderBottom: '1px solid #fed7aa',
                          background: idx % 2 === 0 ? '#ffffff' : '#FFEEB3',
                          transition: 'background-color 0.15s ease'
                        }}
                        onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#fef08a'}
                        onMouseLeave={(e) => e.currentTarget.style.backgroundColor = idx % 2 === 0 ? '#ffffff' : '#FFEEB3'}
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
                              setSelectedDepartments([dg.department]);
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
