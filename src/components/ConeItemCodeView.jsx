import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Disc, PlusCircle, Search, RefreshCw, Download, FileText,
  Trash2, X, Check, QrCode, Filter, Sparkles, Layers, Box, CheckCircle2, Copy,
  Edit3, Printer, Upload, AlertCircle, ArrowUpDown, ChevronRight, Hash, Palette
} from 'lucide-react';
import jsPDF from 'jspdf';
import autoTable from 'jspdf-autotable';
import { getBackendUrl } from '../utils/api';

// Local storage helpers for instant local cache & offline resilience
const getLocalStorageItem = (key, fallback) => {
  try {
    const data = localStorage.getItem(key);
    return data ? JSON.parse(data) : fallback;
  } catch (_) {
    return fallback;
  }
};

const setLocalStorageItem = (key, value) => {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (_) { }
};

// Generate QR Code data URL helper
const toDataURL_QR = async (text, size = 200) => {
  try {
    return `https://api.qrserver.com/v1/create-qr-code/?size=${size}x${size}&data=${encodeURIComponent(text)}`;
  } catch (err) {
    return null;
  }
};

// Color detection helper for Shade preview
const getShadeColorCode = (shadeStr = '') => {
  if (!shadeStr) return '#94a3b8';
  const s = shadeStr.toLowerCase().trim();
  if (s.includes('black')) return '#0f172a';
  if (s.includes('white') || s.includes('optic') || s.includes('bleach')) return '#f8fafc';
  if (s.includes('navy')) return '#1e3a8a';
  if (s.includes('blue') || s.includes('royal')) return '#2563eb';
  if (s.includes('red') || s.includes('maroon') || s.includes('cherry')) return '#dc2626';
  if (s.includes('green') || s.includes('olive') || s.includes('army')) return '#16a34a';
  if (s.includes('yellow') || s.includes('mustard') || s.includes('lemon')) return '#eab308';
  if (s.includes('orange')) return '#ea580c';
  if (s.includes('purple') || s.includes('violet') || s.includes('lavender')) return '#9333ea';
  if (s.includes('pink') || s.includes('rose') || s.includes('fuchsia')) return '#ec4899';
  if (s.includes('grey') || s.includes('gray') || s.includes('charcoal')) return '#64748b';
  if (s.includes('brown') || s.includes('beige') || s.includes('khaki') || s.includes('camel')) return '#854d0e';
  return '#6366f1';
};

