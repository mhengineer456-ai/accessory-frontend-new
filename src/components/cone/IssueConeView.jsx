import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Upload, Search, RefreshCw, CheckCircle2, AlertCircle, ChevronDown,
  Clock, User, Send, Building, FileText, QrCode, Printer, X, Disc, Building2,
  RotateCcw, ShieldCheck, Package, Layers, Sparkles
} from 'lucide-react';
import SmartSelectWithManual from '../SmartSelectWithManual';
import { getBackendUrl } from '../../utils/api';

export default function IssueConeView({ currentUser }) {
  // Available cone materials for issuing
  const [materials, setMaterials] = useState([]);
  const [loadingMaterials, setLoadingMaterials] = useState(false);

  // Form Fields
  const [selectedMaterial, setSelectedMaterial] = useState(null);
  const [issueConePcs, setIssueConePcs] = useState('');
  const [receiverName, setReceiverName] = useState('');
  const [issueName, setIssueName] = useState(() => currentUser?.name || 'Store Person');
  const [departmentLocation, setDepartmentLocation] = useState('');
  const [supervisorName, setSupervisorName] = useState('');
  const [remarks, setRemarks] = useState('');

  // Dropdown search for materials
  const [searchMaterialQuery, setSearchMaterialQuery] = useState('');
  const [isDropdownOpen, setIsDropdownOpen] = useState(false);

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

  useEffect(() => {
    fetchMaterials();
    fetchIssues();
  }, [fetchMaterials, fetchIssues]);

  // Filter materials for dropdown
  const filteredMaterials = useMemo(() => {
    if (!searchMaterialQuery.trim()) return materials;
    const q = searchMaterialQuery.toLowerCase().trim();
    return materials.filter(m =>
      (m.cone_item_code || '').toLowerCase().includes(q) ||
      (m.cone_material_name || '').toLowerCase().includes(q)
    );
  }, [materials, searchMaterialQuery]);

  // Live available stock of selected material
  const currentAvailableStock = useMemo(() => {
    if (!selectedMaterial) return 0;
    // Find latest stock in materials state
    const matched = materials.find(m => m.cone_item_code === selectedMaterial.cone_item_code);
    return matched ? parseFloat(matched.available_cone_pcs) || 0 : 0;
  }, [selectedMaterial, materials]);

  // Handle Issue Submit
  const handleIssueSubmit = async (e) => {
    e.preventDefault();
    setFormError('');
    setFormSuccess('');

    if (!selectedMaterial) {
      setFormError('Please select a Cone Item Code from the dropdown.');
      return;
    }

    const qty = parseFloat(issueConePcs);
    if (isNaN(qty) || qty <= 0) {
      setFormError('Please enter a valid Issue Cone PCS (greater than 0).');
      return;
    }

    // Note: Negative stock is explicitly allowed for Yarn issues (stock can go into minus if stock is 0 or less than qty)

    if (!receiverName.trim()) {
      setFormError('Receiver Name is mandatory.');
      return;
    }
    if (!issueName.trim()) {
      setFormError('Issue Name (Person Issuing) is mandatory.');
      return;
    }

    setIsSubmitting(true);
    try {
      const payload = {
        cone_item_code: selectedMaterial.cone_item_code,
        issue_cone_pcs: qty,
        receiver_name: receiverName.trim(),
        issue_name: issueName.trim(),
        department_location: departmentLocation.trim(),
        supervisor_name: supervisorName.trim(),
        material_cone_detail: supervisorName.trim(),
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
        throw new Error(data.error || 'Failed to issue cone material');
      }

      const issueRec = data.issue;
      setFormSuccess(
        `Cone Material Issued Successfully! Issue No: ${issueRec.issue_no} | Stock reduced by ${qty} CONE.`
      );

      // Offer print slip
      setPrintSlipModal({
        ...issueRec,
        cone_material_name: selectedMaterial.cone_material_name,
        department_location: departmentLocation.trim(),
        supervisor_name: supervisorName.trim(),
        remarks: remarks.trim()
      });

      // Reset fields
      setIssueConePcs('');
      setReceiverName('');
      setDepartmentLocation('');
      setSupervisorName('');
      setRemarks('');
      setSelectedMaterial(null);

      // Refresh
      fetchMaterials();
      fetchIssues();

      setTimeout(() => setFormSuccess(''), 6000);
    } catch (err) {
      setFormError(err.message || 'Error processing cone issue');
    } finally {
      setIsSubmitting(false);
    }
  };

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

  // Trigger Print of Voucher
  const handlePrintVoucher = (slip) => {
    const printWindow = window.open('', '_blank', 'width=650,height=600');
    if (!printWindow) return;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
        <head>
          <title>Cone Issue Voucher - ${slip.issue_no}</title>
          <style>
            @page { size: auto; margin: 10mm; }
            body {
              font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Arial, sans-serif;
              color: #0f172a;
              padding: 20px;
            }
            .voucher-box {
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
              text-transform: uppercase;
              letter-spacing: 0.05em;
              color: #0284c7;
            }
            .issue-no {
              font-family: monospace;
              font-size: 16px;
              font-weight: 800;
              background: #f1f5f9;
              padding: 4px 10px;
              border-radius: 6px;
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
            .qty-box {
              background: #f0fdf4;
              border: 1.5px solid #86efac;
              border-radius: 8px;
              padding: 12px;
              text-align: center;
              margin-bottom: 20px;
            }
            .qty-val {
              font-size: 24px;
              font-weight: 900;
              color: #15803d;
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
          <div class="voucher-box">
            <div class="header">
              <div>
                <div class="title">MH STORE — YARN ISSUE VOUCHER</div>
                <div style="font-size: 11px; color: #64748b;">Yarn & Thread Cone Dispatch Slip</div>
              </div>
              <div class="issue-no">${slip.issue_no}</div>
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
                <div class="label">Unit</div>
                <div class="value">CONE</div>
              </div>
              <div>
                <div class="label">Issued To (Receiver)</div>
                <div class="value">${slip.receiver_name}</div>
              </div>
              <div>
                <div class="label">Supervisor Name</div>
                <div class="value">${slip.supervisor_name || slip.material_cone_detail || '—'}</div>
              </div>
              <div>
                <div class="label">Issued By</div>
                <div class="value">${slip.issue_name}</div>
              </div>
              <div>
                <div class="label">Department / Location</div>
                <div class="value">${slip.department_location || 'Production'}</div>
              </div>
              <div>
                <div class="label">Date & Time</div>
                <div class="value">${new Date(slip.issue_date || Date.now()).toLocaleString('en-IN')}</div>
              </div>
            </div>

            <div class="qty-box">
              <div style="font-size: 11px; font-weight: 700; text-transform: uppercase; color: #166534;">Total Issued Quantity</div>
              <div class="qty-val">${slip.issue_cone_pcs} CONE</div>
            </div>

            <div class="sig-row">
              <div class="sig-box">Issued By (Store)</div>
              <div class="sig-box">Supervisor Signature</div>
              <div class="sig-box">Receiver Signature</div>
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
        background: 'linear-gradient(135deg, rgba(2, 132, 199, 0.08) 0%, rgba(99, 102, 241, 0.06) 100%)',
        padding: '20px 24px',
        borderRadius: '16px',
        border: '1px solid rgba(2, 132, 199, 0.2)',
        boxShadow: '0 2px 8px rgba(2, 132, 199, 0.05)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{
            width: '52px',
            height: '52px',
            borderRadius: '14px',
            background: 'linear-gradient(135deg, #0284c7 0%, #4f46e5 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#fff',
            boxShadow: '0 8px 16px rgba(2, 132, 199, 0.25)',
            flexShrink: 0
          }}>
            <Send size={26} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
              <h1 style={{ fontSize: '1.45rem', fontWeight: '800', margin: 0, letterSpacing: '-0.02em' }}>
                Issue Yarn (Floor & Department Dispatch)
              </h1>
              <span style={{
                fontSize: '11px',
                fontWeight: '800',
                padding: '3px 10px',
                borderRadius: '9999px',
                backgroundColor: '#e0f2fe',
                color: '#0369a1',
                border: '1px solid #bae6fd'
              }}>
                Negative Stock Allowed (Yarn Only)
              </span>
            </div>
            <p style={{ margin: '4px 0 0', fontSize: '0.85rem', color: 'var(--text-muted, #64748b)' }}>
              Dispatch yarn cones to production departments. Strict real-time stock row locking & sequential voucher tracking.
            </p>
          </div>
        </div>

        <button
          onClick={() => { fetchMaterials(); fetchIssues(); }}
          disabled={loadingMaterials || loadingIssues}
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
          <RefreshCw size={15} className={loadingIssues ? 'spin-animation' : ''} />
          <span>Refresh Live Stock</span>
        </button>
      </div>

      {/* ── ISSUE FORM CARD ─────────────────────────────────────────────── */}
      <div className="yarn-tablet-card">
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          marginBottom: '22px',
          borderBottom: '1px solid var(--border-color, #e2e8f0)',
          paddingBottom: '16px'
        }}>
          <div>
            <h2 style={{ fontSize: '1.2rem', fontWeight: '800', margin: 0, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Package size={20} color="#0284c7" />
              <span>Yarn Stock Dispatch Voucher Entry</span>
            </h2>
            <p style={{ margin: '3px 0 0', fontSize: '12.5px', color: '#64748b' }}>
              Select registered yarn code, allocate dispatch quantity, and assign production department.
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

        <form onSubmit={handleIssueSubmit}>
          {/* STEP 1: MATERIAL & QUANTITY ALLOCATION */}
          <div style={{
            background: 'linear-gradient(180deg, #f8fafc 0%, #ffffff 100%)',
            borderRadius: '12px',
            border: '1.5px solid #e2e8f0',
            padding: '18px 20px',
            marginBottom: '20px'
          }}>
            <div style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              marginBottom: '14px',
              flexWrap: 'wrap',
              gap: '8px'
            }}>
              <div style={{
                fontSize: '12px',
                fontWeight: '800',
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                color: '#0369a1',
                display: 'flex',
                alignItems: 'center',
                gap: '8px'
              }}>
                <Layers size={16} color="#0284c7" />
                <span>1. Yarn Material & Quantity Allocation</span>
              </div>
              {selectedMaterial && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '12px' }}>
                  <span style={{ color: '#64748b' }}>Live Balance:</span>
                  <span style={{ fontWeight: '800', color: currentAvailableStock > 0 ? '#059669' : (currentAvailableStock < 0 ? '#dc2626' : '#d97706') }}>
                    {currentAvailableStock} CONE
                  </span>
                  {parseFloat(issueConePcs) > 0 && (
                    <span style={{
                      backgroundColor: (currentAvailableStock - parseFloat(issueConePcs)) < 0 ? '#fee2e2' : '#dbeafe',
                      color: (currentAvailableStock - parseFloat(issueConePcs)) < 0 ? '#b91c1c' : '#1e40af',
                      padding: '2px 8px',
                      borderRadius: '6px',
                      fontWeight: '700'
                    }}>
                      Balance after issue: {currentAvailableStock - parseFloat(issueConePcs)} CONE
                      {(currentAvailableStock - parseFloat(issueConePcs)) < 0 ? ' (Going Negative)' : ''}
                    </span>
                  )}
                </div>
              )}
            </div>

            <div className="yarn-tablet-grid">
              {/* Searchable Material Dropdown */}
              <div style={{ position: 'relative' }}>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', height: '18px', lineHeight: '18px', marginBottom: '6px', color: '#334155', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  Yarn Item Code <span style={{ color: '#dc2626' }}>*</span>
                </label>
                <div
                  onClick={() => setIsDropdownOpen(!isDropdownOpen)}
                  className="yarn-touch-input"
                  style={{
                    height: '42px',
                    padding: '0 12px',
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
                  <span style={{
                    fontSize: '13px',
                    fontWeight: selectedMaterial ? '700' : '500',
                    color: selectedMaterial ? '#0f172a' : '#94a3b8',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    marginRight: '6px'
                  }}>
                    {selectedMaterial
                      ? `${selectedMaterial.cone_item_code} — ${selectedMaterial.cone_material_name || selectedMaterial.item_name}`
                      : '— Select Yarn Material —'}
                  </span>
                  <ChevronDown size={16} color="#64748b" style={{ flexShrink: 0 }} />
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
                    overflowY: 'auto',
                    WebkitOverflowScrolling: 'touch'
                  }}>
                    <input
                      type="text"
                      placeholder="Search by code or name..."
                      value={searchMaterialQuery}
                      onChange={(e) => setSearchMaterialQuery(e.target.value)}
                      onClick={(e) => e.stopPropagation()}
                      autoFocus
                      className="yarn-touch-input"
                      style={{
                        width: '100%',
                        height: '38px',
                        padding: '0 10px',
                        borderRadius: '6px',
                        border: '1px solid #cbd5e1',
                        fontSize: '13px',
                        marginBottom: '6px',
                        boxSizing: 'border-box'
                      }}
                    />
                    {filteredMaterials.length > 0 ? (
                      filteredMaterials.map(m => {
                        const avail = parseFloat(m.available_cone_pcs) || 0;
                        const hasStock = avail > 0;
                        return (
                          <div
                            key={m.id || m.cone_item_code}
                            onClick={() => {
                              setSelectedMaterial(m);
                              setIsDropdownOpen(false);
                            }}
                            className="yarn-touch-dropdown-item"
                            style={{
                              padding: '10px 12px',
                              borderRadius: '6px',
                              cursor: 'pointer',
                              fontSize: '13px',
                              display: 'flex',
                              justifyContent: 'space-between',
                              alignItems: 'center',
                              backgroundColor: selectedMaterial?.id === m.id ? '#e0f2fe' : 'transparent',
                              opacity: 1
                            }}
                            onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#f1f5f9'}
                            onMouseLeave={(e) => e.currentTarget.style.backgroundColor = selectedMaterial?.id === m.id ? '#e0f2fe' : 'transparent'}
                          >
                            <div>
                              <span style={{ fontFamily: 'monospace', fontWeight: '800', color: '#0284c7', marginRight: '8px' }}>
                                {m.cone_item_code}
                              </span>
                              <span style={{ fontWeight: '600', color: '#0f172a' }}>
                                {m.cone_material_name || m.item_name}
                              </span>
                            </div>
                            <span style={{
                              fontSize: '11px',
                              fontWeight: '800',
                              padding: '2px 6px',
                              borderRadius: '4px',
                              background: avail > 0 ? '#d1fae5' : (avail < 0 ? '#fee2e2' : '#fef3c7'),
                              color: avail > 0 ? '#065f46' : (avail < 0 ? '#b91c1c' : '#92400e')
                            }}>
                              {avail} CONE
                            </span>
                          </div>
                        );
                      })
                    ) : (
                      <div style={{ padding: '12px', textAlign: 'center', color: '#94a3b8', fontSize: '12px' }}>
                        {materials.length === 0 ? 'No cone materials in database. Add stock first.' : 'No matching materials found.'}
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Auto-Fetched Yarn Material Name */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', height: '18px', lineHeight: '18px', marginBottom: '6px', color: '#334155', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  Yarn Material Name <span style={{ color: '#0284c7', fontSize: '11px' }}>(Auto-Fetched)</span>
                </label>
                <input
                  type="text"
                  value={selectedMaterial ? (selectedMaterial.cone_material_name || selectedMaterial.item_name) : ''}
                  readOnly
                  disabled
                  placeholder="Auto-fetched on selection"
                  className="yarn-touch-input"
                  style={{
                    width: '100%',
                    height: '42px',
                    padding: '0 12px',
                    borderRadius: '8px',
                    border: '1.5px solid #cbd5e1',
                    background: '#f1f5f9',
                    fontWeight: '700',
                    fontSize: '13px',
                    color: selectedMaterial ? '#0f172a' : '#94a3b8',
                    boxSizing: 'border-box',
                    cursor: 'not-allowed',
                    whiteSpace: 'nowrap',
                    overflow: 'hidden',
                    textOverflow: 'ellipsis'
                  }}
                />
              </div>

              {/* Available Stock & Unit Display */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', height: '18px', lineHeight: '18px', marginBottom: '6px', color: '#334155', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  Available Yarn Stock <span style={{ color: '#059669', fontSize: '11px' }}>(Real-time)</span>
                </label>
                <div className="yarn-touch-input" style={{
                  height: '42px',
                  padding: '0 12px',
                  borderRadius: '8px',
                  border: currentAvailableStock > 0 ? '1.5px solid #a7f3d0' : (currentAvailableStock < 0 ? '1.5px solid #fca5a5' : '1.5px solid #fed7aa'),
                  background: currentAvailableStock > 0 ? '#ecfdf5' : (currentAvailableStock < 0 ? '#fef2f2' : '#fffbeb'),
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  boxSizing: 'border-box'
                }}>
                  <span style={{ fontSize: '15px', fontWeight: '900', color: currentAvailableStock > 0 ? '#059669' : (currentAvailableStock < 0 ? '#dc2626' : '#d97706') }}>
                    {currentAvailableStock} CONE
                  </span>
                  <span style={{
                    fontSize: '10px',
                    fontWeight: '800',
                    background: currentAvailableStock > 0 ? '#d1fae5' : (currentAvailableStock < 0 ? '#fee2e2' : '#fef3c7'),
                    color: currentAvailableStock > 0 ? '#065f46' : (currentAvailableStock < 0 ? '#b91c1c' : '#92400e'),
                    padding: '2px 6px',
                    borderRadius: '4px'
                  }}>
                    {currentAvailableStock > 0 ? 'READY TO ISSUE' : (currentAvailableStock < 0 ? 'NEGATIVE STOCK' : 'ZERO (ALLOW ISSUE)')}
                  </span>
                </div>
              </div>

              {/* Issue Yarn PCS (Quantity) */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', height: '18px', lineHeight: '18px', marginBottom: '6px', color: '#334155', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  Issue Yarn PCS <span style={{ color: '#dc2626' }}>*</span>
                </label>
                <div style={{ position: 'relative', height: '42px' }}>
                  <input
                    type="number"
                    step="1"
                    min="1"
                    placeholder="Qty to issue"
                    value={issueConePcs}
                    onChange={(e) => setIssueConePcs(e.target.value)}
                    className="yarn-touch-input"
                    style={{
                      width: '100%',
                      height: '42px',
                      padding: '0 50px 0 12px',
                      borderRadius: '8px',
                      border: '1.5px solid #0284c7',
                      fontWeight: '800',
                      fontSize: '14px',
                      boxSizing: 'border-box'
                    }}
                    required
                  />
                  <span style={{
                    position: 'absolute',
                    right: '12px',
                    top: '50%',
                    transform: 'translateY(-50%)',
                    fontSize: '11px',
                    fontWeight: '800',
                    color: '#0284c7',
                    pointerEvents: 'none'
                  }}>
                    CONE
                  </span>
                </div>
              </div>
            </div>
          </div>

          {/* STEP 2: DEPARTMENT & PERSONNEL */}
          <div style={{
            background: 'linear-gradient(180deg, #f8fafc 0%, #ffffff 100%)',
            borderRadius: '12px',
            border: '1.5px solid #e2e8f0',
            padding: '18px 20px',
            marginBottom: '20px'
          }}>
            <div style={{
              fontSize: '12px',
              fontWeight: '800',
              textTransform: 'uppercase',
              letterSpacing: '0.05em',
              color: '#4338ca',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              marginBottom: '14px'
            }}>
              <Building2 size={16} color="#4f46e5" />
              <span>2. Production Floor & Staff Details</span>
            </div>

            <div className="yarn-tablet-grid">
              {/* Receiver Name */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', height: '18px', lineHeight: '18px', marginBottom: '6px', color: '#334155', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  Receiver Name <span style={{ color: '#dc2626' }}>*</span>
                </label>
                <input
                  type="text"
                  placeholder="Person receiving the cones"
                  value={receiverName}
                  onChange={(e) => setReceiverName(e.target.value)}
                  className="yarn-touch-input"
                  style={{
                    width: '100%',
                    height: '42px',
                    padding: '0 12px',
                    borderRadius: '8px',
                    border: '1.5px solid #cbd5e1',
                    fontSize: '13px',
                    boxSizing: 'border-box'
                  }}
                  required
                />
              </div>

              {/* Supervisor Name */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', height: '18px', lineHeight: '18px', marginBottom: '6px', color: '#334155', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  Supervisor Name
                </label>
                <input
                  type="text"
                  placeholder="e.g. Supervisor / Floor Incharge Name"
                  value={supervisorName}
                  onChange={(e) => setSupervisorName(e.target.value)}
                  className="yarn-touch-input"
                  style={{
                    width: '100%',
                    height: '42px',
                    padding: '0 12px',
                    borderRadius: '8px',
                    border: '1.5px solid #cbd5e1',
                    fontSize: '13px',
                    boxSizing: 'border-box'
                  }}
                />
              </div>

              {/* Department / Location */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', height: '18px', lineHeight: '18px', marginBottom: '6px', color: '#334155', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  Department / Location
                </label>
                <SmartSelectWithManual
                  value={departmentLocation}
                  onChange={setDepartmentLocation}
                  options={['STITCHING', 'PACKING', 'OVERLOCK', 'KANGBUTTON']}
                  placeholder="-- Select Department --"
                  manualPlaceholder="Type custom department name..."
                  manualLabel="+ Add Manually (Custom Department)"
                  localStorageKey="yarn_issue_departments"
                  icon="building"
                  theme="blue"
                />
              </div>

              {/* Issue Name (Person Issuing) */}
              <div>
                <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', height: '18px', lineHeight: '18px', marginBottom: '6px', color: '#334155', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                  Issue Name (Person Issuing) <span style={{ color: '#dc2626' }}>*</span>
                </label>
                <input
                  type="text"
                  placeholder="Store keeper name"
                  value={issueName}
                  onChange={(e) => setIssueName(e.target.value)}
                  className="yarn-touch-input"
                  style={{
                    width: '100%',
                    height: '42px',
                    padding: '0 12px',
                    borderRadius: '8px',
                    border: '1.5px solid #cbd5e1',
                    fontSize: '13px',
                    boxSizing: 'border-box'
                  }}
                  required
                />
              </div>
            </div>
          </div>

          {/* STEP 3: REMARKS & FULL-WIDTH CONFIRMATION */}
          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', height: '18px', lineHeight: '18px', marginBottom: '6px', color: '#334155', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              Remarks / Dispatch Instructions
            </label>
            <input
              type="text"
              placeholder="Optional notes, lot numbers, or special floor instructions..."
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              className="yarn-touch-input"
              style={{
                width: '100%',
                height: '42px',
                padding: '0 14px',
                borderRadius: '8px',
                border: '1.5px solid #cbd5e1',
                fontSize: '13px',
                boxSizing: 'border-box'
              }}
            />
          </div>

          {/* Form Actions Footer */}
          <div className="yarn-tablet-footer-actions">
            <div style={{ fontSize: '13px', color: '#64748b' }}>
              {selectedMaterial ? (
                <span style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '8px',
                  backgroundColor: '#f1f5f9',
                  padding: '6px 14px',
                  borderRadius: '8px',
                  fontWeight: '600',
                  color: '#334155',
                  border: '1px solid #e2e8f0',
                  flexWrap: 'wrap'
                }}>
                  <span>Target: <b style={{ color: '#0284c7' }}>{selectedMaterial.cone_item_code}</b></span>
                  <span>•</span>
                  <span>Dept: <b style={{ color: '#4f46e5' }}>{departmentLocation || 'Not Assigned'}</b></span>
                  {supervisorName && (
                    <>
                      <span>•</span>
                      <span>Supervisor: <b style={{ color: '#059669' }}>{supervisorName}</b></span>
                    </>
                  )}
                  {receiverName && (
                    <>
                      <span>•</span>
                      <span>Receiver: <b style={{ color: '#d97706' }}>{receiverName}</b></span>
                    </>
                  )}
                  {parseFloat(issueConePcs) > 0 && (
                    <>
                      <span>•</span>
                      <span>Dispatch: <b style={{ color: '#dc2626' }}>{issueConePcs} CONE</b></span>
                    </>
                  )}
                </span>
              ) : (
                <span style={{ fontStyle: 'italic' }}>Select a Yarn Item Code above to begin dispatch entry</span>
              )}
            </div>

            <div className="yarn-tablet-btn-group" style={{ display: 'flex', gap: '12px' }}>
              <button
                type="button"
                onClick={() => {
                  setSelectedMaterial(null);
                  setIssueConePcs('');
                  setReceiverName('');
                  setDepartmentLocation('');
                  setSupervisorName('');
                  setRemarks('');
                }}
                className="yarn-touch-btn"
                style={{
                  padding: '10px 20px',
                  borderRadius: '8px',
                  border: '1px solid #cbd5e1',
                  background: '#fff',
                  fontSize: '13px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  color: '#64748b'
                }}
              >
                <RotateCcw size={14} />
                <span>Reset</span>
              </button>

              <button
                type="submit"
                disabled={isSubmitting}
                className="yarn-touch-btn"
                style={{
                  padding: '10px 28px',
                  borderRadius: '8px',
                  border: 'none',
                  background: isSubmitting
                    ? '#cbd5e1'
                    : 'linear-gradient(135deg, #0284c7 0%, #4f46e5 100%)',
                  color: '#fff',
                  fontSize: '14px',
                  fontWeight: '800',
                  cursor: isSubmitting ? 'not-allowed' : 'pointer',
                  boxShadow: isSubmitting ? 'none' : '0 4px 14px rgba(2, 132, 199, 0.35)',
                  transition: 'all 0.2s ease'
                }}
              >
                <Send size={16} />
                <span>{isSubmitting ? 'Issuing Cones...' : 'Confirm & Issue Yarn'}</span>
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
          <div style={{ fontSize: '22px', fontWeight: '900', color: '#0f172a', marginTop: '4px' }}>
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

          <div style={{ position: 'relative', width: '280px' }}>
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
        </div>

        <div className="yarn-tablet-table-wrapper">
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
            <thead>
              <tr style={{ background: '#f8fafc', borderBottom: '1.5px solid #e2e8f0', color: '#475569', fontSize: '12px', fontWeight: '700' }}>
                <th style={{ padding: '10px 12px', width: '36px', textAlign: 'center' }}>#</th>
                <th style={{ padding: '10px 12px' }}>Issue No</th>
                <th style={{ padding: '10px 12px' }}>Yarn Item Code</th>
                <th style={{ padding: '10px 12px' }}>Yarn Material Name</th>
                <th style={{ padding: '10px 12px' }}>Date & Time</th>
                <th style={{ padding: '10px 12px', textAlign: 'right' }}>Issued PCS</th>
                <th style={{ padding: '10px 12px', textAlign: 'right' }}>Already Returned</th>
                <th style={{ padding: '10px 12px', textAlign: 'right' }}>Remaining Returnable</th>
                <th style={{ padding: '10px 12px' }}>Receiver Name</th>
                <th style={{ padding: '10px 12px' }}>Supervisor Name</th>
                <th style={{ padding: '10px 12px' }}>Issued By</th>
                <th style={{ padding: '10px 12px' }}>Department</th>
                <th style={{ padding: '10px 12px', textAlign: 'center' }}>Slip</th>
              </tr>
            </thead>
            <tbody>
              {displayedIssues.length > 0 ? (
                displayedIssues.map((i, idx) => (
                  <tr key={i.id || idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                    <td style={{ padding: '10px 12px', textAlign: 'center', color: '#94a3b8' }}>{idx + 1}</td>
                    <td style={{ padding: '10px 12px' }}>
                      <span style={{ fontFamily: 'monospace', fontWeight: '800', color: '#4f46e5', background: '#eef2ff', padding: '2px 6px', borderRadius: '4px' }}>
                        {i.issue_no}
                      </span>
                    </td>
                    <td style={{ padding: '10px 12px' }}>
                      <span style={{ fontFamily: 'monospace', fontWeight: '700', color: '#0284c7' }}>
                        {i.cone_item_code}
                      </span>
                    </td>
                    <td style={{ padding: '10px 12px', fontWeight: '700' }}>{i.cone_material_name}</td>
                    <td style={{ padding: '10px 12px', fontSize: '12px', color: '#64748b' }}>
                      {i.issue_date ? new Date(i.issue_date).toLocaleString('en-IN') : '—'}
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '800', color: '#dc2626' }}>
                      -{i.issue_cone_pcs} CONE
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'right', color: '#059669', fontWeight: '700' }}>
                      +{parseFloat(i.already_returned_pcs || 0)} CONE
                    </td>
                    <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '800' }}>
                      <span style={{
                        padding: '2px 6px',
                        borderRadius: '4px',
                        background: (parseFloat(i.remaining_returnable_pcs) > 0) ? '#fef3c7' : '#f1f5f9',
                        color: (parseFloat(i.remaining_returnable_pcs) > 0) ? '#b45309' : '#64748b'
                      }}>
                        {i.remaining_returnable_pcs} CONE
                      </span>
                    </td>
                    <td style={{ padding: '10px 12px', fontWeight: '600' }}>{i.receiver_name}</td>
                    <td style={{ padding: '10px 12px', fontWeight: '600', color: '#0f172a' }}>{i.supervisor_name || i.material_cone_detail || '—'}</td>
                    <td style={{ padding: '10px 12px', color: '#64748b' }}>{i.issue_name}</td>
                    <td style={{ padding: '10px 12px' }}>{i.department_location || '—'}</td>
                    <td style={{ padding: '10px 12px', textAlign: 'center' }}>
                      <button
                        onClick={() => handlePrintVoucher(i)}
                        title="Print Issue Voucher"
                        style={{
                          padding: '4px 8px',
                          borderRadius: '6px',
                          border: '1px solid #cbd5e1',
                          background: '#fff',
                          color: '#0284c7',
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
              <h3 style={{ margin: 0, fontSize: '1.2rem', fontWeight: '800', color: '#0284c7' }}>
                Cone Issue Voucher Generated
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
