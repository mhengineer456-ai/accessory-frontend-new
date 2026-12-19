import React, { useState, useEffect, useMemo } from 'react';
import { getBackendUrl } from '../utils/api';
import { QrCode, Search, RefreshCw, Download, FileText, ShieldAlert, CheckCircle2, Clock, Eye } from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';

export default function ScannerDetailsView() {
  const [rows, setRows] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [billTypeFilter, setBillTypeFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');
  const [expandedRowIdx, setExpandedRowIdx] = useState(null);

  const fetchDetails = () => {
    setLoading(true);
    setError('');
    fetch(`${getBackendUrl()}/api/scanner-details-app`)
      .then(async (res) => {
        const body = await res.json().catch(() => null);
        if (!res.ok) {
          const msg = body?.error || (res.status === 404
            ? 'API /api/scanner-details-app not found (404). Please restart/redeploy the backend server.'
            : `HTTP ${res.status}`);
          throw new Error(msg);
        }
        return body;
      })
      .then((data) => {
        setRows(Array.isArray(data) ? data : (Array.isArray(data?.rows) ? data.rows : []));
      })
      .catch((err) => {
        console.error('Failed to fetch scanner_details_app:', err);
        setError(err?.message || 'Could not load scanner_details_app records.');
        setRows([]);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchDetails();
    const poll = setInterval(() => {
      if (!document.hidden) fetchDetails();
    }, 30000);
    return () => clearInterval(poll);
  }, []);

  const formatDate = (val) => {
    if (!val) return '—';
    const dt = new Date(String(val).replace(' ', 'T'));
    if (isNaN(dt.getTime())) return String(val);
    const pad = (n) => String(n).padStart(2, '0');
    return `${pad(dt.getDate())}/${pad(dt.getMonth() + 1)}/${dt.getFullYear()} ${pad(dt.getHours())}:${pad(dt.getMinutes())}`;
  };

  const formatStageLabel = (stage) => {
    if (!stage) return 'PENDING';
    return String(stage).replace(/_/g, ' ').toUpperCase();
  };

  const getStageStyle = (stage) => {
    const s = String(stage || '').toUpperCase();
    if (s.includes('SUPERVISOR')) return { bg: '#ede9fe', color: '#6d28d9', border: '#ddd6fe' };
    if (s.includes('STORE')) return { bg: '#dbeafe', color: '#1d4ed8', border: '#bfdbfe' };
    if (s.includes('GATE_IN')) return { bg: '#dcfce7', color: '#15803d', border: '#bbf7d0' };
    if (s.includes('GATE_OUT')) return { bg: '#ffedd5', color: '#c2410c', border: '#fed7aa' };
    return { bg: '#f1f5f9', color: '#475569', border: '#cbd5e1' };
  };

  const getBillBadgeStyle = (billType) => {
    const b = String(billType || '').toUpperCase();
    if (b === 'RGP') return { bg: '#f3e8ff', color: '#7e22ce', border: '#e9d5ff' };
    if (b === 'ZIP_PO') return { bg: '#e0f2fe', color: '#0369a1', border: '#bae6fd' };
    if (b === 'PO') return { bg: '#ecfdf5', color: '#047857', border: '#a7f3d0' };
    return { bg: '#f1f5f9', color: '#334155', border: '#cbd5e1' };
  };

  const getRowDerivedStatus = (row) => {
    const rawSt = String(row.status || '').toLowerCase().trim();
    const hasScan = Boolean(row.gate_out || row.gate_in || row.store_scan || row.supervisor_scan);
    if (rawSt === 'complete' || rawSt === 'completed' || rawSt === 'closed' || rawSt === 'full') {
      return 'complete';
    }
    if (hasScan) return 'partial';
    return 'pending';
  };

  const billTypes = useMemo(() => {
    const set = new Set();
    rows.forEach((r) => {
      if (r.bill_type) set.add(String(r.bill_type));
    });
    return Array.from(set);
  }, [rows]);

  const filteredRows = useMemo(() => {
    const q = searchTerm.toLowerCase().trim();
    return rows.filter((row) => {
      const matchesSearch =
        !q ||
        Object.values(row || {}).some((v) =>
          String(v ?? '').toLowerCase().includes(q)
        );

      const matchesBill =
        billTypeFilter === 'all' || String(row.bill_type || '') === billTypeFilter;

      const derived = getRowDerivedStatus(row);
      const matchesStatus =
        statusFilter === 'all' || derived === statusFilter;

      let matchesDate = true;
      if (dateFrom || dateTo) {
        const tsVal =
          row.supervisor_scan_at ||
          row.store_scan_at ||
          row.gate_in_at ||
          row.gate_out_at ||
          row.updated_at ||
          row.created_at;
        const d = tsVal ? new Date(String(tsVal).replace(' ', 'T')) : null;
        if (!d || isNaN(d.getTime())) {
          matchesDate = false;
        } else {
          if (dateFrom) {
            const from = new Date(dateFrom);
            from.setHours(0, 0, 0, 0);
            if (d < from) matchesDate = false;
          }
          if (dateTo) {
            const to = new Date(dateTo);
            to.setHours(23, 59, 59, 999);
            if (d > to) matchesDate = false;
          }
        }
      }
      return matchesSearch && matchesBill && matchesStatus && matchesDate;
    });
  }, [rows, searchTerm, billTypeFilter, statusFilter, dateFrom, dateTo]);

  const stats = useMemo(() => {
    let complete = 0;
    let partial = 0;
    let pending = 0;
    rows.forEach((r) => {
      const st = getRowDerivedStatus(r);
      if (st === 'complete') complete += 1;
      else if (st === 'partial') partial += 1;
      else pending += 1;
    });
    return {
      total: rows.length,
      complete,
      partial,
      pending,
      filtered: filteredRows.length
    };
  }, [rows, filteredRows]);

  const handleExportExcel = () => {
    if (filteredRows.length === 0) return;
    const headers = [
      'ID', 'PO No', 'Bill Type', 'Material Name', 'Supplier', 'Assigned Supervisor',
      'Gate Out', 'Gate Out At', 'Gate In', 'Gate In At',
      'Store Scan', 'Store Scan At', 'Supervisor Scan', 'Supervisor Scan At',
      'Current Stage', 'Status', 'Updated At'
    ];
    const csvRows = filteredRows.map((r) => [
      r.id ?? '',
      r.po_no ?? '',
      r.bill_type ?? '',
      r.material_name ?? '',
      r.supplier_name ?? '',
      r.assigned_supervisor ?? '',
      r.gate_out ?? '',
      formatDate(r.gate_out_at),
      r.gate_in ?? '',
      formatDate(r.gate_in_at),
      r.store_scan ?? '',
      formatDate(r.store_scan_at),
      r.supervisor_scan ?? '',
      formatDate(r.supervisor_scan_at),
      r.current_stage ?? '',
      r.status ?? '',
      formatDate(r.updated_at)
    ].map((v) => `"${String(v).replace(/"/g, '""')}"`));
    const csvContent = '\uFEFF' + [headers.join(','), ...csvRows.map((r) => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    link.setAttribute('href', URL.createObjectURL(blob));
    link.setAttribute('download', `Scanner_Details_App_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportPDF = () => {
    if (filteredRows.length === 0) return;
    const doc = new jsPDF({ orientation: 'landscape' });
    doc.setFontSize(14);
    doc.text('Scanner Details Report (scanner_details_app)', 14, 16);
    doc.setFontSize(9);
    doc.text(`Generated: ${new Date().toLocaleString()} | Total Records: ${filteredRows.length}`, 14, 22);
    const head = [['PO No', 'Type', 'Material', 'Gate Out', 'Gate In', 'Store', 'Supervisor', 'Stage', 'Status']];
    const body = filteredRows.map((r) => [
      r.po_no || '—',
      r.bill_type || '—',
      r.material_name || '—',
      r.gate_out ? `${r.gate_out}\n${formatDate(r.gate_out_at)}` : '—',
      r.gate_in ? `${r.gate_in}\n${formatDate(r.gate_in_at)}` : '—',
      r.store_scan ? `${r.store_scan}\n${formatDate(r.store_scan_at)}` : '—',
      r.supervisor_scan ? `${r.supervisor_scan}\n${formatDate(r.supervisor_scan_at)}` : '—',
      formatStageLabel(r.current_stage),
      String(r.status || 'pending').toUpperCase()
    ]);
    autoTable(doc, {
      head,
      body,
      startY: 27,
      styles: { fontSize: 8, cellPadding: 2.5 },
      headStyles: { fillColor: [0, 75, 135], textColor: 255 }
    });
    doc.save(`Scanner_Details_App_${new Date().toISOString().split('T')[0]}.pdf`);
  };

  const renderCheckpoint = (person, time) => {
    if (!person) {
      return (
        <div style={{ display: 'flex', justifyContent: 'center' }}>
          <span style={{
            display: 'inline-flex', alignItems: 'center', gap: '4px',
            padding: '2px 9px', borderRadius: '999px', fontSize: '11px', fontWeight: '700',
            background: '#fffbeb', color: '#b45309', border: '1px solid #fde68a', whiteSpace: 'nowrap'
          }}>
            • Pending
          </span>
        </div>
      );
    }
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px', textAlign: 'center' }}>
        <span style={{
          display: 'inline-flex', alignItems: 'center', gap: '4px',
          padding: '2px 9px', borderRadius: '999px', fontSize: '11px', fontWeight: '700',
          background: '#ecfdf5', color: '#15803d', border: '1px solid #bbf7d0', whiteSpace: 'nowrap'
        }}>
          ✓ Done
        </span>
        <span style={{ fontSize: '11.5px', fontWeight: '700', color: 'var(--sd-text, #111827)', marginTop: '2px' }}>{person}</span>
        {time && (
          <span style={{ fontSize: '10px', color: 'var(--sd-muted, #6b7280)', whiteSpace: 'nowrap' }}>
            {formatDate(time)}
          </span>
        )}
      </div>
    );
  };

  return (
    <div className="scanner-details-root" style={{ padding: '20px', maxWidth: '100%' }}>
      <style>{`
        .scanner-details-root {
          --sd-card: #ffffff;
          --sd-surface: #f8fafc;
          --sd-surface-2: #f1f5f9;
          --sd-border: #e5e7eb;
          --sd-border-strong: #cbd5e1;
          --sd-text: #111827;
          --sd-kpi: #1e3a8a;
          --sd-muted: #6b7280;
          --sd-row-open: #f9fafb;
        }
        body.dark-theme .scanner-details-root {
          --sd-card: #111a2b;
          --sd-surface: #1e293b;
          --sd-surface-2: #1e293b;
          --sd-border: #334155;
          --sd-border-strong: #475569;
          --sd-text: #f1f5f9;
          --sd-kpi: #60a5fa;
          --sd-muted: #94a3b8;
          --sd-row-open: #162238;
        }
        body.dark-theme .scanner-details-root input,
        body.dark-theme .scanner-details-root select {
          background-color: #1e293b !important;
          color: #f1f5f9 !important;
          border-color: #334155 !important;
        }
        body.dark-theme .scanner-details-root input::placeholder {
          color: #64748b !important;
        }
        body.dark-theme .scanner-details-root tbody tr:hover td {
          background-color: rgba(59, 130, 246, 0.08);
        }
      `}</style>
      {/* Header */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', marginBottom: '18px' }}>
        <div>
          <h2 style={{ margin: 0, fontSize: '20px', fontWeight: '800', color: 'var(--sd-text)', display: 'flex', alignItems: 'center', gap: '8px' }}>
            <QrCode size={22} style={{ color: 'var(--sd-kpi)' }} />
            Scanner Details
          </h2>
          <p style={{ margin: '4px 0 0', fontSize: '12.5px', color: 'var(--sd-muted)' }}>
            Live mobile scanner checkpoints from <code style={{ background: 'var(--sd-surface-2)', padding: '1px 6px', borderRadius: '4px', fontWeight: '700', color: 'var(--sd-text)' }}>scanner_details_app</code>
          </p>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={fetchDetails}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '8px', border: '1px solid var(--sd-border)', background: 'var(--sd-card)', color: 'var(--sd-text)', fontSize: '12.5px', fontWeight: '700', cursor: 'pointer' }}
          >
            <RefreshCw size={14} />
            Refresh
          </button>
          <button
            type="button"
            onClick={handleExportExcel}
            disabled={filteredRows.length === 0}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '8px', border: '1px solid rgba(34, 197, 94, 0.35)', background: 'rgba(34, 197, 94, 0.12)', color: '#16a34a', fontSize: '12.5px', fontWeight: '700', cursor: filteredRows.length ? 'pointer' : 'not-allowed', opacity: filteredRows.length ? 1 : 0.6 }}
          >
            <Download size={14} />
            Excel
          </button>
          <button
            type="button"
            onClick={handleExportPDF}
            disabled={filteredRows.length === 0}
            style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', padding: '8px 14px', borderRadius: '8px', border: 'none', background: '#1e3a8a', color: '#ffffff', fontSize: '12.5px', fontWeight: '700', cursor: filteredRows.length ? 'pointer' : 'not-allowed', opacity: filteredRows.length ? 1 : 0.6 }}
          >
            <FileText size={14} />
            PDF Report
          </button>
        </div>
      </div>

      {/* KPI Summary Cards */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px', marginBottom: '18px' }}>
        {[
          { label: 'TOTAL RECORDS', value: stats.total },
          { label: 'COMPLETE', value: stats.complete },
          { label: 'IN PROGRESS', value: stats.partial },
          { label: 'PENDING', value: stats.pending },
          { label: 'FILTERED', value: stats.filtered }
        ].map((card) => (
          <div key={card.label} style={{ padding: '14px 16px', borderRadius: '8px', background: 'var(--sd-card)', border: '1px solid var(--sd-border)' }}>
            <div style={{ fontSize: '22px', fontWeight: '800', color: 'var(--sd-kpi)' }}>{card.value}</div>
            <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--sd-muted)', marginTop: '2px', letterSpacing: '0.03em' }}>{card.label}</div>
          </div>
        ))}
      </div>

      {/* Search & Filter Bar */}
      <div style={{ display: 'flex', gap: '10px', marginBottom: '18px', flexWrap: 'wrap', alignItems: 'center', padding: '12px', background: 'var(--sd-card)', borderRadius: '8px', border: '1px solid var(--sd-border)' }}>
        <div style={{ position: 'relative', flex: '1 1 240px', minWidth: '180px' }}>
          <Search size={15} style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--sd-muted)' }} />
          <input
            type="text"
            className="form-input"
            placeholder="Search PO No, Material, Supervisor, Person, Stage..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            style={{ paddingLeft: '32px', height: '36px', fontSize: '12.5px', borderRadius: '6px', border: '1px solid var(--sd-border)', background: 'var(--sd-surface)', color: 'var(--sd-text)', width: '100%', outline: 'none' }}
          />
        </div>
        <select
          value={billTypeFilter}
          onChange={(e) => setBillTypeFilter(e.target.value)}
          style={{ height: '36px', fontSize: '12.5px', padding: '0 10px', borderRadius: '6px', border: '1px solid var(--sd-border)', background: 'var(--sd-surface)', color: 'var(--sd-text)', cursor: 'pointer', outline: 'none' }}
        >
          <option value="all">All Bill Types</option>
          {billTypes.map((bt) => (
            <option key={bt} value={bt}>{bt}</option>
          ))}
        </select>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          style={{ height: '36px', fontSize: '12.5px', padding: '0 10px', borderRadius: '6px', border: '1px solid var(--sd-border)', background: 'var(--sd-surface)', color: 'var(--sd-text)', cursor: 'pointer', outline: 'none' }}
        >
          <option value="all">All Status</option>
          <option value="complete">Complete</option>
          <option value="partial">In Progress</option>
          <option value="pending">Pending</option>
        </select>
        <input
          type="date"
          value={dateFrom}
          onChange={(e) => setDateFrom(e.target.value)}
          style={{ height: '36px', fontSize: '12px', padding: '0 8px', borderRadius: '6px', border: '1px solid var(--sd-border)', background: 'var(--sd-surface)', color: 'var(--sd-text)', outline: 'none' }}
          title="From Date"
        />
        <input
          type="date"
          value={dateTo}
          onChange={(e) => setDateTo(e.target.value)}
          style={{ height: '36px', fontSize: '12px', padding: '0 8px', borderRadius: '6px', border: '1px solid var(--sd-border)', background: 'var(--sd-surface)', color: 'var(--sd-text)', outline: 'none' }}
          title="To Date"
        />
        {(searchTerm || billTypeFilter !== 'all' || statusFilter !== 'all' || dateFrom || dateTo) && (
          <button
            type="button"
            onClick={() => { setSearchTerm(''); setBillTypeFilter('all'); setStatusFilter('all'); setDateFrom(''); setDateTo(''); }}
            style={{ height: '36px', padding: '0 12px', fontSize: '12px', borderRadius: '6px', border: 'none', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', cursor: 'pointer', fontWeight: '700' }}
          >
            Clear
          </button>
        )}
      </div>

      {/* Table Area */}
      {loading ? (
        <div style={{ textAlign: 'center', padding: '60px 0', color: 'var(--text-muted)', fontSize: '13px', fontWeight: '600' }}>
          Fetching records from scanner_details_app...
        </div>
      ) : error ? (
        <div style={{ padding: '32px', textAlign: 'center', background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '10px', color: '#b91c1c', fontWeight: '600', fontSize: '13px' }}>
          {error}
        </div>
      ) : filteredRows.length === 0 ? (
        <div style={{ padding: '48px', textAlign: 'center', backgroundColor: 'var(--bg-secondary)', borderRadius: '10px', border: '1.5px dashed var(--border-color)', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '8px' }}>
          <ShieldAlert size={32} />
          <div style={{ fontWeight: '700', fontSize: '14px' }}>No scanner_details_app records found</div>
          <div style={{ fontSize: '12px' }}>Entries added to the <code>scanner_details_app</code> table will appear here automatically.</div>
        </div>
      ) : (
        <div className="table-responsive" style={{ overflowX: 'auto', border: '1px solid var(--sd-border)', borderRadius: '10px', background: 'var(--sd-card)', boxShadow: '0 1px 3px rgba(0,0,0,0.04)' }}>
          <table className="table" style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
            <thead>
              <tr style={{ textAlign: 'left', backgroundColor: '#1e3a8a', color: '#ffffff' }}>
                <th style={{ padding: '12px 12px', fontSize: '11px', fontWeight: '700', letterSpacing: '0.04em', whiteSpace: 'nowrap' }}>ID / REF NO.</th>
                <th style={{ padding: '12px 12px', fontSize: '11px', fontWeight: '700', letterSpacing: '0.04em' }}>MATERIAL & SUPPLIER</th>
                <th style={{ padding: '12px 10px', fontSize: '11px', fontWeight: '700', letterSpacing: '0.04em', textAlign: 'center', whiteSpace: 'nowrap' }}>GATE OUT</th>
                <th style={{ padding: '12px 10px', fontSize: '11px', fontWeight: '700', letterSpacing: '0.04em', textAlign: 'center', whiteSpace: 'nowrap' }}>GATE IN</th>
                <th style={{ padding: '12px 10px', fontSize: '11px', fontWeight: '700', letterSpacing: '0.04em', textAlign: 'center', whiteSpace: 'nowrap' }}>STORE SCAN</th>
                <th style={{ padding: '12px 10px', fontSize: '11px', fontWeight: '700', letterSpacing: '0.04em', textAlign: 'center', whiteSpace: 'nowrap' }}>SUPERVISOR</th>
                <th style={{ padding: '12px 10px', fontSize: '11px', fontWeight: '700', letterSpacing: '0.04em', textAlign: 'center', whiteSpace: 'nowrap' }}>STATUS</th>
                <th style={{ padding: '12px 10px', fontSize: '11px', fontWeight: '700', letterSpacing: '0.04em', textAlign: 'center', whiteSpace: 'nowrap' }}>DETAIL</th>
              </tr>
            </thead>
            <tbody>
              {filteredRows.map((row, idx) => {
                const rowKey = row.id ?? idx;
                const isOpen = expandedRowIdx === rowKey;
                const derived = getRowDerivedStatus(row);
                const statusBadge = derived === 'complete'
                  ? { label: 'Complete', bg: '#ecfdf5', color: '#15803d', border: '#bbf7d0', icon: <CheckCircle2 size={11} /> }
                  : { label: derived === 'partial' ? 'In Progress' : 'Pending', bg: '#fffbeb', color: '#b45309', border: '#fde68a', icon: <Clock size={11} /> };

                return (
                  <React.Fragment key={rowKey}>
                    <tr
                      onClick={() => setExpandedRowIdx(isOpen ? null : rowKey)}
                      style={{
                        borderBottom: isOpen ? 'none' : '1px solid var(--sd-border)',
                        cursor: 'pointer',
                        backgroundColor: isOpen ? 'var(--sd-row-open)' : 'var(--sd-card)',
                        transition: 'background-color 0.15s'
                      }}
                    >
                      {/* PO / Ref No + Bill Type */}
                      <td style={{ padding: '12px', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                          <span style={{
                            padding: '3px 9px', borderRadius: '6px', fontSize: '12px', fontWeight: '700',
                            background: 'var(--sd-surface)', color: 'var(--sd-text)', border: '1px solid var(--sd-border-strong)'
                          }}>
                            {row.po_no || '—'}
                          </span>
                          {row.bill_type && (
                            <span style={{
                              padding: '2px 6px', borderRadius: '5px', fontSize: '10px', fontWeight: '700',
                              background: 'var(--sd-surface-2)', color: 'var(--sd-text)', border: '1px solid var(--sd-border)'
                            }}>
                              {row.bill_type}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Material & Supplier */}
                      <td style={{ padding: '12px', maxWidth: '250px' }}>
                        <div style={{ fontWeight: '700', color: 'var(--sd-text)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={row.material_name || ''}>
                          {row.material_name || '—'}
                        </div>
                        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginTop: '3px', fontSize: '11px', color: 'var(--sd-muted)' }}>
                          {row.supplier_name && <span>{row.supplier_name}</span>}
                          {row.assigned_supervisor && <span>• Sup: {row.assigned_supervisor}</span>}
                          {!row.supplier_name && !row.assigned_supervisor && <span>{formatStageLabel(row.current_stage)}</span>}
                        </div>
                      </td>

                      {/* 1. Gate Out */}
                      <td style={{ padding: '12px 10px' }}>{renderCheckpoint(row.gate_out, row.gate_out_at)}</td>

                      {/* 2. Gate In */}
                      <td style={{ padding: '12px 10px' }}>{renderCheckpoint(row.gate_in, row.gate_in_at)}</td>

                      {/* 3. Store Scan */}
                      <td style={{ padding: '12px 10px' }}>{renderCheckpoint(row.store_scan, row.store_scan_at)}</td>

                      {/* 4. Supervisor Scan */}
                      <td style={{ padding: '12px 10px' }}>{renderCheckpoint(row.supervisor_scan, row.supervisor_scan_at)}</td>

                      {/* Stage & Status */}
                      <td style={{ padding: '12px 10px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '3px' }}>
                          <span style={{
                            display: 'inline-flex', alignItems: 'center', gap: '4px',
                            padding: '3px 10px', borderRadius: '999px', fontSize: '11px', fontWeight: '700',
                            background: statusBadge.bg, color: statusBadge.color, border: `1px solid ${statusBadge.border}`
                          }}>
                            {statusBadge.icon} {statusBadge.label}
                          </span>
                          <span style={{ fontSize: '10px', fontWeight: '600', color: 'var(--sd-muted)' }}>
                            {formatStageLabel(row.current_stage)}
                          </span>
                        </div>
                      </td>

                      {/* Detail Toggle */}
                      <td style={{ padding: '12px 10px', textAlign: 'center' }}>
                        <button
                          type="button"
                          onClick={(e) => { e.stopPropagation(); setExpandedRowIdx(isOpen ? null : rowKey); }}
                          style={{
                            display: 'inline-flex', alignItems: 'center', gap: '5px',
                            padding: '4px 10px', borderRadius: '6px', border: '1px solid var(--sd-border-strong)',
                            background: isOpen ? '#1e3a8a' : 'var(--sd-surface)', color: isOpen ? '#ffffff' : 'var(--sd-text)',
                            fontSize: '11px', fontWeight: '700', cursor: 'pointer'
                          }}
                        >
                          <Eye size={12} /> {isOpen ? 'Hide' : 'Detail'}
                        </button>
                      </td>
                    </tr>

                    {isOpen && (
                      <tr style={{ backgroundColor: 'var(--sd-row-open)', borderBottom: '1.5px solid var(--sd-border-strong)' }}>
                        <td colSpan={8} style={{ padding: '12px 16px' }}>
                          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px', background: 'var(--sd-card)', border: '1px solid var(--sd-border-strong)', borderRadius: '8px', padding: '12px 14px', fontSize: '12px', color: 'var(--sd-text)' }}>
                            <div><strong>ID:</strong> {row.id ?? '—'}</div>
                            <div><strong>PO / Ref No:</strong> {row.po_no || '—'}</div>
                            <div><strong>Bill Type:</strong> {row.bill_type || '—'}</div>
                            <div><strong>Current Stage:</strong> {formatStageLabel(row.current_stage)}</div>
                            <div><strong>Status:</strong> {String(row.status || 'pending').toUpperCase()}</div>
                            <div><strong>Material:</strong> {row.material_name || '—'}</div>
                            <div><strong>Supplier:</strong> {row.supplier_name || '—'}</div>
                            <div><strong>Assigned Supervisor:</strong> {row.assigned_supervisor || '—'}</div>
                            <div><strong>Gate Out:</strong> {row.gate_out ? `${row.gate_out} (${formatDate(row.gate_out_at)})` : '—'}</div>
                            <div><strong>Gate In:</strong> {row.gate_in ? `${row.gate_in} (${formatDate(row.gate_in_at)})` : '—'}</div>
                            <div><strong>Store Scan:</strong> {row.store_scan ? `${row.store_scan} (${formatDate(row.store_scan_at)})` : '—'}</div>
                            <div><strong>Supervisor Scan:</strong> {row.supervisor_scan ? `${row.supervisor_scan} (${formatDate(row.supervisor_scan_at)})` : '—'}</div>
                            <div><strong>Created At:</strong> {formatDate(row.created_at)}</div>
                            <div><strong>Updated At:</strong> {formatDate(row.updated_at)}</div>
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                );
              })}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
