import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  Upload, Search, RefreshCw, CheckCircle2, AlertCircle, ChevronDown,
  Clock, User, Send, Building, FileText, QrCode, Printer, X, Disc, Building2,
  RotateCcw, ShieldCheck, Package, Layers, Sparkles, Check, Download,
  Plus, Trash2, ListPlus, ShoppingBag, ArrowRight
} from 'lucide-react';
import SmartSelectWithManual from '../SmartSelectWithManual';
import StaffAutoSuggestInput from './StaffAutoSuggestInput';
import { getBackendUrl } from '../../utils/api';

export default function IssueConeView({ currentUser }) {
  // Available cone materials for issuing
  const [materials, setMaterials] = useState([]);
  const [loadingMaterials, setLoadingMaterials] = useState(false);

  // Multi-Item Staging List
  const [stagedItems, setStagedItems] = useState([]);

  // Staging Form Fields (Single Item Selection)
  const [selectedMaterial, setSelectedMaterial] = useState(null);
  const [issueConePcs, setIssueConePcs] = useState('');

  // Voucher Floor Allocation Fields (Common for the whole issue voucher)
  const [receiverName, setReceiverName] = useState('');
  const [issueName, setIssueName] = useState(() => currentUser?.name || 'Store Person');
  const [departmentLocation, setDepartmentLocation] = useState('');
  const [supervisorName, setSupervisorName] = useState('');
  const [remarks, setRemarks] = useState('');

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

  const totalMeterDispatched = useMemo(() => {
    const num = parseFloat(selectedMeter.replace(/[^0-9.]/g, ''));
    const pcs = parseFloat(issueConePcs) || 0;
    if (!isNaN(num) && pcs > 0) {
      return `${(num * pcs).toLocaleString('en-IN')} mtr`;
    }
    return pcs > 0 && selectedMeter ? `${pcs} cones @ ${selectedMeter}` : '—';
  }, [issueConePcs, selectedMeter]);

  // Dropdown search for materials
  const [searchMaterialQuery, setSearchMaterialQuery] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);
  const matDropdownRef = useRef(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (matDropdownRef.current && !matDropdownRef.current.contains(e.target)) {
        setIsDropdownOpen(false);
      }
    };
    if (isDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isDropdownOpen]);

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

  // Extract shade from record helper
  const extractShade = (i) => {
    if (!i) return '';
    if (i.shade && String(i.shade).trim()) return String(i.shade).trim();
    const raw = i.cone_material_name || i.material_name || '';
    const m = raw.match(/\(Shade:\s*([^)]+)\)/i);
    if (m && m[1]) return m[1].trim();
    return '';
  };

  // Distinct shade badge styling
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

  // Standardized UI Dimensions and Typography across form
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
    height: '42px',
    minHeight: '42px',
    maxHeight: '42px',
    padding: '0 12px',
    borderRadius: '8px',
    border: '1.5px solid #cbd5e1',
    fontSize: '13px',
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

  // Issue History Table
  const [issues, setIssues] = useState([]);
  const [loadingIssues, setLoadingIssues] = useState(false);
  const [historySearch, setHistorySearch] = useState('');

  // Printable Issue Slip Modal
  const [printSlipModal, setPrintSlipModal] = useState(null);

  // Fetch cone materials with live stock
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

  // Fetch issue history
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
      console.warn('Failed to fetch cone issues:', err);
    } finally {
      setLoadingIssues(false);
    }
  }, []);

  // Fetch backend staff recommendations
  const [backendStaff, setBackendStaff] = useState({ receivers: [], supervisors: [], issuers: [] });
  const fetchStaffSuggestions = useCallback(async () => {
    try {
      const res = await fetch(`${getBackendUrl()}/api/cone/staff-suggestions`);
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setBackendStaff({
            receivers: data.receivers || [],
            supervisors: data.supervisors || [],
            issuers: data.issuers || []
          });
        }
      }
    } catch (_) { }
  }, []);

  useEffect(() => {
    fetchMaterials();
    fetchIssues();
    fetchStaffSuggestions();
  }, [fetchMaterials, fetchIssues, fetchStaffSuggestions]);

  // Derived unique suggestions for Receiver Name
  const receiverSuggestions = useMemo(() => {
    const fromIssues = (issues || []).map(i => i.receiver_name).filter(Boolean);
    const defaults = ['AYUSH', 'SONU', 'SANJAY', 'MONU', 'ROHIT', 'VINAY', 'VIKAS'];
    const seen = new Set();
    const result = [];
    [...(backendStaff.receivers || []), ...fromIssues, ...defaults].forEach(name => {
      const clean = String(name || '').trim();
      if (!clean) return;
      const k = clean.toUpperCase();
      if (!seen.has(k)) {
        seen.add(k);
        result.push(clean);
      }
    });
    return result;
  }, [backendStaff.receivers, issues]);

  // Derived unique suggestions for Supervisor Name
  const supervisorSuggestions = useMemo(() => {
    const fromIssues = (issues || []).map(i => i.supervisor_name || i.material_cone_detail).filter(Boolean);
    const defaults = ['SONU', 'SANJAY', 'ROHIT', 'MONU', 'VINAY', 'AYUSH', 'SURINDER'];
    const seen = new Set();
    const result = [];
    [...(backendStaff.supervisors || []), ...fromIssues, ...defaults].forEach(name => {
      const clean = String(name || '').trim();
      if (!clean) return;
      const k = clean.toUpperCase();
      if (!seen.has(k)) {
        seen.add(k);
        result.push(clean);
      }
    });
    return result;
  }, [backendStaff.supervisors, issues]);

  // Derived unique suggestions for Issuer Name (Store Keeper)
  const issuerSuggestions = useMemo(() => {
    const fromIssues = (issues || []).map(i => i.issue_name).filter(Boolean);
    const defaults = [currentUser?.name || 'yarn', 'Store Person', 'Admin'];
    const seen = new Set();
    const result = [];
    [...(backendStaff.issuers || []), ...fromIssues, ...defaults].forEach(name => {
      const clean = String(name || '').trim();
      if (!clean) return;
      const k = clean.toUpperCase();
      if (!seen.has(k)) {
        seen.add(k);
        result.push(clean);
      }
    });
    return result;
  }, [backendStaff.issuers, issues, currentUser]);

  // Filter materials for dropdown
  const filteredMaterials = useMemo(() => {
    if (!searchMaterialQuery.trim()) return materials;
    const q = searchMaterialQuery.toLowerCase().trim();
    return materials.filter(m =>
      (m.cone_item_code || '').toLowerCase().includes(q) ||
      (m.cone_material_name || '').toLowerCase().includes(q) ||
      (m.item_name || '').toLowerCase().includes(q) ||
      (m.shade || '').toLowerCase().includes(q) ||
      (m.cone_no || '').toLowerCase().includes(q) ||
      (m.supplier_name || '').toLowerCase().includes(q)
    );
  }, [materials, searchMaterialQuery]);

  // Live available stock of selected material
  const currentAvailableStock = useMemo(() => {
    if (!selectedMaterial) return 0;
    // Find latest stock in materials state
    const matched = materials.find(m => m.cone_item_code === selectedMaterial.cone_item_code);
    return matched ? parseFloat(matched.available_cone_pcs) || 0 : 0;
  }, [selectedMaterial, materials]);

  // Totals across all staged items
  const totalStagedItems = stagedItems.length;

  const totalStagedCones = useMemo(() => {
    return stagedItems.reduce((acc, it) => acc + (parseFloat(it.issue_cone_pcs) || 0), 0);
  }, [stagedItems]);

  const totalStagedMeters = useMemo(() => {
    let sum = 0;
    let hasValid = false;
    stagedItems.forEach(it => {
      const num = parseFloat(String(it.meter || '').replace(/[^0-9.]/g, ''));
      const pcs = parseFloat(it.issue_cone_pcs) || 0;
      if (!isNaN(num) && pcs > 0) {
        sum += num * pcs;
        hasValid = true;
      }
    });
    return hasValid ? `${sum.toLocaleString('en-IN')} mtr` : '—';
  }, [stagedItems]);

  // Stage an item into the multi-item list
  const handleStageItem = (e) => {
    if (e) e.preventDefault();
    setFormError('');
    setFormSuccess('');

    if (!selectedMaterial) {
      setFormError('Please select or enter a Yarn Item Code first.');
      return;
    }

    const qty = parseFloat(issueConePcs);
    if (isNaN(qty) || qty <= 0) {
      setFormError('Please enter a valid Issue Cone PCS quantity (greater than 0).');
      return;
    }

    // Check if item is already staged
    const existingIdx = stagedItems.findIndex(it => it.cone_item_code === selectedMaterial.cone_item_code);
    if (existingIdx >= 0) {
      const updated = [...stagedItems];
      const newQty = updated[existingIdx].issue_cone_pcs + qty;
      updated[existingIdx].issue_cone_pcs = newQty;
      const num = parseFloat(selectedMeter.replace(/[^0-9.]/g, ''));
      if (!isNaN(num)) {
        updated[existingIdx].total_meter = `${(num * newQty).toLocaleString('en-IN')} mtr`;
      }
      setStagedItems(updated);
      setFormSuccess(`Updated quantity for #${selectedMaterial.cone_item_code} to ${newQty} CONE.`);
    } else {
      const newItem = {
        id: `${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
        cone_item_code: selectedMaterial.cone_item_code,
        cone_material_name: cleanYarnTitle(selectedMaterial.cone_material_name || selectedMaterial.item_name),
        shade: selectedMaterial.shade || '',
        cone_no: selectedMaterial.cone_no || '',
        supplier_name: selectedMaterial.supplier_name || '',
        available_stock: currentAvailableStock,
        issue_cone_pcs: qty,
        meter: selectedMeter,
        total_meter: totalMeterDispatched
      };
      setStagedItems(prev => [...prev, newItem]);
      setFormSuccess(`Added #${selectedMaterial.cone_item_code} (${qty} CONE) to issue list.`);
    }

    // Clear item inputs so user can stage the next item immediately
    setSelectedMaterial(null);
    setIssueConePcs('');
    setSearchMaterialQuery('');
    setMeterOption('10000mtr');
    setCustomMeter('');

    setTimeout(() => setFormSuccess(''), 4000);
  };

  // Remove a staged item
  const handleRemoveStagedItem = (id) => {
    setStagedItems(prev => prev.filter(it => it.id !== id));
  };

  // Clear all staged items
  const handleClearStaging = () => {
    if (stagedItems.length === 0) return;
    if (window.confirm('Are you sure you want to clear all staged items?')) {
      setStagedItems([]);
    }
  };

  // Handle direct typing of Code/ID
  const handleCodeInputChange = (val) => {
    setSearchMaterialQuery(val);
    const cleanVal = val.trim().toUpperCase();
    if (!cleanVal) {
      setSelectedMaterial(null);
      return;
    }
    const match = materials.find(m => m.cone_item_code?.toUpperCase() === cleanVal);
    if (match) {
      setSelectedMaterial(match);
      setIsDropdownOpen(false);
    }
  };

  // Handle Multi-Item Batch Issue Submit
  const handleBatchIssueSubmit = async (e) => {
    if (e) e.preventDefault();
    setFormError('');
    setFormSuccess('');

    // If user clicked confirm but has an un-staged item currently entered, stage it first if valid
    let finalStaged = [...stagedItems];
    if (selectedMaterial && parseFloat(issueConePcs) > 0) {
      const qty = parseFloat(issueConePcs);
      const newItem = {
        id: `${Date.now()}_${Math.random().toString(36).substr(2, 6)}`,
        cone_item_code: selectedMaterial.cone_item_code,
        cone_material_name: cleanYarnTitle(selectedMaterial.cone_material_name || selectedMaterial.item_name),
        shade: selectedMaterial.shade || '',
        cone_no: selectedMaterial.cone_no || '',
        supplier_name: selectedMaterial.supplier_name || '',
        available_stock: currentAvailableStock,
        issue_cone_pcs: qty,
        meter: selectedMeter,
        total_meter: totalMeterDispatched
      };
      finalStaged.push(newItem);
      setStagedItems(finalStaged);
      setSelectedMaterial(null);
      setIssueConePcs('');
      setSearchMaterialQuery('');
    }

    if (finalStaged.length === 0) {
      setFormError('Please stage at least one yarn item before confirming issue.');
      return;
    }

    if (!receiverName.trim()) {
      setFormError('Receiver Name is mandatory. Please enter who is receiving the cones.');
      return;
    }
    if (!issueName.trim()) {
      setFormError('Issue Name (Person Issuing) is mandatory.');
      return;
    }

    setIsSubmitting(true);
    try {
      const issuedRecords = [];
      for (const it of finalStaged) {
        const payload = {
          cone_item_code: it.cone_item_code,
          issue_cone_pcs: it.issue_cone_pcs,
          receiver_name: receiverName.trim(),
          issue_name: issueName.trim(),
          department_location: departmentLocation.trim(),
          supervisor_name: supervisorName.trim(),
          material_cone_detail: supervisorName.trim(),
          meter: it.meter,
          remarks: remarks.trim(),
          created_by: currentUser?.name || issueName.trim()
        };

        const res = await fetch(`${getBackendUrl()}/api/cone/issue`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(payload)
        });

        const data = await res.json();
        if (!res.ok || !data.success) {
          throw new Error(data.error || `Failed to issue ${it.cone_item_code}`);
        }

        issuedRecords.push({
          ...data.issue,
          cone_material_name: it.cone_material_name,
          shade: it.shade,
          cone_no: it.cone_no,
          meter: it.meter,
          issue_cone_pcs: it.issue_cone_pcs
        });
      }

      const totalCones = finalStaged.reduce((acc, it) => acc + (parseFloat(it.issue_cone_pcs) || 0), 0);
      const assignedPersonId = issuedRecords.find(r => r.person_id)?.person_id || '';
      setFormSuccess(
        `Batch Issued Successfully! ${issuedRecords.length} Items (${totalCones} Cones) issued to ${receiverName.trim()}${assignedPersonId ? ` (Person ID: ${assignedPersonId})` : ''}. Vouchers: ${issuedRecords.map(r => r.issue_no).join(', ')}`
      );

      // Save entered names to suggestions history
      try {
        const saveToLs = (key, val) => {
          if (!val) return;
          const clean = String(val).trim();
          if (!clean) return;
          const cur = JSON.parse(localStorage.getItem(key) || '[]');
          const filtered = Array.isArray(cur) ? cur.filter(x => x.toUpperCase() !== clean.toUpperCase()) : [];
          localStorage.setItem(key, JSON.stringify([clean, ...filtered].slice(0, 30)));
        };
        saveToLs('yarn_receiver_suggestions', receiverName);
        saveToLs('yarn_supervisor_suggestions', supervisorName);
        saveToLs('yarn_issuer_suggestions', issueName);
      } catch (_) { }

      // Open multi-item print modal
      setPrintSlipModal({
        isBatch: true,
        items: issuedRecords,
        issue_no: issuedRecords.map(r => r.issue_no).join(', '),
        person_id: issuedRecords.find(r => r.person_id)?.person_id || '',
        receiver_name: receiverName.trim(),
        supervisor_name: supervisorName.trim(),
        issue_name: issueName.trim(),
        department_location: departmentLocation.trim(),
        remarks: remarks.trim(),
        total_cones: totalCones,
        issue_date: new Date()
      });

      // Reset fields
      setStagedItems([]);
      setReceiverName('');
      setDepartmentLocation('');
      setSupervisorName('');
      setRemarks('');
      setMeterOption('10000mtr');
      setCustomMeter('');

      // Refresh
      fetchMaterials();
      fetchIssues();
      fetchStaffSuggestions();

      setTimeout(() => setFormSuccess(''), 7000);
    } catch (err) {
      setFormError(err.message || 'Error processing cone issue');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Backward compatibility alias for single-item or direct form submit
  const handleIssueSubmit = handleBatchIssueSubmit;

  // Filtered issues table
  const displayedIssues = useMemo(() => {
    if (!historySearch.trim()) return issues;
    const q = historySearch.toLowerCase().trim();
    return issues.filter(i =>
      (i.issue_no || '').toLowerCase().includes(q) ||
      (i.cone_item_code || '').toLowerCase().includes(q) ||
      (i.cone_material_name || '').toLowerCase().includes(q) ||
      (i.receiver_name || '').toLowerCase().includes(q) ||
      (i.supervisor_name || i.material_cone_detail || '').toLowerCase().includes(q) ||
      (i.issue_name || '').toLowerCase().includes(q) ||
      (i.department_location || '').toLowerCase().includes(q)
    );
  }, [issues, historySearch]);

  // Export formatted Issue Audit with #FFEEB3 & White Alternating Stripes
  const handleExportStyledIssueAuditExcel = () => {
    try {
      if (!displayedIssues.length) return;

      const rowsHtml = displayedIssues.map((i, idx) => `
        <tr style="background-color: ${idx % 2 === 0 ? '#ffffff' : '#FFEEB3'};">
          <td style="text-align: center; border: 1px solid #d1d5db; padding: 6px;">${idx + 1}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px; font-weight: bold; font-family: monospace; color: #4f46e5;">${i.issue_no || ''}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px; font-family: monospace; font-weight: bold; color: #0284c7;">${i.cone_item_code || ''}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px; font-weight: bold;">${cleanYarnTitle(i.cone_material_name)}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px; font-weight: bold; color: #78350f;">${extractShade(i) || '—'}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px; text-align: center;">${i.issue_date ? new Date(i.issue_date).toLocaleDateString('en-IN') : '—'}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px; text-align: right; font-weight: bold; color: #0284c7;">${i.issue_cone_pcs || 0}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px; text-align: center;">${i.meter_length || '—'}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px;">${i.receiver_name || ''}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px; font-weight: bold;">${i.supervisor_name || '—'}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px;">${i.issue_name || ''}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px;">${i.department_location || '—'}</td>
        </tr>
      `).join('');

      const excelHtml = `
        <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
        <head>
          <meta charset="utf-8">
          <!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>Cone Issue Audit</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
        </head>
        <body style="font-family: Arial, sans-serif;">
          <table style="border-collapse: collapse; width: 100%;">
            <tr>
              <th colspan="14" style="background-color: #ea580c; color: #ffffff; font-size: 16px; font-weight: bold; text-align: center; padding: 14px; border: 1px solid #c2410c;">
                YARN CONE ISSUE AUDIT REPORT
              </th>
            </tr>
            <tr style="background-color: #f59e0b; color: #ffffff; font-size: 11px; font-weight: bold; text-align: left;">
              <th style="padding: 10px; border: 1px solid #d97706; text-align: center;">#</th>
              <th style="padding: 10px; border: 1px solid #d97706;">ISSUE NO</th>
              <th style="padding: 10px; border: 1px solid #d97706;">YARN ITEM CODE</th>
              <th style="padding: 10px; border: 1px solid #d97706;">YARN MATERIAL NAME</th>
              <th style="padding: 10px; border: 1px solid #d97706;">COLOUR / SHADE</th>
              <th style="padding: 10px; border: 1px solid #d97706; text-align: center;">DATE</th>
              <th style="padding: 10px; border: 1px solid #d97706; text-align: right;">ISSUED (PCS)</th>
              <th style="padding: 10px; border: 1px solid #d97706; text-align: center;">METER</th>
              <th style="padding: 10px; border: 1px solid #d97706; text-align: right;">RETURNED (PCS)</th>
              <th style="padding: 10px; border: 1px solid #d97706; text-align: right;">PENDING (PCS)</th>
              <th style="padding: 10px; border: 1px solid #d97706;">RECEIVER NAME</th>
              <th style="padding: 10px; border: 1px solid #d97706;">SUPERVISOR NAME</th>
              <th style="padding: 10px; border: 1px solid #d97706;">ISSUED BY</th>
              <th style="padding: 10px; border: 1px solid #d97706;">DEPARTMENT</th>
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
      a.download = `Cone_Issue_Audit_Report_${new Date().toISOString().slice(0, 10)}.xls`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      alert('Error exporting issue audit: ' + err.message);
    }
  };

  // Trigger Print of Voucher (2 Slips on 1 Page: STORE COPY & RECEIVER COPY)
  const handlePrintVoucher = (slip) => {
    const printWindow = window.open('', '_blank', 'width=750,height=900');
    if (!printWindow) return;

    const formattedDate = new Date(slip.issue_date || Date.now()).toLocaleString('en-IN', {
      day: '2-digit',
      month: '2-digit',
      year: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
      hour12: true
    });

    const renderSlipHtml = (copyLabel, copyType) => {
      const isStore = copyType === 'store';
      const badgeStyle = isStore
        ? 'background: #e0f2fe; color: #0369a1; border: 1.5px solid #0284c7;'
        : 'background: #dcfce7; color: #15803d; border: 1.5px solid #16a34a;';

      if (slip.isBatch && slip.items && slip.items.length > 0) {
        return `
          <div class="voucher-box">
            <div class="header">
              <div>
                <div class="title">MH STORE — YARN MULTI-ITEM ISSUE VOUCHER</div>
                <div class="subtitle">Yarn &amp; Thread Cone Dispatch Slip (${slip.items.length} Items)</div>
              </div>
              <div class="header-right">
                <span class="copy-badge" style="${badgeStyle}">${copyLabel}</span>
                <span class="issue-no">${slip.items.length === 1 ? slip.items[0].issue_no : 'BATCH DISPATCH'}</span>
              </div>
            </div>

            <div class="grid" style="margin-bottom: 6px;">
              <div>
                <div class="label">Issued To (Receiver)</div>
                <div class="value">${slip.receiver_name || '—'}</div>
              </div>
              <div>
                <div class="label">Supervisor Name</div>
                <div class="value">${slip.supervisor_name || '—'}</div>
              </div>
              <div>
                <div class="label">Department / Location</div>
                <div class="value">${slip.department_location || 'Production'}</div>
              </div>
              <div>
                <div class="label">Issued By</div>
                <div class="value">${slip.issue_name || '—'}</div>
              </div>
              <div class="col-span-2">
                <div class="label">Date &amp; Time</div>
                <div class="value">${formattedDate}</div>
              </div>
              ${slip.remarks ? `
                <div class="col-span-2">
                  <div class="label">Remarks</div>
                  <div class="value">${slip.remarks}</div>
                </div>
              ` : ''}
            </div>

            <!-- Items Table -->
            <table style="width: 100%; border-collapse: collapse; margin-bottom: 6px; font-size: 11px;">
              <thead>
                <tr style="background: #f1f5f9; border-top: 1px solid #cbd5e1; border-bottom: 1.5px solid #cbd5e1; text-align: left; font-size: 9.5px; text-transform: uppercase;">
                  <th style="padding: 4px 6px; text-align: center;">#</th>
                  <th style="padding: 4px 6px;">Voucher No</th>
                  <th style="padding: 4px 6px;">Item Code</th>
                  <th style="padding: 4px 6px;">Yarn Material</th>
                  <th style="padding: 4px 6px;">Shade / Cone</th>
                  <th style="padding: 4px 6px; text-align: center;">Meter</th>
                  <th style="padding: 4px 6px; text-align: right;">Quantity</th>
                </tr>
              </thead>
              <tbody>
                ${slip.items.map((it, idx) => `
                  <tr style="border-bottom: 1px solid #e2e8f0;">
                    <td style="padding: 4px 6px; text-align: center;">${idx + 1}</td>
                    <td style="padding: 4px 6px; font-family: monospace; font-weight: bold; color: #0284c7;">${it.issue_no || ''}</td>
                    <td style="padding: 4px 6px; font-family: monospace; font-weight: bold;">${it.cone_item_code}</td>
                    <td style="padding: 4px 6px; font-weight: bold;">${it.cone_material_name}</td>
                    <td style="padding: 4px 6px;">${it.shade ? `Shade: ${it.shade}` : ''} ${it.cone_no ? `Cone: ${it.cone_no}` : ''}</td>
                    <td style="padding: 4px 6px; text-align: center;">${it.meter || '—'}</td>
                    <td style="padding: 4px 6px; text-align: right; font-weight: 800; color: #15803d;">${it.issue_cone_pcs} CONE</td>
                  </tr>
                `).join('')}
              </tbody>
            </table>

            <div class="qty-box" style="padding: 4px 8px; margin-bottom: 6px;">
              <div class="qty-label">TOTAL DISPATCHED QUANTITY</div>
              <div class="qty-val" style="font-size: 16px;">${slip.total_cones} CONE (${slip.items.length} ITEMS)</div>
            </div>

            <div class="sig-row" style="margin-top: 8px; padding-top: 8px;">
              <div class="sig-box">Issued By (Store)</div>
              <div class="sig-box">Supervisor Signature</div>
              <div class="sig-box">Receiver Signature</div>
            </div>
          </div>
        `;
      }

      return `
        <div class="voucher-box">
          <div class="header">
            <div>
              <div class="title">MH STORE — YARN ISSUE VOUCHER</div>
              <div class="subtitle">Yarn &amp; Thread Cone Dispatch Slip</div>
            </div>
            <div class="header-right">
              <span class="copy-badge" style="${badgeStyle}">${copyLabel}</span>
              <span class="issue-no">${slip.issue_no || 'ISCN'}</span>
            </div>
          </div>

          <div class="grid">
            <div class="col-span-2">
              <div class="label">Cone Material Name</div>
              <div class="value material-name">${slip.cone_material_name || 'N/A'}</div>
            </div>
            <div>
              <div class="label">Cone Item Code</div>
              <div class="value code-val">${slip.cone_item_code || '—'}</div>
            </div>
            <div>
              <div class="label">Unit</div>
              <div class="value">CONE</div>
            </div>
            <div>
              <div class="label">Meter / Length</div>
              <div class="value">${slip.meter || '—'}</div>
            </div>
            <div>
              <div class="label">Issued To (Receiver)</div>
              <div class="value">${slip.receiver_name || '—'}</div>
            </div>
            <div>
              <div class="label">Supervisor Name</div>
              <div class="value">${slip.supervisor_name || slip.material_cone_detail || '—'}</div>
            </div>
            <div>
              <div class="label">Issued By</div>
              <div class="value">${slip.issue_name || '—'}</div>
            </div>
            <div>
              <div class="label">Department / Location</div>
              <div class="value">${slip.department_location || 'Production / Stitching'}</div>
            </div>
            <div class="col-span-2">
              <div class="label">Date &amp; Time</div>
              <div class="value">${formattedDate}</div>
            </div>
          </div>

          <div class="qty-box">
            <div class="qty-label">TOTAL ISSUED QUANTITY</div>
            <div class="qty-val">${slip.issue_cone_pcs} CONE ${slip.meter ? `• ${slip.meter}` : ''}</div>
          </div>

          <div class="sig-row">
            <div class="sig-box">Issued By (Store)</div>
            <div class="sig-box">Supervisor Signature</div>
            <div class="sig-box">Receiver Signature</div>
          </div>
        </div>
      `;
    };

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Yarn Issue Voucher - ${slip.issue_no}</title>
          <style>
            @page {
              size: A4 portrait;
              margin: 6mm 10mm;
            }
            * {
              box-sizing: border-box;
            }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
              color: #0f172a;
              margin: 0;
              padding: 0;
              background: #fff;
              -webkit-print-color-adjust: exact;
              print-color-adjust: exact;
            }
            .page-container {
              width: 100%;
              max-width: 660px;
              margin: 0 auto;
              padding: 2px 0;
            }
            .voucher-box {
              border: 1.5px solid #0f172a;
              border-radius: 8px;
              padding: 10px 16px;
              background: #fff;
              page-break-inside: avoid;
              break-inside: avoid;
            }
            .header {
              display: flex;
              justify-content: space-between;
              align-items: center;
              border-bottom: 1.5px solid #e2e8f0;
              padding-bottom: 6px;
              margin-bottom: 8px;
            }
            .title {
              font-size: 15px;
              font-weight: 800;
              text-transform: uppercase;
              letter-spacing: 0.04em;
              color: #0284c7;
              line-height: 1.2;
            }
            .subtitle {
              font-size: 10px;
              color: #64748b;
              font-weight: 600;
              margin-top: 1px;
            }
            .header-right {
              display: flex;
              align-items: center;
              gap: 8px;
            }
            .copy-badge {
              font-size: 10.5px;
              font-weight: 800;
              letter-spacing: 0.05em;
              padding: 3px 8px;
              border-radius: 4px;
              text-transform: uppercase;
              white-space: nowrap;
            }
            .issue-no {
              font-family: monospace;
              font-size: 13.5px;
              font-weight: 800;
              background: #f1f5f9;
              color: #0f172a;
              padding: 3px 8px;
              border-radius: 4px;
              border: 1px solid #cbd5e1;
              white-space: nowrap;
            }
            .grid {
              display: grid;
              grid-template-columns: 1fr 1fr;
              gap: 5px 14px;
              margin-bottom: 8px;
              font-size: 11.5px;
            }
            .col-span-2 {
              grid-column: span 2;
            }
            .label {
              font-size: 9px;
              color: #64748b;
              font-weight: 700;
              text-transform: uppercase;
              margin-bottom: 1px;
            }
            .value {
              font-weight: 700;
              color: #0f172a;
              line-height: 1.2;
            }
            .material-name {
              font-size: 13px;
              font-weight: 800;
              color: #0f172a;
            }
            .code-val {
              font-family: monospace;
              color: #0369a1;
            }
            .qty-box {
              background: #f0fdf4;
              border: 1.5px solid #86efac;
              border-radius: 6px;
              padding: 6px 10px;
              text-align: center;
              margin-bottom: 8px;
            }
            .qty-label {
              font-size: 9.5px;
              font-weight: 700;
              text-transform: uppercase;
              color: #166534;
              letter-spacing: 0.04em;
            }
            .qty-val {
              font-size: 18px;
              font-weight: 900;
              color: #15803d;
              line-height: 1.2;
            }
            .sig-row {
              display: flex;
              justify-content: space-between;
              margin-top: 16px;
              padding-top: 12px;
              border-top: 1px dashed #cbd5e1;
            }
            .sig-box {
              text-align: center;
              font-size: 10px;
              font-weight: 700;
              width: 125px;
              border-top: 1px solid #0f172a;
              padding-top: 3px;
              color: #334155;
            }
            .cut-line {
              display: flex;
              align-items: center;
              justify-content: center;
              gap: 8px;
              margin: 10px 0;
              font-size: 9.5px;
              font-weight: 700;
              font-family: monospace;
              color: #64748b;
              letter-spacing: 1px;
            }
            .cut-line::before, .cut-line::after {
              content: "";
              flex: 1;
              border-bottom: 1.5px dashed #94a3b8;
            }
          </style>
        </head>
        <body>
          <div class="page-container">
            ${renderSlipHtml('STORE COPY', 'store')}
            <div class="cut-line">
              <span>✂ - - - - - - - - - - - - - - - - - - - - CUT HERE - - - - - - - - - - - - - - - - - - - - ✂</span>
            </div>
            ${renderSlipHtml('RECEIVER COPY', 'receiver')}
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

  // Summary Stats for Issue History
  const issueStats = useMemo(() => {
    let totalIssued = 0;
    let totalReturned = 0;
    let totalPending = 0;
    issues.forEach(i => {
      totalIssued += parseFloat(i.issue_cone_pcs || 0);
      totalReturned += parseFloat(i.already_returned_pcs || 0);
      totalPending += Math.max(0, parseFloat(i.remaining_returnable_pcs || 0));
    });
    return {
      count: issues.length,
      totalIssued: Math.round(totalIssued * 100) / 100,
      totalReturned: Math.round(totalReturned * 100) / 100,
      totalPending: Math.round(totalPending * 100) / 100
    };
  }, [issues]);

  return (
    <div className="yarn-tablet-container" style={{ maxWidth: '1440px', margin: '0 auto', color: 'var(--text-main, #0f172a)' }}>
      {/* ── HEADER ──────────────────────────────────────────────────────── */}
      <div className="yarn-tablet-header" style={{
        background: 'linear-gradient(135deg, #0f172a 0%, #172554 55%, #1e3a8a 100%)',
        padding: '16px 20px',
        borderRadius: '16px',
        border: '1px solid #1e40af',
        boxShadow: '0 8px 24px rgba(15, 23, 42, 0.16)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div className="yarn-header-icon-box" style={{
            background: 'rgba(255, 255, 255, 0.14)',
            border: '1px solid rgba(255, 255, 255, 0.22)',
            color: '#fff',
            boxShadow: '0 6px 14px rgba(15, 23, 42, 0.2)'
          }}>
            <Send size={22} />
          </div>
          <div>
            <h1 className="yarn-header-title" style={{ color: '#ffffff' }}>
              Issue Yarn (Floor & Department Dispatch)
            </h1>
          </div>
        </div>

        <button
          onClick={() => { fetchMaterials(); fetchIssues(); }}
          disabled={loadingMaterials || loadingIssues}
          className="yarn-touch-btn"
          style={{
            border: '1px solid rgba(255, 255, 255, 0.25)',
            background: 'rgba(255, 255, 255, 0.12)',
            color: '#ffffff',
            fontWeight: '700'
          }}
        >
          <RefreshCw size={14} className={loadingIssues ? 'spin-animation' : ''} />
          <span>Refresh Live Stock</span>
        </button>
      </div>

      {/* ── TOP KPI SUMMARY CARDS (PACKING LIST PRO STYLE) ──────────────── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
        gap: '14px',
        marginBottom: '18px'
      }}>
        {/* Card 1: Total Items Staged */}
        <div className="yarn-kpi-card" style={{
          background: '#ffffff',
          borderRadius: '12px',
          padding: '14px 18px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
          display: 'flex',
          alignItems: 'center',
          gap: '14px'
        }}>
          <div style={{
            width: '42px',
            height: '42px',
            borderRadius: '10px',
            background: '#eff6ff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#2563eb'
          }}>
            <Package size={22} />
          </div>
          <div>
            <div style={{ fontSize: '11px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Total Items
            </div>
            <div className="yarn-kpi-value" style={{ fontSize: '20px', fontWeight: '900', color: '#0f172a', lineHeight: '1.2' }}>
              {totalStagedItems} <span style={{ fontSize: '12px', color: '#94a3b8', fontWeight: '700' }}>ITEMS</span>
            </div>
          </div>
        </div>

        {/* Card 2: Total Cones */}
        <div className="yarn-kpi-card" style={{
          background: '#ffffff',
          borderRadius: '12px',
          padding: '14px 18px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
          display: 'flex',
          alignItems: 'center',
          gap: '14px'
        }}>
          <div style={{
            width: '42px',
            height: '42px',
            borderRadius: '10px',
            background: '#f0fdf4',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#16a34a'
          }}>
            <Disc size={22} />
          </div>
          <div>
            <div style={{ fontSize: '11px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Total Cones
            </div>
            <div style={{ fontSize: '20px', fontWeight: '900', color: '#16a34a', lineHeight: '1.2' }}>
              {totalStagedCones} <span style={{ fontSize: '12px', color: '#94a3b8', fontWeight: '700' }}>CONE</span>
            </div>
          </div>
        </div>

        {/* Card 3: Total Quantity / Meters */}
        <div className="yarn-kpi-card" style={{
          background: '#ffffff',
          borderRadius: '12px',
          padding: '14px 18px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
          display: 'flex',
          alignItems: 'center',
          gap: '14px'
        }}>
          <div style={{
            width: '42px',
            height: '42px',
            borderRadius: '10px',
            background: '#faf5ff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#9333ea'
          }}>
            <Sparkles size={22} />
          </div>
          <div>
            <div style={{ fontSize: '11px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Total Meter Length
            </div>
            <div style={{ fontSize: '18px', fontWeight: '900', color: '#7e22ce', lineHeight: '1.2' }}>
              {totalStagedMeters}
            </div>
          </div>
        </div>

        {/* Card 4: Workflow Mode */}
        <div className="yarn-kpi-card" style={{
          background: '#ffffff',
          borderRadius: '12px',
          padding: '14px 18px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 2px 6px rgba(0,0,0,0.03)',
          display: 'flex',
          alignItems: 'center',
          gap: '14px'
        }}>
          <div style={{
            width: '42px',
            height: '42px',
            borderRadius: '10px',
            background: '#fef3c7',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#b45309'
          }}>
            <ShoppingBag size={22} />
          </div>
          <div>
            <div style={{ fontSize: '11px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Workflow Mode
            </div>
            <div style={{ fontSize: '13px', fontWeight: '800', color: '#b45309', lineHeight: '1.2', marginTop: '2px' }}>
              <span style={{
                background: '#fef3c7',
                color: '#92400e',
                padding: '3px 8px',
                borderRadius: '6px',
                border: '1px solid #fde68a'
              }}>
                {stagedItems.length > 0 ? `Multi-Item Staging (${stagedItems.length})` : 'Draft Staging'}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* ── ERROR & SUCCESS MESSAGES ────────────────────────────────────────── */}
      {formError && (
        <div style={{
          padding: '12px 16px',
          backgroundColor: '#fef2f2',
          border: '1px solid #fecaca',
          color: '#b91c1c',
          borderRadius: '8px',
          marginBottom: '16px',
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
          marginBottom: '16px',
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          fontSize: '13px'
        }}>
          <CheckCircle2 size={16} />
          <span>{formSuccess}</span>
        </div>
      )}

      {/* ── CARD 1: YARN MATERIAL SELECTION SEARCH BAR & DYNAMIC DETAILS CARD ── */}
      <div className="yarn-tablet-card" style={{ marginBottom: '18px' }}>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: selectedMaterial ? '16px' : '14px',
          borderBottom: selectedMaterial ? '1px solid var(--border-color, #e2e8f0)' : 'none',
          paddingBottom: selectedMaterial ? '12px' : '0'
        }}>
          <div>
            <h2 style={{ fontSize: '1.15rem', fontWeight: '800', margin: 0, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Package size={19} color="#0284c7" />
              <span>Select Yarn Material to Dispatch</span>
            </h2>

          </div>
          <a
            href="#/yarn-code-master"
            onClick={(e) => {
              e.preventDefault();
              window.dispatchEvent(new CustomEvent('NAVIGATE_TAB', { detail: 'code-master' }));
            }}
            className="yarn-manage-code-btn"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '12px',
              fontWeight: '700',
              color: '#1e3a8a',
              backgroundColor: '#eff6ff',
              padding: '6px 12px',
              borderRadius: '7px',
              border: '1px solid #bfdbfe',
              textDecoration: 'none'
            }}
          >
            <Plus size={14} />
            <span>Manage Yarn Code Master</span>
          </a>
        </div>

        {/* ── CLEAN SEARCH BAR / SELECTION OPTION (ALWAYS VISIBLE) ── */}
        <div>
          <label style={{ display: 'flex', alignItems: 'center', flexWrap: 'wrap', gap: '6px', fontSize: '12px', fontWeight: '500', color: '#475569', marginBottom: '6px' }}>
            <span>Select or Search Yarn Item Code</span>
            <span style={{ color: '#ef4444' }}>*</span>
            {selectedMaterial && (
              <span style={{ marginLeft: '6px', fontSize: '11.5px', color: '#0369a1', fontWeight: '600', background: '#e0f2fe', padding: '1px 8px', borderRadius: '4px' }}>
                Active Selection: #{selectedMaterial.cone_item_code} ({cleanYarnTitle(selectedMaterial.cone_material_name || selectedMaterial.item_name)})
              </span>
            )}
          </label>

          <div ref={matDropdownRef} style={{ position: 'relative' }}>
            <div
              className="yarn-item-select-trigger"
              onClick={() => setIsDropdownOpen(prev => !prev)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '10px',
                height: '44px',
                padding: '0 14px',
                borderRadius: '8px',
                border: selectedMaterial ? '2px solid #0284c7' : '1.5px solid #cbd5e1',
                background: '#ffffff',
                cursor: 'pointer',
                boxShadow: selectedMaterial ? '0 0 0 3px rgba(2, 132, 199, 0.12)' : '0 1px 3px rgba(0,0,0,0.03)'
              }}
            >
              <Search size={18} color={selectedMaterial ? '#0284c7' : '#94a3b8'} />
              <input
                type="text"
                value={searchMaterialQuery}
                onChange={(e) => handleCodeInputChange(e.target.value)}
                onClick={(e) => { e.stopPropagation(); setIsDropdownOpen(true); }}
                placeholder="— Click or search / type Yarn Item Code (e.g. CN00009, 206062, thread name) —"
                style={{
                  border: 'none',
                  outline: 'none',
                  flex: 1,
                  fontSize: '13.5px',
                  fontWeight: '700',
                  color: '#0f172a',
                  background: 'transparent'
                }}
              />
              {selectedMaterial && (
                <button
                  type="button"
                  onClick={(e) => {
                    e.stopPropagation();
                    setSelectedMaterial(null);
                    setSearchMaterialQuery('');
                  }}
                  title="Clear Selection"
                  style={{
                    background: '#f1f5f9',
                    border: 'none',
                    borderRadius: '50%',
                    width: '22px',
                    height: '22px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    color: '#64748b'
                  }}
                >
                  <X size={13} />
                </button>
              )}
              <ChevronDown size={17} color="#64748b" style={{ transform: isDropdownOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.15s ease' }} />
            </div>

            {/* Dropdown Menu */}
            {isDropdownOpen && (
              <div
                className="yarn-dropdown-panel"
                style={{
                  position: 'absolute',
                  top: '100%',
                  left: 0,
                  right: 0,
                  marginTop: '4px',
                  background: '#fff',
                  border: '1.5px solid #0284c7',
                  borderRadius: '8px',
                  boxShadow: '0 10px 25px rgba(0,0,0,0.15)',
                  zIndex: 60,
                  maxHeight: '270px',
                  overflowY: 'auto'
                }}
              >
                {loadingMaterials ? (
                  <div style={{ padding: '16px', textAlign: 'center', color: '#64748b', fontSize: '13px' }}>
                    Loading available yarn stock...
                  </div>
                ) : filteredMaterials.length === 0 ? (
                  <div style={{ padding: '16px', textAlign: 'center', color: '#94a3b8', fontSize: '13px' }}>
                    No matching yarn item codes found.
                  </div>
                ) : (
                  filteredMaterials.map((m) => {
                    const isSelected = selectedMaterial?.cone_item_code === m.cone_item_code;
                    const stock = parseFloat(m.available_cone_pcs) || 0;
                    return (
                      <div
                        key={m.cone_item_code}
                        className="yarn-dropdown-row"
                        data-selected={isSelected ? 'true' : 'false'}
                        onClick={() => {
                          setSelectedMaterial(m);
                          setSearchMaterialQuery(`${m.cone_item_code}  ${cleanYarnTitle(m.cone_material_name || m.item_name)}`);
                          setIsDropdownOpen(false);
                        }}
                        style={{
                          padding: '10px 14px',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          borderBottom: '1px solid #f1f5f9',
                          cursor: 'pointer',
                          background: isSelected ? '#f0f9ff' : 'transparent',
                          transition: 'background 0.15s ease'
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                          <span style={{
                            background: '#0284c7',
                            color: '#fff',
                            fontSize: '11px',
                            fontWeight: '800',
                            padding: '3px 7px',
                            borderRadius: '5px',
                            letterSpacing: '0.5px'
                          }}>
                            {m.cone_item_code}
                          </span>
                          <div>
                            <div className="yarn-dropdown-title" style={{ fontSize: '13px', fontWeight: '700', color: '#0f172a' }}>
                              {cleanYarnTitle(m.cone_material_name || m.item_name)}
                            </div>
                            <div style={{ fontSize: '11px', color: '#64748b', display: 'flex', gap: '8px', marginTop: '2px' }}>
                              {m.shade && <span>Shade: <strong>{m.shade}</strong></span>}
                              {m.cone_no && <span>Cone: <strong>{m.cone_no}</strong></span>}
                              {m.supplier_name && <span>Supplier: {m.supplier_name}</span>}
                            </div>
                          </div>
                        </div>
                        <div style={{ textAlign: 'right' }}>
                          <span style={{
                            fontSize: '12px',
                            fontWeight: '800',
                            color: stock > 0 ? '#16a34a' : stock < 0 ? '#dc2626' : '#64748b',
                            background: stock > 0 ? '#f0fdf4' : stock < 0 ? '#fef2f2' : '#f8fafc',
                            padding: '3px 8px',
                            borderRadius: '6px',
                            border: `1px solid ${stock > 0 ? '#bbf7d0' : stock < 0 ? '#fecaca' : '#e2e8f0'}`
                          }}>
                            {stock} CONE
                          </span>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            )}
          </div>
        </div>

        {/* ── WHEN NO MATERIAL IS SELECTED YET: Show helpful prompt only ── */}
        {!selectedMaterial && (
          <div className="yarn-info-banner" style={{
            marginTop: '14px',
            padding: '12px 16px',
            background: '#f8fafc',
            borderRadius: '8px',
            border: '1px dashed #cbd5e1',
            fontSize: '12.5px',
            color: '#64748b',
            display: 'flex',
            alignItems: 'center',
            gap: '8px'
          }}>
            <span>💡</span>
            <span>Select or search a registered Yarn Item Code above to view live stock, specify meter/quantity, and add to your issue list.</span>
          </div>
        )}

        {/* ── DYNAMIC DETAIL SECTION: REVEALED ONLY WHEN MATERIAL IS SELECTED ── */}
        {selectedMaterial && (
          <div style={{
            marginTop: '16px',
            paddingTop: '16px',
            borderTop: '1px solid #e2e8f0',
            animation: 'fadeIn 0.2s ease-in-out'
          }}>
            {/* Auto-Fetched Details Preview Boxes (4 Boxes) */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
              gap: '12px',
              marginBottom: '16px'
            }}>
              {/* Box 1: Material Name */}
              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: '500', color: '#64748b', marginBottom: '4px', whiteSpace: 'nowrap' }}>
                  Yarn Material Name (Auto-Fetched)
                </label>
                <div className="yarn-readonly-box" style={{
                  height: '42px',
                  padding: '0 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#f8fafc',
                  display: 'flex',
                  alignItems: 'center',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  color: '#0f172a',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap'
                }}>
                  {cleanYarnTitle(selectedMaterial.cone_material_name || selectedMaterial.item_name)}
                </div>
              </div>

              {/* Box 2: Cone No & Shade */}
              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: '500', color: '#64748b', marginBottom: '4px', whiteSpace: 'nowrap' }}>
                  Cone No & Shade (Auto-Fetched)
                </label>
                <div className="yarn-readonly-box" style={{
                  height: '42px',
                  padding: '0 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#f8fafc',
                  display: 'flex',
                  alignItems: 'center',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  color: '#0f172a',
                  gap: '6px'
                }}>
                  {selectedMaterial.cone_no && <span style={{ background: '#e0f2fe', color: '#0369a1', padding: '2px 6px', borderRadius: '4px', fontSize: '11px', fontWeight: '600' }}>Cone: {selectedMaterial.cone_no}</span>}
                  {selectedMaterial.shade && <span style={{ background: '#fef3c7', color: '#92400e', padding: '2px 6px', borderRadius: '4px', fontSize: '11px', fontWeight: '600' }}>Shade: {selectedMaterial.shade}</span>}
                  {!selectedMaterial.cone_no && !selectedMaterial.shade && '— None —'}
                </div>
              </div>

              {/* Box 3: Supplier in Master */}
              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: '500', color: '#64748b', marginBottom: '4px', whiteSpace: 'nowrap' }}>
                  Supplier in Master (Auto-Fetched)
                </label>
                <div className="yarn-readonly-box" style={{
                  height: '42px',
                  padding: '0 12px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#f8fafc',
                  display: 'flex',
                  alignItems: 'center',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  color: '#0f172a',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap'
                }}>
                  {selectedMaterial.supplier_name || '— No supplier registered —'}
                </div>
              </div>

              {/* Box 4: Current Live Stock */}
              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: '500', color: '#059669', marginBottom: '4px', whiteSpace: 'nowrap' }}>
                  Current Live Stock & Unit
                </label>
                <div className="yarn-stock-box" style={{
                  height: '42px',
                  padding: '0 12px',
                  borderRadius: '8px',
                  border: '1.5px solid #a7f3d0',
                  background: '#ecfdf5',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: '13px',
                  fontWeight: '800',
                  color: '#065f46'
                }}>
                  <span>{currentAvailableStock} CONE</span>
                  <span className="yarn-stock-unit-pill" style={{ fontSize: '10px', color: '#047857', background: '#d1fae5', padding: '2px 6px', borderRadius: '4px', fontWeight: '600' }}>
                    UNIT: CONE (LOCKED)
                  </span>
                </div>
              </div>
            </div>

            {/* Dispatch Inputs: Meter Presets, Quantity, Calculations, and Add Button */}
            <div className="yarn-dispatch-box" style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
              gap: '14px',
              padding: '14px',
              background: '#f0fdf4',
              borderRadius: '10px',
              border: '1.5px solid #bbf7d0',
              alignItems: 'flex-end'
            }}>
              {/* Meter / Length Presets */}
              <div>
                <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12px', fontWeight: '500', color: '#166534', marginBottom: '6px', whiteSpace: 'nowrap' }}>
                  <span>Meter / Length (per Cone)</span>
                  <span style={{ fontSize: '11px', color: '#0284c7', fontWeight: '700' }}>{selectedMeter || '—'}</span>
                </label>
                <div style={{ display: 'flex', gap: '5px', flexWrap: 'nowrap' }}>
                  {['10000mtr', '2000mtr', '900mtr'].map((opt) => (
                    <button
                      type="button"
                      key={opt}
                      className="yarn-meter-btn"
                      data-active={meterOption === opt ? 'true' : 'false'}
                      onClick={() => { setMeterOption(opt); setCustomMeter(''); }}
                      style={{
                        flex: 1,
                        height: '38px',
                        padding: '0 4px',
                        borderRadius: '6px',
                        border: meterOption === opt ? '2px solid #0284c7' : '1px solid #cbd5e1',
                        background: meterOption === opt ? '#e0f2fe' : '#ffffff',
                        color: meterOption === opt ? '#0369a1' : '#475569',
                        fontSize: '11px',
                        fontWeight: meterOption === opt ? '700' : '500',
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
                      height: '38px',
                      padding: '0 4px',
                      borderRadius: '6px',
                      border: meterOption === 'manual' ? '2px solid #0284c7' : '1px solid #cbd5e1',
                      background: meterOption === 'manual' ? '#e0f2fe' : '#ffffff',
                      color: meterOption === 'manual' ? '#0369a1' : '#475569',
                      fontSize: '11px',
                      fontWeight: meterOption === 'manual' ? '700' : '500',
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
                      border: '1px solid #0284c7',
                      fontSize: '12px',
                      fontWeight: '600'
                    }}
                  />
                )}
              </div>

              {/* Cone PCS Quantity Input */}
              <div>
                <label style={{ display: 'flex', alignItems: 'center', gap: '4px', fontSize: '12px', fontWeight: '500', color: '#166534', marginBottom: '6px', whiteSpace: 'nowrap' }}>
                  <span>Issue PCS (Quantity)</span>
                  <span style={{ color: '#ef4444' }}>*</span>
                </label>
                <input
                  type="number"
                  min="0.1"
                  step="any"
                  value={issueConePcs}
                  onChange={(e) => setIssueConePcs(e.target.value)}
                  placeholder="e.g. 10"
                  autoFocus
                  style={{
                    width: '100%',
                    height: '42px',
                    padding: '0 12px',
                    borderRadius: '8px',
                    border: '1.5px solid #059669',
                    fontSize: '13.5px',
                    fontWeight: '700',
                    outline: 'none',
                    background: '#fff'
                  }}
                />
              </div>

              {/* Live Calculation Info */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '500', color: '#166534', marginBottom: '6px', whiteSpace: 'nowrap' }}>
                  Total Meter / Balance
                </label>
                <div className="yarn-readonly-box" style={{
                  height: '42px',
                  padding: '0 12px',
                  borderRadius: '8px',
                  border: '1px solid #bbf7d0',
                  background: '#fff',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  fontSize: '12px',
                  fontWeight: '700',
                  color: '#0f172a'
                }}>
                  <span>{totalMeterDispatched}</span>
                  {parseFloat(issueConePcs) > 0 && (
                    <span style={{ fontSize: '11px', color: (currentAvailableStock - parseFloat(issueConePcs)) < 0 ? '#dc2626' : '#15803d' }}>
                      Bal: {currentAvailableStock - parseFloat(issueConePcs)}
                    </span>
                  )}
                </div>
              </div>

              {/* Action Buttons: Add Item & Cancel */}
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={handleStageItem}
                  className="yarn-touch-btn"
                  style={{
                    flex: 1,
                    height: '42px',
                    borderRadius: '8px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #059669 0%, #0d9488 100%)',
                    color: '#ffffff',
                    fontSize: '13px',
                    fontWeight: '700',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '6px',
                    boxShadow: '0 3px 10px rgba(5, 150, 105, 0.3)',
                    transition: 'all 0.15s ease'
                  }}
                >
                  <Plus size={16} />
                  <span>Add to Issue List</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setSelectedMaterial(null);
                    setSearchMaterialQuery('');
                    setIssueConePcs('');
                  }}
                  className="yarn-touch-btn"
                  style={{
                    height: '42px',
                    padding: '0 12px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    background: '#ffffff',
                    color: '#64748b',
                    fontSize: '12px',
                    fontWeight: '700',
                    cursor: 'pointer'
                  }}
                >
                  Cancel
                </button>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ── CARD 2: PACKING LIST ITEMS / STAGED TABLE (MATCHING SCREENSHOT) ── */}
      <div className="yarn-tablet-card" style={{ marginBottom: '18px' }}>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '14px',
          borderBottom: '1px solid var(--border-color, #e2e8f0)',
          paddingBottom: '12px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '32px',
              height: '32px',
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
              <h2 style={{ fontSize: '1.1rem', fontWeight: '800', margin: 0, color: '#0f172a' }}>
                Packing List Items / Staged Cones
              </h2>
              <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748b' }}>
                {stagedItems.length} {stagedItems.length === 1 ? 'item' : 'items'} staged in list ready for dispatch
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

        {/* Staged Table with Navy Blue Header and Clean Alternating Rows */}
        <div style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', border: '1.5px solid #cbd5e1', borderRadius: '10px' }}>
          <table className="yarn-staged-table" style={{ width: '100%', minWidth: '980px', borderCollapse: 'collapse', textAlign: 'left', fontSize: '12px' }}>
            <thead>
              <tr style={{
                background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
                color: '#ffffff',
                borderBottom: '2px solid #1e3a8a',
                fontWeight: '800',
                letterSpacing: '0.5px',
                fontSize: '11px',
                textTransform: 'uppercase'
              }}>
                <th style={{ padding: '10px 10px', borderRight: '1px solid rgba(255,255,255,0.12)', width: '36px', textAlign: 'center', whiteSpace: 'nowrap' }}>#</th>
                <th style={{ padding: '10px 10px', borderRight: '1px solid rgba(255,255,255,0.12)', width: '110px', whiteSpace: 'nowrap' }}>Yarn Item Code</th>
                <th style={{ padding: '10px 12px', borderRight: '1px solid rgba(255,255,255,0.12)', whiteSpace: 'nowrap' }}>Material Name</th>
                <th style={{ padding: '10px 10px', borderRight: '1px solid rgba(255,255,255,0.12)', whiteSpace: 'nowrap', width: '130px' }}>Colour / Shade</th>
                <th style={{ padding: '10px 10px', borderRight: '1px solid rgba(255,255,255,0.12)', textAlign: 'center', whiteSpace: 'nowrap' }}>Meter / Size</th>
                <th style={{ padding: '10px 10px', borderRight: '1px solid rgba(255,255,255,0.12)', textAlign: 'center', whiteSpace: 'nowrap' }}>Current Stock</th>
                <th style={{ padding: '10px 10px', borderRight: '1px solid rgba(255,255,255,0.12)', textAlign: 'center', background: 'rgba(255,255,255,0.08)', whiteSpace: 'nowrap' }}>Issue Qty (CONE)</th>
                <th style={{ padding: '10px 10px', borderRight: '1px solid rgba(255,255,255,0.12)', textAlign: 'center', whiteSpace: 'nowrap' }}>Total Meter</th>
                <th style={{ padding: '10px 10px', textAlign: 'center', width: '70px', whiteSpace: 'nowrap' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {stagedItems.length === 0 ? (
                <tr>
                  <td className="yarn-staged-empty-td" colSpan={9} style={{ padding: '36px 16px', textAlign: 'center', background: '#ffffff', color: '#64748b' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                      <Package size={32} color="#cbd5e1" />
                      <div style={{ fontSize: '13.5px', fontWeight: '700', color: '#475569' }}>
                        No yarn items staged in packing list yet
                      </div>
                      <div style={{ fontSize: '12px', color: '#94a3b8', maxWidth: '420px' }}>
                        Use the search bar above to select a yarn code, enter quantity, then click <strong>"+ Add to Issue List"</strong>.
                      </div>
                    </div>
                  </td>
                </tr>
              ) : (
                stagedItems.map((item, idx) => {
                  const isEven = idx % 2 === 0;
                  const rowBg = isEven ? '#ffffff' : '#f8fafc';
                  return (
                    <tr
                      key={item.id}
                      style={{
                        background: rowBg,
                        borderBottom: '1px solid #e2e8f0',
                        transition: 'background 0.15s ease'
                      }}
                      onMouseEnter={(e) => { e.currentTarget.style.background = '#eff6ff'; }}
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
                          borderRadius: '5px'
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
                      <td style={{ padding: '8px 10px', borderRight: '1px solid #fed7aa', textAlign: 'center', color: '#64748b', whiteSpace: 'nowrap' }}>
                        {item.available_stock} CONE
                      </td>
                      <td style={{ padding: '8px 10px', borderRight: '1px solid #fed7aa', textAlign: 'center', fontWeight: '900', color: '#16a34a', fontSize: '13px', whiteSpace: 'nowrap' }}>
                        {item.issue_cone_pcs} <span style={{ fontSize: '10px', color: '#15803d' }}>CONE</span>
                      </td>
                      <td style={{ padding: '8px 10px', borderRight: '1px solid #fed7aa', textAlign: 'center', fontWeight: '800', color: '#7e22ce', whiteSpace: 'nowrap' }}>
                        {item.total_meter || '—'}
                      </td>
                      <td style={{ padding: '8px 10px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <button
                          type="button"
                          onClick={() => handleRemoveStagedItem(item.id)}
                          title="Remove item"
                          style={{
                            background: '#fef2f2',
                            border: '1px solid #fecaca',
                            borderRadius: '5px',
                            color: '#dc2626',
                            width: '26px',
                            height: '26px',
                            display: 'inline-flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: 'pointer'
                          }}
                        >
                          <Trash2 size={13} />
                        </button>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
            {stagedItems.length > 0 && (
              <tfoot>
                <tr style={{ background: '#fde68a', fontWeight: '900', color: '#78350f', borderTop: '2px solid #f59e0b' }}>
                  <td colSpan={6} style={{ padding: '9px 12px', textAlign: 'right', borderRight: '1px solid #fed7aa', textTransform: 'uppercase', letterSpacing: '0.5px', whiteSpace: 'nowrap' }}>
                    SUMMARY TOTALS ({totalStagedItems} {totalStagedItems === 1 ? 'ITEM' : 'ITEMS'}):
                  </td>
                  <td style={{ padding: '9px 10px', textAlign: 'center', borderRight: '1px solid #fed7aa', fontSize: '13px', color: '#15803d', whiteSpace: 'nowrap' }}>
                    {totalStagedCones} CONE
                  </td>
                  <td style={{ padding: '9px 10px', textAlign: 'center', borderRight: '1px solid #fed7aa', fontSize: '12.5px', color: '#7e22ce', whiteSpace: 'nowrap' }}>
                    {totalStagedMeters}
                  </td>
                  <td style={{ padding: '9px 10px' }}></td>
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {/* ── CARD 3: FLOOR ALLOCATION & VOUCHER CONFIRMATION ──────────────── */}
      <div className="yarn-tablet-card" style={{ marginBottom: '18px' }}>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '18px',
          borderBottom: '1px solid var(--border-color, #e2e8f0)',
          paddingBottom: '12px'
        }}>
          <div>
            <h2 style={{ fontSize: '1.1rem', fontWeight: '800', margin: 0, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Building2 size={18} color="#4f46e5" />
              <span>Floor & Production Department Allocation (Voucher Details)</span>
            </h2>
            <p style={{ margin: '3px 0 0', fontSize: '12px', color: '#64748b' }}>
              Specify receiver and floor details. All {stagedItems.length} staged items will be dispatched together.
            </p>
          </div>
          <div style={{
            fontSize: '12px',
            color: '#4f46e5',
            backgroundColor: '#eef2ff',
            padding: '5px 12px',
            borderRadius: '8px',
            border: '1px solid #c7d2fe',
            fontWeight: '700',
            display: 'flex',
            alignItems: 'center',
            gap: '6px'
          }}>
            <Sparkles size={14} color="#4f46e5" />
            <span>Auto Sequence: <code>ISCN#####</code></span>
          </div>
        </div>

        {/* Floor Allocation Form Fields */}
        <form onSubmit={handleBatchIssueSubmit}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))',
            gap: '16px',
            marginBottom: '18px',
            alignItems: 'start'
          }}>
            {/* Receiver Name */}
            <div>
              <label style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '12px',
                fontWeight: '500',
                color: '#475569',
                marginBottom: '6px',
                whiteSpace: 'nowrap',
                height: '18px'
              }}>
                <span>Receiver Name (Person Taking Cones)</span>
                <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <StaffAutoSuggestInput
                value={receiverName}
                onChange={setReceiverName}
                suggestions={receiverSuggestions}
                placeholder="e.g. AYUSH / SONU"
                icon={User}
                inputStyle={{ height: '42px', fontSize: '13px' }}
              />
            </div>

            {/* Supervisor Name */}
            <div>
              <label style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '12px',
                fontWeight: '500',
                color: '#475569',
                marginBottom: '6px',
                whiteSpace: 'nowrap',
                height: '18px'
              }}>
                <span>Floor Supervisor Name</span>
              </label>
              <StaffAutoSuggestInput
                value={supervisorName}
                onChange={setSupervisorName}
                suggestions={supervisorSuggestions}
                placeholder="e.g. SONU / SURINDER"
                icon={User}
                inputStyle={{ height: '42px', fontSize: '13px' }}
              />
            </div>

            {/* Department Location */}
            <div>
              <label style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '12px',
                fontWeight: '500',
                color: '#475569',
                marginBottom: '6px',
                whiteSpace: 'nowrap',
                height: '18px'
              }}>
                <span>Department / Production Location</span>
              </label>
              <SmartSelectWithManual
                options={['STITCHING', 'PACKING', 'EMBROIDERY', 'OVERLOCK', 'CUTTING', 'FINISHING']}
                value={departmentLocation}
                onChange={setDepartmentLocation}
                placeholder="-- Select Department --"
                manualLabel="+ Add Department"
                icon={Building2}
                height="42px"
              />
            </div>

            {/* Issued By */}
            <div>
              <label style={{
                display: 'flex',
                alignItems: 'center',
                gap: '4px',
                fontSize: '12px',
                fontWeight: '500',
                color: '#475569',
                marginBottom: '6px',
                whiteSpace: 'nowrap',
                height: '18px'
              }}>
                <span>Issued By (Store Keeper)</span>
                <span style={{ color: '#ef4444' }}>*</span>
              </label>
              <StaffAutoSuggestInput
                value={issueName}
                onChange={setIssueName}
                suggestions={issuerSuggestions}
                placeholder="e.g. yarn / Store Person"
                icon={User}
                inputStyle={{ height: '42px', fontSize: '13px' }}
              />
            </div>
          </div>

          {/* Remarks / Delivery Notes */}
          <div style={{ marginBottom: '18px' }}>
            <label style={{
              display: 'block',
              fontSize: '12px',
              fontWeight: '500',
              color: '#475569',
              marginBottom: '6px',
              whiteSpace: 'nowrap'
            }}>
              Additional Remarks / Notes
            </label>
            <input
              type="text"
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              placeholder="e.g. Special floor instructions, urgent production lot..."
              style={{
                width: '100%',
                height: '42px',
                padding: '0 12px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                fontSize: '13px',
                outline: 'none',
                background: '#fff'
              }}
            />
          </div>

          {/* Confirmation & Submit Actions */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '12px',
            paddingTop: '14px',
            borderTop: '1px solid #e2e8f0'
          }}>
            <div style={{ fontSize: '12.5px', color: '#64748b', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <ShieldCheck size={16} color="#059669" />
              <span>Real-time stock deduction with individual <code>ISCN</code> vouchers generated per item.</span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <button
                type="button"
                onClick={() => {
                  setSelectedMaterial(null);
                  setSearchMaterialQuery('');
                  setIssueConePcs('');
                  setReceiverName('');
                  setSupervisorName('');
                  setDepartmentLocation('');
                  setRemarks('');
                  setStagedItems([]);
                }}
                className="yarn-touch-btn"
                style={{
                  height: '42px',
                  padding: '0 18px',
                  borderRadius: '8px',
                  border: '1.5px solid #cbd5e1',
                  background: '#fff',
                  fontSize: '13px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  color: '#64748b'
                }}
              >
                <RotateCcw size={14} />
                <span>Reset All</span>
              </button>

              <button
                type="submit"
                disabled={isSubmitting || (stagedItems.length === 0 && !selectedMaterial)}
                className="yarn-touch-btn"
                style={{
                  height: '42px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '0 28px',
                  borderRadius: '8px',
                  border: 'none',
                  background: isSubmitting || (stagedItems.length === 0 && !selectedMaterial)
                    ? '#cbd5e1'
                    : 'linear-gradient(135deg, #0284c7 0%, #4f46e5 100%)',
                  color: '#fff',
                  fontSize: '14px',
                  fontWeight: '800',
                  cursor: isSubmitting || (stagedItems.length === 0 && !selectedMaterial) ? 'not-allowed' : 'pointer',
                  boxShadow: isSubmitting || (stagedItems.length === 0 && !selectedMaterial) ? 'none' : '0 4px 14px rgba(2, 132, 199, 0.35)',
                  transition: 'all 0.2s ease'
                }}
              >
                <Send size={16} />
                <span>
                  {isSubmitting
                    ? 'Issuing Cones...'
                    : stagedItems.length > 0
                      ? `Confirm & Issue All (${stagedItems.length} Items • ${totalStagedCones} Cones)`
                      : 'Confirm & Issue Yarn'}
                </span>
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* ── SUMMARY STATS KPI CARDS ─────────────────────────────────────── */}
      <div className="yarn-tablet-kpis">
        <div style={{
          background: 'var(--card-bg, #fff)',
          borderRadius: '12px',
          padding: '16px 20px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 2px 6px rgba(0,0,0,0.03)'
        }}>
          <div style={{ fontSize: '11.5px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>
            Total Dispatches Logged
          </div>
          <div className="yarn-kpi-value" style={{ fontSize: '22px', fontWeight: '900', color: '#0f172a', marginTop: '4px' }}>
            {issueStats.count} <span style={{ fontSize: '12px', color: '#94a3b8', fontWeight: '600' }}>vouchers</span>
          </div>
        </div>

        <div style={{
          background: 'var(--card-bg, #fff)',
          borderRadius: '12px',
          padding: '16px 20px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 2px 6px rgba(0,0,0,0.03)'
        }}>
          <div style={{ fontSize: '11.5px', fontWeight: '700', color: '#dc2626', textTransform: 'uppercase' }}>
            Total Issued Quantity
          </div>
          <div style={{ fontSize: '22px', fontWeight: '900', color: '#dc2626', marginTop: '4px' }}>
            {issueStats.totalIssued.toLocaleString('en-IN')} <span style={{ fontSize: '12px', color: '#94a3b8', fontWeight: '600' }}>CONE</span>
          </div>
        </div>

        <div style={{
          background: 'var(--card-bg, #fff)',
          borderRadius: '12px',
          padding: '16px 20px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 2px 6px rgba(0,0,0,0.03)'
        }}>
          <div style={{ fontSize: '11.5px', fontWeight: '700', color: '#059669', textTransform: 'uppercase' }}>
            Total Returned Quantity
          </div>
          <div style={{ fontSize: '22px', fontWeight: '900', color: '#059669', marginTop: '4px' }}>
            {issueStats.totalReturned.toLocaleString('en-IN')} <span style={{ fontSize: '12px', color: '#94a3b8', fontWeight: '600' }}>CONE</span>
          </div>
        </div>

        <div style={{
          background: 'var(--card-bg, #fff)',
          borderRadius: '12px',
          padding: '16px 20px',
          border: '1px solid #e2e8f0',
          boxShadow: '0 2px 6px rgba(0,0,0,0.03)'
        }}>
          <div style={{ fontSize: '11.5px', fontWeight: '700', color: '#b45309', textTransform: 'uppercase' }}>
            Pending Return on Floor
          </div>
          <div style={{ fontSize: '22px', fontWeight: '900', color: issueStats.totalPending > 0 ? '#b45309' : '#059669', marginTop: '4px' }}>
            {issueStats.totalPending.toLocaleString('en-IN')} <span style={{ fontSize: '12px', color: '#94a3b8', fontWeight: '600' }}>CONE</span>
          </div>
        </div>
      </div>

      {/* ── ISSUES AUDIT TABLE ──────────────────────────────────────────── */}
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
              Yarn Issue History
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748b' }}>
              Real-time audit log from <code>issue_cone</code> table
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{ position: 'relative', width: '260px' }}>
              <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input
                type="text"
                placeholder="Search by issue no, code, receiver..."
                value={historySearch}
                onChange={(e) => setHistorySearch(e.target.value)}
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
              onClick={handleExportStyledIssueAuditExcel}
              disabled={!displayedIssues.length}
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
                cursor: displayedIssues.length ? 'pointer' : 'not-allowed',
                opacity: displayedIssues.length ? 1 : 0.6,
                boxShadow: '0 1px 3px rgba(217, 119, 6, 0.1)',
                whiteSpace: 'nowrap'
              }}
              title="Download formatted Excel report with #FFEEB3 & White color scheme"
            >
              <Download size={14} />
              <span>Export Issue Audit</span>
            </button>
          </div>
        </div>

        <div className="yarn-tablet-table-wrapper" style={{ overflowX: 'auto', WebkitOverflowScrolling: 'touch', width: '100%', border: '1.5px solid #cbd5e1', borderRadius: '10px' }}>
          <table className="yarn-staged-table" style={{ width: '100%', minWidth: '1160px', borderCollapse: 'collapse', textAlign: 'left', fontSize: '12px' }}>
            <thead>
              <tr style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)', borderBottom: '2px solid #1e3a8a', color: '#ffffff', fontSize: '11px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                <th style={{ padding: '10px 10px', width: '36px', textAlign: 'center', borderRight: '1px solid rgba(255,255,255,0.12)', whiteSpace: 'nowrap' }}>#</th>
                <th style={{ padding: '10px 10px', borderRight: '1px solid rgba(255,255,255,0.12)', whiteSpace: 'nowrap' }}>Issue No</th>
                <th style={{ padding: '10px 10px', borderRight: '1px solid rgba(255,255,255,0.12)', whiteSpace: 'nowrap' }}>Yarn Item Code</th>
                <th style={{ padding: '10px 12px', borderRight: '1px solid rgba(255,255,255,0.12)', whiteSpace: 'nowrap' }}>Yarn Material Name</th>
                <th style={{ padding: '10px 10px', borderRight: '1px solid rgba(255,255,255,0.12)', whiteSpace: 'nowrap', width: '130px' }}>Colour / Shade</th>
                <th style={{ padding: '10px 10px', borderRight: '1px solid rgba(255,255,255,0.12)', whiteSpace: 'nowrap' }}>Date & Time</th>
                <th style={{ padding: '10px 10px', textAlign: 'right', borderRight: '1px solid rgba(255,255,255,0.12)', whiteSpace: 'nowrap' }}>Issued PCS</th>
                <th style={{ padding: '10px 10px', textAlign: 'center', borderRight: '1px solid rgba(255,255,255,0.12)', whiteSpace: 'nowrap' }}>Meter</th>
                <th style={{ padding: '10px 10px', borderRight: '1px solid rgba(255,255,255,0.12)', whiteSpace: 'nowrap' }}>Receiver Name</th>
                <th style={{ padding: '10px 10px', borderRight: '1px solid rgba(255,255,255,0.12)', whiteSpace: 'nowrap' }}>Supervisor Name</th>
                <th style={{ padding: '10px 10px', borderRight: '1px solid rgba(255,255,255,0.12)', whiteSpace: 'nowrap' }}>Issued By</th>
                <th style={{ padding: '10px 10px', borderRight: '1px solid rgba(255,255,255,0.12)', whiteSpace: 'nowrap' }}>Department</th>
                <th style={{ padding: '10px 10px', textAlign: 'center', whiteSpace: 'nowrap' }}>Slip</th>
              </tr>
            </thead>
            <tbody>
              {displayedIssues.length > 0 ? (
                displayedIssues.map((i, idx) => (
                  <tr
                    key={i.id || idx}
                    style={{
                      background: idx % 2 === 0 ? '#ffffff' : '#f8fafc',
                      borderBottom: '1px solid #e2e8f0',
                      transition: 'background-color 0.15s ease'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#eff6ff'}
                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = idx % 2 === 0 ? '#ffffff' : '#f8fafc'}
                  >
                    <td style={{ padding: '7px 10px', textAlign: 'center', color: '#94a3b8', fontSize: '11.5px', whiteSpace: 'nowrap' }}>{idx + 1}</td>
                    <td style={{ padding: '7px 10px', whiteSpace: 'nowrap' }}>
                      <span style={{ fontFamily: 'monospace', fontWeight: '800', color: '#4f46e5', background: '#eef2ff', padding: '2px 6px', borderRadius: '4px', fontSize: '11.5px' }}>
                        {i.issue_no}
                      </span>
                    </td>
                    <td style={{ padding: '7px 10px', whiteSpace: 'nowrap' }}>
                      <span style={{ fontFamily: 'monospace', fontWeight: '800', color: '#0284c7', background: '#e0f2fe', padding: '2px 6px', borderRadius: '4px', fontSize: '11.5px' }}>
                        {i.cone_item_code}
                      </span>
                    </td>
                    <td style={{ padding: '7px 12px', fontWeight: '700', color: '#0f172a', whiteSpace: 'nowrap', fontSize: '12px' }}>
                      {cleanYarnTitle(i.cone_material_name)}
                    </td>
                    <td style={{ padding: '7px 10px', whiteSpace: 'nowrap' }}>
                      {extractShade(i) ? (
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          gap: '5px',
                          padding: '2px 7px',
                          borderRadius: '5px',
                          fontSize: '11px',
                          fontWeight: '800',
                          ...getShadeBadgeStyle(extractShade(i))
                        }}>
                          <span style={{
                            width: '6px',
                            height: '6px',
                            borderRadius: '50%',
                            display: 'inline-block',
                            backgroundColor: (extractShade(i).toLowerCase() === 'white' || extractShade(i).toLowerCase() === 'rfd')
                              ? '#cbd5e1'
                              : (extractShade(i).toLowerCase() === 'black' ? '#000000' : '#0284c7'),
                            border: '1px solid rgba(0,0,0,0.15)'
                          }} />
                          <span>{extractShade(i)}</span>
                        </span>
                      ) : (
                        <span style={{ color: '#94a3b8', fontSize: '11.5px' }}>—</span>
                      )}
                    </td>
                    <td style={{ padding: '7px 10px', fontSize: '11.5px', color: '#64748b', whiteSpace: 'nowrap' }}>
                      {i.issue_date ? new Date(i.issue_date).toLocaleString('en-IN', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '—'}
                    </td>
                    <td style={{ padding: '7px 10px', textAlign: 'right', fontWeight: '800', color: '#dc2626', whiteSpace: 'nowrap', fontSize: '12px' }}>
                      -{i.issue_cone_pcs} CONE
                    </td>
                    <td style={{ padding: '7px 10px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                      {i.meter ? (
                        <span style={{ fontFamily: 'monospace', fontWeight: '800', color: '#0284c7', background: '#f0f9ff', padding: '1px 5px', borderRadius: '4px', fontSize: '11px' }}>
                          {i.meter}
                        </span>
                      ) : (
                        <span style={{ color: '#94a3b8', fontSize: '11.5px' }}>—</span>
                      )}
                    </td>
                    <td style={{ padding: '7px 10px', fontWeight: '600', color: '#1e293b', whiteSpace: 'nowrap', fontSize: '12px' }}>{i.receiver_name}</td>
                    <td style={{ padding: '7px 10px', fontWeight: '600', color: '#0f172a', whiteSpace: 'nowrap', fontSize: '12px' }}>{i.supervisor_name || i.material_cone_detail || '—'}</td>
                    <td style={{ padding: '7px 10px', color: '#64748b', whiteSpace: 'nowrap', fontSize: '12px' }}>{i.issue_name}</td>
                    <td style={{ padding: '7px 10px', whiteSpace: 'nowrap', fontSize: '12px' }}>{i.department_location || '—'}</td>
                    <td style={{ padding: '7px 10px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                      <button
                        onClick={() => handlePrintVoucher(i)}
                        title="Print Issue Voucher"
                        style={{
                          padding: '3px 7px',
                          borderRadius: '5px',
                          border: '1px solid #cbd5e1',
                          background: '#fff',
                          color: '#0284c7',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center'
                        }}
                      >
                        <Printer size={13} />
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="15" style={{ padding: '36px', textAlign: 'center', color: '#94a3b8' }}>
                    <Disc size={32} color="#cbd5e1" style={{ margin: '0 auto 8px', display: 'block' }} />
                    <div style={{ fontWeight: '600' }}>No Cone Issues Found</div>
                    <div style={{ fontSize: '12px' }}>Use the form above to record your first dispatch.</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── PRINT ISSUE VOUCHER MODAL ────────────────────────────────────── */}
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
            maxWidth: '480px',
            boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
            border: '1px solid var(--border-color, #e2e8f0)',
            padding: '24px'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
              <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: '800', color: '#0284c7', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <CheckCircle2 size={20} color="#059669" />
                <span>{printSlipModal.isBatch ? 'Multi-Item Yarn Issue Voucher Generated' : 'Cone Issue Voucher Generated'}</span>
              </h3>
              <button
                onClick={() => setPrintSlipModal(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{
              background: '#f8fafc',
              border: '1px solid #e2e8f0',
              borderRadius: '12px',
              padding: '16px',
              marginBottom: '20px'
            }}>
              {printSlipModal.isBatch ? (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <span style={{ fontSize: '12px', color: '#64748b' }}>Dispatch Type</span>
                    <span style={{ fontWeight: '800', color: '#4f46e5' }}>Batch Dispatch ({printSlipModal.items.length} Items)</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <span style={{ fontSize: '12px', color: '#64748b' }}>Receiver</span>
                    <span style={{ fontWeight: '800', color: '#0f172a' }}>{printSlipModal.receiver_name}</span>
                  </div>
                  {printSlipModal.supervisor_name && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                      <span style={{ fontSize: '12px', color: '#64748b' }}>Supervisor</span>
                      <span style={{ fontWeight: '700' }}>{printSlipModal.supervisor_name}</span>
                    </div>
                  )}
                  {printSlipModal.department_location && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                      <span style={{ fontSize: '12px', color: '#64748b' }}>Department</span>
                      <span style={{ fontWeight: '700' }}>{printSlipModal.department_location}</span>
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <span style={{ fontSize: '12px', color: '#64748b' }}>Total Cones Issued</span>
                    <span style={{ fontWeight: '900', color: '#15803d', fontSize: '15px' }}>{printSlipModal.total_cones} CONE</span>
                  </div>

                  <div style={{ marginTop: '10px', maxHeight: '160px', overflowY: 'auto', border: '1px solid #e2e8f0', borderRadius: '8px', background: '#fff' }}>
                    <table style={{ width: '100%', fontSize: '11px', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr style={{ background: '#f1f5f9', color: '#475569', textAlign: 'left', borderBottom: '1px solid #e2e8f0' }}>
                          <th style={{ padding: '6px 8px' }}>Voucher</th>
                          <th style={{ padding: '6px 8px' }}>Code</th>
                          <th style={{ padding: '6px 8px' }}>Material</th>
                          <th style={{ padding: '6px 8px', textAlign: 'right' }}>Qty</th>
                        </tr>
                      </thead>
                      <tbody>
                        {printSlipModal.items.map((it, idx) => (
                          <tr key={it.issue_no || idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                            <td style={{ padding: '6px 8px', fontFamily: 'monospace', color: '#0284c7', fontWeight: 'bold' }}>{it.issue_no}</td>
                            <td style={{ padding: '6px 8px', fontFamily: 'monospace' }}>{it.cone_item_code}</td>
                            <td style={{ padding: '6px 8px', fontWeight: '600' }}>{it.cone_material_name}</td>
                            <td style={{ padding: '6px 8px', textAlign: 'right', fontWeight: '800', color: '#15803d' }}>{it.issue_cone_pcs} CONE</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                <>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <span style={{ fontSize: '12px', color: '#64748b' }}>Issue Number</span>
                    <span style={{ fontFamily: 'monospace', fontWeight: '800', color: '#4f46e5' }}>
                      {printSlipModal.issue_no}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <span style={{ fontSize: '12px', color: '#64748b' }}>Item Code</span>
                    <span style={{ fontFamily: 'monospace', fontWeight: '800', color: '#0284c7' }}>
                      {printSlipModal.cone_item_code}
                    </span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <span style={{ fontSize: '12px', color: '#64748b' }}>Issued Quantity</span>
                    <span style={{ fontWeight: '800', color: '#dc2626' }}>
                      {printSlipModal.issue_cone_pcs} CONE
                    </span>
                  </div>
                  {printSlipModal.meter && (
                    <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                      <span style={{ fontSize: '12px', color: '#64748b' }}>Meter / Length</span>
                      <span style={{ fontFamily: 'monospace', fontWeight: '800', color: '#0284c7' }}>
                        {printSlipModal.meter}
                      </span>
                    </div>
                  )}
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <span style={{ fontSize: '12px', color: '#64748b' }}>Receiver</span>
                    <span style={{ fontWeight: '700' }}>{printSlipModal.receiver_name}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: '8px' }}>
                    <span style={{ fontSize: '12px', color: '#64748b' }}>Supervisor Name</span>
                    <span style={{ fontWeight: '700' }}>{printSlipModal.supervisor_name || printSlipModal.material_cone_detail || '—'}</span>
                  </div>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <span style={{ fontSize: '12px', color: '#64748b' }}>Remaining Stock</span>
                    <span style={{ fontWeight: '800', color: '#059669' }}>
                      {printSlipModal.remaining_stock} CONE
                    </span>
                  </div>
                </>
              )}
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
                  handlePrintVoucher(printSlipModal);
                  setPrintSlipModal(null);
                }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '9px 20px',
                  borderRadius: '8px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #0284c7 0%, #4f46e5 100%)',
                  color: '#fff',
                  fontSize: '13px',
                  fontWeight: '700',
                  cursor: 'pointer'
                }}
              >
                <Printer size={15} />
                <span>Print Voucher Now</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