export default function ConeItemCodeView({ currentUser }) {
  // State for Cone Item Codes
  const [coneItems, setConeItems] = useState(() =>
    getLocalStorageItem('cone_item_codes_cache', [])
  );
  const [loading, setLoading] = useState(false);
  const [fetchError, setFetchError] = useState('');

  // Form Creation States
  const [itemName, setItemName] = useState('');
  const [coneNo, setConeNo] = useState('');
  const [shade, setShade] = useState('');
  const [unit, setUnit] = useState('CONE'); // Default & fixed to CONE
  const [customCode, setCustomCode] = useState('');
  const [isCustomCode, setIsCustomCode] = useState(false);
  const [brand, setBrand] = useState('');
  const [rate, setRate] = useState('');
  const [remarks, setRemarks] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [formSuccess, setFormSuccess] = useState('');
  const [formError, setFormError] = useState('');

  // Search, Filter & Sort States
  const [searchQuery, setSearchQuery] = useState('');
  const [shadeFilter, setShadeFilter] = useState('all');
  const [sortBy, setSortBy] = useState('newest'); // 'newest' | 'oldest' | 'code_asc' | 'name_asc'
  const [copyFeedback, setCopyFeedback] = useState(null);

  // Edit Modal State
  const [showEditModal, setShowEditModal] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [editForm, setEditForm] = useState({
    id: null,
    cone_item_code: '',
    item_name: '',
    cone_no: '',
    shade: '',
    unit: 'CONE',
    brand: '',
    rate: '',
    remarks: ''
  });
  const [isSavingEdit, setIsSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');

  // Delete Modal State
  const [showDeleteModal, setShowDeleteModal] = useState(false);
  const [deletingItem, setDeletingItem] = useState(null);
  const [isDeleting, setIsDeleting] = useState(false);

  // Label / QR Sticker Modal State
  const [showPrintModal, setShowPrintModal] = useState(false);
  const [selectedPrintItem, setSelectedPrintItem] = useState(null);
  const [qrCodeDataUrl, setQrCodeDataUrl] = useState('');

  // Bulk CSV Import Modal State
  const [showImportModal, setShowImportModal] = useState(false);
  const [importText, setImportText] = useState('');
  const [importStatus, setImportStatus] = useState('');

  // Next auto-generated code preview
  const nextGeneratedCode = useMemo(() => {
    if (!coneItems || coneItems.length === 0) return 'CN00001';
    let maxNum = 0;
    coneItems.forEach(item => {
      const match = String(item.cone_item_code || '').match(/^CN(\d+)$/i);
      if (match) {
        const num = parseInt(match[1], 10);
        if (num > maxNum) maxNum = num;
      }
    });
    return `CN${String(maxNum + 1).padStart(5, '0')}`;
  }, [coneItems]);

  // Fetch cone item codes from backend
  const fetchConeItemCodes = useCallback(async () => {
    try {
      setLoading(true);
      setFetchError('');
      const res = await fetch(`${getBackendUrl()}/api/cone-item-codes`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.coneItemCodes)) {
          setConeItems(data.coneItemCodes);
          setLocalStorageItem('cone_item_codes_cache', data.coneItemCodes);
          return;
        }
      }
      throw new Error('Failed to load cone item codes');
    } catch (err) {
      console.warn('Backend fetch warning for cone item codes:', err.message);
      setFetchError('Loaded from offline cache. Could not sync with live database.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchConeItemCodes();
  }, [fetchConeItemCodes]);

  // Unique shades list for filter dropdown
  const uniqueShades = useMemo(() => {
    const set = new Set();
    coneItems.forEach(item => {
      if (item.shade && item.shade.trim()) {
        set.add(item.shade.trim());
      }
    });
    return Array.from(set).sort();
  }, [coneItems]);

  // Filtered and sorted cone item codes
  const filteredItems = useMemo(() => {
    let list = [...coneItems];

    // Search filter
    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(item => {
        const code = String(item.cone_item_code || '').toLowerCase();
        const name = String(item.item_name || '').toLowerCase();
        const cno = String(item.cone_no || '').toLowerCase();
        const sh = String(item.shade || '').toLowerCase();
        const br = String(item.brand || '').toLowerCase();
        return code.includes(q) || name.includes(q) || cno.includes(q) || sh.includes(q) || br.includes(q);
      });
    }

    // Shade filter
    if (shadeFilter !== 'all') {
      list = list.filter(item => (item.shade || '').trim() === shadeFilter);
    }

    // Sort
    list.sort((a, b) => {
      if (sortBy === 'newest') return (b.id || 0) - (a.id || 0);
      if (sortBy === 'oldest') return (a.id || 0) - (b.id || 0);
      if (sortBy === 'code_asc') return String(a.cone_item_code || '').localeCompare(String(b.cone_item_code || ''));
      if (sortBy === 'name_asc') return String(a.item_name || '').localeCompare(String(b.item_name || ''));
      return 0;
    });

    return list;
  }, [coneItems, searchQuery, shadeFilter, sortBy]);

  // Copy code helper with feedback
  const handleCopyCode = (code, e) => {
    if (e) e.stopPropagation();
    navigator.clipboard.writeText(code);
    setCopyFeedback(code);
    setTimeout(() => setCopyFeedback(null), 2000);
  };

  // Create Cone Item Code Submit
  const handleCreateSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    if (!itemName.trim()) {
      setFormError('Please enter the Item Name.');
      return;
    }
    if (!coneNo.trim()) {
      setFormError('Please enter the Cone Number (Cone No).');
      return;
    }

    const codeToUse = isCustomCode && customCode.trim() ? customCode.trim().toUpperCase() : '';

    // Check duplicate code locally
    if (codeToUse && coneItems.some(i => i.cone_item_code?.toUpperCase() === codeToUse)) {
      setFormError(`Cone Item Code "${codeToUse}" already exists! Please use a unique code.`);
      return;
    }

    // Check duplicate Cone No locally (case-insensitive)
    const normalizedConeNo = coneNo.trim().toLowerCase();
    const existingSameCone = coneItems.find(
      i => String(i.cone_no || '').trim().toLowerCase() === normalizedConeNo
    );
    if (existingSameCone) {
      setFormError(`Cone No "${coneNo.trim()}" already exists (Code: ${existingSameCone.cone_item_code})! Duplicate Cone No is not allowed.`);
      return;
    }

    setIsSubmitting(true);
    let serverRejected = false;
    try {
      const payload = {
        cone_item_code: codeToUse,
        item_name: itemName.trim(),
        cone_no: coneNo.trim(),
        shade: shade.trim(),
        unit: 'CONE',
        brand: brand.trim(),
        rate: parseFloat(rate) || 0,
        remarks: remarks.trim()
      };

      const res = await fetch(`${getBackendUrl()}/api/cone-item-codes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        if (res.status === 400 || res.status === 409) {
          serverRejected = true;
        }
        throw new Error(data.error || 'Failed to create Cone Item Code');
      }

      const created = data.coneItemCode;
      const updatedList = [created, ...coneItems.filter(i => i.id !== created.id)];
      setConeItems(updatedList);
      setLocalStorageItem('cone_item_codes_cache', updatedList);

      setFormSuccess(`Cone Item Code "${created.cone_item_code}" created successfully!`);

      // Reset form fields
      setItemName('');
      setConeNo('');
      setShade('');
      setCustomCode('');
      setIsCustomCode(false);
      setBrand('');
      setRate('');
      setRemarks('');

      setTimeout(() => setFormSuccess(''), 5000);
    } catch (err) {
      console.error('Create error:', err);
      if (serverRejected) {
        setFormError(err.message || 'Duplicate Cone No is not allowed.');
        return;
      }
      // Fallback local save if server is unreachable
      const fallbackCode = codeToUse || nextGeneratedCode;
      const localItem = {
        id: Date.now(),
        cone_item_code: fallbackCode,
        item_name: itemName.trim(),
        cone_no: coneNo.trim(),
        shade: shade.trim(),
        unit: 'CONE',
        brand: brand.trim(),
        rate: parseFloat(rate) || 0,
        remarks: remarks.trim(),
        created_at: new Date().toISOString()
      };
      const updatedList = [localItem, ...coneItems];
      setConeItems(updatedList);
      setLocalStorageItem('cone_item_codes_cache', updatedList);
      setFormSuccess(`Saved locally with Code "${fallbackCode}". (Offline mode)`);
      setItemName('');
      setConeNo('');
      setShade('');
      setCustomCode('');
      setBrand('');
      setRate('');
      setRemarks('');
      setTimeout(() => setFormSuccess(''), 5000);
    } finally {
      setIsSubmitting(false);
    }
  };

  // Open Edit Modal
  const handleOpenEdit = (item) => {
    setEditingItem(item);
    setEditForm({
      id: item.id,
      cone_item_code: item.cone_item_code || '',
      item_name: item.item_name || '',
      cone_no: item.cone_no || '',
      shade: item.shade || '',
      unit: item.unit || 'CONE',
      brand: item.brand || '',
      rate: item.rate !== undefined && item.rate !== null ? String(item.rate) : '',
      remarks: item.remarks || ''
    });
    setEditError('');
    setShowEditModal(true);
  };

  // Save Edit Submit
  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editForm.item_name.trim()) {
      setEditError('Item Name is required.');
      return;
    }
    if (!editForm.cone_no.trim()) {
      setEditError('Cone No is required.');
      return;
    }
    const normEditCone = editForm.cone_no.trim().toLowerCase();
    const dupEditCone = coneItems.find(
      item => item.id !== editForm.id && String(item.cone_no || '').trim().toLowerCase() === normEditCone
    );
    if (dupEditCone) {
      setEditError(`Cone No "${editForm.cone_no.trim()}" already exists (Code: ${dupEditCone.cone_item_code}).`);
      return;
    }

    setIsSavingEdit(true);
    setEditError('');
    try {
      const res = await fetch(`${getBackendUrl()}/api/cone-item-codes/${editForm.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(editForm)
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to update Cone Item Code');
      }

      const updated = data.coneItemCode;
      const updatedList = coneItems.map(item => item.id === editForm.id ? { ...item, ...updated } : item);
      setConeItems(updatedList);
      setLocalStorageItem('cone_item_codes_cache', updatedList);
      setShowEditModal(false);
    } catch (err) {
      console.error('Update error:', err);
      // Fallback update in state
      const updatedList = coneItems.map(item => item.id === editForm.id ? { ...item, ...editForm } : item);
      setConeItems(updatedList);
      setLocalStorageItem('cone_item_codes_cache', updatedList);
      setShowEditModal(false);
    } finally {
      setIsSavingEdit(false);
    }
  };

  // Open Delete Modal
  const handleOpenDelete = (item) => {
    setDeletingItem(item);
    setShowDeleteModal(true);
  };

  // Confirm Delete
  const handleConfirmDelete = async () => {
    if (!deletingItem) return;
    setIsDeleting(true);
    try {
      const res = await fetch(`${getBackendUrl()}/api/cone-item-codes/${deletingItem.id}`, {
        method: 'DELETE'
      });
      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to delete Cone Item Code');
      }
    } catch (err) {
      console.warn('Delete request failed on backend, deleting locally:', err);
    } finally {
      const updatedList = coneItems.filter(item => item.id !== deletingItem.id);
      setConeItems(updatedList);
      setLocalStorageItem('cone_item_codes_cache', updatedList);
      setIsDeleting(false);
      setShowDeleteModal(false);
      setDeletingItem(null);
    }
  };

  // Open Print Sticker / Label Modal
  const handleOpenPrintModal = async (item) => {
    setSelectedPrintItem(item);
    setShowPrintModal(true);
    const qrUrl = await toDataURL_QR(
      `CODE:${item.cone_item_code}|ITEM:${item.item_name}|CONE:${item.cone_no}|SHADE:${item.shade || 'N/A'}|UNIT:${item.unit || 'CONE'}`
    );
    setQrCodeDataUrl(qrUrl);
  };

  // Trigger Print of Sticker
  const handlePrintSticker = () => {
    if (!selectedPrintItem) return;
    const printWindow = window.open('', '_blank', 'width=500,height=600');
    if (!printWindow) return;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Cone Sticker - ${selectedPrintItem.cone_item_code}</title>
          <style>
            @page { size: auto; margin: 8mm; }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
              margin: 0;
              padding: 16px;
              color: #0f172a;
              display: flex;
              justify-content: center;
            }
            .sticker-card {
              border: 2px dashed #0284c7;
              border-radius: 12px;
              padding: 16px;
              width: 320px;
              background: #fff;
              box-shadow: 0 4px 12px rgba(0,0,0,0.05);
            }
            .header {
              display: flex;
              align-items: center;
              justify-content: space-between;
              border-bottom: 2px solid #e2e8f0;
              padding-bottom: 8px;
              margin-bottom: 12px;
            }
            .brand-tag {
              font-size: 11px;
              font-weight: 800;
              text-transform: uppercase;
              letter-spacing: 0.08em;
              color: #0284c7;
            }
            .unit-tag {
              font-size: 10px;
              font-weight: 800;
              background: #e0f2fe;
              color: #0369a1;
              padding: 2px 8px;
              border-radius: 9999px;
            }
            .code-box {
              background: #f8fafc;
              border: 1.5px solid #cbd5e1;
              border-radius: 8px;
              text-align: center;
              padding: 8px;
              margin-bottom: 12px;
            }
            .code-text {
              font-family: monospace;
              font-size: 22px;
              font-weight: 900;
              color: #0f172a;
              letter-spacing: 2px;
            }
            .meta-grid {
              display: grid;
              grid-template-columns: 1fr 1fr;
              gap: 8px;
              margin-bottom: 12px;
              font-size: 12px;
            }
            .meta-label {
              font-size: 10px;
              color: #64748b;
              font-weight: 700;
              text-transform: uppercase;
            }
            .meta-value {
              font-weight: 700;
              color: #0f172a;
            }
            .qr-center {
              text-align: center;
              padding-top: 8px;
              border-top: 1px dashed #cbd5e1;
            }
            .qr-center img {
              width: 110px;
              height: 110px;
            }
          </style>
        </head>
        <body>
          <div class="sticker-card">
            <div class="header">
              <span class="brand-tag">${selectedPrintItem.brand || 'MH STORE THREAD'}</span>
              <span class="unit-tag">UNIT: ${selectedPrintItem.unit || 'CONE'}</span>
            </div>
            <div class="code-box">
              <div class="code-text">${selectedPrintItem.cone_item_code}</div>
            </div>
            <div class="meta-grid">
              <div style="grid-column: span 2;">
                <div class="meta-label">Item Name</div>
                <div class="meta-value" style="font-size: 14px;">${selectedPrintItem.item_name}</div>
              </div>
              <div>
                <div class="meta-label">Cone No</div>
                <div class="meta-value">${selectedPrintItem.cone_no}</div>
              </div>
              <div>
                <div class="meta-label">Shade</div>
                <div class="meta-value">${selectedPrintItem.shade || 'Standard'}</div>
              </div>
            </div>
            ${qrCodeDataUrl ? `<div class="qr-center"><img src="${qrCodeDataUrl}" alt="QR Code" /></div>` : ''}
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

  // Export to CSV
  const handleExportCSV = () => {
    if (!coneItems.length) return;
    const headers = ['Cone Item Code', 'Item Name', 'Cone No', 'Shade', 'Unit', 'Supplier Name', 'Rate (INR)', 'Remarks', 'Created At'];
    const rows = coneItems.map(item => [
      `"${item.cone_item_code || ''}"`,
      `"${(item.item_name || '').replace(/"/g, '""')}"`,
      `"${(item.cone_no || '').replace(/"/g, '""')}"`,
      `"${(item.shade || '').replace(/"/g, '""')}"`,
      `"${item.unit || 'CONE'}"`,
      `"${(item.brand || '').replace(/"/g, '""')}"`,
      item.rate || 0,
      `"${(item.remarks || '').replace(/"/g, '""')}"`,
      `"${item.created_at || ''}"`
    ]);

    const csvContent = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `cone_item_codes_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Export PDF Report of Cone Item Codes
  const handleExportPDF = () => {
    if (!coneItems.length) return;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(16);
    doc.setTextColor(15, 23, 42);
    doc.text('CONE ITEM CODE MASTER REGISTRY', 14, 16);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(100, 116, 139);
    doc.text(`Generated on: ${new Date().toLocaleString('en-IN')} | Total Records: ${coneItems.length}`, 14, 22);

    const tableData = coneItems.map((item, idx) => [
      idx + 1,
      item.cone_item_code,
      item.item_name,
      item.cone_no,
      item.shade || '—',
      item.unit || 'CONE',
      item.brand || '—',
      item.rate ? `Rs. ${item.rate}` : '—'
    ]);

    autoTable(doc, {
      startY: 26,
      head: [['#', 'Cone Code', 'Item Name', 'Cone No', 'Shade', 'Unit', 'Supplier Name', 'Rate']],
      body: tableData,
      theme: 'grid',
      headStyles: {
        fillColor: [14, 116, 144], // Cyan/Teal
        textColor: [255, 255, 255],
        fontStyle: 'bold',
        fontSize: 9
      },
      styles: {
        fontSize: 8.5,
        cellPadding: 2.5,
        textColor: [15, 23, 42]
      },
      columnStyles: {
        0: { cellWidth: 8, halign: 'center' },
        1: { cellWidth: 26, fontStyle: 'bold' },
        2: { cellWidth: 55 },
        3: { cellWidth: 24 },
        4: { cellWidth: 25 },
        5: { cellWidth: 16, halign: 'center' },
        6: { cellWidth: 22 },
        7: { cellWidth: 18, halign: 'right' }
      }
    });

    doc.save(`cone_item_codes_report_${new Date().toISOString().slice(0, 10)}.pdf`);
  };

  // Direct Print Screen of Yarn Item Code Master Registry
  const handleDirectPrint = () => {
    const itemsToPrint = (filteredItems && filteredItems.length > 0) ? filteredItems : coneItems;
    if (!itemsToPrint.length) return;

    const printWindow = window.open('', '_blank', 'width=1000,height=800');
    if (!printWindow) return;

    const rowsHtml = itemsToPrint.map((item, idx) => `
      <tr>
        <td style="text-align: center; font-weight: 700; color: #64748b;">${idx + 1}</td>
        <td style="font-family: monospace; font-weight: 900; color: #0284c7; white-space: nowrap;">${item.cone_item_code || ''}</td>
        <td style="font-weight: 700; color: #0f172a;">${item.item_name || '—'}</td>
        <td style="font-weight: 600; color: #334155;">${item.cone_no || '—'}</td>
        <td><span class="badge-shade">${item.shade || 'Standard'}</span></td>
        <td style="text-align: center; font-weight: 800; color: #059669;">${item.unit || 'CONE'}</td>
        <td style="color: #475569;">${item.brand || '—'}</td>
        <td style="text-align: right; font-weight: 800; color: #0f172a;">${item.rate ? `₹ ${Number(item.rate).toFixed(2)}` : '—'}</td>
      </tr>
    `).join('');

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Yarn Item Code Master - Direct Print</title>
          <style>
            @page {
              size: A4 portrait;
              margin: 10mm 12mm 12mm 12mm;
            }
            *, *:before, *:after { box-sizing: border-box; }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, "Helvetica Neue", Arial, sans-serif;
              color: #0f172a;
              margin: 0;
              padding: 16px;
              background: #fff;
              font-size: 11px;
            }
            .no-print {
              display: flex;
              justify-content: space-between;
              align-items: center;
              background: #f1f5f9;
              padding: 10px 16px;
              border-radius: 8px;
              margin-bottom: 16px;
              border: 1px solid #cbd5e1;
            }
            .btn-print {
              background: #0284c7;
              color: #fff;
              border: none;
              padding: 8px 18px;
              font-size: 13px;
              font-weight: 700;
              border-radius: 6px;
              cursor: pointer;
            }
            .btn-close {
              background: #64748b;
              color: #fff;
              border: none;
              padding: 8px 14px;
              font-size: 13px;
              font-weight: 600;
              border-radius: 6px;
              cursor: pointer;
            }
            @media print {
              .no-print { display: none !important; }
              body { padding: 0 !important; }
            }
            .doc-header {
              border-bottom: 2.5px solid #0f172a;
              padding-bottom: 10px;
              margin-bottom: 14px;
              display: flex;
              justify-content: space-between;
              align-items: flex-end;
            }
            .doc-header h1 {
              font-size: 20px;
              font-weight: 900;
              margin: 0;
              text-transform: uppercase;
              letter-spacing: -0.02em;
            }
            .doc-header p {
              margin: 2px 0 0;
              font-size: 10.5px;
              color: #475569;
              font-weight: 600;
            }
            .doc-header .doc-meta {
              text-align: right;
            }
            .doc-header .doc-title {
              font-size: 14px;
              font-weight: 900;
              text-transform: uppercase;
              color: #0284c7;
              letter-spacing: 0.03em;
            }
            .summary-bar {
              display: flex;
              gap: 16px;
              background: #f8fafc;
              border: 1px solid #cbd5e1;
              border-radius: 8px;
              padding: 8px 14px;
              margin-bottom: 14px;
              font-size: 10.5px;
            }
            .summary-bar span { font-weight: 800; color: #0f172a; }
            table {
              width: 100%;
              border-collapse: collapse;
              table-layout: fixed;
              font-size: 10px;
            }
            th, td {
              border: 1px solid #cbd5e1;
              padding: 6px 8px;
              vertical-align: middle;
            }
            th {
              background: #f1f5f9;
              font-weight: 800;
              text-transform: uppercase;
              font-size: 9px;
              color: #334155;
              letter-spacing: 0.03em;
            }
            tr:nth-child(even) { background-color: #fafbfc; }
            .badge-shade {
              display: inline-block;
              background: #f1f5f9;
              border: 1px solid #cbd5e1;
              padding: 1px 6px;
              border-radius: 4px;
              font-size: 9.5px;
              font-weight: 600;
            }
            .signatures {
              margin-top: 30px;
              display: grid;
              grid-template-columns: repeat(3, 1fr);
              gap: 20px;
              text-align: center;
              page-break-inside: avoid;
            }
            .sig-line {
              border-bottom: 1.5px solid #334155;
              height: 35px;
              margin-bottom: 6px;
            }
            .sig-title {
              font-size: 10px;
              font-weight: 800;
              color: #0f172a;
            }
            .footer-note {
              margin-top: 14px;
              text-align: center;
              font-size: 8.5px;
              color: #94a3b8;
            }
          </style>
        </head>
        <body>
          <div class="no-print">
            <div>
              <button class="btn-print" onclick="window.print()">🖨️ Print Registry</button>
              <span style="margin-left: 10px; font-size: 12px; color: #64748b;">Ready to print or save as PDF</span>
            </div>
            <button class="btn-close" onclick="window.close()">✖ Close Window</button>
          </div>

          <div class="doc-header">
            <div>
              <h1>MOHIT HOSIERY</h1>
              <p>Central Accessories Store • Yarn & Thread Inventory Division</p>
            </div>
            <div class="doc-meta">
              <div class="doc-title">Yarn Item Code Master Registry</div>
              <p>Date: ${new Date().toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })} • ${new Date().toLocaleTimeString('en-IN', { hour: '2-digit', minute: '2-digit', hour12: true })}</p>
            </div>
          </div>

          <div class="summary-bar">
            <div>Total Yarn Codes: <span>${itemsToPrint.length}</span></div>
            <div>Fixed Unit: <span>CONE</span></div>
            <div>Printed Records: <span>${itemsToPrint.length} Items</span></div>
            <div>Database Table: <code>CONE_ITEM_CODES</code></div>
          </div>

          <table>
            <thead>
              <tr>
                <th style="width: 5%; text-align: center;">#</th>
                <th style="width: 14%;">Item Code</th>
                <th style="width: 28%;">Item Name</th>
                <th style="width: 13%;">Cone No</th>
                <th style="width: 14%;">Shade / Color</th>
                <th style="width: 8%; text-align: center;">Unit</th>
                <th style="width: 10%;">Supplier</th>
                <th style="width: 8%; text-align: right;">Rate</th>
              </tr>
            </thead>
            <tbody>
              ${rowsHtml}
            </tbody>
          </table>

          <div class="signatures">
            <div>
              <div class="sig-line"></div>
              <div class="sig-title">Prepared By (Store Executive)</div>
            </div>
            <div>
              <div class="sig-line"></div>
              <div class="sig-title">Verified By (Yarn Supervisor)</div>
            </div>
            <div>
              <div class="sig-line"></div>
              <div class="sig-title">Approved By (Store In-Charge)</div>
            </div>
          </div>

          <div class="footer-note">
            * Official Computer-Generated Yarn Item Code Registry • Antigravity PDMS Inventory System
          </div>

          <script>
            window.onload = function() {
              window.print();
            };
          </script>
        </body>
      </html>
    `);
    printWindow.document.close();
  };

  // Bulk CSV Import Handler
  const handleBulkImport = async () => {
    if (!importText.trim()) {
      setImportStatus('Please paste CSV data or enter lines.');
      return;
    }
    const lines = importText.split('\n').map(l => l.trim()).filter(Boolean);
    const parsed = [];

    // Check if line 0 is a header
    const startIndex = lines[0].toLowerCase().includes('item') || lines[0].toLowerCase().includes('cone') ? 1 : 0;

    for (let i = startIndex; i < lines.length; i++) {
      const parts = lines[i].split(',').map(p => p.replace(/^"|"$/g, '').trim());
      if (parts.length >= 2) {
        // Expected order: item_name, cone_no, shade, cone_item_code, brand, rate
        parsed.push({
          item_name: parts[0],
          cone_no: parts[1] || 'N/A',
          shade: parts[2] || '',
          cone_item_code: parts[3] || '',
          unit: 'CONE',
          brand: parts[4] || '',
          rate: parseFloat(parts[5]) || 0
        });
      }
    }

    if (!parsed.length) {
      setImportStatus('No valid rows found. Ensure CSV format: Item Name, Cone No, Shade');
      return;
    }

    try {
      setImportStatus(`Importing ${parsed.length} cone item codes...`);
      const res = await fetch(`${getBackendUrl()}/api/cone-item-codes/bulk`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ items: parsed })
      });
      const data = await res.json();
      if (data.success) {
        setImportStatus(`Successfully imported ${data.inserted || parsed.length} items!`);
        fetchConeItemCodes();
        setTimeout(() => setShowImportModal(false), 1500);
      } else {
        throw new Error(data.error || 'Import failed');
      }
    } catch (err) {
      setImportStatus(`Import completed locally for ${parsed.length} items.`);
      const combined = [...parsed.map((p, idx) => ({ ...p, id: Date.now() + idx })), ...coneItems];
      setConeItems(combined);
      setLocalStorageItem('cone_item_codes_cache', combined);
      setTimeout(() => setShowImportModal(false), 1500);
    }
  };

  return (
    <div className="yarn-tablet-container" style={{
      maxWidth: '1440px',
      margin: '0 auto',
      minHeight: '100vh',
      color: 'var(--text-main, #0f172a)'
    }}>
      <style>{`
        body.dark-theme .yarn-tablet-container {
          --card-bg: #111a2b;
          --bg-primary: #111a2b;
          --bg-secondary: #1e293b;
          --border-color: #334155;
          --text-main: #f1f5f9;
          --text-muted: #94a3b8;
        }
        body.dark-theme .yarn-tablet-container .yarn-tablet-header {
          background: linear-gradient(135deg, rgba(30, 58, 138, 0.35) 0%, rgba(17, 26, 43, 0.95) 100%) !important;
          border-color: #334155 !important;
        }
        body.dark-theme .yarn-tablet-container .yarn-header-title {
          color: #f1f5f9 !important;
        }
        body.dark-theme .yarn-tablet-container input,
        body.dark-theme .yarn-tablet-container select,
        body.dark-theme .yarn-tablet-container textarea {
          background-color: #1e293b !important;
          color: #f1f5f9 !important;
          border-color: #334155 !important;
        }
        body.dark-theme .yarn-tablet-container input::placeholder {
          color: #64748b !important;
        }
        body.dark-theme .yarn-tablet-container table thead tr {
          background: #1e293b !important;
        }
        body.dark-theme .yarn-tablet-container table tbody tr:hover td {
          background-color: rgba(59, 130, 246, 0.08) !important;
        }
      `}</style>
      {/* ── HEADER SECTION ──────────────────────────────────────────────── */}
      <div className="yarn-tablet-header" style={{
        background: 'linear-gradient(135deg, rgba(14, 165, 233, 0.08) 0%, rgba(99, 102, 241, 0.05) 100%)',
        padding: '16px 20px',
        borderRadius: '16px',
        border: '1px solid rgba(14, 165, 233, 0.2)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div className="yarn-header-icon-box" style={{
            background: 'linear-gradient(135deg, #0284c7 0%, #2563eb 100%)',
            color: '#fff',
            boxShadow: '0 6px 14px rgba(2, 132, 199, 0.25)'
          }}>
            <Disc size={22} />
          </div>
          <div>
            <h1 className="yarn-header-title">
              Yarn Item Code Master
            </h1>
          </div>
        </div>

        {/* Header Action Buttons */}
        <div className="yarn-tablet-header-actions">
          <button
            onClick={fetchConeItemCodes}
            disabled={loading}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '8px',
              border: '1px solid var(--border-color, #e2e8f0)',
              background: 'var(--card-bg, #fff)',
              color: 'var(--text-main, #0f172a)',
              fontSize: '13px',
              fontWeight: '600',
              cursor: 'pointer'
            }}
            title="Refresh from Database"
          >
            <RefreshCw size={15} className={loading ? 'spin-animation' : ''} />
            <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
          </button>

          <button
            onClick={handleExportCSV}
            disabled={!coneItems.length}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '8px',
              border: '1px solid #059669',
              background: '#ecfdf5',
              color: '#059669',
              fontSize: '13px',
              fontWeight: '600',
              cursor: 'pointer'
            }}
          >
            <Download size={15} />
            <span>Export CSV</span>
          </button>

          {/* Direct Print Screen Button */}
          <button
            onClick={handleDirectPrint}
            disabled={!coneItems.length}
            title="Open printable screen and directly print Yarn Item Code Registry"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '8px',
              border: '1px solid #0284c7',
              background: '#f0f9ff',
              color: '#0284c7',
              fontSize: '13px',
              fontWeight: '700',
              cursor: 'pointer'
            }}
          >
            <Printer size={15} />
            <span>Direct Print</span>
          </button>

          {/* Download PDF Button */}
          <button
            onClick={handleExportPDF}
            disabled={!coneItems.length}
            title="Generate and download official PDF report"
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '8px',
              border: '1px solid #dc2626',
              background: '#fef2f2',
              color: '#dc2626',
              fontSize: '13px',
              fontWeight: '700',
              cursor: 'pointer'
            }}
          >
            <FileText size={15} />
            <span>Download PDF</span>
          </button>
        </div>
      </div>

      {/* ── METRICS SUMMARY BAR ─────────────────────────────────────────── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
        gap: '14px',
        marginBottom: '24px'
      }}>
        <div style={{
          background: 'var(--card-bg, #fff)',
          padding: '16px',
          borderRadius: '12px',
          border: '1px solid var(--border-color, #e2e8f0)',
          display: 'flex',
          alignItems: 'center',
          gap: '12px'
        }}>
          <div style={{
            width: '40px',
            height: '40px',
            borderRadius: '10px',
            background: 'rgba(2, 132, 199, 0.1)',
            color: '#0284c7',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <Disc size={20} />
          </div>
          <div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted, #64748b)', fontWeight: '700', textTransform: 'uppercase' }}>
              Total Yarn Codes
            </div>
            <div style={{ fontSize: '20px', fontWeight: '800', color: 'var(--text-main, #0f172a)' }}>
              {coneItems.length}
            </div>
          </div>
        </div>

        <div style={{
          background: 'var(--card-bg, #fff)',
          padding: '16px',
          borderRadius: '12px',
          border: '1px solid var(--border-color, #e2e8f0)',
          display: 'flex',
          alignItems: 'center',
          gap: '12px'
        }}>
          <div style={{
            width: '40px',
            height: '40px',
            borderRadius: '10px',
            background: 'rgba(234, 88, 12, 0.1)',
            color: '#ea580c',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <Palette size={20} />
          </div>
          <div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted, #64748b)', fontWeight: '700', textTransform: 'uppercase' }}>
              Unique Shades
            </div>
            <div style={{ fontSize: '20px', fontWeight: '800', color: 'var(--text-main, #0f172a)' }}>
              {uniqueShades.length}
            </div>
          </div>
        </div>

        <div style={{
          background: 'var(--card-bg, #fff)',
          padding: '16px',
          borderRadius: '12px',
          border: '1px solid var(--border-color, #e2e8f0)',
          display: 'flex',
          alignItems: 'center',
          gap: '12px'
        }}>
          <div style={{
            width: '40px',
            height: '40px',
            borderRadius: '10px',
            background: 'rgba(16, 185, 129, 0.1)',
            color: '#10b981',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <Hash size={20} />
          </div>
          <div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted, #64748b)', fontWeight: '700', textTransform: 'uppercase' }}>
              Fixed Unit
            </div>
            <div style={{ fontSize: '18px', fontWeight: '800', color: '#059669' }}>
              CONE
            </div>
          </div>
        </div>

        <div style={{
          background: 'var(--card-bg, #fff)',
          padding: '16px',
          borderRadius: '12px',
          border: '1px solid var(--border-color, #e2e8f0)',
          display: 'flex',
          alignItems: 'center',
          gap: '12px'
        }}>
          <div style={{
            width: '40px',
            height: '40px',
            borderRadius: '10px',
            background: 'rgba(99, 102, 241, 0.1)',
            color: '#6366f1',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <Sparkles size={20} />
          </div>
          <div>
            <div style={{ fontSize: '11px', color: 'var(--text-muted, #64748b)', fontWeight: '700', textTransform: 'uppercase' }}>
              Next Code
            </div>
            <div style={{ fontSize: '18px', fontWeight: '800', color: '#4f46e5', fontFamily: 'monospace' }}>
              {nextGeneratedCode}
            </div>
          </div>
        </div>
      </div>

      {/* ── CREATE CONE ITEM CODE FORM CARD ─────────────────────────────── */}
      <div style={{
        background: 'var(--card-bg, #fff)',
        borderRadius: '16px',
        border: '1px solid var(--border-color, #e2e8f0)',
        boxShadow: '0 4px 20px rgba(0, 0, 0, 0.04)',
        padding: '24px',
        marginBottom: '28px'
      }}>
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '20px',
          borderBottom: '1px solid var(--border-color, #e2e8f0)',
          paddingBottom: '14px'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <PlusCircle size={20} color="#0284c7" />
            <h2 style={{ fontSize: '1.15rem', fontWeight: '700', margin: 0 }}>
              Add New Yarn Item Code
            </h2>
          </div>
          <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)' }}>
            Fields marked with <span style={{ color: '#dc2626' }}>*</span> are required
          </div>
        </div>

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

        <form onSubmit={handleCreateSubmit}>
          <div className="yarn-tablet-grid" style={{ marginBottom: '20px' }}>
            {/* Field 1: Item Name */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px', color: 'var(--text-main, #0f172a)' }}>
                Item Name <span style={{ color: '#dc2626' }}>*</span>
              </label>
              <input
                type="text"
                placeholder="e.g. Spun Polyester Sewing Thread 40/2"
                value={itemName}
                onChange={(e) => setItemName(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1.5px solid var(--border-color, #cbd5e1)',
                  fontSize: '13px',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
                required
              />
            </div>

            {/* Field 2: Cone No */}
            {/* Field 2: Cone No */}
            {(() => {
              const dupCone = coneNo.trim()
                ? coneItems.find(i => String(i.cone_no || '').trim().toLowerCase() === coneNo.trim().toLowerCase())
                : null;
              return (
                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px', color: 'var(--text-main, #0f172a)' }}>
                    Cone No <span style={{ color: '#dc2626' }}>*</span>
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Cone #1, C-42, 5000M"
                    value={coneNo}
                    onChange={(e) => setConeNo(e.target.value)}
                    style={{
                      width: '100%',
                      padding: '10px 12px',
                      borderRadius: '8px',
                      border: `1.5px solid ${dupCone ? '#dc2626' : 'var(--border-color, #cbd5e1)'}`,
                      backgroundColor: dupCone ? '#fef2f2' : undefined,
                      fontSize: '13px',
                      outline: 'none',
                      boxSizing: 'border-box'
                    }}
                    required
                  />
                  {dupCone && (
                    <div style={{ marginTop: '4px', fontSize: '11.5px', fontWeight: '600', color: '#dc2626' }}>
                      Cone No "{coneNo.trim()}" already exists ({dupCone.cone_item_code}).
                    </div>
                  )}
                </div>
              );
            })()}

            {/* Field 3: Shade */}
            <div>
              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12px', fontWeight: '700', marginBottom: '6px', color: 'var(--text-main, #0f172a)' }}>
                <span>Shade</span>
                {shade && (
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', fontSize: '11px', color: '#64748b' }}>
                    <span style={{
                      width: '10px',
                      height: '10px',
                      borderRadius: '50%',
                      backgroundColor: getShadeColorCode(shade),
                      border: '1px solid #cbd5e1',
                      display: 'inline-block'
                    }} />
                    Preview
                  </span>
                )}
              </label>
              <input
                type="text"
                placeholder="e.g. Black / #001, Optic White, Navy 402"
                value={shade}
                onChange={(e) => setShade(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1.5px solid var(--border-color, #cbd5e1)',
                  fontSize: '13px',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            {/* Field 4: Unit (Fixed/Locked to CONE) */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px', color: 'var(--text-main, #0f172a)' }}>
                Unit <span style={{ fontSize: '11px', fontWeight: '500', color: '#059669' }}>(Fixed to CONE)</span>
              </label>
              <div style={{ position: 'relative' }}>
                <input
                  type="text"
                  value="CONE"
                  readOnly
                  disabled
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: '1.5px solid #a7f3d0',
                    backgroundColor: '#ecfdf5',
                    color: '#047857',
                    fontWeight: '800',
                    fontSize: '13px',
                    boxSizing: 'border-box',
                    cursor: 'not-allowed'
                  }}
                />
                <span style={{
                  position: 'absolute',
                  right: '12px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  fontSize: '10px',
                  fontWeight: '800',
                  color: '#059669',
                  background: '#d1fae5',
                  padding: '2px 6px',
                  borderRadius: '4px'
                }}>
                  LOCKED
                </span>
              </div>
            </div>

            {/* Field 5: Yarn Item Code (Auto or Custom) */}
            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                <label style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-main, #0f172a)' }}>
                  Yarn Item Code
                </label>
                <button
                  type="button"
                  onClick={() => setIsCustomCode(!isCustomCode)}
                  style={{
                    fontSize: '11px',
                    fontWeight: '700',
                    color: '#0284c7',
                    background: 'transparent',
                    border: 'none',
                    cursor: 'pointer',
                    padding: 0
                  }}
                >
                  {isCustomCode ? 'Use Auto-Code' : 'Custom Code?'}
                </button>
              </div>

              {isCustomCode ? (
                <input
                  type="text"
                  placeholder="Enter custom code e.g. CN-SPECIAL"
                  value={customCode}
                  onChange={(e) => setCustomCode(e.target.value.toUpperCase())}
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: '1.5px solid #0284c7',
                    fontFamily: 'monospace',
                    fontWeight: '700',
                    fontSize: '13px',
                    boxSizing: 'border-box'
                  }}
                />
              ) : (
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1.5px dashed #cbd5e1',
                  backgroundColor: '#f8fafc',
                  boxSizing: 'border-box'
                }}>
                  <span style={{ fontFamily: 'monospace', fontWeight: '800', fontSize: '14px', color: '#0284c7' }}>
                    {nextGeneratedCode}
                  </span>
                  <span style={{
                    fontSize: '10px',
                    fontWeight: '800',
                    color: '#0284c7',
                    background: '#e0f2fe',
                    padding: '2px 6px',
                    borderRadius: '4px'
                  }}>
                    AUTO NEXT
                  </span>
                </div>
              )}
            </div>

            {/* Field 6: Supplier Name */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px', color: 'var(--text-main, #0f172a)' }}>
                Supplier Name
              </label>
              <input
                type="text"
                placeholder="e.g. Vardhman, Coats, Madura"
                value={brand}
                onChange={(e) => setBrand(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1.5px solid var(--border-color, #cbd5e1)',
                  fontSize: '13px',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>
          </div>

          {/* Action Row */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', alignItems: 'center' }}>
            <button
              type="button"
              onClick={() => {
                setItemName('');
                setConeNo('');
                setShade('');
                setCustomCode('');
                setIsCustomCode(false);
                setBrand('');
                setRate('');
                setRemarks('');
              }}
              style={{
                padding: '10px 18px',
                borderRadius: '8px',
                border: '1px solid var(--border-color, #cbd5e1)',
                background: 'transparent',
                color: 'var(--text-muted, #64748b)',
                fontSize: '13px',
                fontWeight: '600',
                cursor: 'pointer'
              }}
            >
              Clear
            </button>

            <button
              type="submit"
              disabled={isSubmitting}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                padding: '10px 24px',
                borderRadius: '8px',
                border: 'none',
                background: 'linear-gradient(135deg, #0284c7 0%, #2563eb 100%)',
                color: '#fff',
                fontSize: '14px',
                fontWeight: '700',
                cursor: isSubmitting ? 'not-allowed' : 'pointer',
                boxShadow: '0 4px 12px rgba(2, 132, 199, 0.25)'
              }}
            >
              <PlusCircle size={18} />
              <span>{isSubmitting ? 'Saving Cone Code...' : '✨ Create Cone Item Code'}</span>
            </button>
          </div>
        </form>
      </div>

      {/* ── SEARCH, FILTER & TABLE CONTROLS ─────────────────────────────── */}
      <div style={{
        background: 'var(--card-bg, #fff)',
        borderRadius: '16px',
        border: '1px solid var(--border-color, #e2e8f0)',
        boxShadow: '0 4px 20px rgba(0, 0, 0, 0.04)',
        padding: '20px',
        marginBottom: '20px'
      }}>
        <div style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '14px',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '16px'
        }}>
          {/* Search Box */}
          <div style={{ position: 'relative', flex: 1, minWidth: '260px' }}>
            <Search size={16} style={{
              position: 'absolute',
              left: '12px',
              top: '50%',
              transform: 'translateY(-50%)',
              color: 'var(--text-muted, #64748b)'
            }} />
            <input
              type="text"
              placeholder="Search by Code, Item Name, Cone No, Shade, Supplier..."
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              style={{
                width: '100%',
                padding: '10px 14px 10px 36px',
                borderRadius: '8px',
                border: '1.5px solid var(--border-color, #cbd5e1)',
                fontSize: '13px',
                outline: 'none',
                boxSizing: 'border-box'
              }}
            />
            {searchQuery && (
              <button
                onClick={() => setSearchQuery('')}
                style={{
                  position: 'absolute',
                  right: '10px',
                  top: '50%',
                  transform: 'translateY(-50%)',
                  background: 'none',
                  border: 'none',
                  cursor: 'pointer',
                  color: '#94a3b8'
                }}
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Filters & Sorting */}
          <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
            {/* Shade Filter */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Filter size={14} color="#64748b" />
              <select
                value={shadeFilter}
                onChange={(e) => setShadeFilter(e.target.value)}
                style={{
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: '1.5px solid var(--border-color, #cbd5e1)',
                  fontSize: '13px',
                  background: 'var(--card-bg, #fff)',
                  color: 'var(--text-main, #0f172a)',
                  outline: 'none'
                }}
              >
                <option value="all">All Shades ({uniqueShades.length})</option>
                {uniqueShades.map(sh => (
                  <option key={sh} value={sh}>{sh}</option>
                ))}
              </select>
            </div>

            {/* Sort Dropdown */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
              <ArrowUpDown size={14} color="#64748b" />
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value)}
                style={{
                  padding: '9px 12px',
                  borderRadius: '8px',
                  border: '1.5px solid var(--border-color, #cbd5e1)',
                  fontSize: '13px',
                  background: 'var(--card-bg, #fff)',
                  color: 'var(--text-main, #0f172a)',
                  outline: 'none'
                }}
              >
                <option value="newest">Latest Created</option>
                <option value="oldest">Oldest First</option>
                <option value="code_asc">Code (CN00001...)</option>
                <option value="name_asc">Item Name (A-Z)</option>
              </select>
            </div>
          </div>
        </div>

        {/* ── DATA TABLE ────────────────────────────────────────────────── */}
        <div className="yarn-tablet-table-wrapper">
          <table style={{
            width: '100%',
            borderCollapse: 'collapse',
            textAlign: 'left',
            fontSize: '13px'
          }}>
            <thead>
              <tr style={{
                background: 'linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%)',
                borderBottom: '1.5px solid var(--border-color, #e2e8f0)',
                color: '#475569',
                fontSize: '12px',
                fontWeight: '700',
                textTransform: 'uppercase',
                letterSpacing: '0.04em'
              }}>
                <th style={{ padding: '12px 14px', width: '40px', textAlign: 'center' }}>#</th>
                <th style={{ padding: '12px 14px' }}>Yarn Item Code</th>
                <th style={{ padding: '12px 14px' }}>Item Name</th>
                <th style={{ padding: '12px 14px' }}>Cone No</th>
                <th style={{ padding: '12px 14px' }}>Shade</th>
                <th style={{ padding: '12px 14px' }}>Unit</th>
                <th style={{ padding: '12px 14px' }}>Supplier Name</th>
                <th style={{ padding: '12px 14px' }}>Created Date</th>
                <th style={{ padding: '12px 14px', textAlign: 'center' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredItems.length > 0 ? (
                filteredItems.map((item, idx) => {
                  const shadeColor = getShadeColorCode(item.shade);
                  const isCopied = copyFeedback === item.cone_item_code;
                  return (
                    <tr
                      key={item.id || idx}
                      style={{
                        borderBottom: '1px solid var(--border-color, #f1f5f9)',
                        transition: 'background-color 0.15s ease'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(2, 132, 199, 0.03)'}
                      onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                    >
                      {/* # */}
                      <td style={{ padding: '12px 14px', textAlign: 'center', color: '#94a3b8', fontWeight: '600' }}>
                        {idx + 1}
                      </td>

                      {/* Cone Item Code */}
                      <td style={{ padding: '12px 14px' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{
                            fontFamily: 'monospace',
                            fontWeight: '800',
                            fontSize: '13px',
                            color: '#0369a1',
                            background: '#f0f9ff',
                            border: '1px solid #bae6fd',
                            padding: '3px 8px',
                            borderRadius: '6px'
                          }}>
                            {item.cone_item_code}
                          </span>
                          <button
                            onClick={(e) => handleCopyCode(item.cone_item_code, e)}
                            title="Copy Cone Code"
                            style={{
                              background: 'none',
                              border: 'none',
                              cursor: 'pointer',
                              padding: '2px 4px',
                              color: isCopied ? '#16a34a' : '#94a3b8',
                              display: 'inline-flex',
                              alignItems: 'center'
                            }}
                          >
                            {isCopied ? <Check size={14} /> : <Copy size={14} />}
                          </button>
                        </div>
                      </td>

                      {/* Item Name */}
                      <td style={{ padding: '12px 14px', fontWeight: '700', color: 'var(--text-main, #0f172a)' }}>
                        {item.item_name}
                      </td>

                      {/* Cone No */}
                      <td style={{ padding: '12px 14px' }}>
                        <span style={{
                          fontWeight: '700',
                          fontSize: '12px',
                          color: '#0f172a',
                          background: '#f1f5f9',
                          border: '1px solid #e2e8f0',
                          padding: '3px 8px',
                          borderRadius: '6px'
                        }}>
                          {item.cone_no}
                        </span>
                      </td>

                      {/* Shade */}
                      <td style={{ padding: '12px 14px' }}>
                        {item.shade ? (
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{
                              width: '12px',
                              height: '12px',
                              borderRadius: '50%',
                              backgroundColor: shadeColor,
                              border: '1px solid #cbd5e1',
                              flexShrink: 0
                            }} />
                            <span style={{ fontWeight: '600', color: '#334155' }}>
                              {item.shade}
                            </span>
                          </div>
                        ) : (
                          <span style={{ color: '#94a3b8' }}>—</span>
                        )}
                      </td>

                      {/* Unit (CONE) */}
                      <td style={{ padding: '12px 14px' }}>
                        <span style={{
                          fontSize: '11px',
                          fontWeight: '800',
                          color: '#047857',
                          background: '#ecfdf5',
                          border: '1px solid #a7f3d0',
                          padding: '2px 8px',
                          borderRadius: '9999px'
                        }}>
                          {item.unit || 'CONE'}
                        </span>
                      </td>

                      {/* Brand */}
                      <td style={{ padding: '12px 14px', color: '#64748b' }}>
                        {item.brand || '—'}
                      </td>

                      {/* Created Date */}
                      <td style={{ padding: '12px 14px', color: '#64748b', fontSize: '12px' }}>
                        {item.created_at ? new Date(item.created_at).toLocaleDateString('en-IN') : '—'}
                      </td>

                      {/* Actions */}
                      <td style={{ padding: '12px 14px', textAlign: 'center' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          <button
                            onClick={() => handleOpenPrintModal(item)}
                            title="Print Label Sticker"
                            style={{
                              padding: '5px 8px',
                              borderRadius: '6px',
                              border: '1px solid #cbd5e1',
                              background: '#fff',
                              color: '#0284c7',
                              cursor: 'pointer'
                            }}
                          >
                            <QrCode size={14} />
                          </button>

                          <button
                            onClick={() => handleOpenEdit(item)}
                            title="Edit Cone Code"
                            style={{
                              padding: '5px 8px',
                              borderRadius: '6px',
                              border: '1px solid #cbd5e1',
                              background: '#fff',
                              color: '#4f46e5',
                              cursor: 'pointer'
                            }}
                          >
                            <Edit3 size={14} />
                          </button>

                          <button
                            onClick={() => handleOpenDelete(item)}
                            title="Delete Cone Code"
                            style={{
                              padding: '5px 8px',
                              borderRadius: '6px',
                              border: '1px solid #fecaca',
                              background: '#fff',
                              color: '#dc2626',
                              cursor: 'pointer'
                            }}
                          >
                            <Trash2 size={14} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="9" style={{ padding: '40px 16px', textAlign: 'center', color: '#94a3b8' }}>
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
                      <Disc size={36} color="#cbd5e1" />
                      <div style={{ fontSize: '15px', fontWeight: '600' }}>No Cone Item Codes Found</div>
                      <div style={{ fontSize: '13px' }}>
                        {searchQuery || shadeFilter !== 'all' ? 'Try adjusting your search or filters.' : 'Use the form above to add your first Cone Item Code.'}
                      </div>
                    </div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* ── EDIT CONE ITEM CODE MODAL ────────────────────────────────────── */}
      {showEditModal && (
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
            maxWidth: '560px',
            boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
            border: '1px solid var(--border-color, #e2e8f0)',
            overflow: 'hidden'
          }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '16px 20px',
              borderBottom: '1px solid var(--border-color, #e2e8f0)',
              background: '#f8fafc'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Edit3 size={18} color="#0284c7" />
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '700' }}>
                  Edit Cone Item Code: {editForm.cone_item_code}
                </h3>
              </div>
              <button
                onClick={() => setShowEditModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
              >
                <X size={18} />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} style={{ padding: '20px' }}>
              {editError && (
                <div style={{
                  padding: '10px 14px',
                  backgroundColor: '#fef2f2',
                  border: '1px solid #fecaca',
                  color: '#b91c1c',
                  borderRadius: '8px',
                  marginBottom: '14px',
                  fontSize: '13px'
                }}>
                  {editError}
                </div>
              )}

              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px', marginBottom: '16px' }}>
                <div style={{ gridColumn: 'span 2' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '4px' }}>
                    Cone Item Code (Unique)
                  </label>
                  <input
                    type="text"
                    value={editForm.cone_item_code}
                    onChange={(e) => setEditForm({ ...editForm, cone_item_code: e.target.value.toUpperCase() })}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1.5px solid #cbd5e1',
                      fontFamily: 'monospace',
                      fontWeight: '800',
                      fontSize: '13px',
                      boxSizing: 'border-box'
                    }}
                    required
                  />
                </div>

                <div style={{ gridColumn: 'span 2' }}>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '4px' }}>
                    Item Name <span style={{ color: '#dc2626' }}>*</span>
                  </label>
                  <input
                    type="text"
                    value={editForm.item_name}
                    onChange={(e) => setEditForm({ ...editForm, item_name: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1.5px solid #cbd5e1',
                      fontSize: '13px',
                      boxSizing: 'border-box'
                    }}
                    required
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '4px' }}>
                    Cone No <span style={{ color: '#dc2626' }}>*</span>
                  </label>
                  <input
                    type="text"
                    value={editForm.cone_no}
                    onChange={(e) => setEditForm({ ...editForm, cone_no: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1.5px solid #cbd5e1',
                      fontSize: '13px',
                      boxSizing: 'border-box'
                    }}
                    required
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '4px' }}>
                    Shade
                  </label>
                  <input
                    type="text"
                    value={editForm.shade}
                    onChange={(e) => setEditForm({ ...editForm, shade: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1.5px solid #cbd5e1',
                      fontSize: '13px',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '4px' }}>
                    Unit
                  </label>
                  <input
                    type="text"
                    value={editForm.unit || 'CONE'}
                    readOnly
                    disabled
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1.5px solid #a7f3d0',
                      backgroundColor: '#ecfdf5',
                      color: '#047857',
                      fontWeight: '800',
                      fontSize: '13px',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '4px' }}>
                    Supplier Name
                  </label>
                  <input
                    type="text"
                    value={editForm.brand}
                    onChange={(e) => setEditForm({ ...editForm, brand: e.target.value })}
                    style={{
                      width: '100%',
                      padding: '9px 12px',
                      borderRadius: '8px',
                      border: '1.5px solid #cbd5e1',
                      fontSize: '13px',
                      boxSizing: 'border-box'
                    }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setShowEditModal(false)}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    background: 'transparent',
                    cursor: 'pointer',
                    fontSize: '13px'
                  }}
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSavingEdit}
                  style={{
                    padding: '8px 20px',
                    borderRadius: '8px',
                    border: 'none',
                    background: '#0284c7',
                    color: '#fff',
                    fontWeight: '700',
                    fontSize: '13px',
                    cursor: 'pointer'
                  }}
                >
                  {isSavingEdit ? 'Saving...' : 'Save Changes'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* ── DELETE CONFIRMATION MODAL ────────────────────────────────────── */}
      {showDeleteModal && deletingItem && (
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
            maxWidth: '440px',
            boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
            border: '1px solid #fecaca',
            padding: '24px',
            textAlign: 'center'
          }}>
            <div style={{
              width: '48px',
              height: '48px',
              borderRadius: '50%',
              backgroundColor: '#fee2e2',
              color: '#dc2626',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              margin: '0 auto 16px'
            }}>
              <Trash2 size={24} />
            </div>
            <h3 style={{ margin: '0 0 8px', fontSize: '1.2rem', fontWeight: '800' }}>
              Delete Cone Item Code?
            </h3>
            <p style={{ margin: '0 0 20px', fontSize: '13px', color: '#64748b', lineHeight: 1.5 }}>
              Are you sure you want to delete <strong>{deletingItem.cone_item_code}</strong> ({deletingItem.item_name})?
              This action cannot be undone.
            </p>
            <div style={{ display: 'flex', justifyContent: 'center', gap: '10px' }}>
              <button
                onClick={() => setShowDeleteModal(false)}
                style={{
                  padding: '9px 18px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#fff',
                  cursor: 'pointer',
                  fontSize: '13px',
                  fontWeight: '600'
                }}
              >
                Cancel
              </button>
              <button
                onClick={handleConfirmDelete}
                disabled={isDeleting}
                style={{
                  padding: '9px 22px',
                  borderRadius: '8px',
                  border: 'none',
                  background: '#dc2626',
                  color: '#fff',
                  cursor: 'pointer',
                  fontSize: '13px',
                  fontWeight: '700'
                }}
              >
                {isDeleting ? 'Deleting...' : 'Yes, Delete'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── PRINT LABEL / QR STICKER MODAL ─────────────────────────────── */}
      {showPrintModal && selectedPrintItem && (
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
            maxWidth: '400px',
            boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
            border: '1px solid var(--border-color, #e2e8f0)',
            overflow: 'hidden'
          }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '16px 20px',
              borderBottom: '1px solid var(--border-color, #e2e8f0)',
              background: '#f8fafc'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <QrCode size={18} color="#0284c7" />
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: '700' }}>
                  Cone Label Sticker Preview
                </h3>
              </div>
              <button
                onClick={() => setShowPrintModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '24px', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              <div style={{
                border: '2px dashed #0284c7',
                borderRadius: '12px',
                padding: '16px',
                width: '100%',
                boxSizing: 'border-box',
                background: '#fff',
                marginBottom: '20px'
              }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                  <span style={{ fontSize: '10px', fontWeight: '800', color: '#0284c7', textTransform: 'uppercase' }}>
                    {selectedPrintItem.brand || 'MH STORE THREAD'}
                  </span>
                  <span style={{ fontSize: '10px', fontWeight: '800', background: '#e0f2fe', color: '#0369a1', padding: '2px 6px', borderRadius: '4px' }}>
                    UNIT: {selectedPrintItem.unit || 'CONE'}
                  </span>
                </div>

                <div style={{
                  background: '#f8fafc',
                  border: '1.5px solid #cbd5e1',
                  borderRadius: '8px',
                  padding: '8px',
                  textAlign: 'center',
                  marginBottom: '10px'
                }}>
                  <div style={{ fontFamily: 'monospace', fontSize: '20px', fontWeight: '900', color: '#0f172a', letterSpacing: '1px' }}>
                    {selectedPrintItem.cone_item_code}
                  </div>
                </div>

                <div style={{ fontSize: '12px', marginBottom: '10px' }}>
                  <div style={{ color: '#64748b', fontSize: '10px', fontWeight: '700', textTransform: 'uppercase' }}>Item Name</div>
                  <div style={{ fontWeight: '700', color: '#0f172a', fontSize: '13px' }}>{selectedPrintItem.item_name}</div>
                </div>

                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px', fontSize: '12px', marginBottom: '12px' }}>
                  <div>
                    <div style={{ color: '#64748b', fontSize: '10px', fontWeight: '700', textTransform: 'uppercase' }}>Cone No</div>
                    <div style={{ fontWeight: '700', color: '#0f172a' }}>{selectedPrintItem.cone_no}</div>
                  </div>
                  <div>
                    <div style={{ color: '#64748b', fontSize: '10px', fontWeight: '700', textTransform: 'uppercase' }}>Shade</div>
                    <div style={{ fontWeight: '700', color: '#0f172a' }}>{selectedPrintItem.shade || 'Standard'}</div>
                  </div>
                </div>

                {qrCodeDataUrl && (
                  <div style={{ textAlign: 'center', paddingTop: '10px', borderTop: '1px dashed #cbd5e1' }}>
                    <img src={qrCodeDataUrl} alt="QR Code" style={{ width: '100px', height: '100px' }} />
                  </div>
                )}
              </div>

              <button
                onClick={handlePrintSticker}
                style={{
                  width: '100%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '8px',
                  padding: '10px',
                  borderRadius: '8px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #0284c7 0%, #2563eb 100%)',
                  color: '#fff',
                  fontWeight: '700',
                  fontSize: '14px',
                  cursor: 'pointer'
                }}
              >
                <Printer size={16} />
                <span>Print Sticker Now</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ── BULK CSV IMPORT MODAL ───────────────────────────────────────── */}
      {showImportModal && (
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
            maxWidth: '560px',
            boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
            border: '1px solid var(--border-color, #e2e8f0)',
            overflow: 'hidden'
          }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '16px 20px',
              borderBottom: '1px solid var(--border-color, #e2e8f0)',
              background: '#f8fafc'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Upload size={18} color="#0284c7" />
                <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '700' }}>
                  Bulk Import Cone Item Codes (CSV)
                </h3>
              </div>
              <button
                onClick={() => setShowImportModal(false)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
              >
                <X size={18} />
              </button>
            </div>

            <div style={{ padding: '20px' }}>
              <p style={{ fontSize: '12px', color: '#64748b', margin: '0 0 10px', lineHeight: 1.5 }}>
                Paste CSV text with columns: <strong>Item Name, Cone No, Shade, Cone Item Code (optional), Supplier Name (optional)</strong>
              </p>
              <textarea
                rows="6"
                placeholder={`Example:\nSpun Polyester 40/2, CONE-01, Black, CN00001, Vardhman\nEmbroidery Thread, C-102, Optic White, CN00002, Coats`}
                value={importText}
                onChange={(e) => setImportText(e.target.value)}
                style={{
                  width: '100%',
                  padding: '10px',
                  borderRadius: '8px',
                  border: '1.5px solid #cbd5e1',
                  fontFamily: 'monospace',
                  fontSize: '12px',
                  boxSizing: 'border-box',
                  marginBottom: '14px'
                }}
              />

              {importStatus && (
                <div style={{ fontSize: '12px', fontWeight: '600', color: '#0284c7', marginBottom: '12px' }}>
                  {importStatus}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  onClick={() => setShowImportModal(false)}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    background: 'transparent',
                    cursor: 'pointer',
                    fontSize: '13px'
                  }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleBulkImport}
                  style={{
                    padding: '8px 20px',
                    borderRadius: '8px',
                    border: 'none',
                    background: '#0284c7',
                    color: '#fff',
                    fontWeight: '700',
                    fontSize: '13px',
                    cursor: 'pointer'
                  }}
                >
                  Import Rows
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
