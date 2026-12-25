import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  RotateCcw, Search, RefreshCw, CheckCircle2, AlertCircle, ChevronDown,
  Clock, User, Building, FileText, Printer, X, Disc, ArrowDownLeft, Layers, Tag, MapPin, Check, Sparkles, Download,
  Plus, Trash2, ShoppingBag, Package, ListPlus, ArrowRight
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import SearchableLocationSelect from '../SearchableLocationSelect';
import StaffAutoSuggestInput from './StaffAutoSuggestInput';
import { getBackendUrl } from '../../utils/api';

export default function ConeMaterialReturnView({ currentUser, preselectedIssue, onClearPreselectedIssue }) {
  // Return Mode: 'item_code' (Item Code Wise - Default) vs 'issue_voucher' (Issue Voucher Wise) vs 'person_wise' (Employee/Person Wise)
  const [returnMode, setReturnMode] = useState('item_code');
  const [personSearchScope, setPersonSearchScope] = useState('receiver'); // 'receiver' | 'supervisor'
  const [selectedPersonKey, setSelectedPersonKey] = useState('');
  const [searchPersonQuery, setSearchPersonQuery] = useState('');
  const [isPersonDropdownOpen, setIsPersonDropdownOpen] = useState(false);
  const [personRowInputs, setPersonRowInputs] = useState({});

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
  const [showEmptyCone, setShowEmptyCone] = useState(true); // By default Empty Cone is shown
  const [showPartialCone, setShowPartialCone] = useState(false); // After click, Partial Cone is shown
  const [emptyConePcs, setEmptyConePcs] = useState('');
  const [partialConePcs, setPartialConePcs] = useState('');
  const [receivedBy, setReceivedBy] = useState(() => currentUser?.name || 'Store Person');
  const [returnDate, setReturnDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [returnLocation, setReturnLocation] = useState('');
  const [materialCondition, setMaterialCondition] = useState('Good (Full / Unopened)');
  const [remarks, setRemarks] = useState('');

  // Multi-Item Staging List (Mirrors IssueConeView workflow)
  const [stagedItems, setStagedItems] = useState([]);

  // Meter / Length options: '10000mtr', '2000mtr', '900mtr', 'manual'
  const [meterOption, setMeterOption] = useState('10000mtr');
  const [customMeter, setCustomMeter] = useState('');

  const selectedMeter = useMemo(() => {
    if (meterOption === 'manual') {
      const val = customMeter.trim();
      if (!val) return '';
      return val.toLowerCase().endsWith('mtr') ? val : `${val}mtr`;
    }
    return meterOption;
  }, [meterOption, customMeter]);

  // Dropdown search states & Ref for outside click
  const [searchItemCodeQuery, setSearchItemCodeQuery] = useState('');
  const [isItemCodeDropdownOpen, setIsItemCodeDropdownOpen] = useState(false);
  const [searchIssueQuery, setSearchIssueQuery] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const matDropdownRef = useRef(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (matDropdownRef.current && !matDropdownRef.current.contains(e.target)) {
        setIsItemCodeDropdownOpen(false);
        setIsDropdownOpen(false);
        setIsPersonDropdownOpen(false);
      }
    };
    if (isItemCodeDropdownOpen || isDropdownOpen || isPersonDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isItemCodeDropdownOpen, isDropdownOpen, isPersonDropdownOpen]);

  // Clean deduplicated yarn material title
  const cleanYarnTitle = (rawName) => {
    if (!rawName) return '';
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
    return str.replace(/\s+/g, ' ').trim();
  };

  // Standardized UI Dimensions and Typography across form (42px height)
  const standardLabelStyle = {
    display: 'flex',
    alignItems: 'center',
    height: '20px',
    fontSize: '12px',
    fontWeight: '700',
    marginBottom: '6px',
    color: '#475569',
    whiteSpace: 'nowrap',
    overflow: 'hidden',
    textOverflow: 'ellipsis'
  };

  const standardControlStyle = {
    width: '100%',
    height: 'var(--yarn-control-height, 38px)',
    minHeight: 'var(--yarn-control-height, 38px)',
    maxHeight: 'var(--yarn-control-height, 38px)',
    padding: '0 10px',
    borderRadius: '8px',
    border: '1.5px solid #cbd5e1',
    fontSize: 'var(--yarn-control-font-size, 12.5px)',
    fontWeight: '600',
    color: '#0f172a',
    background: '#ffffff',
    boxSizing: 'border-box',
    outline: 'none',
    display: 'flex',
    alignItems: 'center'
  };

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

  // Combined location options: ONLY include Yarn Store locations (do NOT mix Main Store into Yarn!)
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

    (materials || []).forEach(m => {
      let locStr = (m.location || '').trim();
      if (!locStr) return;
      let cleanLoc = locStr.replace(/^(?:main\s*store|yarn)\s*[-–]\s*/i, 'Yarn Store - ');
      if (!cleanLoc.toLowerCase().startsWith('yarn store - ')) cleanLoc = `Yarn Store - ${cleanLoc}`;
      if (!seen.has(cleanLoc.toLowerCase())) {
        seen.add(cleanLoc.toLowerCase());
        list.push({ code: cleanLoc, label: cleanLoc, warehouse: 'Yarn Store' });
      }
    });

    (returns || []).forEach(r => {
      let locStr = (r.return_location || '').trim();
      if (!locStr) return;
      let cleanLoc = locStr.replace(/^(?:main\s*store|yarn)\s*[-–]\s*/i, 'Yarn Store - ');
      if (!cleanLoc.toLowerCase().startsWith('yarn store - ')) cleanLoc = `Yarn Store - ${cleanLoc}`;
      if (!seen.has(cleanLoc.toLowerCase())) {
        seen.add(cleanLoc.toLowerCase());
        list.push({ code: cleanLoc, label: cleanLoc, warehouse: 'Yarn Store' });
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

  // Auto-suggestions for staff names
  const returnBySuggestions = useMemo(() => {
    const fromIssues = (issues || []).map(i => i.receiver_name).filter(Boolean);
    const defaults = ['AYUSH', 'SONU', 'SANJAY', 'MONU', 'ROHIT', 'VINAY'];
    const seen = new Set();
    const result = [];
    [...fromIssues, ...defaults].forEach(name => {
      const clean = String(name || '').trim();
      if (!clean) return;
      const k = clean.toUpperCase();
      if (!seen.has(k)) {
        seen.add(k);
        result.push(clean);
      }
    });
    return result;
  }, [issues]);

  const receivedBySuggestions = useMemo(() => {
    const defaults = [currentUser?.name || 'yarn', 'Store Person', 'Admin', 'SONU'];
    const seen = new Set();
    const result = [];
    defaults.forEach(name => {
      const clean = String(name || '').trim();
      if (!clean) return;
      const k = clean.toUpperCase();
      if (!seen.has(k)) {
        seen.add(k);
        result.push(clean);
      }
    });
    return result;
  }, [currentUser]);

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
      (i.receiver_name || '').toLowerCase().includes(q) ||
      (i.person_id || '').toLowerCase().includes(q)
    );
  }, [returnableIssues, searchIssueQuery]);

  // Group open returnable issues by Receiver Name OR Supervisor Name
  const employeesWithIssues = useMemo(() => {
    const map = new Map();
    (returnableIssues || []).forEach(iss => {
      const rawName = personSearchScope === 'supervisor'
        ? String(iss.supervisor_name || iss.material_cone_detail || '').trim()
        : String(iss.receiver_name || '').trim();
      if (!rawName) return;
      const key = rawName.toUpperCase();
      if (!map.has(key)) {
        map.set(key, {
          personKey: key,
          person_name: rawName,
          person_id: personSearchScope === 'supervisor' ? 'SUP' : (iss.person_id || ''),
          openIssues: [],
          receiversSet: new Set(),
          totalRemainingCones: 0,
          totalIssuedCones: 0,
          totalReturnedCones: 0
        });
      }
      const entry = map.get(key);
      if (personSearchScope === 'receiver' && !entry.person_id && iss.person_id) entry.person_id = iss.person_id;
      if (iss.receiver_name) entry.receiversSet.add(String(iss.receiver_name).trim());
      entry.openIssues.push(iss);
      const issued = parseFloat(iss.issue_cone_pcs) || 0;
      const rem = parseFloat(iss.remaining_returnable_pcs) || 0;
      const ret = parseFloat(iss.already_returned_pcs) || Math.max(0, issued - rem);
      entry.totalRemainingCones += rem;
      entry.totalIssuedCones += issued;
      entry.totalReturnedCones += ret;
    });
    return Array.from(map.values())
      .map(e => ({ ...e, receiversCount: e.receiversSet.size }))
      .sort((a, b) => (personSearchScope === 'supervisor' ? b.totalRemainingCones - a.totalRemainingCones : a.person_name.localeCompare(b.person_name)));
  }, [returnableIssues, personSearchScope]);

  const filteredEmployees = useMemo(() => {
    const q = searchPersonQuery.toLowerCase().trim();
    if (!q) return employeesWithIssues;
    return employeesWithIssues.filter(emp =>
      emp.person_name.toLowerCase().includes(q) ||
      (emp.person_id || '').toLowerCase().includes(q) ||
      Array.from(emp.receiversSet || []).some(r => r.toLowerCase().includes(q))
    );
  }, [employeesWithIssues, searchPersonQuery]);

  const selectedEmployee = useMemo(() => {
    if (!selectedPersonKey) return null;
    return employeesWithIssues.find(e => e.personKey === selectedPersonKey) || null;
  }, [employeesWithIssues, selectedPersonKey]);

  const handleFillAllPersonEmpty = () => {
    if (!selectedEmployee) return;
    const next = {};
    selectedEmployee.openIssues.forEach(iss => {
      const rem = parseFloat(iss.remaining_returnable_pcs) || 0;
      if (rem > 0) next[iss.issue_no] = { empty: String(rem), partial: '' };
    });
    setPersonRowInputs(next);
  };

  const handlePersonInputChange = (issueNo, field, val) => {
    setPersonRowInputs(prev => ({
      ...prev,
      [issueNo]: {
        ...(prev[issueNo] || { empty: '', partial: '' }),
        [field]: val
      }
    }));
  };

  const handleAddPersonRowsToBatch = () => {
    if (!selectedEmployee) return;
    setFormError('');
    const rowsToAdd = [];
    for (const iss of selectedEmployee.openIssues) {
      const inp = personRowInputs[iss.issue_no] || {};
      const empVal = parseFloat(inp.empty) || 0;
      const partVal = parseFloat(inp.partial) || 0;
      const total = empVal + partVal;
      if (total <= 0) continue;
      const rem = parseFloat(iss.remaining_returnable_pcs) || 0;
      if (total > rem) {
        setFormError(`Cannot return ${total} cones for ${iss.issue_no} (${iss.cone_item_code}) — only ${rem} remaining.`);
        return;
      }
      const matObj = (materials || []).find(m => (m.cone_item_code || '').trim().toUpperCase() === (iss.cone_item_code || '').trim().toUpperCase());
      rowsToAdd.push({
        id: `person-${iss.issue_no}-${Date.now()}-${Math.random()}`,
        issue_no: iss.issue_no,
        cone_item_code: iss.cone_item_code,
        cone_material_name: iss.cone_material_name || iss.cone_item_code,
        shade: iss.shade || matObj?.shade || '',
        cone_no: iss.cone_no || matObj?.cone_no || '',
        meter: iss.meter || selectedMeter,
        empty_cone_pcs: empVal,
        partial_cone_pcs: partVal,
        return_cone_pcs: total,
        return_type: empVal > 0 && partVal === 0 ? 'EMPTY_ONLY' : partVal > 0 && empVal === 0 ? 'PARTIAL_ONLY' : 'MIXED',
        material_condition: materialCondition
      });
    }
    if (rowsToAdd.length === 0) {
      setFormError('Enter Empty or Partial Cone PCS on at least one issued yarn row for this employee.');
      return;
    }
    setStagedItems(prev => {
      const existingIssueNos = new Set(rowsToAdd.map(r => r.issue_no));
      return [...prev.filter(p => !existingIssueNos.has(p.issue_no)), ...rowsToAdd];
    });
    const addedPersonLabel = `${selectedEmployee.person_name}${selectedEmployee.person_id ? ` (${selectedEmployee.person_id})` : ''}`;
    setPersonRowInputs({});
    setSelectedPersonKey('');
    setSearchPersonQuery('');
    setIsPersonDropdownOpen(false);
    setFormSuccess(`Added ${rowsToAdd.length} item(s) for ${addedPersonLabel} to Return List!`);
    setTimeout(() => setFormSuccess(''), 4000);
  };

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

  // Preselect issue when navigated from Yarn Issue Details
  useEffect(() => {
    if (preselectedIssue) {
      setReturnMode('issue_voucher');
      setSelectedIssue(preselectedIssue);
      setSelectedItemCode((preselectedIssue.cone_item_code || '').trim().toUpperCase());
      if (preselectedIssue.receiver_name) {
        setReturnByName(preselectedIssue.receiver_name);
      }
      if (onClearPreselectedIssue) {
        onClearPreselectedIssue();
      }
    }
  }, [preselectedIssue, onClearPreselectedIssue]);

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
    const emp = showEmptyCone ? (parseFloat(emptyConePcs) || 0) : 0;
    const part = showPartialCone ? (parseFloat(partialConePcs) || 0) : 0;
    return Math.round((emp + part) * 100) / 100;
  }, [showEmptyCone, showPartialCone, emptyConePcs, partialConePcs]);

  // Outstanding remaining on floor after this return
  const liveRemainingOnFloor = useMemo(() => {
    if (!selectedIssue && !selectedItemCode) return 0;
    const rem = maxReturnable - totalReturnCalculated;
    return Math.round(rem * 100) / 100;
  }, [maxReturnable, totalReturnCalculated, selectedIssue, selectedItemCode]);

  // Totals across all staged items
  const totalStagedItems = stagedItems.length;

  const totalStagedCones = useMemo(() => {
    return stagedItems.reduce((acc, it) => acc + (parseFloat(it.return_cone_pcs) || 0), 0);
  }, [stagedItems]);

  const totalStagedEmpty = useMemo(() => {
    return stagedItems.reduce((acc, it) => acc + (parseFloat(it.empty_cone_pcs) || 0), 0);
  }, [stagedItems]);

  const totalStagedPartial = useMemo(() => {
    return stagedItems.reduce((acc, it) => acc + (parseFloat(it.partial_cone_pcs) || 0), 0);
  }, [stagedItems]);

  // Stage an item into the multi-item return list
  const handleStageReturnItem = (e) => {
    if (e) e.preventDefault();
    setFormError('');
    setFormSuccess('');

    if (!selectedItemCode && !selectedIssue) {
      setFormError('Please select or search a registered Yarn Item Code or Issue Voucher first.');
      return;
    }

    const empQty = showEmptyCone ? (parseFloat(emptyConePcs) || 0) : 0;
    const partQty = showPartialCone ? (parseFloat(partialConePcs) || 0) : 0;
    const totalQty = Math.round((empQty + partQty) * 100) / 100;

    if (totalQty <= 0) {
      setFormError('Please enter Empty Cone PCS or Partial Cone PCS quantity (greater than 0).');
      return;
    }

    if (maxReturnable > 0 && totalQty > maxReturnable) {
      setFormError(`Cannot return ${totalQty} cones. Maximum returnable on floor is ${maxReturnable} CONE.`);
      return;
    }

    const effectiveItemCode = selectedItemCode || selectedIssue?.cone_item_code;
    const effectiveIssueNo = selectedIssue ? selectedIssue.issue_no : 'AUTO';
    const effectiveMaterialName = cleanYarnTitle(currentMaterialName || selectedIssue?.cone_material_name || effectiveItemCode);
    const effectiveReturnType = (empQty > 0 && partQty > 0)
      ? 'MIXED'
      : (empQty > 0 ? 'EMPTY_ONLY' : 'PARTIAL_ONLY');

    // Check if already in staging
    const existingIdx = stagedItems.findIndex(it => it.cone_item_code === effectiveItemCode && it.issue_no === effectiveIssueNo);
    if (existingIdx >= 0) {
      const updated = [...stagedItems];
      const newEmp = updated[existingIdx].empty_cone_pcs + empQty;
      const newPart = updated[existingIdx].partial_cone_pcs + partQty;
      const newTot = Math.round((newEmp + newPart) * 100) / 100;
      updated[existingIdx].empty_cone_pcs = newEmp;
      updated[existingIdx].partial_cone_pcs = newPart;
      updated[existingIdx].return_cone_pcs = newTot;
      updated[existingIdx].meter = selectedMeter || updated[existingIdx].meter;
      updated[existingIdx].material_condition = materialCondition;
      updated[existingIdx].return_type = (newEmp > 0 && newPart > 0) ? 'MIXED' : (newEmp > 0 ? 'EMPTY_ONLY' : 'PARTIAL_ONLY');
      setStagedItems(updated);
      setFormSuccess(`Updated return quantity for #${effectiveItemCode} to ${newTot} CONE (${newEmp} Empty + ${newPart} Partial). Ready to select next item!`);
    } else {
      const newItem = {
        id: `${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
        cone_item_code: effectiveItemCode,
        cone_material_name: effectiveMaterialName,
        shade: currentMaterial?.shade || selectedIssue?.shade || '',
        cone_no: currentMaterial?.cone_no || selectedIssue?.cone_no || '',
        issue_no: effectiveIssueNo,
        original_issue_pcs: selectedIssue?.issue_cone_pcs || maxReturnable,
        empty_cone_pcs: empQty,
        partial_cone_pcs: partQty,
        return_cone_pcs: totalQty,
        meter: selectedMeter,
        material_condition: materialCondition,
        return_type: effectiveReturnType,
        registered_location: currentMaterial?.location || ''
      };
      setStagedItems(prev => [...prev, newItem]);
      setFormSuccess(`Added #${effectiveItemCode} (${totalQty} CONE) to Return List. Select another item to return below!`);
    }

    // Auto set location if empty
    if (!returnLocation && currentMaterial?.location) {
      setReturnLocation(currentMaterial.location);
    }
    // Auto set returned by if empty
    if (!returnByName && selectedIssue?.receiver_name) {
      setReturnByName(selectedIssue.receiver_name);
    }

    // Reset selection so user can immediately choose another item!
    setSelectedItemCode('');
    setSelectedIssue(null);
    setSearchItemCodeQuery('');
    setSearchIssueQuery('');
    setEmptyConePcs('');
    setPartialConePcs('');
    setShowEmptyCone(true);
    setShowPartialCone(false);

    setTimeout(() => setFormSuccess(''), 5000);
  };

  // Remove single staged item
  const handleRemoveStagedItem = (id) => {
    setStagedItems(prev => prev.filter(it => it.id !== id));
  };

  // Clear all staged items
  const handleClearStaging = () => {
    if (stagedItems.length === 0) return;
    if (window.confirm('Are you sure you want to clear all staged return items?')) {
      setStagedItems([]);
    }
  };

  // Handle Multi-Item Batch Return Submit
  const handleBatchReturnSubmit = async (e) => {
    if (e) e.preventDefault();
    setFormError('');
    setFormSuccess('');

    // If user clicked confirm but has an un-staged item currently entered, include it
    let finalStaged = [...stagedItems];
    const empQty = showEmptyCone ? (parseFloat(emptyConePcs) || 0) : 0;
    const partQty = showPartialCone ? (parseFloat(partialConePcs) || 0) : 0;
    const totalQty = Math.round((empQty + partQty) * 100) / 100;

    if ((selectedItemCode || selectedIssue) && totalQty > 0) {
      const effectiveItemCode = selectedItemCode || selectedIssue?.cone_item_code;
      const effectiveIssueNo = selectedIssue ? selectedIssue.issue_no : 'AUTO';
      const effectiveMaterialName = cleanYarnTitle(currentMaterialName || selectedIssue?.cone_material_name || effectiveItemCode);
      const effectiveReturnType = (empQty > 0 && partQty > 0) ? 'MIXED' : (empQty > 0 ? 'EMPTY_ONLY' : 'PARTIAL_ONLY');
      finalStaged.push({
        id: `${Date.now()}_auto`,
        cone_item_code: effectiveItemCode,
        cone_material_name: effectiveMaterialName,
        shade: currentMaterial?.shade || selectedIssue?.shade || '',
        cone_no: currentMaterial?.cone_no || selectedIssue?.cone_no || '',
        issue_no: effectiveIssueNo,
        original_issue_pcs: selectedIssue?.issue_cone_pcs || maxReturnable,
        empty_cone_pcs: empQty,
        partial_cone_pcs: partQty,
        return_cone_pcs: totalQty,
        meter: selectedMeter,
        material_condition: materialCondition,
        return_type: effectiveReturnType,
        registered_location: currentMaterial?.location || ''
      });
    }

    if (finalStaged.length === 0) {
      setFormError('Please select at least one yarn item and click "+ Add to Return List".');
      return;
    }

    if (!returnByName.trim()) {
      setFormError('Please enter Returned By (Person returning cones from floor).');
      return;
    }

    if (!receivedBy.trim()) {
      setFormError('Please enter Received By (Store keeper accepting cones).');
      return;
    }

    if (!returnLocation.trim()) {
      setFormError('Please select or enter Return Warehouse Location.');
      return;
    }

    setIsSubmitting(true);
    const returnedRecords = [];

    try {
      for (const item of finalStaged) {
        const payload = {
          issue_no: item.issue_no || 'AUTO',
          cone_item_code: item.cone_item_code,
          return_cone_pcs: item.return_cone_pcs,
          empty_cone_pcs: item.empty_cone_pcs,
          partial_cone_pcs: item.partial_cone_pcs,
          meter: item.meter || '',
          return_type: item.return_type || 'MIXED',
          returned_by: returnByName.trim(),
          return_by_name: returnByName.trim(),
          received_by: receivedBy.trim(),
          return_date: returnDate,
          return_location: returnLocation.trim(),
          material_condition: item.material_condition || materialCondition,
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
          throw new Error(data.error || `Failed to return item #${item.cone_item_code}`);
        }

        returnedRecords.push({
          ...data.returnEntry,
          cone_item_code: item.cone_item_code,
          cone_material_name: item.cone_material_name,
          shade: item.shade,
          cone_no: item.cone_no,
          meter: item.meter,
          empty_cone_pcs: item.empty_cone_pcs,
          partial_cone_pcs: item.partial_cone_pcs,
          return_cone_pcs: item.return_cone_pcs,
          material_condition: item.material_condition || materialCondition
        });
      }

      const totalConesReturned = finalStaged.reduce((sum, it) => sum + (parseFloat(it.return_cone_pcs) || 0), 0);
      setFormSuccess(
        `Batch Return Recorded Successfully! ${returnedRecords.length} Items (${totalConesReturned} Cones) restocked to store. Return Nos: ${returnedRecords.map(r => r.return_no).join(', ')}`
      );

      // Save suggestion history
      try {
        const saveToLs = (key, val) => {
          if (!val) return;
          const clean = String(val).trim();
          if (!clean) return;
          const cur = JSON.parse(localStorage.getItem(key) || '[]');
          const filtered = Array.isArray(cur) ? cur.filter(x => x.toUpperCase() !== clean.toUpperCase()) : [];
          localStorage.setItem(key, JSON.stringify([clean, ...filtered].slice(0, 30)));
        };
        saveToLs('yarn_receiver_suggestions', returnByName);
        saveToLs('yarn_issuer_suggestions', receivedBy);
      } catch (_) {}

      // Open print slip modal with batch data
      setPrintSlipModal({
        isBatch: true,
        items: returnedRecords,
        return_no: returnedRecords.map(r => r.return_no).join(', '),
        issue_no: returnedRecords.map(r => r.issue_no).filter(Boolean).join(', '),
        receiver_name: returnByName.trim(),
        returned_by: returnByName.trim(),
        received_by: receivedBy.trim(),
        return_location: returnLocation.trim(),
        return_date: returnDate,
        total_cones: totalConesReturned,
        empty_cone_pcs: finalStaged.reduce((sum, it) => sum + (parseFloat(it.empty_cone_pcs) || 0), 0),
        partial_cone_pcs: finalStaged.reduce((sum, it) => sum + (parseFloat(it.partial_cone_pcs) || 0), 0),
        remarks: remarks.trim()
      });

      // Reset
      setStagedItems([]);
      setSelectedItemCode('');
      setSelectedIssue(null);
      setSelectedPersonKey('');
      setPersonRowInputs({});
      setEmptyConePcs('');
      setPartialConePcs('');
      setReturnLocation('');
      setRemarks('');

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

  // Alias for form submission
  const handleReturnSubmit = handleBatchReturnSubmit;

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

  // Export formatted Return Audit with #FFEEB3 & White Alternating Stripes
  const handleExportStyledReturnAuditExcel = () => {
    try {
      if (!displayedReturns.length) return;

      const rowsHtml = displayedReturns.map((r, idx) => `
        <tr style="background-color: ${idx % 2 === 0 ? '#ffffff' : '#FFEEB3'};">
          <td style="text-align: center; border: 1px solid #d1d5db; padding: 6px;">${idx + 1}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px; font-weight: bold; font-family: monospace; color: #ea580c;">${r.return_no || ''}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px; font-family: monospace; color: #4f46e5;">${r.issue_no || ''}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px; font-family: monospace; font-weight: bold; color: #0284c7;">${r.cone_item_code || ''}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px; font-weight: bold;">${r.cone_material_name || ''}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px; text-align: center;">${r.return_date ? new Date(r.return_date).toLocaleDateString('en-IN') : '—'}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px; text-align: right;">${r.original_issue_pcs || 0}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px; text-align: right; font-weight: bold; color: #16a34a;">${r.return_cone_pcs || 0}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px;">${r.empty_cone_pcs ? r.empty_cone_pcs + ' Empty ' : ''}${r.partial_cone_pcs ? r.partial_cone_pcs + ' Partial' : ''}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px;">${r.receiver_name || ''}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px;">${r.received_by || ''}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px; text-align: center;">${r.material_condition || ''}</td>
        </tr>
      `).join('');

      const excelHtml = `
        <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
        <head>
          <meta charset="utf-8">
          <!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>Cone Return Audit</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
        </head>
        <body style="font-family: Arial, sans-serif;">
          <table style="border-collapse: collapse; width: 100%;">
            <tr>
              <th colspan="12" style="background-color: #ea580c; color: #ffffff; font-size: 16px; font-weight: bold; text-align: center; padding: 14px; border: 1px solid #c2410c;">
                YARN CONE RETURN AUDIT REPORT
              </th>
            </tr>
            <tr style="background-color: #f59e0b; color: #ffffff; font-size: 11px; font-weight: bold; text-align: left;">
              <th style="padding: 10px; border: 1px solid #d97706; text-align: center;">#</th>
              <th style="padding: 10px; border: 1px solid #d97706;">RETURN NO</th>
              <th style="padding: 10px; border: 1px solid #d97706;">ISSUE NO (REF)</th>
              <th style="padding: 10px; border: 1px solid #d97706;">YARN ITEM CODE</th>
              <th style="padding: 10px; border: 1px solid #d97706;">YARN MATERIAL NAME</th>
              <th style="padding: 10px; border: 1px solid #d97706; text-align: center;">RETURN DATE</th>
              <th style="padding: 10px; border: 1px solid #d97706; text-align: right;">ORIGINAL ISSUE (PCS)</th>
              <th style="padding: 10px; border: 1px solid #d97706; text-align: right;">RETURNED (PCS)</th>
              <th style="padding: 10px; border: 1px solid #d97706;">BREAKDOWN</th>
              <th style="padding: 10px; border: 1px solid #d97706;">RETURNED BY</th>
              <th style="padding: 10px; border: 1px solid #d97706;">RECEIVED BY</th>
              <th style="padding: 10px; border: 1px solid #d97706; text-align: center;">CONDITION</th>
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
      a.download = `Cone_Return_Audit_Report_${new Date().toISOString().slice(0, 10)}.xls`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      alert('Error exporting return audit: ' + err.message);
    }
  };

  // Download PDF Report for Return Audit (Print-Ready)
  const handleDownloadPDFReturnAudit = () => {
    try {
      if (!displayedReturns || displayedReturns.length === 0) {
        alert('No yarn return audit records available to download.');
        return;
      }

      const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });

      // Title & Header Information (Black & White Print Friendly / Amber theme)
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(15);
      doc.setTextColor(0, 0, 0);
      doc.text('YARN CONE RETURN AUDIT REPORT', 25, 32);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(60, 60, 60);
      const generatedAt = new Date().toLocaleString('en-IN');
      doc.text(`Generated: ${generatedAt}  |  Filtered Records: ${displayedReturns.length}  |  Unit: CONE  |  Mode: Print-Ready Audit`, 25, 46);

      // KPI Totals across filtered set
      const totalReturnedCones = displayedReturns.reduce((sum, r) => sum + (parseFloat(r.return_cone_pcs) || 0), 0);
      const totalEmptyCones = displayedReturns.reduce((sum, r) => sum + (parseFloat(r.empty_cone_pcs) || 0), 0);
      const totalPartialCones = displayedReturns.reduce((sum, r) => sum + (parseFloat(r.partial_cone_pcs) || 0), 0);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(0, 0, 0);
      doc.text(
        `Total Return Records: ${displayedReturns.length}    |    Total Cones Returned: +${totalReturnedCones} CONE    |    Empty Cones: ${totalEmptyCones} PCS    |    Partial Cones: ${totalPartialCones} PCS`,
        25,
        60
      );

      // Table Headers
      const headers = [
        ['#', 'Return No', 'Issue No', 'Item Code', 'Yarn Material Name', 'Return Date', 'Orig Issued', 'Returned (PCS)', 'Empty / Partial Breakdown', 'Returned By', 'Received By', 'Condition']
      ];

      const bodyData = displayedReturns.map((r, idx) => {
        const materialName = cleanYarnTitle(r.cone_material_name) || r.cone_material_name || '—';
        const dateStr = r.return_date ? String(r.return_date).slice(0, 10) : '—';
        const origPcs = r.original_issue_pcs != null ? `${r.original_issue_pcs} CONE` : '—';
        const retPcs = `+${r.return_cone_pcs || 0} CONE`;
        const emp = parseFloat(r.empty_cone_pcs) || 0;
        const part = parseFloat(r.partial_cone_pcs) || 0;
        const breakdown = `${emp > 0 ? emp + ' Empty ' : ''}${part > 0 ? part + ' Partial' : ''}`.trim() || 'Standard';

        return [
          idx + 1,
          r.return_no || '—',
          r.issue_no || '—',
          r.cone_item_code || '—',
          materialName,
          dateStr,
          origPcs,
          retPcs,
          breakdown,
          r.receiver_name || r.returned_by || '—',
          r.received_by || '—',
          r.material_condition || 'Good'
        ];
      });

      autoTable(doc, {
        head: headers,
        body: bodyData,
        startY: 72,
        margin: { left: 25, right: 25, bottom: 28, top: 25 },
        theme: 'grid',
        styles: {
          fontSize: 8,
          cellPadding: 3.5,
          textColor: [0, 0, 0],
          font: 'helvetica',
          lineWidth: 0.5,
          lineColor: [160, 160, 160],
          valign: 'middle'
        },
        headStyles: {
          fillColor: [245, 245, 245],
          textColor: [0, 0, 0],
          fontStyle: 'bold',
          lineWidth: 0.8,
          lineColor: [80, 80, 80],
          halign: 'left'
        },
        alternateRowStyles: {
          fillColor: [255, 255, 255]
        },
        columnStyles: {
          0: { cellWidth: 24, halign: 'center' },
          1: { cellWidth: 55, fontStyle: 'bold' },
          2: { cellWidth: 55 },
          3: { cellWidth: 55, fontStyle: 'bold' },
          4: { cellWidth: 120, fontStyle: 'bold' },
          5: { cellWidth: 55, halign: 'center' },
          6: { cellWidth: 55, halign: 'right' },
          7: { cellWidth: 60, halign: 'right', fontStyle: 'bold' },
          8: { cellWidth: 80 },
          9: { cellWidth: 70 },
          10: { cellWidth: 70 },
          11: { cellWidth: 65, halign: 'center' }
        },
        didDrawPage: (data) => {
          doc.setFontSize(7.5);
          doc.setFont('helvetica', 'normal');
          doc.setTextColor(100, 100, 100);
          const pageStr = `Page ${data.pageNumber} of ${doc.internal.getNumberOfPages()}`;
          doc.text(pageStr, doc.internal.pageSize.getWidth() - 25 - doc.getTextWidth(pageStr), doc.internal.pageSize.getHeight() - 12);
          doc.text('MH APPAREL - Confidential Inventory Audit Log', 25, doc.internal.pageSize.getHeight() - 12);
        }
      });

      const todayStr = new Date().toISOString().slice(0, 10);
      doc.save(`Yarn_Cone_Return_Audit_${todayStr}.pdf`);
    } catch (err) {
      console.error('Error generating Return Audit PDF:', err);
      alert('Error generating Return Audit PDF: ' + (err.message || err));
    }
  };

  // Trigger Print Voucher (Supports Batch Return Slips and Single Return Slips)
  const handlePrintReturnSlip = (slip) => {
    const printWindow = window.open('', '_blank', 'width=750,height=750');
    if (!printWindow) return;

    const formattedDate = new Date(slip.return_date || Date.now()).toLocaleDateString('en-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric'
    });

    const isBatch = slip.isBatch && slip.items && slip.items.length > 0;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Cone Return Receipt - ${slip.return_no || 'Batch Return'}</title>
          <style>
            @page { size: auto; margin: 10mm; }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
              color: #0f172a;
              padding: 18px;
            }
            .box {
              border: 2px solid #0f172a;
              border-radius: 12px;
              padding: 20px;
              max-width: ${isBatch ? '720px' : '550px'};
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
              font-size: 15px;
              font-weight: 800;
              background: #fff7ed;
              padding: 4px 10px;
              border-radius: 6px;
              color: #ea580c;
            }
            .grid {
              display: grid;
              grid-template-columns: 1fr 1fr;
              gap: 10px;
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
              padding: 10px;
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
              margin-bottom: 16px;
            }
            .qty-val {
              font-size: 22px;
              font-weight: 900;
              color: #c2410c;
            }
            table {
              width: 100%;
              border-collapse: collapse;
              margin-bottom: 16px;
              font-size: 12px;
            }
            th {
              background: #fef3c7;
              color: #78350f;
              border: 1px solid #fed7aa;
              padding: 6px 8px;
              font-weight: 800;
              text-transform: uppercase;
              font-size: 10.5px;
            }
            td {
              border: 1px solid #e2e8f0;
              padding: 6px 8px;
            }
            .sig-row {
              display: flex;
              justify-content: space-between;
              margin-top: 32px;
              padding-top: 16px;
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
                <div style="font-size: 11px; color: #64748b;">Yarn &amp; Thread Cone Inward In Restock</div>
              </div>
              <div class="ret-no">${isBatch ? 'BATCH RETURN (' + slip.items.length + ' ITEMS)' : slip.return_no}</div>
            </div>

            <div class="grid">
              <div>
                <div class="label">Returned By (Floor)</div>
                <div class="value">${slip.receiver_name || slip.returned_by || '—'}</div>
              </div>
              <div>
                <div class="label">Received By (Store)</div>
                <div class="value">${slip.received_by || '—'}</div>
              </div>
              <div>
                <div class="label">Warehouse Rack</div>
                <div class="value">${slip.return_location || 'Yarn Store'}</div>
              </div>
              <div>
                <div class="label">Return Date</div>
                <div class="value">${formattedDate}</div>
              </div>
              ${!isBatch ? `
                <div style="grid-column: span 2;">
                  <div class="label">Cone Material Name</div>
                  <div class="value" style="font-size: 14px;">${slip.cone_material_name || 'N/A'}</div>
                </div>
                <div>
                  <div class="label">Cone Item Code</div>
                  <div class="value" style="font-family: monospace;">${slip.cone_item_code}</div>
                </div>
                <div>
                  <div class="label">Reference Issue No</div>
                  <div class="value" style="font-family: monospace;">${slip.issue_no || 'AUTO'}</div>
                </div>
              ` : ''}
              ${slip.remarks ? `
                <div style="grid-column: span 2;">
                  <div class="label">Remarks</div>
                  <div class="value">${slip.remarks}</div>
                </div>
              ` : ''}
            </div>

            ${isBatch ? `
              <!-- Multi-Item Table -->
              <table>
                <thead>
                  <tr>
                    <th style="text-align: center; width: 30px;">#</th>
                    <th>Return No</th>
                    <th>Item Code</th>
                    <th>Material Name</th>
                    <th>Shade / Cone</th>
                    <th>Meter</th>
                    <th style="text-align: center;">Empty</th>
                    <th style="text-align: center;">Partial</th>
                    <th style="text-align: right;">Total Return</th>
                  </tr>
                </thead>
                <tbody>
                  ${slip.items.map((it, idx) => `
                    <tr style="background: ${idx % 2 === 0 ? '#ffffff' : '#fefce8'};">
                      <td style="text-align: center; font-weight: bold;">${idx + 1}</td>
                      <td style="font-family: monospace; font-weight: bold; color: #ea580c;">${it.return_no || ''}</td>
                      <td style="font-family: monospace; font-weight: bold; color: #0284c7;">${it.cone_item_code}</td>
                      <td style="font-weight: bold;">${it.cone_material_name}</td>
                      <td>${it.shade ? 'Shade: ' + it.shade : ''} ${it.cone_no ? 'Cone: ' + it.cone_no : ''}</td>
                      <td style="color: #0369a1;">${it.meter || '—'}</td>
                      <td style="text-align: center; color: #166534; font-weight: bold;">${it.empty_cone_pcs || 0}</td>
                      <td style="text-align: center; color: #1d4ed8; font-weight: bold;">${it.partial_cone_pcs || 0}</td>
                      <td style="text-align: right; font-weight: 900; color: #15803d;">+${it.return_cone_pcs} CONE</td>
                    </tr>
                  `).join('')}
                </tbody>
              </table>
            ` : `
              <!-- Single Item Breakdown: Empty Cones vs Partial Cones -->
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
            `}

            <div class="qty-box">
              <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; color: #9a3412;">
                ${isBatch ? 'TOTAL BATCH CONES RESTOCKED INTO STORE' : 'Total Quantity Restocked into Live Inventory'}
              </div>
              <div class="qty-val">+${isBatch ? slip.total_cones : slip.return_cone_pcs} CONE ${isBatch ? '(' + slip.items.length + ' ITEMS)' : ''}</div>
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
        padding: '16px 20px',
        borderRadius: '16px',
        border: '1px solid rgba(234, 88, 12, 0.2)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div className="yarn-header-icon-box" style={{
            background: 'linear-gradient(135deg, #ea580c 0%, #0284c7 100%)',
            color: '#fff',
            boxShadow: '0 6px 14px rgba(234, 88, 12, 0.25)'
          }}>
            <RotateCcw size={22} />
          </div>
          <div>
            <h1 className="yarn-header-title">
              Yarn Material Return (Restock from Floor)
            </h1>
          </div>
        </div>

        <button
          onClick={() => { fetchIssues(); fetchReturns(); }}
          disabled={loadingIssues || loadingReturns}
          className="yarn-touch-btn"
          style={{
            border: '1px solid var(--border-color, #cbd5e1)',
            background: 'var(--card-bg, #fff)',
            color: 'var(--text-main, #0f172a)',
            fontWeight: '600'
          }}
        >
          <RefreshCw size={14} className={loadingReturns ? 'spin-animation' : ''} />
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
          marginBottom: '20px',
          borderBottom: '1px solid var(--border-color, #e2e8f0)',
          paddingBottom: '16px'
        }}>
          <div>
            <h2 style={{ fontSize: '1.2rem', fontWeight: '800', margin: 0, color: 'var(--text-main, #0f172a)', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <RotateCcw size={20} color="#ea580c" />
              <span>Record Cone Return to Store</span>
            </h2>

          </div>
          <div className="yarn-seq-pill" style={{
            fontSize: '12px',
            color: '#ea580c',
            backgroundColor: '#fff7ed',
            padding: '5px 12px',
            borderRadius: '8px',
            border: '1px solid #fed7aa',
            fontWeight: '700',
            display: 'flex',
            alignItems: 'center',
            gap: '6px'
          }}>
            <Sparkles size={14} color="#ea580c" />
            <span>Auto Sequence: <code>RTCN#####</code></span>
          </div>
        </div>

        <form onSubmit={handleReturnSubmit}>
          {/* ── SECTION 1: YARN MATERIAL IDENTIFICATION (FROM CODE MASTER / VOUCHER) ── */}
          <div className="yarn-section-box" style={{
            background: '#f8fafc',
            padding: '20px',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
            marginBottom: '20px'
          }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '10px',
              marginBottom: '14px'
            }}>
              <div style={{ fontSize: '13px', fontWeight: '800', textTransform: 'uppercase', color: 'var(--text-main, #334155)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Disc size={16} color="#0284c7" />
                <span>Yarn Material Identification (From Code Master)</span>
              </div>

              {/* Mode Switcher Buttons */}
              <div className="yarn-mode-switcher" style={{ display: 'flex', background: '#e2e8f0', padding: '3px', borderRadius: '8px', gap: '3px' }}>
                <button
                  type="button"
                  onClick={() => {
                    setReturnMode('item_code');
                    setIsDropdownOpen(false);
                  }}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '6px',
                    border: 'none',
                    background: returnMode === 'item_code' ? '#0284c7' : 'transparent',
                    color: returnMode === 'item_code' ? '#ffffff' : '#475569',
                    fontWeight: '800',
                    fontSize: '12px',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: returnMode === 'item_code' ? '0 2px 6px rgba(2, 132, 199, 0.25)' : 'none',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <Layers size={14} />
                  <span>Item Code Wise (Recommended)</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setReturnMode('issue_voucher');
                    setIsItemCodeDropdownOpen(false);
                  }}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '6px',
                    border: 'none',
                    background: returnMode === 'issue_voucher' ? '#ea580c' : 'transparent',
                    color: returnMode === 'issue_voucher' ? '#ffffff' : '#475569',
                    fontWeight: '800',
                    fontSize: '12px',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: returnMode === 'issue_voucher' ? '0 2px 6px rgba(234, 88, 12, 0.25)' : 'none',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <FileText size={14} />
                  <span>By Issue Voucher No</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setReturnMode('person_wise');
                    setIsItemCodeDropdownOpen(false);
                    setIsDropdownOpen(false);
                  }}
                  style={{
                    padding: '6px 14px',
                    borderRadius: '6px',
                    border: 'none',
                    background: returnMode === 'person_wise' ? '#7c3aed' : 'transparent',
                    color: returnMode === 'person_wise' ? '#ffffff' : '#475569',
                    fontWeight: '800',
                    fontSize: '12px',
                    cursor: 'pointer',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    boxShadow: returnMode === 'person_wise' ? '0 2px 6px rgba(124, 58, 237, 0.25)' : 'none',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <User size={14} />
                  <span>Person / Employee Wise</span>
                </button>
              </div>
            </div>

            {/* UPPER ROW: Full-width Interactive Selector Bar */}
            <div style={{ marginBottom: '16px', position: 'relative' }} ref={matDropdownRef}>
              {returnMode === 'person_wise' ? (
                <>
                  {/* Sub-switcher: Receiver Name Wise vs Supervisor Name Wise */}
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '10px' }}>
                    <div style={{ display: 'inline-flex', background: '#f1f5f9', padding: '3px', borderRadius: '8px', gap: '4px', border: '1px solid #e2e8f0' }}>
                      <button
                        type="button"
                        onClick={() => {
                          setPersonSearchScope('receiver');
                          setSelectedPersonKey('');
                          setSearchPersonQuery('');
                          setPersonRowInputs({});
                          setIsPersonDropdownOpen(false);
                        }}
                        style={{
                          padding: '5px 12px',
                          borderRadius: '6px',
                          border: 'none',
                          background: personSearchScope === 'receiver' ? '#7c3aed' : 'transparent',
                          color: personSearchScope === 'receiver' ? '#ffffff' : '#475569',
                          fontSize: '11.5px',
                          fontWeight: '800',
                          cursor: 'pointer'
                        }}
                      >
                        Receiver Name Wise
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setPersonSearchScope('supervisor');
                          setSelectedPersonKey('');
                          setSearchPersonQuery('');
                          setPersonRowInputs({});
                          setIsPersonDropdownOpen(false);
                        }}
                        style={{
                          padding: '5px 12px',
                          borderRadius: '6px',
                          border: 'none',
                          background: personSearchScope === 'supervisor' ? '#7c3aed' : 'transparent',
                          color: personSearchScope === 'supervisor' ? '#ffffff' : '#475569',
                          fontSize: '11.5px',
                          fontWeight: '800',
                          cursor: 'pointer'
                        }}
                      >
                        Supervisor Name Wise
                      </button>
                    </div>

                    {selectedEmployee && (
                      <span style={{ fontSize: '11px', color: '#7c3aed', fontWeight: '800' }}>
                        {selectedEmployee.person_id ? `${selectedEmployee.person_id} • ` : ''}{selectedEmployee.person_name} — Issued: {selectedEmployee.totalIssuedCones} | Returned: {selectedEmployee.totalReturnedCones} | Pending: {selectedEmployee.totalRemainingCones}
                      </span>
                    )}
                  </div>

                  <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12px', fontWeight: '800', marginBottom: '6px', color: '#0f172a' }}>
                    <span>
                      {personSearchScope === 'supervisor'
                        ? 'Search & Select Supervisor Name'
                        : 'Search & Select Receiver / Employee'} <span style={{ color: '#dc2626' }}>*</span>
                    </span>
                  </label>

                  <div
                    onClick={() => setIsPersonDropdownOpen(!isPersonDropdownOpen)}
                    style={{
                      minHeight: '44px',
                      padding: '8px 14px',
                      borderRadius: '8px',
                      border: selectedEmployee ? '2px solid #7c3aed' : '1.5px solid #cbd5e1',
                      background: selectedEmployee ? '#faf5ff' : '#ffffff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      cursor: 'pointer',
                      boxShadow: selectedEmployee ? '0 0 0 3px rgba(124, 58, 237, 0.12)' : 'none'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: 0 }}>
                      <User size={18} color={selectedEmployee ? '#7c3aed' : '#94a3b8'} />
                      {selectedEmployee ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                          {selectedEmployee.person_id && (
                            <span style={{ fontFamily: 'monospace', fontWeight: '800', fontSize: '12px', background: '#7c3aed', color: '#fff', padding: '2px 8px', borderRadius: '5px' }}>
                              {selectedEmployee.person_id}
                            </span>
                          )}
                          <span style={{ fontWeight: '800', fontSize: '13.5px', color: '#0f172a' }}>
                            {selectedEmployee.person_name}
                          </span>
                          <span style={{ fontSize: '11.5px', color: '#6b7280', fontWeight: '600' }}>
                            • {selectedEmployee.openIssues.length} Open Issue(s) • {selectedEmployee.totalRemainingCones} Cones Remaining
                          </span>
                        </div>
                      ) : (
                        <span style={{ color: '#94a3b8', fontSize: '13px', fontWeight: '500' }}>
                          {personSearchScope === 'supervisor'
                            ? 'Click to search supervisor name (e.g. KRISHNA, SONU, AMAN) to view all issued yarn...'
                            : 'Click to search receiver name or Person ID (EMP-0001) with issued yarn...'}
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                      {selectedEmployee && (
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); setSelectedPersonKey(''); setPersonRowInputs({}); }}
                          style={{ background: '#f3e8ff', border: 'none', color: '#7c3aed', borderRadius: '4px', padding: '2px 6px', fontSize: '11px', fontWeight: '700', cursor: 'pointer' }}
                        >
                          Clear
                        </button>
                      )}
                      <ChevronDown size={16} color="#64748b" />
                    </div>
                  </div>

                  {isPersonDropdownOpen && (
                    <div style={{
                      position: 'absolute',
                      top: '100%',
                      left: 0,
                      right: 0,
                      marginTop: '4px',
                      backgroundColor: '#ffffff',
                      borderRadius: '10px',
                      boxShadow: '0 10px 25px rgba(0, 0, 0, 0.14)',
                      border: '1px solid #e2e8f0',
                      zIndex: 1000,
                      padding: '10px'
                    }}>
                      <div style={{ position: 'relative', marginBottom: '8px' }}>
                        <input
                          type="text"
                          placeholder={personSearchScope === 'supervisor'
                            ? 'Search supervisor name or receiver under supervisor...'
                            : 'Search receiver name or Person ID (e.g. Ayush, EMP-0001)...'}
                          value={searchPersonQuery}
                          onChange={(e) => setSearchPersonQuery(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          autoFocus
                          style={{ width: '100%', padding: '9px 12px 9px 34px', borderRadius: '8px', border: '1.5px solid #7c3aed', fontSize: '13px', boxSizing: 'border-box', outline: 'none' }}
                        />
                        <Search size={16} color="#7c3aed" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
                      </div>
                      <div style={{ maxHeight: '260px', overflowY: 'auto' }}>
                        {filteredEmployees.length > 0 ? filteredEmployees.map(emp => {
                          const isSel = selectedPersonKey === emp.personKey;
                          return (
                            <div
                              key={emp.personKey}
                              onClick={() => {
                                setSelectedPersonKey(emp.personKey);
                                setReturnByName(emp.person_name);
                                setPersonRowInputs({});
                                setIsPersonDropdownOpen(false);
                              }}
                              style={{
                                padding: '10px 12px',
                                borderRadius: '8px',
                                cursor: 'pointer',
                                display: 'flex',
                                justifyContent: 'space-between',
                                alignItems: 'center',
                                backgroundColor: isSel ? '#f3e8ff' : 'transparent',
                                borderBottom: '1px solid #f1f5f9'
                              }}
                            >
                              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <span style={{ fontFamily: 'monospace', fontWeight: '800', fontSize: '11.5px', color: '#7c3aed', background: '#faf5ff', padding: '3px 8px', borderRadius: '6px', border: '1px solid #ddd6fe' }}>
                                  {emp.person_id || 'EMP'}
                                </span>
                                <div>
                                  <div style={{ fontWeight: '800', fontSize: '13px', color: '#0f172a' }}>{emp.person_name}</div>
                                  <div style={{ fontSize: '11px', color: '#64748b' }}>
                                    {emp.openIssues.length} Open Issue(s)
                                    {personSearchScope === 'supervisor' ? ` • ${emp.receiversCount} Receiver(s)` : ''}
                                    {` • Issued: ${emp.totalIssuedCones} • Returned: ${emp.totalReturnedCones}`}
                                  </div>
                                </div>
                              </div>
                              <span style={{ fontSize: '11px', fontWeight: '800', padding: '3px 10px', borderRadius: '14px', background: '#f3e8ff', color: '#6d28d9', border: '1px solid #ddd6fe' }}>
                                Remaining: {emp.totalRemainingCones} CONE
                              </span>
                            </div>
                          );
                        }) : (
                          <div style={{ padding: '16px', textAlign: 'center', color: '#94a3b8', fontSize: '12px' }}>
                            No employees with pending issued yarn found.
                          </div>
                        )}
                      </div>
                    </div>
                  )}

                  {selectedEmployee && (
                    <div style={{ marginTop: '14px', border: '1.5px solid #ddd6fe', borderRadius: '10px', background: '#ffffff', overflow: 'hidden' }}>
                      <div style={{ padding: '10px 14px', background: '#faf5ff', borderBottom: '1px solid #e9d5ff', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                        <div style={{ fontSize: '12.5px', fontWeight: '800', color: '#4c1d95' }}>
                          {personSearchScope === 'supervisor' ? 'Supervisor' : 'Receiver'}: {selectedEmployee.person_name} {selectedEmployee.person_id ? `(${selectedEmployee.person_id})` : ''} — Total Issued: {selectedEmployee.totalIssuedCones} | Returned: {selectedEmployee.totalReturnedCones} | Pending: {selectedEmployee.totalRemainingCones}
                        </div>
                        <div style={{ display: 'inline-flex', gap: '8px', flexWrap: 'wrap' }}>
                          <button
                            type="button"
                            onClick={handleFillAllPersonEmpty}
                            style={{ padding: '6px 12px', borderRadius: '7px', border: '1px solid #c4b5fd', background: '#ffffff', color: '#6d28d9', fontSize: '11.5px', fontWeight: '800', cursor: 'pointer' }}
                          >
                            Fill All Empty
                          </button>
                          <button
                            type="button"
                            onClick={handleAddPersonRowsToBatch}
                            style={{ padding: '6px 14px', borderRadius: '7px', border: 'none', background: '#7c3aed', color: '#ffffff', fontSize: '12px', fontWeight: '800', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                          >
                            <Plus size={14} /> Add Entered to Return List
                          </button>
                        </div>
                      </div>
                      <div style={{ overflowX: 'auto' }}>
                        <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                          <thead>
                            <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', textAlign: 'left', color: '#475569' }}>
                              <th style={{ padding: '8px 10px' }}>Issue No</th>
                              <th style={{ padding: '8px 10px' }}>Item & Material</th>
                              <th style={{ padding: '8px 10px' }}>{personSearchScope === 'supervisor' ? 'Receiver' : 'Supervisor'}</th>
                              <th style={{ padding: '8px 10px', textAlign: 'right' }}>Issued</th>
                              <th style={{ padding: '8px 10px', textAlign: 'right' }}>Remaining</th>
                              <th style={{ padding: '8px 10px', width: '115px' }}>Empty PCS</th>
                              <th style={{ padding: '8px 10px', width: '115px' }}>Partial PCS</th>
                              <th style={{ padding: '8px 10px', textAlign: 'center' }}>Quick Fill</th>
                            </tr>
                          </thead>
                          <tbody>
                            {selectedEmployee.openIssues.map(iss => {
                              const inp = personRowInputs[iss.issue_no] || { empty: '', partial: '' };
                              const rem = parseFloat(iss.remaining_returnable_pcs) || 0;
                              return (
                                <tr key={iss.issue_no} style={{ borderBottom: '1px solid #f1f5f9' }}>
                                  <td style={{ padding: '8px 10px', fontFamily: 'monospace', fontWeight: '800', color: '#7c3aed', whiteSpace: 'nowrap' }}>{iss.issue_no}</td>
                                  <td style={{ padding: '8px 10px' }}>
                                    <div style={{ fontWeight: '700', color: '#0f172a' }}>{cleanYarnTitle(iss.cone_material_name || iss.cone_item_code)}</div>
                                    <div style={{ fontSize: '11px', color: '#64748b', fontFamily: 'monospace' }}>{iss.cone_item_code}</div>
                                  </td>
                                  <td style={{ padding: '8px 10px', fontSize: '11.5px', fontWeight: '700', color: '#334155', whiteSpace: 'nowrap' }}>
                                    {personSearchScope === 'supervisor'
                                      ? `${iss.receiver_name || '—'}${iss.person_id ? ` (${iss.person_id})` : ''}`
                                      : (iss.supervisor_name || iss.material_cone_detail || '—')}
                                  </td>
                                  <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '600' }}>{iss.issue_cone_pcs}</td>
                                  <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '800', color: '#c2410c' }}>{rem}</td>
                                  <td style={{ padding: '8px 10px' }}>
                                    <input
                                      type="number"
                                      min="0"
                                      max={rem}
                                      placeholder="0"
                                      value={inp.empty}
                                      onChange={(e) => handlePersonInputChange(iss.issue_no, 'empty', e.target.value)}
                                      style={{ width: '90px', padding: '5px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px', fontWeight: '700' }}
                                    />
                                  </td>
                                  <td style={{ padding: '8px 10px' }}>
                                    <input
                                      type="number"
                                      min="0"
                                      max={rem}
                                      placeholder="0"
                                      value={inp.partial}
                                      onChange={(e) => handlePersonInputChange(iss.issue_no, 'partial', e.target.value)}
                                      style={{ width: '90px', padding: '5px 8px', borderRadius: '6px', border: '1px solid #cbd5e1', fontSize: '12px', fontWeight: '700' }}
                                    />
                                  </td>
                                  <td style={{ padding: '8px 10px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                                    <div style={{ display: 'inline-flex', gap: '4px' }}>
                                      <button
                                        type="button"
                                        onClick={() => setPersonRowInputs(prev => ({ ...prev, [iss.issue_no]: { empty: String(rem), partial: '' } }))}
                                        style={{ padding: '3px 7px', borderRadius: '5px', border: '1px solid #cbd5e1', background: '#f8fafc', fontSize: '10.5px', fontWeight: '700', cursor: 'pointer' }}
                                      >
                                        All Empty
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setPersonRowInputs(prev => ({ ...prev, [iss.issue_no]: { empty: '', partial: String(rem) } }))}
                                        style={{ padding: '3px 7px', borderRadius: '5px', border: '1px solid #cbd5e1', background: '#f8fafc', fontSize: '10.5px', fontWeight: '700', cursor: 'pointer' }}
                                      >
                                        All Partial
                                      </button>
                                    </div>
                                  </td>
                                </tr>
                              );
                            })}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  )}
                </>
              ) : returnMode === 'item_code' ? (
                <>
                  <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12px', fontWeight: '800', marginBottom: '6px', color: '#0f172a' }}>
                    <span>Select Yarn Item Code <span style={{ color: '#dc2626' }}>*</span></span>
                    {selectedItemCode && (
                      <span style={{ fontSize: '11px', color: '#0284c7', fontWeight: '700' }}>
                        Active Master Code: <strong style={{ fontFamily: 'monospace' }}>#{selectedItemCode}</strong>
                      </span>
                    )}
                  </label>

                  <div
                    className="yarn-item-select-trigger"
                    onClick={() => setIsItemCodeDropdownOpen(!isItemCodeDropdownOpen)}
                    style={{
                      padding: '11px 14px',
                      borderRadius: '10px',
                      border: selectedItemCode ? '2px solid #0284c7' : '1.5px solid #cbd5e1',
                      background: selectedItemCode ? '#f0f9ff' : '#ffffff',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      boxShadow: selectedItemCode ? '0 0 0 3px rgba(2, 132, 199, 0.12)' : 'none',
                      transition: 'all 0.2s ease',
                      width: '100%',
                      boxSizing: 'border-box'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                      <Search size={18} color={selectedItemCode ? '#0284c7' : '#94a3b8'} style={{ flexShrink: 0 }} />
                      {selectedItemCode ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', minWidth: 0 }}>
                          <span style={{
                            fontFamily: 'monospace',
                            fontWeight: '800',
                            fontSize: '13px',
                            background: '#0284c7',
                            color: '#ffffff',
                            padding: '2px 8px',
                            borderRadius: '6px',
                            flexShrink: 0
                          }}>
                            {selectedItemCode}
                          </span>
                          <span style={{ fontSize: '14px', fontWeight: '800', color: '#0f172a' }}>
                            {cleanYarnTitle(currentMaterialName || selectedItemCode)}
                          </span>
                          {currentMaterial?.shade && (
                            <span style={{ fontSize: '11px', fontWeight: '700', color: '#0369a1', background: '#e0f2fe', padding: '1px 7px', borderRadius: '4px' }}>
                              Shade: {currentMaterial.shade}
                            </span>
                          )}
                          {currentMaterial?.cone_no && (
                            <span style={{ fontSize: '11px', fontWeight: '700', color: '#475569', background: '#e2e8f0', padding: '1px 7px', borderRadius: '4px' }}>
                              Cone: {currentMaterial.cone_no}
                            </span>
                          )}
                          {maxReturnable > 0 && (
                            <span style={{ fontSize: '11px', fontWeight: '800', color: '#166534', background: '#dcfce7', padding: '1px 8px', borderRadius: '4px' }}>
                              {maxReturnable} CONE ON FLOOR
                            </span>
                          )}
                        </div>
                      ) : (
                        <span style={{ fontSize: '13px', fontWeight: '500', color: '#94a3b8' }}>
                          — Click or search to select registered Yarn Item Code to return —
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                      {selectedItemCode && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedItemCode('');
                            setSelectedIssue(null);
                          }}
                          style={{
                            border: 'none',
                            background: '#e2e8f0',
                            borderRadius: '50%',
                            width: '20px',
                            height: '20px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            padding: 0
                          }}
                          title="Clear selection"
                        >
                          <X size={12} color="#475569" />
                        </button>
                      )}
                      <ChevronDown size={18} color="#64748b" style={{ transform: isItemCodeDropdownOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease' }} />
                    </div>
                  </div>

                  {isItemCodeDropdownOpen && (
                    <div
                      className="yarn-dropdown-panel"
                      style={{
                        position: 'absolute',
                        top: 'calc(100% + 6px)',
                        left: 0,
                        right: 0,
                        background: '#ffffff',
                        border: '1.5px solid #cbd5e1',
                        borderRadius: '12px',
                        boxShadow: '0 15px 35px rgba(0,0,0,0.18)',
                        zIndex: 200,
                        padding: '10px',
                        maxHeight: '340px',
                        overflowY: 'auto'
                      }}
                    >
                      <div style={{ position: 'relative', marginBottom: '8px' }}>
                        <input
                          type="text"
                          placeholder="Search by code (e.g. CN00010), yarn name, shade, or pending cones..."
                          value={searchItemCodeQuery}
                          onChange={(e) => setSearchItemCodeQuery(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          autoFocus
                          style={{
                            width: '100%',
                            padding: '9px 12px 9px 34px',
                            borderRadius: '8px',
                            border: '1.5px solid #0284c7',
                            fontSize: '13px',
                            boxSizing: 'border-box',
                            outline: 'none',
                            boxShadow: '0 0 0 3px rgba(2, 132, 199, 0.1)'
                          }}
                        />
                        <Search size={16} color="#0284c7" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
                      </div>

                      <div style={{ maxHeight: '270px', overflowY: 'auto' }}>
                        {filteredItemCodes.length > 0 ? (
                          filteredItemCodes.map(item => {
                            const isSelected = selectedItemCode === item.cone_item_code;
                            const cleanedTitle = cleanYarnTitle(item.cone_material_name);
                            return (
                              <div
                                key={item.cone_item_code}
                                className="yarn-dropdown-row"
                                data-selected={isSelected ? 'true' : 'false'}
                                onClick={() => handleSelectItemCode(item)}
                                style={{
                                  padding: '10px 14px',
                                  borderRadius: '8px',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  backgroundColor: isSelected ? '#e0f2fe' : 'transparent',
                                  borderBottom: '1px solid #f1f5f9',
                                  transition: 'background-color 0.15s ease'
                                }}
                                onMouseEnter={(e) => e.currentTarget.style.backgroundColor = isSelected ? '#e0f2fe' : '#f8fafc'}
                                onMouseLeave={(e) => e.currentTarget.style.backgroundColor = isSelected ? '#e0f2fe' : 'transparent'}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
                                  <span className="yarn-dropdown-code" style={{
                                    fontFamily: 'monospace',
                                    fontWeight: '800',
                                    fontSize: '12px',
                                    color: '#0284c7',
                                    backgroundColor: '#e0f2fe',
                                    padding: '3px 8px',
                                    borderRadius: '6px',
                                    border: '1px solid #bae6fd',
                                    flexShrink: 0
                                  }}>
                                    {item.cone_item_code}
                                  </span>
                                  <div style={{ minWidth: 0, flex: 1 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                      <span className="yarn-dropdown-title" style={{ fontWeight: '800', fontSize: '13px', color: '#0f172a' }}>
                                        {cleanedTitle}
                                      </span>
                                    </div>
                                    <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                                      {item.openIssues?.length > 0 ? `${item.openIssues.length} open issue voucher(s) pending` : 'Ready for return'}
                                    </div>
                                  </div>
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0, marginLeft: '12px' }}>
                                  <span style={{
                                    fontSize: '11px',
                                    fontWeight: '800',
                                    padding: '3px 10px',
                                    borderRadius: '14px',
                                    whiteSpace: 'nowrap',
                                    backgroundColor: item.totalPendingOnFloor > 0 ? '#d1fae5' : '#f1f5f9',
                                    color: item.totalPendingOnFloor > 0 ? '#065f46' : '#64748b',
                                    border: item.totalPendingOnFloor > 0 ? '1px solid #a7f3d0' : '1px solid #e2e8f0'
                                  }}>
                                    {item.totalPendingOnFloor > 0 ? `${item.totalPendingOnFloor} CONE ON FLOOR` : '0 PENDING'}
                                  </span>
                                  {isSelected && <Check size={16} color="#0284c7" />}
                                </div>
                              </div>
                            );
                          })
                        ) : (
                          <div style={{ padding: '16px', textAlign: 'center', color: '#94a3b8', fontSize: '12px' }}>
                            No matching yarn item codes found
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </>
              ) : (
                <>
                  <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12px', fontWeight: '800', marginBottom: '6px', color: '#0f172a' }}>
                    <span>Select Issue Voucher (Original Dispatch Reference) <span style={{ color: '#dc2626' }}>*</span></span>
                    {selectedIssue && (
                      <span style={{ fontSize: '11px', color: '#ea580c', fontWeight: '700' }}>
                        Selected Voucher: <strong style={{ fontFamily: 'monospace' }}>#{selectedIssue.issue_no}</strong>
                      </span>
                    )}
                  </label>

                  <div
                    onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                    style={{
                      padding: '11px 14px',
                      borderRadius: '10px',
                      border: selectedIssue ? '2px solid #ea580c' : '1.5px solid #cbd5e1',
                      background: selectedIssue ? '#fff7ed' : '#ffffff',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      boxShadow: selectedIssue ? '0 0 0 3px rgba(234, 88, 12, 0.12)' : 'none',
                      transition: 'all 0.2s ease',
                      width: '100%',
                      boxSizing: 'border-box'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                      <FileText size={18} color={selectedIssue ? '#ea580c' : '#94a3b8'} style={{ flexShrink: 0 }} />
                      {selectedIssue ? (
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap', minWidth: 0 }}>
                          <span style={{
                            fontFamily: 'monospace',
                            fontWeight: '800',
                            fontSize: '13px',
                            background: '#ea580c',
                            color: '#ffffff',
                            padding: '2px 8px',
                            borderRadius: '6px',
                            flexShrink: 0
                          }}>
                            {selectedIssue.issue_no}
                          </span>
                          <span style={{ fontSize: '14px', fontWeight: '800', color: '#0f172a' }}>
                            {cleanYarnTitle(selectedIssue.cone_material_name)}
                          </span>
                          <span style={{ fontSize: '11.5px', color: '#475569', fontWeight: '600' }}>
                            • Receiver: <strong style={{ color: '#0f172a' }}>{selectedIssue.receiver_name}</strong>
                          </span>
                          <span style={{ fontSize: '11px', fontWeight: '800', color: '#c2410c', background: '#ffedd5', padding: '1px 8px', borderRadius: '4px' }}>
                            Remaining: {selectedIssue.remaining_returnable_pcs} CONE
                          </span>
                        </div>
                      ) : (
                        <span style={{ fontSize: '13px', fontWeight: '500', color: '#94a3b8' }}>
                          — Click or search to select Issue Voucher No to return —
                        </span>
                      )}
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                      {selectedIssue && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            setSelectedIssue(null);
                            setSelectedItemCode('');
                          }}
                          style={{
                            border: 'none',
                            background: '#fed7aa',
                            borderRadius: '50%',
                            width: '20px',
                            height: '20px',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer',
                            padding: 0
                          }}
                          title="Clear selection"
                        >
                          <X size={12} color="#9a3412" />
                        </button>
                      )}
                      <ChevronDown size={18} color="#64748b" style={{ transform: isDropdownOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease' }} />
                    </div>
                  </div>

                  {isDropdownOpen && (
                    <div style={{
                      position: 'absolute',
                      top: 'calc(100% + 6px)',
                      left: 0,
                      right: 0,
                      background: '#ffffff',
                      border: '1.5px solid #cbd5e1',
                      borderRadius: '12px',
                      boxShadow: '0 15px 35px rgba(0,0,0,0.18)',
                      zIndex: 200,
                      padding: '10px',
                      maxHeight: '340px',
                      overflowY: 'auto'
                    }}>
                      <div style={{ position: 'relative', marginBottom: '8px' }}>
                        <input
                          type="text"
                          placeholder="Search by issue no (ISCN...), yarn code, material name, or receiver..."
                          value={searchIssueQuery}
                          onChange={(e) => setSearchIssueQuery(e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          autoFocus
                          style={{
                            width: '100%',
                            padding: '9px 12px 9px 34px',
                            borderRadius: '8px',
                            border: '1.5px solid #ea580c',
                            fontSize: '13px',
                            boxSizing: 'border-box',
                            outline: 'none',
                            boxShadow: '0 0 0 3px rgba(234, 88, 12, 0.1)'
                          }}
                        />
                        <Search size={16} color="#ea580c" style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)' }} />
                      </div>

                      <div style={{ maxHeight: '270px', overflowY: 'auto' }}>
                        {filteredIssues.length > 0 ? (
                          filteredIssues.map(i => {
                            const isSelected = selectedIssue?.id === i.id;
                            const cleanedTitle = cleanYarnTitle(i.cone_material_name);
                            return (
                              <div
                                key={i.id}
                                onClick={() => {
                                  setSelectedIssue(i);
                                  setSelectedItemCode(i.cone_item_code);
                                  setReturnByName(i.receiver_name || '');
                                  setIsDropdownOpen(false);
                                }}
                                style={{
                                  padding: '10px 14px',
                                  borderRadius: '8px',
                                  cursor: 'pointer',
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  backgroundColor: isSelected ? '#ffedd5' : 'transparent',
                                  borderBottom: '1px solid #f1f5f9',
                                  transition: 'background-color 0.15s ease'
                                }}
                                onMouseEnter={(e) => e.currentTarget.style.backgroundColor = isSelected ? '#ffedd5' : '#f8fafc'}
                                onMouseLeave={(e) => e.currentTarget.style.backgroundColor = isSelected ? '#ffedd5' : 'transparent'}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', minWidth: 0, flex: 1 }}>
                                  <span style={{
                                    fontFamily: 'monospace',
                                    fontWeight: '800',
                                    fontSize: '12px',
                                    color: '#ea580c',
                                    backgroundColor: '#fff7ed',
                                    padding: '3px 8px',
                                    borderRadius: '6px',
                                    border: '1px solid #fed7aa',
                                    flexShrink: 0
                                  }}>
                                    {i.issue_no}
                                  </span>
                                  <div style={{ minWidth: 0, flex: 1 }}>
                                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                      <span style={{ fontWeight: '800', fontSize: '13px', color: '#0f172a' }}>
                                        {cleanedTitle}
                                      </span>
                                      <span style={{ fontSize: '11px', color: '#64748b' }}>
                                        • Receiver: <strong style={{ color: '#0f172a' }}>{i.receiver_name}</strong>
                                      </span>
                                    </div>
                                    <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                                      Code: <strong style={{ fontFamily: 'monospace' }}>{i.cone_item_code}</strong> | Originally Issued: {i.issue_cone_pcs} CONE
                                    </div>
                                  </div>
                                </div>

                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0, marginLeft: '12px' }}>
                                  <span style={{
                                    fontSize: '11px',
                                    fontWeight: '800',
                                    padding: '3px 10px',
                                    borderRadius: '14px',
                                    whiteSpace: 'nowrap',
                                    backgroundColor: '#ffedd5',
                                    color: '#c2410c',
                                    border: '1px solid #fed7aa'
                                  }}>
                                    Remaining: {i.remaining_returnable_pcs} CONE
                                  </span>
                                  {isSelected && <Check size={16} color="#ea580c" />}
                                </div>
                              </div>
                            );
                          })
                        ) : (
                          <div style={{ padding: '16px', textAlign: 'center', color: '#94a3b8', fontSize: '12px' }}>
                            {returnableIssues.length === 0 ? 'No open issues with returnable cones found.' : 'No matching issues found.'}
                          </div>
                        )}
                      </div>
                    </div>
                  )}
                </>
              )}
            </div>

            {returnMode !== 'person_wise' && (
            <>
            {/* LOWER SECTION: Standardized Auto-Fetched Details (4 Columns, Exactly 42px height) */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '14px'
            }}>
              {/* Field 1: Auto-Fetched Yarn Material Name */}
              <div>
                <label style={standardLabelStyle}>
                  <span>Yarn Material Name</span>
                  <span style={{ color: '#0284c7', fontSize: '11px', fontWeight: '700', marginLeft: '4px' }}>(Auto-Fetched)</span>
                </label>
                <div style={{
                  ...standardControlStyle,
                  background: (selectedItemCode || selectedIssue) ? '#ffffff' : '#f8fafc',
                  color: (selectedItemCode || selectedIssue) ? '#0f172a' : '#94a3b8',
                  overflow: 'hidden'
                }}>
                  <span
                    style={{
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      fontWeight: (selectedItemCode || selectedIssue) ? '700' : '500',
                      width: '100%'
                    }}
                    title={currentMaterialName}
                  >
                    {(selectedItemCode || selectedIssue) ? (
                      cleanYarnTitle(currentMaterialName || selectedItemCode)
                    ) : (
                      '— Select code / voucher above —'
                    )}
                  </span>
                </div>
              </div>

              {/* Field 2: Cone No & Shade */}
              <div>
                <label style={standardLabelStyle}>
                  <span>Cone No & Shade</span>
                  <span style={{ color: '#0284c7', fontSize: '11px', fontWeight: '700', marginLeft: '4px' }}>(Auto-Fetched)</span>
                </label>
                <div style={{
                  ...standardControlStyle,
                  background: (selectedItemCode || selectedIssue) ? '#ffffff' : '#f8fafc',
                  color: (selectedItemCode || selectedIssue) ? '#0f172a' : '#94a3b8',
                  overflow: 'hidden'
                }}>
                  {(currentMaterial?.cone_no || currentMaterial?.shade) ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap', overflow: 'hidden' }}>
                      {currentMaterial.cone_no && (
                        <span style={{ background: '#f1f5f9', padding: '2px 8px', borderRadius: '4px', fontSize: '11.5px', fontWeight: '700', color: '#334155' }}>
                          Cone: {currentMaterial.cone_no}
                        </span>
                      )}
                      {currentMaterial.shade && (
                        <span style={{ background: '#e0f2fe', color: '#0369a1', padding: '2px 8px', borderRadius: '4px', fontSize: '11.5px', fontWeight: '700' }}>
                          Shade: {currentMaterial.shade}
                        </span>
                      )}
                    </div>
                  ) : (
                    <span style={{ color: '#94a3b8', fontWeight: '500' }}>— None —</span>
                  )}
                </div>
              </div>

              {/* Field 3: Registered Storage Rack / Bin */}
              <div>
                <label style={standardLabelStyle}>
                  <span>Registered Storage Rack</span>
                  <span style={{ color: '#0284c7', fontSize: '11px', fontWeight: '700', marginLeft: '4px' }}>(Auto-Fetched)</span>
                </label>
                <div style={{
                  ...standardControlStyle,
                  background: (selectedItemCode || selectedIssue) ? '#ffffff' : '#f8fafc',
                  color: (selectedItemCode || selectedIssue) ? '#0f172a' : '#94a3b8',
                  overflow: 'hidden'
                }}>
                  {currentMaterial?.location ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      <MapPin size={14} color="#0284c7" style={{ flexShrink: 0 }} />
                      <span style={{ fontWeight: '700', color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {currentMaterial.location}
                      </span>
                    </div>
                  ) : (
                    <span style={{ color: '#94a3b8', fontWeight: '500' }}>— Yarn Store —</span>
                  )}
                </div>
              </div>

              {/* Field 4: Cones Pending on Floor (Returnable Stock) */}
              <div>
                <label style={standardLabelStyle}>
                  <span>Cones Pending on Floor (Max Returnable)</span>
                </label>
                <div style={{
                  ...standardControlStyle,
                  border: maxReturnable > 0 ? '1.5px solid #a7f3d0' : '1.5px solid #cbd5e1',
                  background: maxReturnable > 0 ? '#ecfdf5' : '#f8fafc',
                  justifyContent: 'space-between'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0, overflow: 'hidden' }}>
                    <span style={{
                      fontWeight: '800',
                      fontSize: '13px',
                      color: maxReturnable > 0 ? '#065f46' : '#94a3b8',
                      whiteSpace: 'nowrap'
                    }}>
                      {(selectedItemCode || selectedIssue) ? `${maxReturnable} CONE (FLOOR)` : '0 CONE'}
                    </span>
                  </div>
                  <span style={{
                    fontSize: '10px',
                    fontWeight: '800',
                    color: maxReturnable > 0 ? '#065f46' : '#64748b',
                    background: maxReturnable > 0 ? '#d1fae5' : '#e2e8f0',
                    padding: '2px 6px',
                    borderRadius: '4px',
                    whiteSpace: 'nowrap',
                    flexShrink: 0
                  }}>
                    {maxReturnable > 0 ? 'CAN RETURN' : 'ZERO ON FLOOR'}
                  </span>
                </div>
              </div>
            </div>

            {/* SUB-SECTION: Per-Item Return Quantities, Meter & Condition */}
            <div style={{
              marginTop: '18px',
              paddingTop: '16px',
              borderTop: '1.5px dashed #cbd5e1',
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '14px',
              alignItems: 'end'
            }}>
              {/* Field 1: 2-Box Checkbox Selection */}
              <div>
                <label style={standardLabelStyle}>
                  <span>Return Types (Empty / Partial)</span>
                </label>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', height: '42px' }}>
                  <div
                    className="yarn-return-type-pill"
                    data-active={showEmptyCone ? 'true' : 'false'}
                    onClick={() => {
                      const next = !showEmptyCone;
                      if (!next && !showPartialCone) setShowPartialCone(true);
                      setShowEmptyCone(next);
                    }}
                    style={{
                      height: '42px',
                      padding: '0 8px',
                      borderRadius: '8px',
                      border: showEmptyCone ? '2px solid #16a34a' : '1.5px solid #cbd5e1',
                      background: showEmptyCone ? '#f0fdf4' : '#ffffff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      cursor: 'pointer',
                      userSelect: 'none',
                      boxSizing: 'border-box'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <input
                        type="checkbox"
                        checked={showEmptyCone}
                        onChange={() => { }}
                        style={{ width: '16px', height: '16px', accentColor: '#16a34a', cursor: 'pointer' }}
                      />
                      <span style={{ fontSize: '12px', fontWeight: '800', color: showEmptyCone ? '#166534' : '#64748b' }}>
                        Empty
                      </span>
                    </div>
                    <span style={{
                      fontSize: '10px',
                      fontWeight: '800',
                      padding: '1px 5px',
                      borderRadius: '4px',
                      background: showEmptyCone ? '#dcfce7' : '#f1f5f9',
                      color: showEmptyCone ? '#15803d' : '#94a3b8'
                    }}>
                      {showEmptyCone ? 'ON' : 'OFF'}
                    </span>
                  </div>

                  <div
                    className="yarn-return-type-pill"
                    data-active={showEmptyCone ? 'true' : 'false'}
                    onClick={() => {
                      const next = !showPartialCone;
                      if (!next && !showEmptyCone) setShowEmptyCone(true);
                      setShowPartialCone(next);
                    }}
                    style={{
                      height: '42px',
                      padding: '0 8px',
                      borderRadius: '8px',
                      border: showPartialCone ? '2px solid #0284c7' : '1.5px solid #cbd5e1',
                      background: showPartialCone ? '#f0f9ff' : '#ffffff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      cursor: 'pointer',
                      userSelect: 'none',
                      boxSizing: 'border-box'
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <input
                        type="checkbox"
                        checked={showPartialCone}
                        onChange={() => { }}
                        style={{ width: '16px', height: '16px', accentColor: '#0284c7', cursor: 'pointer' }}
                      />
                      <span style={{ fontSize: '12px', fontWeight: '800', color: showPartialCone ? '#0284c7' : '#64748b' }}>
                        Partial
                      </span>
                    </div>
                    <span style={{
                      fontSize: '10px',
                      fontWeight: '800',
                      padding: '1px 5px',
                      borderRadius: '4px',
                      background: showPartialCone ? '#e0f2fe' : '#f1f5f9',
                      color: showPartialCone ? '#0284c7' : '#94a3b8'
                    }}>
                      {showPartialCone ? 'ON' : 'OFF'}
                    </span>
                  </div>
                </div>
              </div>

              {/* Field 2: Cone PCS Quantity Inputs */}
              <div>
                <div style={{ ...standardLabelStyle, justifyContent: 'space-between' }}>
                  <span>
                    {showEmptyCone && showPartialCone ? 'Cone Return Quantities' : (showEmptyCone ? 'Empty Cone PCS' : 'Partial Cone PCS')} <span style={{ color: '#dc2626' }}>*</span>
                  </span>
                  {maxReturnable > 0 && (
                    <button
                      type="button"
                      onClick={() => {
                        if (showEmptyCone && !showPartialCone) {
                          setEmptyConePcs(String(maxReturnable));
                        } else if (showPartialCone && !showEmptyCone) {
                          setPartialConePcs(String(maxReturnable));
                        } else {
                          const part = parseFloat(partialConePcs) || 0;
                          setEmptyConePcs(String(Math.max(0, maxReturnable - part)));
                        }
                      }}
                      style={{
                        border: 'none',
                        background: '#dcfce7',
                        color: '#15803d',
                        padding: '1px 6px',
                        borderRadius: '4px',
                        fontSize: '10.5px',
                        fontWeight: '800',
                        cursor: 'pointer'
                      }}
                      title="Return all pending cones"
                    >
                      All ({maxReturnable})
                    </button>
                  )}
                </div>
                <div style={{ display: 'flex', gap: '8px', height: '42px' }}>
                  {showEmptyCone && (
                    <div style={{ position: 'relative', flex: 1 }}>
                      <input
                        type="number"
                        step="1"
                        min="0"
                        placeholder="Empty PCS"
                        value={emptyConePcs}
                        onChange={(e) => setEmptyConePcs(e.target.value)}
                        style={{
                          ...standardControlStyle,
                          padding: '0 52px 0 10px',
                          border: '1.5px solid #16a34a',
                          fontWeight: '800',
                          color: '#166534'
                        }}
                      />
                      <span style={{
                        position: 'absolute',
                        right: '6px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        fontSize: '9.5px',
                        fontWeight: '800',
                        color: '#15803d',
                        background: '#dcfce7',
                        padding: '2px 4px',
                        borderRadius: '4px',
                        pointerEvents: 'none'
                      }}>
                        EMPTY
                      </span>
                    </div>
                  )}

                  {showPartialCone && (
                    <div style={{ position: 'relative', flex: 1 }}>
                      <input
                        type="number"
                        step="1"
                        min="0"
                        placeholder="Partial PCS"
                        value={partialConePcs}
                        onChange={(e) => setPartialConePcs(e.target.value)}
                        style={{
                          ...standardControlStyle,
                          padding: '0 56px 0 10px',
                          border: '1.5px solid #0284c7',
                          fontWeight: '800',
                          color: '#0369a1'
                        }}
                      />
                      <span style={{
                        position: 'absolute',
                        right: '6px',
                        top: '50%',
                        transform: 'translateY(-50%)',
                        fontSize: '9.5px',
                        fontWeight: '800',
                        color: '#0284c7',
                        background: '#e0f2fe',
                        padding: '2px 4px',
                        borderRadius: '4px',
                        pointerEvents: 'none'
                      }}>
                        PARTIAL
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Field 3: Meter / Length Presets */}
              <div>
                <label style={{ ...standardLabelStyle, justifyContent: 'space-between' }}>
                  <span>Meter / Length</span>
                  <span style={{ fontSize: '11px', color: '#0284c7', fontWeight: '800' }}>{selectedMeter || '—'}</span>
                </label>
                <div style={{ display: 'flex', gap: '4px', height: '42px', alignItems: 'center' }}>
                  {['10000mtr', '2000mtr', '900mtr'].map((opt) => (
                    <button
                      type="button"
                      key={opt}
                      className="yarn-meter-btn"
                      data-active={meterOption === opt ? 'true' : 'false'}
                      onClick={() => { setMeterOption(opt); setCustomMeter(''); }}
                      style={{
                        flex: 1,
                        height: '42px',
                        padding: '0 2px',
                        borderRadius: '6px',
                        border: meterOption === opt ? '2px solid #0284c7' : '1px solid #cbd5e1',
                        background: meterOption === opt ? '#e0f2fe' : '#ffffff',
                        color: meterOption === opt ? '#0369a1' : '#475569',
                        fontSize: '11px',
                        fontWeight: meterOption === opt ? '800' : '600',
                        cursor: 'pointer',
                        whiteSpace: 'nowrap'
                      }}
                    >
                      {opt}
                    </button>
                  ))}
                  <button
                    type="button"
                    className="yarn-meter-btn"
                    data-active={meterOption === 'manual' ? 'true' : 'false'}
                    onClick={() => setMeterOption('manual')}
                    style={{
                      flex: 1,
                      height: '42px',
                      padding: '0 2px',
                      borderRadius: '6px',
                      border: meterOption === 'manual' ? '2px solid #0284c7' : '1px solid #cbd5e1',
                      background: meterOption === 'manual' ? '#e0f2fe' : '#ffffff',
                      color: meterOption === 'manual' ? '#0369a1' : '#475569',
                      fontSize: '11px',
                      fontWeight: meterOption === 'manual' ? '800' : '600',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                  >
                    Manual
                  </button>
                </div>
                {meterOption === 'manual' && (
                  <input
                    type="text"
                    placeholder="e.g. 5000mtr"
                    value={customMeter}
                    onChange={(e) => setCustomMeter(e.target.value)}
                    style={{
                      marginTop: '6px',
                      width: '100%',
                      height: '36px',
                      padding: '0 10px',
                      borderRadius: '6px',
                      border: '1.5px solid #0284c7',
                      fontSize: '12px',
                      fontWeight: '600',
                      boxSizing: 'border-box'
                    }}
                  />
                )}
              </div>

              {/* Field 4: Material Condition */}
              <div>
                <label style={standardLabelStyle}>
                  <span>Material Condition</span>
                </label>
                <select
                  value={materialCondition}
                  onChange={(e) => setMaterialCondition(e.target.value)}
                  style={standardControlStyle}
                >
                  <option value="Good (Full / Unopened)">Good (Full / Unopened)</option>
                  <option value="Partial Used (Partial Balance)">Partial Used (Partial Balance)</option>
                  <option value="Damaged / Defective">Damaged / Defective</option>
                </select>
              </div>
            </div>

            {/* CARD 1 ACTION BAR: Live Total + Add to Return List Button */}
            <div style={{
              marginTop: '16px',
              paddingTop: '14px',
              borderTop: '1px solid #e2e8f0',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <span style={{ fontSize: '13px', fontWeight: '800', color: '#475569' }}>
                  Ready to Stage:
                </span>
                <span style={{
                  fontSize: '13.5px',
                  fontWeight: '900',
                  color: totalReturnCalculated > 0 ? '#15803d' : '#64748b',
                  background: totalReturnCalculated > 0 ? '#dcfce7' : '#f1f5f9',
                  padding: '3px 10px',
                  borderRadius: '6px',
                  border: totalReturnCalculated > 0 ? '1px solid #bbf7d0' : '1px solid #cbd5e1'
                }}>
                  {totalReturnCalculated > 0 ? `+${totalReturnCalculated} CONE` : '0 CONE'}
                </span>
                {maxReturnable > 0 && totalReturnCalculated > 0 && (
                  <span style={{ fontSize: '11.5px', color: '#64748b' }}>
                    (Floor Remaining: <strong>{Math.max(0, maxReturnable - totalReturnCalculated)}</strong>)
                  </span>
                )}
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                {(selectedItemCode || selectedIssue) && (
                  <button
                    type="button"
                    onClick={() => {
                      setSelectedItemCode('');
                      setSelectedIssue(null);
                      setSearchItemCodeQuery('');
                      setSearchIssueQuery('');
                      setEmptyConePcs('');
                      setPartialConePcs('');
                    }}
                    style={{
                      height: '42px',
                      padding: '0 14px',
                      borderRadius: '8px',
                      border: '1.5px solid #cbd5e1',
                      background: '#ffffff',
                      color: '#64748b',
                      fontSize: '12.5px',
                      fontWeight: '700',
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px'
                    }}
                  >
                    <RotateCcw size={14} />
                    <span>Clear Item</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={handleStageReturnItem}
                  disabled={(!selectedItemCode && !selectedIssue) || totalReturnCalculated <= 0}
                  style={{
                    height: '42px',
                    padding: '0 22px',
                    borderRadius: '8px',
                    border: 'none',
                    background: ((selectedItemCode || selectedIssue) && totalReturnCalculated > 0)
                      ? 'linear-gradient(135deg, #059669 0%, #16a34a 100%)'
                      : '#cbd5e1',
                    color: '#ffffff',
                    fontSize: '13.5px',
                    fontWeight: '800',
                    cursor: ((selectedItemCode || selectedIssue) && totalReturnCalculated > 0) ? 'pointer' : 'not-allowed',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '7px',
                    boxShadow: ((selectedItemCode || selectedIssue) && totalReturnCalculated > 0) ? '0 3px 10px rgba(16, 185, 129, 0.3)' : 'none',
                    transition: 'all 0.15s ease'
                  }}
                  title="Add selected item to staging list and prepare next item"
                >
                  <Plus size={17} />
                  <span>+ Add to Return List</span>
                </button>
              </div>
            </div>
            </>
            )}
          </div>

          {/* ── SECTION 2: PACKING LIST ITEMS / STAGED RETURN CONES (MATCHING ISSUE DESIGN) ── */}
          <div
            className="yarn-staged-card"
            style={{
              background: '#ffffff',
              border: '1.5px solid #f59e0b',
              borderRadius: '12px',
              padding: '18px',
              marginBottom: '20px',
              boxShadow: '0 4px 12px rgba(245, 158, 11, 0.08)'
            }}
          >
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '12px',
              marginBottom: '14px',
              borderBottom: '1px solid #fed7aa',
              paddingBottom: '12px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '34px',
                  height: '34px',
                  borderRadius: '8px',
                  background: '#fef3c7',
                  color: '#b45309',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <ShoppingBag size={18} />
                </div>
                <div>
                  <h2 style={{ fontSize: '1.15rem', fontWeight: '800', margin: 0, color: '#0f172a' }}>
                    Staged Return Cones / Return Packing List
                  </h2>
                  <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748b' }}>
                    {stagedItems.length} {stagedItems.length === 1 ? 'item' : 'items'} staged ready for store restock
                  </p>
                </div>
              </div>

              {stagedItems.length > 0 && (
                <button
                  type="button"
                  onClick={handleClearStaging}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 12px',
                    borderRadius: '7px',
                    border: '1px solid #fecaca',
                    background: '#fef2f2',
                    color: '#b91c1c',
                    fontSize: '12px',
                    fontWeight: '700',
                    cursor: 'pointer'
                  }}
                >
                  <RotateCcw size={13} />
                  <span>Clear All Staged</span>
                </button>
              )}
            </div>

            {/* 4 Mini KPI Cards */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '10px',
              marginBottom: '14px'
            }}>
              <div className="yarn-staged-kpi kpi-neutral" style={{ background: '#f8fafc', padding: '10px 14px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '11px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Items Staged</div>
                <div className="yarn-staged-kpi-val" style={{ fontSize: '18px', fontWeight: '900', color: '#0f172a', marginTop: '2px' }}>{totalStagedItems} Items</div>
              </div>
              <div className="yarn-staged-kpi kpi-green" style={{ background: '#ecfdf5', padding: '10px 14px', borderRadius: '8px', border: '1px solid #a7f3d0' }}>
                <div style={{ fontSize: '11px', fontWeight: '700', color: '#166534', textTransform: 'uppercase' }}>Total Return Cones</div>
                <div className="yarn-staged-kpi-val" style={{ fontSize: '18px', fontWeight: '900', color: '#15803d', marginTop: '2px' }}>+{totalStagedCones} CONE</div>
              </div>
              <div className="yarn-staged-kpi kpi-green" style={{ background: '#f0fdf4', padding: '10px 14px', borderRadius: '8px', border: '1px solid #bbf7d0' }}>
                <div style={{ fontSize: '11px', fontWeight: '700', color: '#15803d', textTransform: 'uppercase' }}>Empty Cones (Spool)</div>
                <div className="yarn-staged-kpi-val" style={{ fontSize: '18px', fontWeight: '900', color: '#166534', marginTop: '2px' }}>{totalStagedEmpty} PCS</div>
              </div>
              <div className="yarn-staged-kpi kpi-blue" style={{ background: '#eff6ff', padding: '10px 14px', borderRadius: '8px', border: '1px solid #bfdbfe' }}>
                <div style={{ fontSize: '11px', fontWeight: '700', color: '#1e40af', textTransform: 'uppercase' }}>Partial Cones (Thread)</div>
                <div className="yarn-staged-kpi-val" style={{ fontSize: '18px', fontWeight: '900', color: '#1d4ed8', marginTop: '2px' }}>{totalStagedPartial} PCS</div>
              </div>
            </div>

            {/* Staged Table with Amber Header and #FFEEB3 / White alternating rows */}
            <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', border: '1.5px solid #f59e0b', borderRadius: '10px' }}>
              <table className="yarn-staged-table" style={{ width: '100%', minWidth: '940px', borderCollapse: 'collapse', textAlign: 'left', fontSize: '12px' }}>
                <thead>
                  <tr style={{
                    background: 'linear-gradient(180deg, #fef3c7 0%, #fde68a 100%)',
                    color: '#78350f',
                    borderBottom: '2px solid #f59e0b',
                    fontWeight: '800',
                    letterSpacing: '0.5px',
                    fontSize: '11px',
                    textTransform: 'uppercase'
                  }}>
                    <th style={{ padding: '8px 10px', borderRight: '1px solid #fed7aa', width: '36px', textAlign: 'center', whiteSpace: 'nowrap' }}>#</th>
                    <th style={{ padding: '8px 10px', borderRight: '1px solid #fed7aa', width: '110px', whiteSpace: 'nowrap' }}>Yarn Item Code</th>
                    <th style={{ padding: '8px 12px', borderRight: '1px solid #fed7aa', whiteSpace: 'nowrap' }}>Material Name</th>
                    <th style={{ padding: '8px 10px', borderRight: '1px solid #fed7aa', whiteSpace: 'nowrap' }}>Colour / Shade</th>
                    <th style={{ padding: '8px 10px', borderRight: '1px solid #fed7aa', textAlign: 'center', whiteSpace: 'nowrap' }}>Meter / Size</th>
                    <th style={{ padding: '8px 10px', borderRight: '1px solid #fed7aa', whiteSpace: 'nowrap' }}>Condition</th>
                    <th style={{ padding: '8px 10px', borderRight: '1px solid #fed7aa', textAlign: 'center', whiteSpace: 'nowrap' }}>Empty Cones</th>
                    <th style={{ padding: '8px 10px', borderRight: '1px solid #fed7aa', textAlign: 'center', whiteSpace: 'nowrap' }}>Partial Cones</th>
                    <th style={{ padding: '8px 10px', borderRight: '1px solid #fed7aa', textAlign: 'center', background: '#fef08a', whiteSpace: 'nowrap' }}>Total Return</th>
                    <th style={{ padding: '8px 10px', textAlign: 'center', width: '60px', whiteSpace: 'nowrap' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {stagedItems.length === 0 ? (
                    <tr>
                      <td className="yarn-staged-empty-td" colSpan={10} style={{ padding: '36px 16px', textAlign: 'center', background: '#ffffff', color: '#64748b' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                          <Package size={32} color="#cbd5e1" />
                          <div style={{ fontSize: '13.5px', fontWeight: '700', color: '#475569' }}>
                            No yarn items staged in return list yet
                          </div>
                          <div style={{ fontSize: '12px', color: '#94a3b8', maxWidth: '420px' }}>
                            Use the selector bar above to choose a yarn code, enter quantity, then click <strong>"+ Add to Return List"</strong>.
                          </div>
                        </div>
                      </td>
                    </tr>
                  ) : (
                    stagedItems.map((item, idx) => {
                      const isEven = idx % 2 === 0;
                      const rowBg = isEven ? '#ffffff' : '#FFEEB3';
                      return (
                        <tr
                          key={item.id}
                          style={{
                            background: rowBg,
                            borderBottom: '1px solid #fed7aa',
                            transition: 'background 0.15s ease'
                          }}
                          onMouseEnter={(e) => { e.currentTarget.style.background = '#fef08a'; }}
                          onMouseLeave={(e) => { e.currentTarget.style.background = rowBg; }}
                        >
                          <td style={{ padding: '8px 10px', borderRight: '1px solid #fed7aa', textAlign: 'center', fontWeight: '800', color: '#78350f', whiteSpace: 'nowrap' }}>
                            {idx + 1}
                          </td>
                          <td style={{ padding: '8px 10px', borderRight: '1px solid #fed7aa', whiteSpace: 'nowrap' }}>
                            <span style={{
                              background: '#0284c7',
                              color: '#fff',
                              fontWeight: '800',
                              fontSize: '11.5px',
                              padding: '2px 7px',
                              borderRadius: '5px',
                              fontFamily: 'monospace'
                            }}>
                              {item.cone_item_code}
                            </span>
                          </td>
                          <td style={{ padding: '8px 12px', borderRight: '1px solid #fed7aa', fontWeight: '700', color: '#0f172a', whiteSpace: 'nowrap' }}>
                            {item.cone_material_name}
                          </td>
                          <td style={{ padding: '8px 10px', borderRight: '1px solid #fed7aa', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'flex', gap: '5px', flexWrap: 'wrap' }}>
                              {item.cone_no && <span style={{ background: '#e0f2fe', color: '#0369a1', padding: '1px 5px', borderRadius: '4px', fontSize: '11px', fontWeight: '700' }}>Cone: {item.cone_no}</span>}
                              {item.shade && <span style={{ background: '#fef3c7', color: '#92400e', padding: '1px 5px', borderRadius: '4px', fontSize: '11px', fontWeight: '700' }}>Shade: {item.shade}</span>}
                              {!item.cone_no && !item.shade && '—'}
                            </div>
                          </td>
                          <td style={{ padding: '8px 10px', borderRight: '1px solid #fed7aa', textAlign: 'center', fontWeight: '700', color: '#0369a1', whiteSpace: 'nowrap' }}>
                            {item.meter || '—'}
                          </td>
                          <td style={{ padding: '8px 10px', borderRight: '1px solid #fed7aa', whiteSpace: 'nowrap', fontSize: '11.5px', color: '#475569' }}>
                            {item.material_condition || 'Good'}
                          </td>
                          <td style={{ padding: '8px 10px', borderRight: '1px solid #fed7aa', textAlign: 'center', fontWeight: '800', color: '#16a34a', whiteSpace: 'nowrap' }}>
                            {item.empty_cone_pcs || 0} PCS
                          </td>
                          <td style={{ padding: '8px 10px', borderRight: '1px solid #fed7aa', textAlign: 'center', fontWeight: '800', color: '#1d4ed8', whiteSpace: 'nowrap' }}>
                            {item.partial_cone_pcs || 0} PCS
                          </td>
                          <td style={{ padding: '8px 10px', borderRight: '1px solid #fed7aa', textAlign: 'center', fontWeight: '900', color: '#15803d', fontSize: '13px', whiteSpace: 'nowrap' }}>
                            +{item.return_cone_pcs} <span style={{ fontSize: '10px' }}>CONE</span>
                          </td>
                          <td style={{ padding: '8px 10px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                            <button
                              type="button"
                              onClick={() => handleRemoveStagedItem(item.id)}
                              style={{
                                border: 'none',
                                background: '#fee2e2',
                                color: '#b91c1c',
                                borderRadius: '6px',
                                width: '28px',
                                height: '28px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: 'pointer'
                              }}
                              title="Remove item from staging"
                            >
                              <Trash2 size={14} />
                            </button>
                          </td>
                        </tr>
                      );
                    })
                  )}
                </tbody>
                {stagedItems.length > 0 && (
                  <tfoot>
                    <tr style={{ background: '#fef3c7', fontWeight: '800', borderTop: '2px solid #f59e0b', color: '#78350f' }}>
                      <td colSpan={6} style={{ padding: '8px 12px', textAlign: 'right' }}>
                        TOTAL SUMMARY:
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'center', color: '#166534' }}>
                        {totalStagedEmpty} PCS
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'center', color: '#1d4ed8' }}>
                        {totalStagedPartial} PCS
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'center', color: '#15803d', fontSize: '13px' }}>
                        +{totalStagedCones} CONE
                      </td>
                      <td></td>
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          </div>

          {/* ── SECTION 3: RETURN VOUCHER ALLOCATION & STORE RECEIVING DETAILS ── */}
          <div className="yarn-section-box" style={{
            background: '#f8fafc',
            padding: '20px',
            borderRadius: '12px',
            border: '1px solid #e2e8f0',
            marginBottom: '20px'
          }}>
            <div style={{
              fontSize: '13px',
              fontWeight: '800',
              textTransform: 'uppercase',
              color: 'var(--text-main, #334155)',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              marginBottom: '14px'
            }}>
              <User size={16} color="#ea580c" />
              <span>Return Voucher Allocation & Store Receiving Details</span>
            </div>

            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '14px',
              marginBottom: '16px'
            }}>
              {/* Row 1, Col 1: Returned By */}
              <div>
                <label style={standardLabelStyle}>
                  <span>Returned By (Staff / Floor Incharge) <span style={{ color: '#dc2626' }}>*</span></span>
                </label>
                <StaffAutoSuggestInput
                  value={returnByName}
                  onChange={setReturnByName}
                  placeholder="Name of person returning yarn"
                  required={true}
                  suggestions={returnBySuggestions}
                  localStorageKey="yarn_receiver_suggestions"
                  listId="yarn-return-by-datalist"
                  className=""
                  style={standardControlStyle}
                />
              </div>

              {/* Row 1, Col 2: Received By */}
              <div>
                <label style={standardLabelStyle}>
                  <span>Received By (Store Keeper) <span style={{ color: '#dc2626' }}>*</span></span>
                </label>
                <StaffAutoSuggestInput
                  value={receivedBy}
                  onChange={setReceivedBy}
                  placeholder="Store person accepting cones"
                  required={true}
                  suggestions={receivedBySuggestions}
                  localStorageKey="yarn_issuer_suggestions"
                  listId="yarn-return-received-by-datalist"
                  className=""
                  style={standardControlStyle}
                />
              </div>

              {/* Row 1, Col 3: Return Warehouse Location */}
              <div>
                <div style={{ ...standardLabelStyle, justifyContent: 'space-between' }}>
                  <span>Return Warehouse Location <span style={{ color: '#dc2626' }}>*</span></span>
                  {currentMaterial?.location && returnLocation !== currentMaterial.location && (
                    <button
                      type="button"
                      onClick={() => setReturnLocation(currentMaterial.location)}
                      style={{
                        border: 'none',
                        background: '#e0f2fe',
                        color: '#0369a1',
                        padding: '1px 6px',
                        borderRadius: '4px',
                        fontSize: '10.5px',
                        fontWeight: '700',
                        cursor: 'pointer'
                      }}
                      title="Click to use registered location"
                    >
                      Default Rack
                    </button>
                  )}
                </div>
                <SearchableLocationSelect
                  locations={locationOptions}
                  value={returnLocation}
                  onChange={setReturnLocation}
                  placeholder="-- Select Warehouse Rack --"
                  allowCustom={true}
                  buttonStyle={{
                    height: '42px',
                    minHeight: '42px',
                    borderRadius: '8px',
                    border: '1.5px solid var(--border-color, #cbd5e1)',
                    fontSize: '13px',
                    fontWeight: '600',
                    color: 'var(--text-main, #0f172a)',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              {/* Row 1, Col 4: Return Date */}
              <div>
                <label style={standardLabelStyle}>
                  <span>Return Date <span style={{ color: '#dc2626' }}>*</span></span>
                </label>
                <input
                  type="date"
                  value={returnDate}
                  onChange={(e) => setReturnDate(e.target.value)}
                  style={standardControlStyle}
                  required
                />
              </div>

              {/* Row 2: Remarks / Reason */}
              <div style={{ gridColumn: '1 / -1' }}>
                <label style={standardLabelStyle}>
                  <span>Remarks / Reason (Applied to Return Voucher)</span>
                </label>
                <input
                  type="text"
                  placeholder="Optional notes e.g. Production lot completed, leftover cones restocked"
                  value={remarks}
                  onChange={(e) => setRemarks(e.target.value)}
                  style={standardControlStyle}
                />
              </div>
            </div>

            {/* Submit Action Buttons */}
            <div style={{
              display: 'flex',
              justifyContent: 'flex-end',
              gap: '12px',
              borderTop: '1px solid var(--border-color, #e2e8f0)',
              paddingTop: '16px'
            }}>
              <button
                type="button"
                className="yarn-reset-btn"
                onClick={() => {
                  setSelectedIssue(null);
                  setSelectedItemCode('');
                  setReturnByName('');
                  setShowEmptyCone(true);
                  setShowPartialCone(false);
                  setEmptyConePcs('');
                  setPartialConePcs('');
                  setReturnLocation('');
                  setRemarks('');
                  setStagedItems([]);
                }}
                style={{
                  height: '42px',
                  padding: '0 20px',
                  borderRadius: '8px',
                  border: '1.5px solid #cbd5e1',
                  background: '#ffffff',
                  fontSize: '13px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  color: '#64748b',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <RotateCcw size={15} />
                <span>Reset All</span>
              </button>

              <button
                type="submit"
                disabled={isSubmitting || (stagedItems.length === 0 && (!selectedIssue && !selectedItemCode || totalReturnCalculated <= 0))}
                style={{
                  height: '42px',
                  padding: '0 26px',
                  borderRadius: '8px',
                  border: 'none',
                  background: (stagedItems.length > 0 || ((selectedIssue || selectedItemCode) && totalReturnCalculated > 0))
                    ? 'linear-gradient(135deg, #0284c7 0%, #ea580c 100%)'
                    : '#cbd5e1',
                  color: '#ffffff',
                  fontSize: '13.5px',
                  fontWeight: '800',
                  cursor: (isSubmitting || (stagedItems.length === 0 && (!selectedIssue && !selectedItemCode || totalReturnCalculated <= 0))) ? 'not-allowed' : 'pointer',
                  boxShadow: (stagedItems.length > 0 || ((selectedIssue || selectedItemCode) && totalReturnCalculated > 0)) ? '0 4px 12px rgba(2, 132, 199, 0.25)' : 'none',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px'
                }}
              >
                <RotateCcw size={16} />
                <span>
                  {isSubmitting
                    ? 'Recording Return...'
                    : `Confirm & Record Return All (${totalStagedCones || totalReturnCalculated || 0} CONE • ${totalStagedItems || (totalReturnCalculated > 0 ? 1 : 0)} Items)`
                  }
                </span>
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

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ position: 'relative', width: '260px' }}>
              <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input
                type="text"
                placeholder="Search return no, issue no, code..."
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

            <button
              onClick={handleDownloadPDFReturnAudit}
              disabled={!displayedReturns.length}
              className="yarn-touch-btn"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 14px',
                borderRadius: '8px',
                border: '1.5px solid #1e293b',
                background: '#0f172a',
                color: '#ffffff',
                fontSize: '12px',
                fontWeight: '700',
                cursor: displayedReturns.length ? 'pointer' : 'not-allowed',
                opacity: displayedReturns.length ? 1 : 0.6,
                boxShadow: '0 1px 3px rgba(15, 23, 42, 0.2)',
                whiteSpace: 'nowrap'
              }}
              title="Download Print-Ready Black & White PDF with all return details"
            >
              <FileText size={14} />
              <span>PDF Download</span>
            </button>

            <button
              onClick={handleExportStyledReturnAuditExcel}
              disabled={!displayedReturns.length}
              className="yarn-touch-btn"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 14px',
                borderRadius: '8px',
                border: '1.5px solid #d97706',
                background: '#fffbeb',
                color: '#b45309',
                fontSize: '12px',
                fontWeight: '700',
                cursor: displayedReturns.length ? 'pointer' : 'not-allowed',
                opacity: displayedReturns.length ? 1 : 0.6,
                boxShadow: '0 1px 3px rgba(217, 119, 6, 0.1)',
                whiteSpace: 'nowrap'
              }}
              title="Download formatted Excel report with #FFEEB3 & White color scheme"
            >
              <Download size={14} />
              <span>Export Return Audit</span>
            </button>
          </div>
        </div>

        <div className="yarn-tablet-table-wrapper">
          <table className="yarn-staged-table" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: 'linear-gradient(180deg, #fef3c7 0%, #fde68a 100%)', borderBottom: '2px solid #f59e0b', color: '#78350f', fontSize: '11.5px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                <th style={{ padding: '10px 12px', width: '36px', textAlign: 'center', borderRight: '1px solid #fde68a' }}>#</th>
                <th style={{ padding: '10px 12px', borderRight: '1px solid #fde68a' }}>Return No</th>
                <th style={{ padding: '10px 12px', borderRight: '1px solid #fde68a' }}>Issue No (Ref)</th>
                <th style={{ padding: '10px 12px', borderRight: '1px solid #fde68a' }}>Yarn Item Code</th>
                <th style={{ padding: '10px 12px', borderRight: '1px solid #fde68a' }}>Yarn Material Name</th>
                <th style={{ padding: '10px 12px', borderRight: '1px solid #fde68a' }}>Return Date</th>
                <th style={{ padding: '10px 12px', textAlign: 'right', borderRight: '1px solid #fde68a' }}>Originally Issued</th>
                <th style={{ padding: '10px 12px', textAlign: 'right', borderRight: '1px solid #fde68a' }}>Total Returned</th>
                <th style={{ padding: '10px 12px', borderRight: '1px solid #fde68a' }}>Empty / Partial Breakdown</th>
                <th style={{ padding: '10px 12px', borderRight: '1px solid #fde68a' }}>Returned By</th>
                <th style={{ padding: '10px 12px', borderRight: '1px solid #fde68a' }}>Received By</th>
                <th style={{ padding: '10px 12px', borderRight: '1px solid #fde68a' }}>Condition</th>
                <th style={{ padding: '10px 12px', textAlign: 'center' }}>Receipt</th>
              </tr>
            </thead>
            <tbody>
              {displayedReturns.length > 0 ? (
                displayedReturns.map((r, idx) => (
                  <tr
                    key={r.id || idx}
                    style={{
                      background: idx % 2 === 0 ? '#ffffff' : '#FFEEB3',
                      borderBottom: '1px solid #fed7aa',
                      transition: 'background-color 0.15s ease'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#fef08a'}
                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = idx % 2 === 0 ? '#ffffff' : '#FFEEB3'}
                  >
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

      {/* ── PRINT RETURN SLIP MODAL (SUPPORTS SINGLE & BATCH RETURNS) ── */}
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
            maxWidth: printSlipModal.isBatch ? '680px' : '520px',
            maxHeight: '90vh',
            overflowY: 'auto',
            boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
            border: '1px solid var(--border-color, #e2e8f0)',
            padding: '24px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: '800', color: '#ea580c' }}>
                {printSlipModal.isBatch
                  ? `Batch Cone Return Receipt Generated (${printSlipModal.items?.length || 0} Items)`
                  : 'Cone Return Receipt Generated'}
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
                <span style={{ fontSize: '12px', color: '#64748b' }}>Return Number(s)</span>
                <span style={{ fontFamily: 'monospace', fontWeight: '800', color: '#ea580c', maxWidth: '320px', textAlign: 'right', wordBreak: 'break-all' }}>
                  {printSlipModal.return_no}
                </span>
              </div>
              {printSlipModal.issue_no && (
                <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                  <span style={{ fontSize: '12px', color: '#64748b' }}>Reference Issue No</span>
                  <span style={{ fontFamily: 'monospace', fontWeight: '800', color: '#4f46e5', maxWidth: '320px', textAlign: 'right' }}>
                    {printSlipModal.issue_no}
                  </span>
                </div>
              )}
              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '12px', color: '#64748b' }}>Total Cones Returned</span>
                <span style={{ fontWeight: '900', color: '#ea580c', fontSize: '16px' }}>
                  +{printSlipModal.total_cones || printSlipModal.return_cone_pcs} CONE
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

              {/* Multi-Item Items Table in Modal */}
              {printSlipModal.isBatch && printSlipModal.items && (
                <div style={{ margin: '14px 0', maxHeight: '180px', overflowY: 'auto', border: '1px solid #fed7aa', borderRadius: '8px' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11.5px', textAlign: 'left', background: '#fff' }}>
                    <thead>
                      <tr style={{ background: '#fef3c7', color: '#78350f', borderBottom: '1px solid #fed7aa', fontWeight: '800', fontSize: '10.5px' }}>
                        <th style={{ padding: '6px 8px', textAlign: 'center' }}>#</th>
                        <th style={{ padding: '6px 8px' }}>Return No</th>
                        <th style={{ padding: '6px 8px' }}>Item Code</th>
                        <th style={{ padding: '6px 8px' }}>Material</th>
                        <th style={{ padding: '6px 8px', textAlign: 'center' }}>Empty</th>
                        <th style={{ padding: '6px 8px', textAlign: 'center' }}>Partial</th>
                        <th style={{ padding: '6px 8px', textAlign: 'right' }}>Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {printSlipModal.items.map((it, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '5px 8px', textAlign: 'center', color: '#94a3b8' }}>{idx + 1}</td>
                          <td style={{ padding: '5px 8px', fontFamily: 'monospace', fontWeight: '700', color: '#ea580c' }}>{it.return_no}</td>
                          <td style={{ padding: '5px 8px', fontFamily: 'monospace', fontWeight: '700', color: '#0284c7' }}>{it.cone_item_code}</td>
                          <td style={{ padding: '5px 8px', fontWeight: '700' }}>{it.cone_material_name}</td>
                          <td style={{ padding: '5px 8px', textAlign: 'center', color: '#166534', fontWeight: '700' }}>{it.empty_cone_pcs || 0}</td>
                          <td style={{ padding: '5px 8px', textAlign: 'center', color: '#1d4ed8', fontWeight: '700' }}>{it.partial_cone_pcs || 0}</td>
                          <td style={{ padding: '5px 8px', textAlign: 'right', fontWeight: '900', color: '#15803d' }}>+{it.return_cone_pcs}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                <span style={{ fontSize: '12px', color: '#64748b' }}>Returned By (Floor)</span>
                <span style={{ fontWeight: '700' }}>{printSlipModal.receiver_name || printSlipModal.returned_by}</span>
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
