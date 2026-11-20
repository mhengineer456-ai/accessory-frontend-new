import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  PackagePlus, Search, RefreshCw, CheckCircle2, AlertCircle, Plus,
  Layers, ChevronDown, Calendar, DollarSign, MapPin, Building2, FileText,
  Hash, Disc, ArrowRight
} from 'lucide-react';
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

  // Dropdown search for yarn item codes
  const [matSearchQuery, setMatSearchQuery] = useState('');
  const [isMatDropdownOpen, setIsMatDropdownOpen] = useState(false);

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

  // Combined location options: database warehouse locations + distinct previous yarn locations
  const locationOptions = useMemo(() => {
    const list = [...warehouseLocations];
    const seen = new Set(
      list.map(l => (typeof l === 'string' ? l : (l.code || l.label || '')).trim().toLowerCase())
    );

    purchases.forEach(p => {
      const locStr = (p.location || '').trim();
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
      const payload = {
        is_new_material: false,
        cone_material_name: selectedMaterial.cone_material_name || selectedMaterial.item_name || '',
        cone_item_code: selectedMaterial.cone_item_code,
        supplier_name: supplierName.trim(),
        bill_no: billNo.trim(),
        location: location.trim(),
        purchase_date: purchaseDate,
        price: parseFloat(pricePerCone) || 0,
        cone_pcs: qty,
        total_amount: totalAmount,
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

      setSuccessMsg(
        `Yarn Stock Inward Recorded! Item Code: ${data.stockEntry?.cone_item_code} | ${qty} CONE added to inventory.`
      );

      // Reset form
      setSelectedMaterial(null);
      setSupplierName('');
      setBillNo('');
      setLocation('');
      setPricePerCone('');
      setConePcs('');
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
      (p.supplier_name || '').toLowerCase().includes(q) ||
      (p.bill_no || '').toLowerCase().includes(q) ||
      (p.location || '').toLowerCase().includes(q)
    );
  }, [purchases, historySearch]);

  return (
    <div className="yarn-tablet-container" style={{ maxWidth: '1440px', margin: '0 auto', color: 'var(--text-main, #0f172a)' }}>
      {/* ── HEADER ──────────────────────────────────────────────────────── */}
      <div className="yarn-tablet-header" style={{
        background: 'linear-gradient(135deg, rgba(16, 185, 129, 0.08) 0%, rgba(2, 132, 199, 0.06) 100%)',
        padding: '20px 24px',
        borderRadius: '16px',
        border: '1px solid rgba(16, 185, 129, 0.2)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{
            width: '52px',
            height: '52px',
            borderRadius: '14px',
            background: 'linear-gradient(135deg, #059669 0%, #0284c7 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            boxShadow: '0 8px 16px rgba(5, 150, 105, 0.25)',
            flexShrink: 0
          }}>
            <PackagePlus size={28} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <h1 style={{ fontSize: '1.45rem', fontWeight: '800', margin: 0 }}>
                Yarn Material Add (Stock Entry)
              </h1>
              <span style={{
                fontSize: '11px',
                fontWeight: '800',
                padding: '3px 8px',
                borderRadius: '9999px',
                backgroundColor: '#d1fae5',
                color: '#065f46',
                border: '1px solid #a7f3d0'
              }}>
                Unit: CONE
              </span>
            </div>
            <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--text-muted, #64748b)' }}>
              Inward stock purchase for yarn & thread cones. Select codes registered in Yarn Item Code Master.
            </p>
          </div>
        </div>

        <button
          onClick={() => { fetchMaterials(); fetchPurchases(); fetchLocations(); }}
          disabled={loadingMaterials || loadingPurchases || loadingLocations}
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
          <RefreshCw size={15} className={(loadingPurchases || loadingLocations) ? 'spin-animation' : ''} />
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
          <div style={{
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
              <div style={{ fontSize: '13px', fontWeight: '800', textTransform: 'uppercase', color: '#334155', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Disc size={16} color="#0284c7" />
                <span>Yarn Material Identification (From Code Master)</span>
              </div>
              {onNavigateToItemCodes && (
                <button
                  type="button"
                  onClick={onNavigateToItemCodes}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '6px 12px',
                    borderRadius: '6px',
                    border: '1px solid #bae6fd',
                    background: '#f0f9ff',
                    color: '#0284c7',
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

            <div className="yarn-tablet-grid">
              {/* Field: Searchable Dropdown for Yarn Item Code */}
              <div style={{ position: 'relative' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px' }}>
                  Select Yarn Item Code <span style={{ color: '#dc2626' }}>*</span>
                </label>
                <div
                  onClick={() => setIsMatDropdownOpen(!isMatDropdownOpen)}
                  style={{
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: selectedMaterial ? '1.5px solid #0284c7' : '1.5px solid #cbd5e1',
                    background: '#fff',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    boxSizing: 'border-box'
                  }}
                >
                  <span style={{ fontSize: '13px', fontWeight: selectedMaterial ? '700' : '500', color: selectedMaterial ? '#0f172a' : '#94a3b8' }}>
                    {selectedMaterial
                      ? `${selectedMaterial.cone_item_code} — ${selectedMaterial.cone_material_name || selectedMaterial.item_name}`
                      : '— Select Yarn Item Code —'}
                  </span>
                  <ChevronDown size={16} color="#64748b" />
                </div>

                {isMatDropdownOpen && (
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
                    maxHeight: '280px',
                    overflowY: 'auto'
                  }}>
                    <input
                      type="text"
                      placeholder="Search code, name, shade, supplier..."
                      value={matSearchQuery}
                      onChange={(e) => setMatSearchQuery(e.target.value)}
                      onClick={(e) => e.stopPropagation()}
                      autoFocus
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
                    {filteredMaterials.length > 0 ? (
                      filteredMaterials.map(m => (
                        <div
                          key={m.id || m.cone_item_code}
                          onClick={() => {
                            setSelectedMaterial(m);
                            if (m.supplier_name && (!supplierName || supplierName === '')) {
                              setSupplierName(m.supplier_name);
                            }
                            setIsMatDropdownOpen(false);
                          }}
                          style={{
                            padding: '9px 10px',
                            borderRadius: '6px',
                            cursor: 'pointer',
                            fontSize: '13px',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            backgroundColor: selectedMaterial?.cone_item_code === m.cone_item_code ? '#e0f2fe' : 'transparent',
                            borderBottom: '1px solid #f1f5f9'
                          }}
                          onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f1f5f9'}
                          onMouseLeave={(e) => e.currentTarget.style.backgroundColor = selectedMaterial?.cone_item_code === m.cone_item_code ? '#e0f2fe' : 'transparent'}
                        >
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <span style={{ fontFamily: 'monospace', fontWeight: '800', color: '#0284c7' }}>
                                {m.cone_item_code}
                              </span>
                              <span style={{ fontWeight: '700', color: '#0f172a' }}>
                                {m.cone_material_name || m.item_name}
                              </span>
                            </div>
                            <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px', display: 'flex', gap: '8px' }}>
                              {m.cone_no && <span>Cone: <b>{m.cone_no}</b></span>}
                              {m.shade && <span>Shade: <b>{m.shade}</b></span>}
                              {m.supplier_name && <span>Supplier: {m.supplier_name}</span>}
                            </div>
                          </div>
                          <span style={{
                            fontSize: '11px',
                            color: '#059669',
                            fontWeight: '700',
                            backgroundColor: '#d1fae5',
                            padding: '2px 8px',
                            borderRadius: '12px',
                            whiteSpace: 'nowrap'
                          }}>
                            {m.available_cone_pcs || 0} CONE
                          </span>
                        </div>
                      ))
                    ) : (
                      <div style={{ padding: '14px', textAlign: 'center', color: '#94a3b8', fontSize: '12px' }}>
                        {registeredMaterials.length === 0
                          ? 'No yarn item codes found. Click above to create one in Yarn Item Code Master.'
                          : 'No matching codes found.'}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Field: Auto-Fetched Yarn Material Name (Read-Only) */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px' }}>
                  Yarn Material Name <span style={{ color: '#0284c7', fontSize: '11px' }}>(Auto-Fetched)</span>
                </label>
                <input
                  type="text"
                  value={selectedMaterial ? (selectedMaterial.cone_material_name || selectedMaterial.item_name || '') : ''}
                  readOnly
                  disabled
                  placeholder="Select a code to view name"
                  style={{
                    width: '100%',
                    padding: '10px 12px',
                    borderRadius: '8px',
                    border: '1.5px solid #cbd5e1',
                    background: '#f1f5f9',
                    color: selectedMaterial ? '#0f172a' : '#94a3b8',
                    fontWeight: '700',
                    fontSize: '13px',
                    boxSizing: 'border-box',
                    cursor: 'not-allowed'
                  }}
                />
              </div>

              {/* Field: Cone No & Shade (Auto-Fetched) */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px' }}>
                  Cone No & Shade <span style={{ color: '#0284c7', fontSize: '11px' }}>(Auto-Fetched)</span>
                </label>
                <div style={{
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1.5px solid #cbd5e1',
                  background: '#f1f5f9',
                  color: selectedMaterial ? '#0f172a' : '#94a3b8',
                  fontSize: '13px',
                  fontWeight: '600',
                  boxSizing: 'border-box',
                  minHeight: '41px',
                  display: 'flex',
                  alignItems: 'center'
                }}>
                  {selectedMaterial ? (
                    <span>
                      {selectedMaterial.cone_no ? `Cone No: ${selectedMaterial.cone_no}` : ''}
                      {selectedMaterial.cone_no && selectedMaterial.shade ? ' | ' : ''}
                      {selectedMaterial.shade ? `Shade: ${selectedMaterial.shade}` : ''}
                      {!selectedMaterial.cone_no && !selectedMaterial.shade ? 'Standard' : ''}
                    </span>
                  ) : (
                    <span style={{ color: '#94a3b8' }}>— None —</span>
                  )}
                </div>
              </div>

              {/* Field: Unit & Live Stock */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px' }}>
                  Current Live Stock & Unit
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
                  <span style={{ fontWeight: '800', fontSize: '14px', color: '#065f46' }}>
                    {selectedMaterial ? `${selectedMaterial.available_cone_pcs || 0} CONE` : '0 CONE'}
                  </span>
                  <span style={{
                    fontSize: '10px',
                    fontWeight: '800',
                    color: '#065f46',
                    background: '#d1fae5',
                    padding: '2px 6px',
                    borderRadius: '4px'
                  }}>
                    UNIT: CONE (LOCKED)
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* Purchase Details Section */}
          <div className="yarn-tablet-grid" style={{ marginBottom: '20px' }}>
            {/* Supplier Name */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                Supplier Name <span style={{ color: '#dc2626' }}>*</span>
              </label>
              <input
                type="text"
                placeholder="e.g. Vardhman Textiles Ltd"
                value={supplierName}
                onChange={(e) => setSupplierName(e.target.value)}
                style={{
                  width: '100%',
                  height: '42px',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1.5px solid #cbd5e1',
                  fontSize: '13px',
                  boxSizing: 'border-box'
                }}
                required
              />
            </div>

            {/* Bill Number */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                Bill Number
              </label>
              <input
                type="text"
                placeholder="e.g. INV-9842"
                value={billNo}
                onChange={(e) => setBillNo(e.target.value)}
                style={{
                  width: '100%',
                  height: '42px',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1.5px solid #cbd5e1',
                  fontSize: '13px',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            {/* Location / Rack (Searchable Warehouse Locations) */}
            <div style={{ position: 'relative', zIndex: 40 }}>
              <label style={{
                display: 'flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: '12px',
                fontWeight: '700',
                marginBottom: '6px',
                whiteSpace: 'nowrap',
                overflow: 'hidden',
                textOverflow: 'ellipsis'
              }}>
                <MapPin size={13} style={{ color: '#0284c7', flexShrink: 0 }} />
                <span>Warehouse Location / Rack</span>
              </label>
              <SearchableLocationSelect
                locations={locationOptions}
                value={location}
                onChange={setLocation}
                placeholder="-- Select Warehouse Rack --"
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

            {/* Purchase Date */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                Purchase Date <span style={{ color: '#dc2626' }}>*</span>
              </label>
              <input
                type="date"
                value={purchaseDate}
                onChange={(e) => setPurchaseDate(e.target.value)}
                style={{
                  width: '100%',
                  height: '42px',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1.5px solid #cbd5e1',
                  fontSize: '13px',
                  boxSizing: 'border-box'
                }}
                required
              />
            </div>

            {/* Price Per Cone */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                Price Per Cone (₹)
              </label>
              <input
                type="number"
                step="0.01"
                min="0"
                placeholder="0.00"
                value={pricePerCone}
                onChange={(e) => setPricePerCone(e.target.value)}
                style={{
                  width: '100%',
                  height: '42px',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1.5px solid #cbd5e1',
                  fontSize: '13px',
                  boxSizing: 'border-box'
                }}
              />
            </div>

            {/* Cone PCS (Quantity) */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                Cone PCS (Quantity) <span style={{ color: '#dc2626' }}>*</span>
              </label>
              <input
                type="number"
                step="1"
                min="1"
                placeholder="e.g. 50"
                value={conePcs}
                onChange={(e) => setConePcs(e.target.value)}
                style={{
                  width: '100%',
                  height: '42px',
                  padding: '10px 12px',
                  borderRadius: '8px',
                  border: '1.5px solid #059669',
                  fontWeight: '700',
                  fontSize: '13px',
                  boxSizing: 'border-box'
                }}
                required
              />
            </div>

            {/* Total Amount (Auto-Calculated) */}
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                Total Amount (₹) <span style={{ color: '#64748b', fontSize: '11px' }}>(Price × Qty)</span>
              </label>
              <div style={{
                height: '42px',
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

            {/* Remarks */}
            <div className="yarn-tablet-grid-col2" style={{ gridColumn: 'span 2' }}>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', marginBottom: '6px' }}>
                Remarks / Notes
              </label>
              <input
                type="text"
                placeholder="Optional notes or batch details"
                value={remarks}
                onChange={(e) => setRemarks(e.target.value)}
                className="yarn-touch-input"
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
                  setSelectedMaterial(null);
                  setSupplierName('');
                  setBillNo('');
                  setLocation('');
                  setPricePerCone('');
                  setConePcs('');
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
                Reset Form
              </button>

              <button
                type="submit"
                disabled={isSubmitting}
                className="yarn-touch-btn"
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  padding: '10px 26px',
                  borderRadius: '8px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #059669 0%, #0284c7 100%)',
                  color: '#fff',
                  fontSize: '14px',
                  fontWeight: '700',
                  cursor: isSubmitting ? 'not-allowed' : 'pointer',
                  boxShadow: '0 4px 12px rgba(5, 150, 105, 0.25)'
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
            <h2 style={{ fontSize: '1.15rem', fontWeight: '800', margin: 0 }}>
              Recent Yarn Stock Inward Entries
            </h2>
            <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#64748b' }}>
              Real-time audit log from <code>cone_add</code> table
            </p>
          </div>

          <div style={{ position: 'relative', width: '280px' }}>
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

        <div className="yarn-tablet-table-wrapper">
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#f8fafc', borderBottom: '1.5px solid #e2e8f0', color: '#475569', fontSize: '12px', fontWeight: '700' }}>
                <th style={{ padding: '10px 12px', width: '36px', textAlign: 'center' }}>#</th>
                <th style={{ padding: '10px 12px' }}>Yarn Item Code</th>
                <th style={{ padding: '10px 12px' }}>Yarn Material Name</th>
                <th style={{ padding: '10px 12px' }}>Supplier Name</th>
                <th style={{ padding: '10px 12px' }}>Bill No</th>
                <th style={{ padding: '10px 12px' }}>Location</th>
                <th style={{ padding: '10px 12px' }}>Purchase Date</th>
                <th style={{ padding: '10px 12px', textAlign: 'right' }}>Price (₹)</th>
                <th style={{ padding: '10px 12px', textAlign: 'right' }}>Cone PCS</th>
                <th style={{ padding: '10px 12px', textAlign: 'right' }}>Total Amount (₹)</th>
                <th style={{ padding: '10px 12px' }}>Remarks</th>
              </tr>
            </thead>
            <tbody>
              {displayedPurchases.length > 0 ? (
                displayedPurchases.map((p, idx) => (
                  <tr key={p.id || idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '10px 12px', textAlign: 'center', color: '#94a3b8' }}>{idx + 1}</td>
                    <td style={{ padding: '10px 12px' }}>
                      <span style={{ fontFamily: 'monospace', fontWeight: '800', color: '#0284c7', background: '#f0f9ff', padding: '2px 6px', borderRadius: '4px' }}>
                        {p.cone_item_code}
                      </span>
                    </td>
                    <td style={{ padding: '10px 12px', fontWeight: '700' }}>{p.cone_material_name}</td>
                    <td style={{ padding: '10px 12px' }}>{p.supplier_name}</td>
                    <td style={{ padding: '10px 12px', fontFamily: 'monospace' }}>{p.bill_no || '—'}</td>
                    <td style={{ padding: '10px 12px' }}>{p.location || '—'}</td>
                    <td style={{ padding: '10px 12px' }}>{p.purchase_date ? String(p.purchase_date).slice(0, 10) : '—'}</td>
                    <td style={{ padding: '10px 12px', textAlign: 'right' }}>₹ {parseFloat(p.price || 0).toFixed(2)}</td>
                    <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '800', color: '#059669' }}>
                      +{p.cone_pcs} {p.unit || 'CONE'}
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '700' }}>
                      ₹ {parseFloat(p.total_amount || 0).toFixed(2)}
                    </td>
                    <td style={{ padding: '10px 12px', color: '#64748b' }}>{p.remarks || '—'}</td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan="11" style={{ padding: '36px', textAlign: 'center', color: '#94a3b8' }}>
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
