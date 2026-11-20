import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Layers, Search, RefreshCw, Download, Filter, ChevronLeft, ChevronRight,
  Eye, X, Disc, PackageCheck, Send, RotateCcw, AlertCircle, Calendar
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { getBackendUrl } from '../../utils/api';

export default function MaterialDetailConeView({ currentUser }) {
  // Summary Stats
  const [summary, setSummary] = useState({
    total_cone_materials: 0,
    total_purchased_pcs: 0,
    total_issued_pcs: 0,
    total_returned_pcs: 0,
    available_cone_pcs: 0
  });

  // Table Data
  const [details, setDetails] = useState([]);
  const [loading, setLoading] = useState(false);

  // Filters & Search
  const [searchQuery, setSearchQuery] = useState('');
  const [supplierFilter, setSupplierFilter] = useState('all');
  const [locationFilter, setLocationFilter] = useState('all');

  // Pagination
  const [currentPage, setCurrentPage] = useState(1);
  const pageSize = 15;

  // View Details Lifecycle Modal
  const [selectedItemCode, setSelectedItemCode] = useState(null);
  const [lifecycleData, setLifecycleData] = useState(null);
  const [loadingLifecycle, setLoadingLifecycle] = useState(false);
  const [activeModalTab, setActiveModalTab] = useState('purchases'); // 'purchases' | 'issues' | 'returns'

  // Fetch summary and table records
  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      // Fetch summary
      const sumRes = await fetch(`${getBackendUrl()}/api/cone/stock`);
      if (sumRes.ok) {
        const sumData = await sumRes.json();
        if (sumData.success && sumData.summary) {
          setSummary(sumData.summary);
        }
      }

      // Fetch material details table
      const detRes = await fetch(`${getBackendUrl()}/api/cone/material-details`);
      if (detRes.ok) {
        const detData = await detRes.json();
        if (detData.success && Array.isArray(detData.details)) {
          setDetails(detData.details);
        }
      }
    } catch (err) {
      console.warn('Failed to fetch cone material details:', err);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  // Unique suppliers & locations for filter dropdowns
  const uniqueSuppliers = useMemo(() => {
    const set = new Set();
    details.forEach(d => {
      if (d.supplier_name && d.supplier_name.trim()) set.add(d.supplier_name.trim());
    });
    return Array.from(set).sort();
  }, [details]);

  const uniqueLocations = useMemo(() => {
    const set = new Set();
    details.forEach(d => {
      if (d.location && d.location.trim()) set.add(d.location.trim());
    });
    return Array.from(set).sort();
  }, [details]);

  // Filtered List
  const filteredDetails = useMemo(() => {
    let list = [...details];

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase().trim();
      list = list.filter(d =>
        (d.cone_item_code || '').toLowerCase().includes(q) ||
        (d.cone_material_name || '').toLowerCase().includes(q) ||
        (d.supplier_name || '').toLowerCase().includes(q) ||
        (d.bill_no || '').toLowerCase().includes(q)
      );
    }

    if (supplierFilter !== 'all') {
      list = list.filter(d => (d.supplier_name || '').trim() === supplierFilter);
    }

    if (locationFilter !== 'all') {
      list = list.filter(d => (d.location || '').trim() === locationFilter);
    }

    return list;
  }, [details, searchQuery, supplierFilter, locationFilter]);

  // Paginated List
  const totalPages = Math.ceil(filteredDetails.length / pageSize) || 1;
  const paginatedDetails = useMemo(() => {
    const start = (currentPage - 1) * pageSize;
    return filteredDetails.slice(start, start + pageSize);
  }, [filteredDetails, currentPage]);

  // Open Lifecycle History Modal
  const handleOpenDetails = async (code) => {
    setSelectedItemCode(code);
    setActiveModalTab('purchases');
    setLoadingLifecycle(true);
    try {
      const res = await fetch(`${getBackendUrl()}/api/cone/material-details/${code}`);
      if (res.ok) {
        const data = await res.json();
        if (data.success) {
          setLifecycleData(data);
        }
      }
    } catch (err) {
      console.warn('Error fetching lifecycle:', err);
    } finally {
      setLoadingLifecycle(false);
    }
  };

  // Export to Excel (XLSX)
  const handleExportExcel = () => {
    if (!filteredDetails.length) return;

    const dataToExport = filteredDetails.map((d, index) => ({
      'Sr. No.': index + 1,
      'Cone Item Code': d.cone_item_code,
      'Cone Material Name': d.cone_material_name,
      'Unit': d.unit || 'CONE',
      'Supplier Name': d.supplier_name || '—',
      'Bill Number': d.bill_no || '—',
      'Location': d.location || '—',
      'Purchase Price (INR)': d.purchase_price || 0,
      'Total Purchased PCS': d.total_purchased_pcs || 0,
      'Total Issued PCS': d.total_issued_pcs || 0,
      'Total Returned PCS': d.total_returned_pcs || 0,
      'Available Cone PCS': d.available_cone_pcs || 0,
      'Last Purchase Date': d.last_purchase_date ? String(d.last_purchase_date).slice(0, 10) : '—'
    }));

    const worksheet = XLSX.utils.json_to_sheet(dataToExport);
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Cone Material Details');
    XLSX.writeFile(workbook, `cone_material_details_${new Date().toISOString().slice(0, 10)}.xlsx`);
  };

  return (
    <div className="yarn-tablet-container" style={{ maxWidth: '1440px', margin: '0 auto', color: 'var(--text-main, #0f172a)' }}>
      {/* ── HEADER ──────────────────────────────────────────────────────── */}
      <div className="yarn-tablet-header" style={{
        background: 'linear-gradient(135deg, rgba(79, 70, 229, 0.08) 0%, rgba(2, 132, 199, 0.06) 100%)',
        padding: '20px 24px',
        borderRadius: '16px',
        border: '1px solid rgba(79, 70, 229, 0.2)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{
            width: '52px',
            height: '52px',
            borderRadius: '14px',
            background: 'linear-gradient(135deg, #4f46e5 0%, #0284c7 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            boxShadow: '0 8px 16px rgba(79, 70, 229, 0.25)',
            flexShrink: 0
          }}>
            <Layers size={28} />
          </div>
          <div>
            <h1 style={{ fontSize: '1.45rem', fontWeight: '800', margin: 0 }}>
              Material Detail Yarn (Stock Statement & Audit)
            </h1>
            <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--text-muted, #64748b)' }}>
              Consolidated cone inventory ledger with live stock, purchases, issues & returns tracking.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '10px' }}>
          <button
            onClick={fetchData}
            disabled={loading}
            className="yarn-touch-btn"
            style={{
              padding: '8px 14px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              background: '#fff',
              fontSize: '13px',
              fontWeight: '600',
              cursor: 'pointer'
            }}
          >
            <RefreshCw size={15} className={loading ? 'spin-animation' : ''} />
            <span>Refresh</span>
          </button>

          <button
            onClick={handleExportExcel}
            disabled={!filteredDetails.length}
            className="yarn-touch-btn"
            style={{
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
            <span>Excel Export</span>
          </button>
        </div>
      </div>

      {/* ── 5 SUMMARY CARDS ─────────────────────────────────────────────── */}
      <div className="yarn-tablet-kpis yarn-tablet-kpis-5cards" style={{ marginBottom: '24px' }}>
        {/* Card 1: Total Cone Materials */}
        <div style={{
          background: 'var(--card-bg, #fff)',
          padding: '18px',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          display: 'flex',
          alignItems: 'center',
          gap: '12px'
        }}>
          <div style={{
            width: '42px',
            height: '42px',
            borderRadius: '10px',
            background: 'rgba(79, 70, 229, 0.1)',
            color: '#4f46e5',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <Disc size={22} />
          </div>
          <div>
            <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase' }}>
              Total Yarn Materials
            </div>
            <div style={{ fontSize: '20px', fontWeight: '900', color: '#0f172a' }}>
              {summary.total_cone_materials}
            </div>
          </div>
        </div>

        {/* Card 2: Total Purchased PCS */}
        <div style={{
          background: 'var(--card-bg, #fff)',
          padding: '18px',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          display: 'flex',
          alignItems: 'center',
          gap: '12px'
        }}>
          <div style={{
            width: '42px',
            height: '42px',
            borderRadius: '10px',
            background: 'rgba(2, 132, 199, 0.1)',
            color: '#0284c7',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <PackageCheck size={22} />
          </div>
          <div>
            <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase' }}>
              Total Purchased PCS
            </div>
            <div style={{ fontSize: '20px', fontWeight: '900', color: '#0284c7' }}>
              {summary.total_purchased_pcs.toLocaleString()} CONE
            </div>
          </div>
        </div>

        {/* Card 3: Total Issued PCS */}
        <div style={{
          background: 'var(--card-bg, #fff)',
          padding: '18px',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          display: 'flex',
          alignItems: 'center',
          gap: '12px'
        }}>
          <div style={{
            width: '42px',
            height: '42px',
            borderRadius: '10px',
            background: 'rgba(220, 38, 38, 0.1)',
            color: '#dc2626',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <Send size={22} />
          </div>
          <div>
            <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase' }}>
              Total Issued PCS
            </div>
            <div style={{ fontSize: '20px', fontWeight: '900', color: '#dc2626' }}>
              {summary.total_issued_pcs.toLocaleString()} CONE
            </div>
          </div>
        </div>

        {/* Card 4: Total Returned PCS */}
        <div style={{
          background: 'var(--card-bg, #fff)',
          padding: '18px',
          borderRadius: '12px',
          border: '1px solid #e2e8f0',
          display: 'flex',
          alignItems: 'center',
          gap: '12px'
        }}>
          <div style={{
            width: '42px',
            height: '42px',
            borderRadius: '10px',
            background: 'rgba(234, 88, 12, 0.1)',
            color: '#ea580c',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center'
          }}>
            <RotateCcw size={22} />
          </div>
          <div>
            <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase' }}>
              Total Returned PCS
            </div>
            <div style={{ fontSize: '20px', fontWeight: '900', color: '#ea580c' }}>
              {summary.total_returned_pcs.toLocaleString()} CONE
            </div>
          </div>
        </div>

        {/* Card 5: Available Cone Stock */}
        <div style={{
          background: 'linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 100%)',
          padding: '18px',
          borderRadius: '12px',
          border: '1.5px solid #a7f3d0',
          display: 'flex',
          alignItems: 'center',
          gap: '12px'
        }}>
          <div style={{
            width: '42px',
            height: '42px',
            borderRadius: '10px',
            background: '#059669',
            color: '#fff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 4px 10px rgba(5, 150, 105, 0.25)'
          }}>
            <Disc size={22} />
          </div>
          <div>
            <div style={{ fontSize: '11px', color: '#065f46', fontWeight: '800', textTransform: 'uppercase' }}>
              Available Yarn Stock
            </div>
            <div style={{ fontSize: '22px', fontWeight: '900', color: '#047857' }}>
              {summary.available_cone_pcs.toLocaleString()} CONE
            </div>
          </div>
        </div>
      </div>

      {/* ── SEARCH & FILTER BAR ─────────────────────────────────────────── */}
      <div className="yarn-tablet-card" style={{ padding: '20px', marginBottom: '20px' }}>
        <div style={{
          display: 'flex',
          flexWrap: 'wrap',
          gap: '12px',
          justifyContent: 'space-between',
          alignItems: 'center',
          marginBottom: '16px'
        }}>
          {/* Search */}
          <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
            <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Search by Yarn Code, Material Name, Supplier, Bill..."
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
              className="yarn-touch-input"
              style={{
                width: '100%',
                height: '42px',
                padding: '0 12px 0 36px',
                borderRadius: '8px',
                border: '1.5px solid #cbd5e1',
                fontSize: '13px',
                boxSizing: 'border-box'
              }}
            />
          </div>

          {/* Supplier Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Filter size={14} color="#64748b" />
            <select
              value={supplierFilter}
              onChange={(e) => { setSupplierFilter(e.target.value); setCurrentPage(1); }}
              className="yarn-touch-input"
              style={{
                height: '42px',
                padding: '0 12px',
                borderRadius: '8px',
                border: '1.5px solid #cbd5e1',
                fontSize: '13px',
                background: '#fff',
                cursor: 'pointer',
                boxSizing: 'border-box'
              }}
            >
              <option value="all">All Suppliers ({uniqueSuppliers.length})</option>
              {uniqueSuppliers.map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          {/* Location Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
            <Filter size={14} color="#64748b" />
            <select
              value={locationFilter}
              onChange={(e) => { setLocationFilter(e.target.value); setCurrentPage(1); }}
              className="yarn-touch-input"
              style={{
                height: '42px',
                padding: '0 12px',
                borderRadius: '8px',
                border: '1.5px solid #cbd5e1',
                fontSize: '13px',
                background: '#fff',
                cursor: 'pointer',
                boxSizing: 'border-box'
              }}
            >
              <option value="all">All Locations ({uniqueLocations.length})</option>
              {uniqueLocations.map(l => (
                <option key={l} value={l}>{l}</option>
              ))}
            </select>
          </div>
        </div>

        {/* ── DETAIL TABLE ──────────────────────────────────────────────── */}
        <div className="yarn-tablet-table-wrapper" style={{ boxShadow: '0 2px 8px rgba(0,0,0,0.03)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '12.5px', tableLayout: 'auto' }}>
            <thead>
              <tr style={{ background: 'linear-gradient(180deg, #f8fafc 0%, #f1f5f9 100%)', borderBottom: '2px solid #e2e8f0', color: '#475569', fontSize: '11px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                <th style={{ padding: '10px 8px', width: '32px', textAlign: 'center', whiteSpace: 'nowrap' }}>#</th>
                <th style={{ padding: '10px 10px', whiteSpace: 'nowrap' }}>Yarn Material</th>
                <th style={{ padding: '10px 10px', whiteSpace: 'nowrap' }}>Supplier & Bill</th>
                <th style={{ padding: '10px 10px', whiteSpace: 'nowrap' }}>Location</th>
                <th style={{ padding: '10px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>Price (₹)</th>
                <th style={{ padding: '10px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>Purchased</th>
                <th style={{ padding: '10px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>Issued</th>
                <th style={{ padding: '10px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>Returned</th>
                <th style={{ padding: '10px 10px', textAlign: 'right', whiteSpace: 'nowrap' }}>Available Stock</th>
                <th style={{ padding: '10px 8px', textAlign: 'center', whiteSpace: 'nowrap' }}>Last Purchase</th>
                <th style={{ padding: '10px 8px', textAlign: 'center', whiteSpace: 'nowrap' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {paginatedDetails.length > 0 ? (
                paginatedDetails.map((d, idx) => {
                  const globalIdx = (currentPage - 1) * pageSize + idx + 1;
                  const avail = parseFloat(d.available_cone_pcs) || 0;
                  return (
                    <tr
                      key={d.id || idx}
                      style={{
                        borderBottom: '1px solid #f1f5f9',
                        transition: 'background-color 0.15s ease'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'rgba(2, 132, 199, 0.03)'}
                      onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                    >
                      <td style={{ padding: '10px 8px', textAlign: 'center', color: '#94a3b8', fontSize: '11.5px', fontWeight: '600', whiteSpace: 'nowrap' }}>
                        {globalIdx}
                      </td>

                      {/* Yarn Material (Code + Name + Unit) */}
                      <td style={{ padding: '10px 10px' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '3px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            <span style={{ fontFamily: 'monospace', fontWeight: '800', color: '#0284c7', background: '#e0f2fe', border: '1px solid #bae6fd', padding: '1px 6px', borderRadius: '4px', fontSize: '11px', whiteSpace: 'nowrap' }}>
                              {d.cone_item_code}
                            </span>
                            <span style={{ fontSize: '9.5px', fontWeight: '800', color: '#0369a1', background: '#f0f9ff', padding: '1px 5px', borderRadius: '3px', whiteSpace: 'nowrap' }}>
                              {d.unit || 'CONE'}
                            </span>
                          </div>
                          <div style={{ fontWeight: '700', color: '#0f172a', fontSize: '13px', lineHeight: '1.25' }}>
                            {d.cone_material_name}
                          </div>
                        </div>
                      </td>

                      {/* Supplier & Bill */}
                      <td style={{ padding: '10px 10px', whiteSpace: 'nowrap' }}>
                        <div style={{ fontWeight: '600', color: d.supplier_name ? '#1e293b' : '#94a3b8', fontSize: '12px' }}>
                          {d.supplier_name || '—'}
                        </div>
                        {d.bill_no && (
                          <div style={{ fontSize: '10.5px', color: '#64748b', fontFamily: 'monospace', marginTop: '1px' }}>
                            Bill: {d.bill_no}
                          </div>
                        )}
                      </td>

                      {/* Location */}
                      <td style={{ padding: '10px 10px', color: d.location ? '#475569' : '#94a3b8', fontSize: '12px', whiteSpace: 'nowrap' }}>
                        {d.location || '—'}
                      </td>

                      {/* Price */}
                      <td style={{ padding: '10px 8px', textAlign: 'right', whiteSpace: 'nowrap', fontWeight: '600', color: '#334155', fontVariantNumeric: 'tabular-nums', fontSize: '12px' }}>
                        ₹ {parseFloat(d.purchase_price || 0).toFixed(2)}
                      </td>

                      {/* Purchased */}
                      <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: '800', color: '#0284c7', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', fontSize: '12.5px' }}>
                        {d.total_purchased_pcs}
                      </td>

                      {/* Issued */}
                      <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: '800', color: '#dc2626', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', fontSize: '12.5px' }}>
                        {d.total_issued_pcs}
                      </td>

                      {/* Returned */}
                      <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: '800', color: '#16a34a', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', fontSize: '12.5px' }}>
                        {d.total_returned_pcs}
                      </td>

                      {/* Available Stock */}
                      <td style={{ padding: '10px 10px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          gap: '3px',
                          fontWeight: '800',
                          fontSize: '12px',
                          whiteSpace: 'nowrap',
                          color: avail > 0 ? '#15803d' : (avail < 0 ? '#b91c1c' : '#475569'),
                          background: avail > 0 ? '#dcfce7' : (avail < 0 ? '#fee2e2' : '#f1f5f9'),
                          border: avail > 0 ? '1px solid #bbf7d0' : (avail < 0 ? '1px solid #fecaca' : '1px solid #e2e8f0'),
                          padding: '3px 8px',
                          borderRadius: '9999px',
                          boxShadow: '0 1px 2px rgba(0,0,0,0.03)'
                        }}>
                          {avail} CONE
                        </span>
                      </td>

                      {/* Last Purchase */}
                      <td style={{ padding: '10px 8px', textAlign: 'center', fontSize: '11px', color: '#64748b', whiteSpace: 'nowrap' }}>
                        {d.last_purchase_date ? String(d.last_purchase_date).slice(0, 10) : '—'}
                      </td>

                      {/* Action */}
                      <td style={{ padding: '10px 8px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <button
                          onClick={() => handleOpenDetails(d.cone_item_code)}
                          title="View Complete Lifecycle"
                          className="yarn-touch-btn"
                          style={{
                            minHeight: '36px',
                            padding: '6px 12px',
                            borderRadius: '6px',
                            border: '1px solid #c7d2fe',
                            background: '#eef2ff',
                            color: '#4338ca',
                            fontSize: '12px',
                            fontWeight: '700',
                            cursor: 'pointer',
                            whiteSpace: 'nowrap'
                          }}
                        >
                          <Eye size={13} />
                          <span>Details</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="11" style={{ padding: '40px', textAlign: 'center', color: '#94a3b8' }}>
                    <Disc size={36} color="#cbd5e1" style={{ margin: '0 auto 8px', display: 'block' }} />
                    <div style={{ fontWeight: '600' }}>No Cone Material Records Found</div>
                    <div style={{ fontSize: '12px' }}>Actual records added in Cone Material Add will appear here.</div>
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {/* ── PAGINATION ────────────────────────────────────────────────── */}
        {totalPages > 1 && (
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginTop: '16px',
            paddingTop: '12px',
            borderTop: '1px solid #e2e8f0'
          }}>
            <div style={{ fontSize: '12px', color: '#64748b' }}>
              Showing {Math.min((currentPage - 1) * pageSize + 1, filteredDetails.length)} to {Math.min(currentPage * pageSize, filteredDetails.length)} of {filteredDetails.length} cone items
            </div>
            <div style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
              <button
                disabled={currentPage === 1}
                onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                style={{
                  padding: '6px 10px',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  background: '#fff',
                  cursor: currentPage === 1 ? 'not-allowed' : 'pointer',
                  opacity: currentPage === 1 ? 0.5 : 1
                }}
              >
                <ChevronLeft size={16} />
              </button>
              <span style={{ fontSize: '13px', fontWeight: '700', padding: '0 8px' }}>
                Page {currentPage} of {totalPages}
              </span>
              <button
                disabled={currentPage === totalPages}
                onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                style={{
                  padding: '6px 10px',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  background: '#fff',
                  cursor: currentPage === totalPages ? 'not-allowed' : 'pointer',
                  opacity: currentPage === totalPages ? 0.5 : 1
                }}
              >
                <ChevronRight size={16} />
              </button>
            </div>
          </div>
        )}
      </div>

      {/* ── VIEW LIFECYCLE MODAL (PURCHASES, ISSUES & RETURNS) ─────────── */}
      {selectedItemCode && (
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
            maxWidth: '850px',
            maxHeight: '90vh',
            boxShadow: '0 20px 40px rgba(0,0,0,0.2)',
            border: '1px solid #e2e8f0',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column'
          }}>
            {/* Modal Header */}
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              padding: '16px 20px',
              borderBottom: '1px solid #e2e8f0',
              background: '#f8fafc'
            }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: '800' }}>
                  Lifecycle Statement: {selectedItemCode}
                </h3>
                <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                  {lifecycleData?.material?.cone_material_name}
                </div>
              </div>
              <button
                onClick={() => { setSelectedItemCode(null); setLifecycleData(null); }}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Quick Stats Bar in Modal */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(4, 1fr)',
              gap: '10px',
              padding: '14px 20px',
              background: '#f1f5f9',
              borderBottom: '1px solid #e2e8f0'
            }}>
              <div>
                <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Purchased</div>
                <div style={{ fontSize: '15px', fontWeight: '800', color: '#0284c7' }}>
                  {lifecycleData?.material?.total_purchased_pcs || 0} CONE
                </div>
              </div>
              <div>
                <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Issued</div>
                <div style={{ fontSize: '15px', fontWeight: '800', color: '#dc2626' }}>
                  {lifecycleData?.material?.total_issued_pcs || 0} CONE
                </div>
              </div>
              <div>
                <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase' }}>Returned</div>
                <div style={{ fontSize: '15px', fontWeight: '800', color: '#ea580c' }}>
                  {lifecycleData?.material?.total_returned_pcs || 0} CONE
                </div>
              </div>
              <div>
                <div style={{ fontSize: '10px', fontWeight: '700', color: '#065f46', textTransform: 'uppercase' }}>Available Stock</div>
                <div style={{ fontSize: '16px', fontWeight: '900', color: '#059669' }}>
                  {lifecycleData?.material?.available_cone_pcs || 0} CONE
                </div>
              </div>
            </div>

            {/* Tabs */}
            <div style={{ display: 'flex', borderBottom: '1px solid #e2e8f0', padding: '0 20px', background: '#fff' }}>
              <button
                onClick={() => setActiveModalTab('purchases')}
                style={{
                  padding: '12px 16px',
                  border: 'none',
                  borderBottom: activeModalTab === 'purchases' ? '2.5px solid #0284c7' : '2.5px solid transparent',
                  background: 'transparent',
                  fontWeight: '700',
                  fontSize: '13px',
                  color: activeModalTab === 'purchases' ? '#0284c7' : '#64748b',
                  cursor: 'pointer'
                }}
              >
                1. Purchases / Inward ({lifecycleData?.purchases?.length || 0})
              </button>
              <button
                onClick={() => setActiveModalTab('issues')}
                style={{
                  padding: '12px 16px',
                  border: 'none',
                  borderBottom: activeModalTab === 'issues' ? '2.5px solid #dc2626' : '2.5px solid transparent',
                  background: 'transparent',
                  fontWeight: '700',
                  fontSize: '13px',
                  color: activeModalTab === 'issues' ? '#dc2626' : '#64748b',
                  cursor: 'pointer'
                }}
              >
                2. Dispatches / Issues ({lifecycleData?.issues?.length || 0})
              </button>
              <button
                onClick={() => setActiveModalTab('returns')}
                style={{
                  padding: '12px 16px',
                  border: 'none',
                  borderBottom: activeModalTab === 'returns' ? '2.5px solid #ea580c' : '2.5px solid transparent',
                  background: 'transparent',
                  fontWeight: '700',
                  fontSize: '13px',
                  color: activeModalTab === 'returns' ? '#ea580c' : '#64748b',
                  cursor: 'pointer'
                }}
              >
                3. Returns ({lifecycleData?.returns?.length || 0})
              </button>
            </div>

            {/* Tab Contents */}
            <div style={{ padding: '20px', overflowY: 'auto', flex: 1 }}>
              {loadingLifecycle ? (
                <div style={{ padding: '30px', textAlign: 'center', color: '#64748b' }}>Loading records...</div>
              ) : activeModalTab === 'purchases' ? (
                lifecycleData?.purchases?.length > 0 ? (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                    <thead>
                      <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                        <th style={{ padding: '8px' }}>Date</th>
                        <th style={{ padding: '8px' }}>Supplier</th>
                        <th style={{ padding: '8px' }}>Bill No</th>
                        <th style={{ padding: '8px' }}>Location</th>
                        <th style={{ padding: '8px', textAlign: 'right' }}>Price (₹)</th>
                        <th style={{ padding: '8px', textAlign: 'right' }}>Quantity</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lifecycleData.purchases.map((p, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '8px' }}>{p.purchase_date ? String(p.purchase_date).slice(0, 10) : '—'}</td>
                          <td style={{ padding: '8px' }}>{p.supplier_name}</td>
                          <td style={{ padding: '8px', fontFamily: 'monospace' }}>{p.bill_no || '—'}</td>
                          <td style={{ padding: '8px' }}>{p.location || '—'}</td>
                          <td style={{ padding: '8px', textAlign: 'right' }}>₹ {parseFloat(p.price || 0).toFixed(2)}</td>
                          <td style={{ padding: '8px', textAlign: 'right', fontWeight: '800', color: '#059669' }}>
                            +{p.cone_pcs} CONE
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div style={{ textAlign: 'center', color: '#94a3b8', padding: '20px' }}>No purchases recorded</div>
                )
              ) : activeModalTab === 'issues' ? (
                lifecycleData?.issues?.length > 0 ? (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                    <thead>
                      <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                        <th style={{ padding: '8px' }}>Issue No</th>
                        <th style={{ padding: '8px' }}>Date</th>
                        <th style={{ padding: '8px' }}>Receiver</th>
                        <th style={{ padding: '8px' }}>Supervisor</th>
                        <th style={{ padding: '8px' }}>Issued By</th>
                        <th style={{ padding: '8px' }}>Department</th>
                        <th style={{ padding: '8px', textAlign: 'right' }}>Issued PCS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lifecycleData.issues.map((i, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '8px', fontFamily: 'monospace', fontWeight: '800', color: '#4f46e5' }}>
                            {i.issue_no}
                          </td>
                          <td style={{ padding: '8px' }}>{i.issue_date ? new Date(i.issue_date).toLocaleDateString('en-IN') : '—'}</td>
                          <td style={{ padding: '8px', fontWeight: '600' }}>{i.receiver_name}</td>
                          <td style={{ padding: '8px', fontWeight: '600', color: '#059669' }}>{i.supervisor_name || i.material_cone_detail || '—'}</td>
                          <td style={{ padding: '8px' }}>{i.issue_name}</td>
                          <td style={{ padding: '8px' }}>{i.department_location || '—'}</td>
                          <td style={{ padding: '8px', textAlign: 'right', fontWeight: '800', color: '#dc2626' }}>
                            -{i.issue_cone_pcs} CONE
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div style={{ textAlign: 'center', color: '#94a3b8', padding: '20px' }}>No issues recorded</div>
                )
              ) : (
                lifecycleData?.returns?.length > 0 ? (
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                    <thead>
                      <tr style={{ background: '#f8fafc', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                        <th style={{ padding: '8px' }}>Return No</th>
                        <th style={{ padding: '8px' }}>Issue No Ref</th>
                        <th style={{ padding: '8px' }}>Date</th>
                        <th style={{ padding: '8px' }}>Received By</th>
                        <th style={{ padding: '8px' }}>Condition</th>
                        <th style={{ padding: '8px', textAlign: 'right' }}>Returned PCS</th>
                      </tr>
                    </thead>
                    <tbody>
                      {lifecycleData.returns.map((r, idx) => (
                        <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                          <td style={{ padding: '8px', fontFamily: 'monospace', fontWeight: '800', color: '#ea580c' }}>
                            {r.return_no}
                          </td>
                          <td style={{ padding: '8px', fontFamily: 'monospace' }}>{r.issue_no}</td>
                          <td style={{ padding: '8px' }}>{r.return_date ? new Date(r.return_date).toLocaleDateString('en-IN') : '—'}</td>
                          <td style={{ padding: '8px' }}>{r.received_by}</td>
                          <td style={{ padding: '8px' }}>{r.material_condition || 'Good'}</td>
                          <td style={{ padding: '8px', textAlign: 'right', fontWeight: '800', color: '#ea580c' }}>
                            +{r.return_cone_pcs} CONE
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                ) : (
                  <div style={{ textAlign: 'center', color: '#94a3b8', padding: '20px' }}>No returns recorded</div>
                )
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
