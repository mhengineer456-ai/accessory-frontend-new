import React, { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import {
  PackagePlus, Search, RefreshCw, CheckCircle2, AlertCircle, Plus,
  Layers, ChevronDown, Calendar, DollarSign, MapPin, Building2, FileText,
  Hash, Disc, ArrowRight, Check, X, Download
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import SearchableLocationSelect from '../SearchableLocationSelect';
import { getBackendUrl } from '../../utils/api';

export default function ConeMaterialAddView({ currentUser, onNavigateToItemCodes }) {
  // Registered yarn item codes list for dropdown
  const [registeredMaterials, setRegisteredMaterials] = useState([]);
  const [loadingMaterials, setLoadingMaterials] = useState(false);

  // Form Fields
  const [selectedMaterial, setSelectedMaterial] = useState(null);
  const [supplierName, setSupplierName] = useState('');
  const [billNo, setBillNo] = useState('');
  const [location, setLocation] = useState('');
  const [purchaseDate, setPurchaseDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [pricePerCone, setPricePerCone] = useState('');
  const [conePcs, setConePcs] = useState('');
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

  // Dropdown search for yarn item codes
  const [matSearchQuery, setMatSearchQuery] = useState('');
  const [isMatDropdownOpen, setIsMatDropdownOpen] = useState(false);
  const matDropdownRef = useRef(null);

  // Close dropdown on outside click
  useEffect(() => {
    const handleClickOutside = (e) => {
      if (matDropdownRef.current && !matDropdownRef.current.contains(e.target)) {
        setIsMatDropdownOpen(false);
      }
    };
    if (isMatDropdownOpen) {
      document.addEventListener('mousedown', handleClickOutside);
    }
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isMatDropdownOpen]);

  // Clean deduplicated yarn material title
  const cleanYarnTitle = (rawName) => {
    if (!rawName) return '';
    let str = String(rawName).trim();
    // 1. Remove duplicate parenthesized parts like (Shade: xxx) or (xxx)
    str = str.replace(/\s*\((?:Shade:\s*)?[^)]+\)/gi, '');
    // 2. Remove dash repetitions: e.g. "206062 grey thread — 206062" or "rfd — rfd"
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
    // 3. Remove consecutive duplicate words: e.g. "rfd rfd" -> "rfd"
    str = str.replace(/\b(\w+)\s+\1\b/gi, '$1');
    return str.replace(/\s+/g, ' ').trim();
  };

  // Extract shade name from item or cone_material_name
  const extractShade = (p) => {
    if (!p) return '';
    if (p.shade && String(p.shade).trim()) return String(p.shade).trim();
    const raw = p.cone_material_name || p.item_name || '';
    const m = raw.match(/\(Shade:\s*([^)]+)\)/i);
    if (m && m[1]) return m[1].trim();
    return '';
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
  const [successMsg, setSuccessMsg] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  // Recent Purchases History Table
  const [purchases, setPurchases] = useState([]);
  const [loadingPurchases, setLoadingPurchases] = useState(false);
  const [historySearch, setHistorySearch] = useState('');

  // Auto-calculated Total Amount = Price × Quantity
  const totalAmount = useMemo(() => {
    const qty = parseFloat(conePcs) || 0;
    const price = parseFloat(pricePerCone) || 0;
    return Math.round((qty * price) * 100) / 100;
  }, [conePcs, pricePerCone]);

  // Fetch registered cone materials
  const fetchMaterials = useCallback(async () => {
    try {
      setLoadingMaterials(true);
      const res = await fetch(`${getBackendUrl()}/api/cone/materials`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.materials)) {
          setRegisteredMaterials(data.materials);
        }
      }
    } catch (err) {
      console.warn('Failed to fetch cone materials:', err);
    } finally {
      setLoadingMaterials(false);
    }
  }, []);

  // Fetch recent purchases
  const fetchPurchases = useCallback(async () => {
    try {
      setLoadingPurchases(true);
      const res = await fetch(`${getBackendUrl()}/api/cone/add`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.history)) {
          setPurchases(data.history);
        }
      }
    } catch (err) {
      console.warn('Failed to fetch purchases:', err);
    } finally {
      setLoadingPurchases(false);
    }
  }, []);

  // Warehouse locations from database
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
    fetchPurchases();
    fetchLocations();
  }, [fetchMaterials, fetchPurchases, fetchLocations]);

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

    // If no yarn locations in DB yet, provide standard default Yarn Store racks
    if (list.length === 0) {
      for (let i = 1; i <= 10; i++) {
        const defCode = `Yarn Store - RACK ${i}`;
        list.push({ code: defCode, label: defCode, warehouse: 'Yarn Store' });
        seen.add(defCode.toLowerCase());
      }
      list.push({ code: 'Yarn Store - RACK FLOOR', label: 'Yarn Store - RACK FLOOR', warehouse: 'Yarn Store' });
      seen.add('yarn store - rack floor');
    }

    // Include previous yarn purchases locations, ensuring normalized to Yarn Store
    purchases.forEach(p => {
      let locStr = (p.location || '').trim();
      if (!locStr) return;
      let cleanLoc = locStr.replace(/^(?:main\s*store|yarn)\s*[-–]\s*/i, 'Yarn Store - ');
      if (!cleanLoc.toLowerCase().startsWith('yarn store - ')) {
        cleanLoc = `Yarn Store - ${cleanLoc}`;
      }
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
  }, [warehouseLocations, purchases]);

  // Filter materials for dropdown
  const filteredMaterials = useMemo(() => {
    if (!matSearchQuery.trim()) return registeredMaterials;
    const q = matSearchQuery.toLowerCase().trim();
    return registeredMaterials.filter(m =>
      (m.cone_item_code || '').toLowerCase().includes(q) ||
      (m.cone_material_name || '').toLowerCase().includes(q) ||
      (m.item_name || '').toLowerCase().includes(q) ||
      (m.shade || '').toLowerCase().includes(q) ||
      (m.cone_no || '').toLowerCase().includes(q) ||
      (m.supplier_name || '').toLowerCase().includes(q)
    );
  }, [registeredMaterials, matSearchQuery]);

  // Handle Form Submit
  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    if (!selectedMaterial) {
      setErrorMsg('Please select a Yarn Item Code from the Yarn Item Code Master dropdown.');
      return;
    }

    const qty = parseFloat(conePcs);
    if (isNaN(qty) || qty <= 0) {
      setErrorMsg('Please enter a valid Cone PCS (quantity greater than 0).');
      return;
    }
    if (!supplierName.trim()) {
      setErrorMsg('Supplier Name is mandatory.');
      return;
    }
    if (!purchaseDate) {
      setErrorMsg('Purchase Date is mandatory.');
      return;
    }

    setIsSubmitting(true);
    try {
      let cleanLoc = location.trim() || selectedMaterial.location || 'Yarn Store - RACK 1';
      cleanLoc = cleanLoc.replace(/^(?:main\s*store|yarn)\s*[-–]\s*/i, 'Yarn Store - ');
      if (!cleanLoc.toLowerCase().startsWith('yarn store - ')) {
        cleanLoc = `Yarn Store - ${cleanLoc}`;
      }

      const payload = {
        is_new_material: false,
        cone_material_name: selectedMaterial.cone_material_name || selectedMaterial.item_name || '',
        cone_item_code: selectedMaterial.cone_item_code,
        supplier_name: supplierName.trim(),
        bill_no: billNo.trim(),
        location: cleanLoc,
        purchase_date: purchaseDate,
        price: parseFloat(pricePerCone) || 0,
        cone_pcs: qty,
        total_amount: totalAmount,
        meter: selectedMeter,
        remarks: remarks.trim(),
        created_by: currentUser?.name || 'Store Person'
      };

      const res = await fetch(`${getBackendUrl()}/api/cone/add`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });

      const data = await res.json();
      if (!res.ok || !data.success) {
        throw new Error(data.error || 'Failed to record yarn stock purchase');
      }

      const assignedLoc = cleanLoc;
      setSuccessMsg(
        `Yarn Stock Inward Recorded! Item Code: ${data.stockEntry?.cone_item_code} | ${qty} CONE added to inventory. Warehouse Location "${assignedLoc}" stored for next time.`
      );

      // Reset form
      setSelectedMaterial(null);
      setSupplierName('');
      setBillNo('');
      setLocation('');
      setPricePerCone('');
      setConePcs('');
      setMeterOption('10000mtr');
      setCustomMeter('');
      setRemarks('');

      // Refresh data
      fetchMaterials();
      fetchPurchases();
      fetchLocations();

      setTimeout(() => setSuccessMsg(''), 6000);
    } catch (err) {
      setErrorMsg(err.message || 'Error adding yarn stock entry');
    } finally {
      setIsSubmitting(false);
    }
  };

  // Filtered purchases table
  const displayedPurchases = useMemo(() => {
    if (!historySearch.trim()) return purchases;
    const q = historySearch.toLowerCase().trim();
    return purchases.filter(p =>
      (p.cone_item_code || '').toLowerCase().includes(q) ||
      (p.cone_material_name || '').toLowerCase().includes(q) ||
      (extractShade(p) || '').toLowerCase().includes(q) ||
      (p.supplier_name || '').toLowerCase().includes(q) ||
      (p.bill_no || '').toLowerCase().includes(q) ||
      (p.location || '').toLowerCase().includes(q) ||
      (p.meter || '').toLowerCase().includes(q)
    );
  }, [purchases, historySearch]);

  // Download Black & White Print-Ready PDF of all inward details
  const handleDownloadPDFInward = () => {
    try {
      if (!displayedPurchases || displayedPurchases.length === 0) {
        alert('No yarn stock inward records available to download.');
        return;
      }

      const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });

      // Title & Header Information (Black & White Print Friendly)
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(15);
      doc.setTextColor(0, 0, 0);
      doc.text('YARN MATERIAL STOCK INWARD AUDIT REPORT', 25, 32);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(60, 60, 60);
      const generatedAt = new Date().toLocaleString('en-IN');
      doc.text(`Generated: ${generatedAt}  |  Filtered Records: ${displayedPurchases.length}  |  Unit: CONE  |  Mode: Monochrome (Print-Ready)`, 25, 46);

      // KPI Totals across filtered set
      const totalCones = displayedPurchases.reduce((sum, p) => sum + (parseFloat(p.cone_pcs) || 0), 0);
      const totalAmount = displayedPurchases.reduce((sum, p) => sum + (parseFloat(p.total_amount) || 0), 0);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(0, 0, 0);
      doc.text(
        `Total Entries: ${displayedPurchases.length}    |    Total Cones Inward: +${totalCones} CONE    |    Total Value: Rs. ${totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`,
        25,
        60
      );

      // Table Headers (All 13 details)
      const headers = [
        ['#', 'Item Code', 'Yarn Material Name', 'Shade', 'Supplier Name', 'Bill No', 'Location', 'Purchase Date', 'Price (Rs.)', 'Cones', 'Meter', 'Total (Rs.)', 'Remarks']
      ];

      const bodyData = displayedPurchases.map((p, idx) => {
        const materialName = cleanYarnTitle(p.cone_material_name) || p.cone_material_name || '—';
        const shade = extractShade(p) || '—';
        const price = parseFloat(p.price || 0).toFixed(2);
        const cones = `+${p.cone_pcs} ${p.unit || 'CONE'}`;
        const total = parseFloat(p.total_amount || 0).toFixed(2);
        const dateStr = p.purchase_date ? String(p.purchase_date).slice(0, 10) : '—';

        return [
          idx + 1,
          p.cone_item_code || '—',
          materialName,
          shade,
          p.supplier_name || '—',
          p.bill_no || '—',
          p.location || '—',
          dateStr,
          price,
          cones,
          p.meter || '—',
          total,
          p.remarks || '—'
        ];
      });

      // AutoTable with Crisp Black & White Print Theme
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
          overflow: 'linebreak'
        },
        headStyles: {
          fillColor: [240, 240, 240], // Light neutral gray for sharp B&W print
          textColor: [0, 0, 0],
          fontStyle: 'bold',
          fontSize: 8,
          lineWidth: 0.75,
          lineColor: [0, 0, 0]
        },
        alternateRowStyles: {
          fillColor: [252, 252, 252] // High-contrast B&W paper legibility
        },
        columnStyles: {
          0: { halign: 'center', cellWidth: 22 },
          1: { halign: 'center', cellWidth: 50, fontStyle: 'bold' },
          2: { cellWidth: 95, fontStyle: 'bold' },
          3: { cellWidth: 55 },
          4: { cellWidth: 75 },
          5: { halign: 'center', cellWidth: 45 },
          6: { cellWidth: 80 },
          7: { halign: 'center', cellWidth: 55 },
          8: { halign: 'right', cellWidth: 45 },
          9: { halign: 'right', cellWidth: 55, fontStyle: 'bold' },
          10: { halign: 'center', cellWidth: 48 },
          11: { halign: 'right', cellWidth: 62, fontStyle: 'bold' },
          12: { cellWidth: 'auto' }
        },
        didDrawPage: (data) => {
          const pageCount = doc.internal.getNumberOfPages();
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(90, 90, 90);
          doc.text(
            'Yarn Stock Inward Audit Report — Print Ready (B&W)',
            25,
            doc.internal.pageSize.height - 12
          );
          doc.text(
            `Page ${data.pageNumber} of ${pageCount}`,
            doc.internal.pageSize.width - 70,
            doc.internal.pageSize.height - 12
          );
        }
      });

      doc.save(`Yarn_Stock_Inward_Audit_BW_${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch (err) {
      alert('Failed to generate PDF: ' + err.message);
    }
  };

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
            <PackagePlus size={22} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h1 className="yarn-header-title" style={{ color: '#ffffff' }}>
                Yarn Material Add (Stock Entry)
              </h1>
              <span style={{
                fontSize: '10.5px',
                fontWeight: '800',
                padding: '2px 8px',
                borderRadius: '9999px',
                backgroundColor: 'rgba(255, 255, 255, 0.15)',
                color: '#e0f2fe',
                border: '1px solid rgba(186, 230, 253, 0.35)'
              }}>
                Unit: CONE
              </span>
            </div>
          </div>
        </div>

        <button
          onClick={() => { fetchMaterials(); fetchPurchases(); fetchLocations(); }}
          disabled={loadingMaterials || loadingPurchases || loadingLocations}
          className="yarn-touch-btn"
          style={{
            border: '1px solid rgba(255, 255, 255, 0.25)',
            background: 'rgba(255, 255, 255, 0.12)',
            color: '#ffffff',
            fontWeight: '700'
          }}
        >
          <RefreshCw size={14} className={(loadingPurchases || loadingLocations) ? 'spin-animation' : ''} />
          <span>Refresh</span>
        </button>
      </div>

      {/* ── STOCK ENTRY FORM CARD ───────────────────────────────────────── */}
      <div className="yarn-tablet-card">
        {/* Banner if no item codes exist */}
        {registeredMaterials.length === 0 && !loadingMaterials && (
          <div style={{
            padding: '16px 20px',
            backgroundColor: '#fffbeb',
            border: '1.5px solid #fde68a',
            borderRadius: '12px',
            marginBottom: '22px',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{
                width: '36px',
                height: '36px',
                borderRadius: '8px',
                backgroundColor: '#fef3c7',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: '#d97706',
                flexShrink: 0
              }}>
                <AlertCircle size={22} />
              </div>
              <div>
                <div style={{ fontWeight: '800', fontSize: '14px', color: '#92400e' }}>
                  No Yarn Item Codes Registered Yet
                </div>
                <div style={{ fontSize: '12.5px', color: '#b45309' }}>
                  Yarn Item Codes are created in <b>Yarn Item Code Master</b>. Please register codes first to record stock purchases.
                </div>
              </div>
            </div>
            {onNavigateToItemCodes && (
              <button
                type="button"
                onClick={onNavigateToItemCodes}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '9px 18px',
                  borderRadius: '8px',
                  backgroundColor: '#d97706',
                  color: '#fff',
                  fontWeight: '700',
                  fontSize: '13px',
                  border: 'none',
                  cursor: 'pointer',
                  boxShadow: '0 2px 6px rgba(217, 119, 6, 0.25)'
                }}
              >
                <span>Go to Yarn Item Code Master</span>
                <ArrowRight size={15} />
              </button>
            )}
          </div>
        )}

        {/* Notifications */}
        {errorMsg && (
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
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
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
            <span>{successMsg}</span>
          </div>
        )}

        <form onSubmit={handleSubmit}>
          {/* Material Identity Section */}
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
              <div style={{ fontSize: '13px', fontWeight: '800', textTransform: 'uppercase', color: 'var(--text-main, #1e3a8a)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Disc size={16} color="#1e3a8a" />
                <span>Yarn Material Identification (From Code Master)</span>
              </div>
              {onNavigateToItemCodes && (
                <button
                  type="button"
                  className="yarn-manage-code-btn"
                  onClick={onNavigateToItemCodes}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 12px',
                    borderRadius: '6px',
                    border: '1px solid #bfdbfe',
                    background: '#eff6ff',
                    color: '#1e3a8a',
                    fontSize: '12px',
                    fontWeight: '700',
                    cursor: 'pointer'
                  }}
                >
                  <Plus size={14} />
                  <span>Create / Manage in Yarn Item Code Master</span>
                </button>
              )}
            </div>

            {/* UPPER ROW: Full-width Yarn Item Code Selector */}
            <div style={{ marginBottom: '16px', position: 'relative' }} ref={matDropdownRef}>
              <label style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', fontSize: '12px', fontWeight: '800', marginBottom: '6px', color: '#0f172a' }}>
                <span>Select Yarn Item Code <span style={{ color: '#dc2626' }}>*</span></span>
                {selectedMaterial && (
                  <span style={{ fontSize: '11px', color: '#0284c7', fontWeight: '700' }}>
                    Active Master Code: <strong style={{ fontFamily: 'monospace' }}>#{selectedMaterial.cone_item_code}</strong>
                  </span>
                )}
              </label>

              <div
                className="yarn-item-select-trigger"
                onClick={() => setIsMatDropdownOpen(!isMatDropdownOpen)}
                style={{
                  padding: '11px 14px',
                  borderRadius: '10px',
                  border: selectedMaterial ? '2px solid #0284c7' : '1.5px solid #cbd5e1',
                  background: selectedMaterial ? '#f0f9ff' : '#ffffff',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  boxShadow: selectedMaterial ? '0 0 0 3px rgba(2, 132, 199, 0.12)' : 'none',
                  transition: 'all 0.2s ease',
                  width: '100%',
                  boxSizing: 'border-box'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', minWidth: 0, flex: 1 }}>
                  <Search size={18} color={selectedMaterial ? '#0284c7' : '#94a3b8'} style={{ flexShrink: 0 }} />
                  {selectedMaterial ? (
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
                        {selectedMaterial.cone_item_code}
                      </span>
                      <span style={{ fontSize: '14px', fontWeight: '800', color: '#0f172a' }}>
                        {cleanYarnTitle(selectedMaterial.cone_material_name || selectedMaterial.item_name)}
                      </span>
                      {selectedMaterial.shade && (
                        <span style={{ fontSize: '11px', fontWeight: '700', color: '#0369a1', background: '#e0f2fe', padding: '1px 7px', borderRadius: '4px' }}>
                          Shade: {selectedMaterial.shade}
                        </span>
                      )}
                      {selectedMaterial.cone_no && (
                        <span style={{ fontSize: '11px', fontWeight: '700', color: '#475569', background: '#e2e8f0', padding: '1px 7px', borderRadius: '4px' }}>
                          Cone: {selectedMaterial.cone_no}
                        </span>
                      )}
                      {selectedMaterial.supplier_name && (
                        <span style={{ fontSize: '11px', fontWeight: '600', color: '#64748b' }}>
                          • Supplier: <strong style={{ color: '#0f172a' }}>{selectedMaterial.supplier_name}</strong>
                        </span>
                      )}
                    </div>
                  ) : (
                    <span style={{ fontSize: '13px', fontWeight: '500', color: '#94a3b8' }}>
                      — Click or search to select registered Yarn Item Code from Code Master —
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0 }}>
                  {selectedMaterial && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedMaterial(null);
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
                  <ChevronDown size={18} color="#64748b" style={{ transform: isMatDropdownOpen ? 'rotate(180deg)' : 'none', transition: 'transform 0.2s ease' }} />
                </div>
              </div>

              {/* Spacious Dropdown Menu */}
              {isMatDropdownOpen && (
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
                      placeholder="Search by code (e.g. CN00010), yarn name, shade (white), or supplier..."
                      value={matSearchQuery}
                      onChange={(e) => setMatSearchQuery(e.target.value)}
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
                    {filteredMaterials.length > 0 ? (
                      filteredMaterials.map(m => {
                        const isSelected = selectedMaterial?.cone_item_code === m.cone_item_code;
                        const cleanedTitle = cleanYarnTitle(m.cone_material_name || m.item_name);
                        return (
                          <div
                            key={m.id || m.cone_item_code}
                            className="yarn-dropdown-row"
                            data-selected={isSelected ? 'true' : 'false'}
                            onClick={() => {
                              setSelectedMaterial(m);
                              if (m.location) {
                                setLocation(m.location);
                              }
                              if (m.supplier_name && (!supplierName || supplierName === '')) {
                                setSupplierName(m.supplier_name);
                              }
                              setIsMatDropdownOpen(false);
                            }}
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
                                {m.cone_item_code}
                              </span>
                              <div style={{ minWidth: 0, flex: 1 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                  <span className="yarn-dropdown-title" style={{ fontWeight: '800', fontSize: '13px', color: '#0f172a' }}>
                                    {cleanedTitle}
                                  </span>
                                  {m.shade && (
                                    <span className="yarn-dropdown-pill" style={{ fontSize: '11px', fontWeight: '700', color: '#0369a1', background: '#f0f9ff', border: '1px solid #bae6fd', padding: '1px 6px', borderRadius: '4px' }}>
                                      Shade: {m.shade}
                                    </span>
                                  )}
                                </div>
                                <div style={{ fontSize: '11px', color: '#64748b', marginTop: '3px', display: 'flex', gap: '10px', flexWrap: 'wrap', alignItems: 'center' }}>
                                  {m.cone_no && <span>Cone No: <strong>{m.cone_no}</strong></span>}
                                  {m.supplier_name && <span>Supplier: <strong>{m.supplier_name}</strong></span>}
                                  {m.location && (
                                    <span className="yarn-dropdown-pill" style={{ color: '#0369a1', backgroundColor: '#e0f2fe', padding: '1px 6px', borderRadius: '4px', fontWeight: '700' }}>
                                      📍 {m.location}
                                    </span>
                                  )}
                                </div>
                              </div>
                            </div>

                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexShrink: 0, marginLeft: '12px' }}>
                              <span className="yarn-dropdown-stock-pill" style={{
                                fontSize: '11px',
                                color: '#059669',
                                fontWeight: '800',
                                backgroundColor: '#d1fae5',
                                border: '1px solid #a7f3d0',
                                padding: '3px 10px',
                                borderRadius: '14px',
                                whiteSpace: 'nowrap'
                              }}>
                                {m.available_cone_pcs || 0} CONE
                              </span>
                              {isSelected && <Check size={16} color="#0284c7" />}
                            </div>
                          </div>
                        );
                      })
                    ) : (
                      <div style={{ padding: '16px', textAlign: 'center', color: '#94a3b8', fontSize: '12px' }}>
                        {registeredMaterials.length === 0
                          ? 'No yarn item codes found. Click above to create one in Yarn Item Code Master.'
                          : 'No matching codes found.'}
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>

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
                <div className="yarn-readonly-box" style={{
                  ...standardControlStyle,
                  background: selectedMaterial ? '#ffffff' : '#f8fafc',
                  color: selectedMaterial ? '#0f172a' : '#94a3b8',
                  overflow: 'hidden'
                }}>
                  <span
                    style={{
                      whiteSpace: 'nowrap',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      fontWeight: selectedMaterial ? '700' : '500',
                      width: '100%'
                    }}
                    title={selectedMaterial ? cleanYarnTitle(selectedMaterial.cone_material_name || selectedMaterial.item_name) : ''}
                  >
                    {selectedMaterial ? (
                      cleanYarnTitle(selectedMaterial.cone_material_name || selectedMaterial.item_name)
                    ) : (
                      '— Select code above to view name —'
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
                <div className="yarn-readonly-box" style={{
                  ...standardControlStyle,
                  background: selectedMaterial ? '#ffffff' : '#f8fafc',
                  color: selectedMaterial ? '#0f172a' : '#94a3b8',
                  overflow: 'hidden'
                }}>
                  {selectedMaterial ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap', overflow: 'hidden' }}>
                      {selectedMaterial.cone_no && (
                        <span style={{ background: '#f1f5f9', padding: '2px 8px', borderRadius: '4px', fontSize: '11.5px', fontWeight: '700', color: '#334155' }}>
                          Cone: {selectedMaterial.cone_no}
                        </span>
                      )}
                      {selectedMaterial.shade && (
                        <span style={{ background: '#e0f2fe', color: '#0369a1', padding: '2px 8px', borderRadius: '4px', fontSize: '11.5px', fontWeight: '700' }}>
                          Shade: {selectedMaterial.shade}
                        </span>
                      )}
                      {!selectedMaterial.cone_no && !selectedMaterial.shade && <span style={{ color: '#64748b' }}>Standard</span>}
                    </div>
                  ) : (
                    <span style={{ color: '#94a3b8', fontWeight: '500' }}>— None —</span>
                  )}
                </div>
              </div>

              {/* Field 3: Registered Supplier from Master */}
              <div>
                <label style={standardLabelStyle}>
                  <span>Supplier in Master</span>
                  <span style={{ color: '#0284c7', fontSize: '11px', fontWeight: '700', marginLeft: '4px' }}>(Auto-Fetched)</span>
                </label>
                <div className="yarn-readonly-box" style={{
                  ...standardControlStyle,
                  background: selectedMaterial ? '#ffffff' : '#f8fafc',
                  color: selectedMaterial ? '#0f172a' : '#94a3b8',
                  overflow: 'hidden'
                }}>
                  {selectedMaterial?.supplier_name ? (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                      <Building2 size={14} color="#0284c7" style={{ flexShrink: 0 }} />
                      <span style={{ fontWeight: '700', color: 'var(--text-main, #0f172a)', overflow: 'hidden', textOverflow: 'ellipsis' }}>{selectedMaterial.supplier_name}</span>
                    </div>
                  ) : (
                    <span style={{ color: '#94a3b8', fontWeight: '500' }}>— No supplier registered —</span>
                  )}
                </div>
              </div>

              {/* Field 4: Unit & Live Stock */}
              <div>
                <label style={standardLabelStyle}>
                  <span>Current Live Stock & Unit</span>
                </label>
                <div className="yarn-stock-box" style={{
                  ...standardControlStyle,
                  border: '1.5px solid #a7f3d0',
                  background: '#ecfdf5',
                  justifyContent: 'space-between'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0, overflow: 'hidden' }}>
                    <span style={{ fontWeight: '800', fontSize: '13px', whiteSpace: 'nowrap' }}>
                      {selectedMaterial ? `${selectedMaterial.available_cone_pcs || 0} CONE` : '0 CONE'}
                    </span>
                    {selectedMaterial?.location && (
                      <span style={{ fontSize: '11px', color: '#0369a1', background: '#e0f2fe', padding: '2px 6px', borderRadius: '4px', fontWeight: '700', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', maxWidth: '120px' }} title={selectedMaterial.location}>
                        📍 {selectedMaterial.location.replace(/^Yarn Store\s*[-–]\s*/i, '')}
                      </span>
                    )}
                  </div>
                  <span className="yarn-stock-unit-pill" style={{
                    fontSize: '10px',
                    fontWeight: '800',
                    color: '#065f46',
                    background: '#d1fae5',
                    padding: '2px 6px',
                    borderRadius: '4px',
                    whiteSpace: 'nowrap',
                    flexShrink: 0
                  }}>
                    UNIT: CONE (LOCKED)
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Purchase Details Section (Matches Exact 4-Column Grid and 42px Control Heights) */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
            gap: '14px',
            marginBottom: '20px'
          }}>
            {/* Field 1: Supplier Name */}
            <div>
              <label style={standardLabelStyle}>
                <span>Supplier Name <span style={{ color: '#dc2626' }}>*</span></span>
              </label>
              <input
                type="text"
                placeholder="e.g. Vardhman Textiles Ltd"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                style={standardControlStyle}
                required
              />
            </div>

            {/* Field 2: Bill Number */}
            <div>
              <label style={standardLabelStyle}>
                <span>Bill Number</span>
              </label>
              <input
                type="text"
                placeholder="e.g. INV-9842"
                value={billNo}
                onChange={(e) => setBillNo(e.target.value)}
                style={standardControlStyle}
              />
            </div>

            {/* Field 3: Location / Rack (Searchable Warehouse Locations) */}
            <div style={{ position: 'relative', zIndex: 40 }}>
              <div style={{ ...standardLabelStyle, justifyContent: 'space-between', color: '#334155' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '4px', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  <MapPin size={13} color="#0284c7" style={{ flexShrink: 0 }} />
                  <span>Warehouse Location / Rack</span>
                </div>
                {selectedMaterial?.location && (
                  <button
                    type="button"
                    onClick={() => setLocation(selectedMaterial.location)}
                    style={{
                      border: 'none',
                      background: '#e0f2fe',
                      color: '#0369a1',
                      fontSize: '10px',
                      fontWeight: '700',
                      borderRadius: '4px',
                      padding: '2px 6px',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                      maxWidth: '120px',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis'
                    }}
                    title={`Restore saved rack: ${selectedMaterial.location}`}
                  >
                    Saved: {selectedMaterial.location.replace(/^Yarn Store\s*[-–]\s*/i, '')}
                  </button>
                )}
              </div>
              <SearchableLocationSelect
                locations={locationOptions}
                value={location}
                onChange={setLocation}
                placeholder="-- Select Warehouse Rack --"
                allowCustom={true}
                buttonStyle={{
                  height: '42px',
                  minHeight: '42px',
                  maxHeight: '42px',
                  borderRadius: '8px',
                  border: '1.5px solid #cbd5e1',
                  fontSize: '13px',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            {/* Field 4: Purchase Date */}
            <div>
              <label style={standardLabelStyle}>
                <span>Purchase Date <span style={{ color: '#dc2626' }}>*</span></span>
              </label>
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                style={standardControlStyle}
                required
              />
            </div>

            {/* Field 5: Price Per Cone */}
            <div>
              <label style={standardLabelStyle}>
                <span>Price Per Cone (₹)</span>
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="0.00"
                value={pricePerCone}
                onChange={(e) => setPricePerCone(e.target.value)}
                style={standardControlStyle}
              />
            </div>

            {/* Field 6: Cone PCS (Quantity) */}
            <div>
              <label style={standardLabelStyle}>
                <span>Cone PCS (Quantity) <span style={{ color: '#dc2626' }}>*</span></span>
              </label>
              <input
                type="number"
                step="1"
                min="1"
                placeholder="e.g. 50"
                value={conePcs}
                onChange={(e) => setConePcs(e.target.value)}
                style={{
                  ...standardControlStyle,
                  border: '1.5px solid #059669',
                  fontWeight: '700'
                }}
                required
              />
            </div>

            {/* Field 7: Meter / Length per Cone (Unified 42px High Controls) */}
            <div>
              <div style={{ ...standardLabelStyle, justifyContent: 'space-between' }}>
                <span>Meter / Length <span style={{ color: '#0284c7', fontSize: '11px' }}>(per Cone)</span></span>
                {selectedMeter && (
                  <span style={{ fontSize: '10.5px', fontWeight: '800', color: '#0284c7', backgroundColor: '#e0f2fe', padding: '1px 6px', borderRadius: '4px' }}>
                    {selectedMeter}
                  </span>
                )}
              </div>

              {meterOption === 'manual' ? (
                <div style={{ display: 'flex', gap: '4px', height: '42px', boxSizing: 'border-box' }}>
                  <input
                    type="text"
                    placeholder="e.g. 5000mtr"
                    value={customMeter}
                    onChange={(e) => setCustomMeter(e.target.value)}
                    style={{
                      flex: 1,
                      height: '42px',
                      padding: '0 10px',
                      borderRadius: '8px',
                      border: '1.5px solid #0284c7',
                      fontSize: '13px',
                      fontWeight: '700',
                      boxSizing: 'border-box',
                      outline: 'none'
                    }}
                    autoFocus
                  />
                  <button
                    type="button"
                    onClick={() => setMeterOption('10000mtr')}
                    style={{
                      height: '42px',
                      padding: '0 8px',
                      borderRadius: '8px',
                      border: '1.5px solid #cbd5e1',
                      background: '#f8fafc',
                      color: '#64748b',
                      fontSize: '11px',
                      fontWeight: '700',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap'
                    }}
                    title="Switch back to preset meter options"
                  >
                    Presets ↺
                  </button>
                </div>
              ) : (
                <div style={{ display: 'flex', gap: '4px', height: '42px', boxSizing: 'border-box' }}>
                  {['10000mtr', '2000mtr', '900mtr'].map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      className="yarn-meter-btn"
                      data-active={meterOption === opt ? 'true' : 'false'}
                      onClick={() => { setMeterOption(opt); setCustomMeter(''); }}
                      style={{
                        flex: 1,
                        height: '42px',
                        borderRadius: '8px',
                        border: meterOption === opt ? '2px solid #1e3a8a' : '1.5px solid #cbd5e1',
                        background: meterOption === opt ? '#eff6ff' : '#ffffff',
                        color: meterOption === opt ? '#1e3a8a' : '#334155',
                        fontSize: '11px',
                        fontWeight: meterOption === opt ? '800' : '600',
                        cursor: 'pointer',
                        padding: 0,
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        transition: 'all 0.15s ease'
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
                      borderRadius: '8px',
                      border: '1.5px solid #cbd5e1',
                      background: '#ffffff',
                      color: '#475569',
                      fontSize: '11px',
                      fontWeight: '600',
                      cursor: 'pointer',
                      padding: 0,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    Manual
                  </button>
                </div>
              )}
            </div>

            {/* Field 8: Total Amount (Auto-Calculated) */}
            <div>
              <label style={standardLabelStyle}>
                <span>Total Amount (₹)</span>
                <span style={{ color: '#64748b', fontSize: '11px', marginLeft: '4px' }}>(Price × Qty)</span>
              </label>
              <div className="yarn-readonly-box" style={{
                height: '42px',
                maxHeight: '42px',
                padding: '0 12px',
                display: 'flex',
                alignItems: 'center',
                borderRadius: '8px',
                border: '1.5px solid #e2e8f0',
                background: '#f8fafc',
                fontWeight: '800',
                fontSize: '14px',
                color: '#0f172a',
                boxSizing: 'border-box'
              }}>
                ₹ {totalAmount.toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </div>
            </div>

            {/* Field 9: Remarks / Notes (Spans across all columns cleanly) */}
            <div style={{ gridColumn: '1 / -1' }}>
              <label style={standardLabelStyle}>
                <span>Remarks / Notes</span>
              </label>
              <input
                type="text"
                placeholder="Optional notes or batch details"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                style={standardControlStyle}
              />
            </div>
          </div>

          {/* Form Actions */}
          <div className="yarn-tablet-footer-actions">
            <div className="yarn-tablet-btn-group" style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', width: '100%' }}>
              <button
                type="button"
                onClick={() => {
                  setSelectedMaterial(null);
                  setSupplierName('');
                  setBillNo('');
                  setLocation('');
                  setPricePerCone('');
                  setConePcs('');
                  setMeterOption('10000mtr');
                  setCustomMeter('');
                  setRemarks('');
                }}
                className="yarn-touch-btn"
                style={{
                  height: '42px',
                  padding: '0 20px',
                  borderRadius: '8px',
                  border: '1.5px solid #cbd5e1',
                  background: '#ffffff',
                  fontSize: '13px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  color: '#64748b'
                }}
              >
                Reset Form
              </button>

              <button
                type="submit"
                disabled={isSubmitting}
                className="yarn-touch-btn"
                style={{
                  height: '42px',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '0 24px',
                  borderRadius: '8px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #0f172a 0%, #172554 55%, #1e3a8a 100%)',
                  color: '#fff',
                  fontSize: '13.5px',
                  fontWeight: '700',
                  cursor: isSubmitting ? 'not-allowed' : 'pointer',
                  boxShadow: '0 4px 12px rgba(30, 58, 138, 0.28)'
                }}
              >
                <PackagePlus size={18} />
                <span>{isSubmitting ? 'Recording Inward...' : 'Confirm & Add Yarn Stock'}</span>
              </button>
            </div>
          </div>
        </form>
      </div>

      {/* ── RECENT PURCHASES AUDIT TABLE ────────────────────────────────── */}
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
            <h2 style={{ fontSize: '1.15rem', fontWeight: '800', margin: 0, color: '#0f172a' }}>
              Recent Yarn Stock Inward Entries
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748b' }}>
              Real-time audit log from <code>cone_add</code> table
            </p>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <button
              type="button"
              onClick={handleDownloadPDFInward}
              style={{
                padding: '7px 14px',
                borderRadius: '8px',
                border: '1.5px solid #1e293b',
                background: '#0f172a',
                color: '#ffffff',
                fontSize: '12px',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: '0 1px 3px rgba(15, 23, 42, 0.2)',
                transition: 'all 0.15s ease'
              }}
              title="Download Print-Ready Black & White PDF with all inward details"
            >
              <FileText size={14} />
              <span>PDF Download (B&W)</span>
            </button>

            <button
              type="button"
              onClick={() => {
                try {
                  const rowsHtml = displayedPurchases.map((p, idx) => `
                    <tr style="background-color: ${idx % 2 === 0 ? '#ffffff' : '#FFEEB3'};">
                      <td style="text-align: center; border: 1px solid #d1d5db; padding: 6px;">${idx + 1}</td>
                      <td style="border: 1px solid #d1d5db; padding: 6px; font-weight: bold; color: #0369a1;">${p.cone_item_code || ''}</td>
                      <td style="border: 1px solid #d1d5db; padding: 6px; font-weight: bold;">${cleanYarnTitle(p.cone_material_name) || p.cone_material_name || ''}</td>
                      <td style="border: 1px solid #d1d5db; padding: 6px; font-weight: bold; color: #78350f;">${extractShade(p) || '—'}</td>
                      <td style="border: 1px solid #d1d5db; padding: 6px;">${p.supplier_name || ''}</td>
                      <td style="border: 1px solid #d1d5db; padding: 6px;">${p.bill_no || ''}</td>
                      <td style="border: 1px solid #d1d5db; padding: 6px;">${p.location || ''}</td>
                      <td style="border: 1px solid #d1d5db; padding: 6px; text-align: center;">${p.purchase_date ? String(p.purchase_date).slice(0, 10) : ''}</td>
                      <td style="border: 1px solid #d1d5db; padding: 6px; text-align: right;">${parseFloat(p.price || 0).toFixed(2)}</td>
                      <td style="border: 1px solid #d1d5db; padding: 6px; text-align: right; font-weight: bold; color: #15803d;">+${p.cone_pcs} ${p.unit || 'CONE'}</td>
                      <td style="border: 1px solid #d1d5db; padding: 6px; text-align: center;">${p.meter || '—'}</td>
                      <td style="border: 1px solid #d1d5db; padding: 6px; text-align: right; font-weight: bold;">${parseFloat(p.total_amount || 0).toFixed(2)}</td>
                      <td style="border: 1px solid #d1d5db; padding: 6px;">${p.remarks || ''}</td>
                    </tr>
                  `).join('');

                  const excelHtml = `
                    <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
                    <head><meta charset="utf-8"><!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>Inward Audit</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]--></head>
                    <body style="font-family: Arial, sans-serif;">
                      <table style="border-collapse: collapse; width: 100%;">
                        <tr>
                          <th colspan="13" style="background-color: #ea580c; color: #ffffff; font-size: 15px; font-weight: bold; text-align: center; padding: 12px; border: 1px solid #c2410c;">
                            YARN MATERIAL INWARD AUDIT REPORT
                          </th>
                        </tr>
                        <tr style="background-color: #f59e0b; color: #ffffff; font-size: 11px; font-weight: bold; text-align: left;">
                          <th style="padding: 8px; border: 1px solid #d97706; text-align: center;">#</th>
                          <th style="padding: 8px; border: 1px solid #d97706;">YARN ITEM CODE</th>
                          <th style="padding: 8px; border: 1px solid #d97706;">YARN MATERIAL NAME</th>
                          <th style="padding: 8px; border: 1px solid #d97706;">SHADE</th>
                          <th style="padding: 8px; border: 1px solid #d97706;">SUPPLIER NAME</th>
                          <th style="padding: 8px; border: 1px solid #d97706;">BILL NO</th>
                          <th style="padding: 8px; border: 1px solid #d97706;">LOCATION</th>
                          <th style="padding: 8px; border: 1px solid #d97706; text-align: center;">PURCHASE DATE</th>
                          <th style="padding: 8px; border: 1px solid #d97706; text-align: right;">PRICE (₹)</th>
                          <th style="padding: 8px; border: 1px solid #d97706; text-align: right;">CONE PCS</th>
                          <th style="padding: 8px; border: 1px solid #d97706; text-align: center;">METER</th>
                          <th style="padding: 8px; border: 1px solid #d97706; text-align: right;">TOTAL AMOUNT (₹)</th>
                          <th style="padding: 8px; border: 1px solid #d97706;">REMARKS</th>
                        </tr>
                          <th style="padding: 8px; border: 1px solid #d97706;">BILL NO</th>
                          <th style="padding: 8px; border: 1px solid #d97706;">LOCATION</th>
                          <th style="padding: 8px; border: 1px solid #d97706; text-align: center;">PURCHASE DATE</th>
                          <th style="padding: 8px; border: 1px solid #d97706; text-align: right;">PRICE (₹)</th>
                          <th style="padding: 8px; border: 1px solid #d97706; text-align: right;">CONE PCS</th>
                          <th style="padding: 8px; border: 1px solid #d97706; text-align: center;">METER</th>
                          <th style="padding: 8px; border: 1px solid #d97706; text-align: right;">TOTAL AMOUNT (₹)</th>
                          <th style="padding: 8px; border: 1px solid #d97706;">REMARKS</th>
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
                  a.download = `Yarn_Stock_Inward_Audit_${new Date().toISOString().slice(0, 10)}.xls`;
                  document.body.appendChild(a);
                  a.click();
                  document.body.removeChild(a);
                  URL.revokeObjectURL(url);
                } catch (err) {
                  alert('Error exporting report: ' + err.message);
                }
              }}
              style={{
                padding: '7px 14px',
                borderRadius: '8px',
                border: '1.5px solid #d97706',
                background: '#fffbeb',
                color: '#b45309',
                fontSize: '12px',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px'
              }}
              title="Download formatted Excel report with #FFEEB3 color combination"
            >
              <Download size={14} />
              <span>Export Inward Audit (Excel)</span>
            </button>

            <div style={{ position: 'relative', width: '260px' }}>
              <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input
                type="text"
                placeholder="Filter by code, name, supplier, bill..."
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
        </div>

        <div className="yarn-tablet-table-wrapper" style={{ borderRadius: '10px', overflow: 'hidden', border: '1.5px solid #cbd5e1' }}>
          <table className="yarn-staged-table" style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)', borderBottom: '2px solid #1e3a8a', color: '#ffffff', fontSize: '11.5px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                <th style={{ padding: '11px 12px', width: '36px', textAlign: 'center', borderRight: '1px solid rgba(255,255,255,0.12)' }}>#</th>
                <th style={{ padding: '11px 12px', borderRight: '1px solid rgba(255,255,255,0.12)' }}>Yarn Item Code</th>
                <th style={{ padding: '11px 12px', borderRight: '1px solid rgba(255,255,255,0.12)' }}>Yarn Material Name</th>
                <th style={{ padding: '11px 12px', borderRight: '1px solid rgba(255,255,255,0.12)', whiteSpace: 'nowrap' }}>Shade</th>
                <th style={{ padding: '11px 12px', borderRight: '1px solid rgba(255,255,255,0.12)' }}>Supplier Name</th>
                <th style={{ padding: '11px 12px', borderRight: '1px solid rgba(255,255,255,0.12)' }}>Bill No</th>
                <th style={{ padding: '11px 12px', borderRight: '1px solid rgba(255,255,255,0.12)' }}>Location</th>
                <th style={{ padding: '11px 12px', borderRight: '1px solid rgba(255,255,255,0.12)' }}>Purchase Date</th>
                <th style={{ padding: '11px 12px', textAlign: 'right', borderRight: '1px solid rgba(255,255,255,0.12)' }}>Price (₹)</th>
                <th style={{ padding: '11px 12px', textAlign: 'right', borderRight: '1px solid rgba(255,255,255,0.12)' }}>Cone PCS</th>
                <th style={{ padding: '11px 12px', textAlign: 'center', borderRight: '1px solid rgba(255,255,255,0.12)' }}>Meter</th>
                <th style={{ padding: '11px 12px', textAlign: 'right', borderRight: '1px solid rgba(255,255,255,0.12)' }}>Total Amount (₹)</th>
                <th style={{ padding: '11px 12px' }}>Remarks</th>
              </tr>
            </thead>
            <tbody>
              {displayedPurchases.length > 0 ? (
                displayedPurchases.map((p, idx) => (
                  <tr
                    key={p.id || idx}
                    style={{
                      background: idx % 2 === 0 ? '#ffffff' : '#f8fafc',
                      borderBottom: '1px solid #e2e8f0',
                      transition: 'background-color 0.15s ease'
                    }}
                    onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#eff6ff'}
                    onMouseLeave={(e) => e.currentTarget.style.backgroundColor = idx % 2 === 0 ? '#ffffff' : '#f8fafc'}
                  >
                    <td style={{ padding: '10px 12px', textAlign: 'center', color: '#64748b', fontWeight: '700', borderRight: '1px solid rgba(254, 215, 170, 0.5)' }}>{idx + 1}</td>
                    <td style={{ padding: '10px 12px', borderRight: '1px solid rgba(254, 215, 170, 0.5)' }}>
                      <span style={{ fontFamily: 'monospace', fontWeight: '800', color: '#0284c7', background: '#e0f2fe', border: '1px solid #bae6fd', padding: '2px 7px', borderRadius: '4px' }}>
                        {p.cone_item_code}
                      </span>
                    </td>
                    <td style={{ padding: '10px 12px', fontWeight: '800', color: '#0f172a', borderRight: '1px solid rgba(254, 215, 170, 0.5)' }}>
                      {cleanYarnTitle(p.cone_material_name) || p.cone_material_name}
                    </td>
                    <td style={{ padding: '10px 12px', color: '#1e293b', fontWeight: '700', fontSize: '13px', borderRight: '1px solid rgba(254, 215, 170, 0.5)', whiteSpace: 'nowrap' }}>
                      {(() => {
                        const sh = extractShade(p);
                        if (!sh) return <span style={{ color: '#94a3b8' }}>—</span>;
                        const s = sh.toLowerCase();
                        const dotColor = (s === 'white' || s === 'rfd' || s === 'off white')
                          ? '#94a3b8'
                          : (s === 'black' ? '#0f172a' : (s.includes('blue') ? '#2563eb' : (s.includes('grey') || s.includes('gray') ? '#64748b' : (s.includes('red') ? '#dc2626' : (s.includes('green') ? '#16a34a' : (s.includes('beige') ? '#d97706' : (s.includes('yellow') ? '#eab308' : '#475569')))))));
                        return (
                          <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px' }}>
                            <span style={{
                              width: '8px',
                              height: '8px',
                              borderRadius: '50%',
                              backgroundColor: dotColor,
                              border: (s === 'white' || s === 'off white' || s === 'rfd') ? '1px solid #cbd5e1' : 'none',
                              display: 'inline-block',
                              flexShrink: 0
                            }} />
                            <span>{sh}</span>
                          </span>
                        );
                      })()}
                    </td>
                    <td style={{ padding: '10px 12px', color: '#334155', borderRight: '1px solid rgba(254, 215, 170, 0.5)' }}>{p.supplier_name}</td>
                    <td style={{ padding: '10px 12px', fontFamily: 'monospace', color: '#64748b', borderRight: '1px solid rgba(254, 215, 170, 0.5)' }}>{p.bill_no || '—'}</td>
                    <td style={{ padding: '10px 12px', color: '#475569', borderRight: '1px solid rgba(254, 215, 170, 0.5)' }}>{p.location || '—'}</td>
                    <td style={{ padding: '10px 12px', color: '#475569', borderRight: '1px solid rgba(254, 215, 170, 0.5)' }}>{p.purchase_date ? String(p.purchase_date).slice(0, 10) : '—'}</td>
                    <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '600', color: '#334155', borderRight: '1px solid rgba(254, 215, 170, 0.5)' }}>₹ {parseFloat(p.price || 0).toFixed(2)}</td>
                    <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '900', color: '#15803d', borderRight: '1px solid rgba(254, 215, 170, 0.5)' }}>
                      +{p.cone_pcs} {p.unit || 'CONE'}
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'center', borderRight: '1px solid rgba(254, 215, 170, 0.5)' }}>
                      {p.meter ? (
                        <span style={{ fontFamily: 'monospace', fontWeight: '800', color: '#0284c7', background: '#e0f2fe', padding: '2px 6px', borderRadius: '4px', fontSize: '11px' }}>
                          {p.meter}
                        </span>
                      ) : (
                        <span style={{ color: '#94a3b8' }}>—</span>
                      )}
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '800', color: '#0f172a', borderRight: '1px solid rgba(254, 215, 170, 0.5)' }}>
                      ₹ {parseFloat(p.total_amount || 0).toFixed(2)}
                    </td>
                    <td style={{ padding: '10px 12px', color: '#64748b' }}>{p.remarks || '—'}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="13" style={{ padding: '36px', textAlign: 'center', color: '#94a3b8' }}>
                    <Disc size={32} color="#cbd5e1" style={{ margin: '0 auto 8px', display: 'block' }} />
                    <div style={{ fontWeight: '600' }}>No Cone Stock Inward Entries Found</div>
                    <div style={{ fontSize: '12px' }}>Use the form above to record your first purchase.</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
