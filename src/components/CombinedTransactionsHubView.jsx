import React, { useState, useEffect, useMemo, useRef } from 'react';
import { getBackendUrl } from '../utils/api';
import {
  Search, Filter, Calendar, User, FileText, Truck, Download, Printer,
  Ban, CheckCircle2, AlertTriangle, RefreshCw, X, Eye, ChevronRight,
  Layers, QrCode, Tag, ArrowRight, ShieldAlert, Sparkles, Building2,
  Package, Clock, Undo2, Check, ExternalLink, Hash, AlertCircle, FileSpreadsheet
} from 'lucide-react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { generateRgpPDF, generateQRCode } from './rgp';
import { buildStandardPoPdfDoc, downloadPdfBlob } from './GeneratePOView';
import { buildZipPoPdfDoc } from './pogenerate';
import { buildDoriPoPdfDoc } from './dooripogenerate';

// Executive Blue & White Theme Palette (auto-adapts to body.dark-theme via CSS variables)
const THEME = {
  burgundy: 'var(--cth-primary, #1E3A8A)',
  burgundyDark: 'var(--cth-primary-dark, #1E40AF)',
  burgundyLight: 'var(--cth-primary-light, #2563EB)',
  burgundyTint: 'var(--cth-primary-tint, #EFF6FF)',
  burgundyBorder: 'var(--cth-primary-border, #BFDBFE)',
  taupe: 'var(--cth-accent, #3B82F6)',
  taupeDark: 'var(--cth-accent-dark, #1D4ED8)',
  taupeLight: 'var(--cth-accent-light, #93C5FD)',
  taupeBg: 'var(--cth-bg, #F4F8FF)',
  taupeSurface: 'var(--cth-surface, #F8FBFF)',
  taupeBorder: 'var(--cth-border, #CBD5E1)',
  ink: 'var(--cth-ink, #0F172A)',
  inkMuted: 'var(--cth-ink-muted, #64748B)',
  white: 'var(--cth-card, #FFFFFF)'
};

// Extract concise Material Title & Description lines from any normalized transaction
function getMaterialSummary(tx) {
  const items = Array.isArray(tx?.items) ? tx.items : [];
  const itemNames = [];
  const itemDetails = [];

  items.forEach((it) => {
    const name = it?.name || it?.item || it?.materialName || it?.description || '';
    const detailParts = [it?.placement, it?.type, it?.color].filter(Boolean);
    if (name && !itemNames.includes(name)) itemNames.push(name);
    if (detailParts.length > 0) {
      const qtyStr = (it?.qty || it?.quantity || it?.pieces) ? ` (${it.qty || it.quantity || it.pieces})` : '';
      itemDetails.push(`${detailParts.join(' • ')}${qtyStr}`);
    } else if (it?.description && it.description !== name) {
      itemDetails.push(it.description);
    }
  });

  const primaryTitle = tx?.typeKey === 'scan'
    ? (tx?.fabric || tx?.style || 'Scanner Checkpoint')
    : (tx?.style || itemNames[0] || tx?.fabric || 'General Material');

  const descParts = [];
  if (itemNames.length > 0 && tx?.typeKey !== 'scan') {
    const extraNames = itemNames.filter((n) => n !== primaryTitle);
    if (extraNames.length > 0) {
      descParts.push(extraNames.slice(0, 2).join(', ') + (extraNames.length > 2 ? ` +${extraNames.length - 2} more` : ''));
    }
  }
  if (itemDetails.length > 0) {
    descParts.push(itemDetails.slice(0, 2).join(' | ') + (itemDetails.length > 2 ? ` (+${itemDetails.length - 2})` : ''));
  } else if (tx?.fabric && tx.fabric !== primaryTitle) {
    descParts.push(tx.fabric);
  }

  return {
    title: primaryTitle,
    description: descParts.join(' — ') || (tx?.typeKey === 'scan' ? `Checkpoint: ${tx?.style || 'Verified'}` : 'Standard Order Item'),
    itemCount: items.length
  };
}

// Format scan timestamp into short DD/MM/YYYY date
function formatShortScanDate(ts) {
  if (!ts) return '';
  try {
    const d = new Date(ts);
    if (Number.isNaN(d.getTime())) return String(ts);
    return d.toLocaleDateString('en-GB');
  } catch {
    return '';
  }
}

// Parse transaction timestamp or DD/MM/YYYY / YYYY-MM-DD date string reliably
function getTxDateObj(tx) {
  if (tx?.timestamp && Number(tx.timestamp) > 0) {
    const d = new Date(tx.timestamp);
    if (!Number.isNaN(d.getTime())) return d;
  }
  const raw = String(tx?.date || '').trim();
  if (!raw || raw === '—') return null;
  // Match DD/MM/YYYY (optionally with time)
  const ddmmyyyy = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})/);
  if (ddmmyyyy) {
    const [, dd, mm, yyyy] = ddmmyyyy;
    const d = new Date(Number(yyyy), Number(mm) - 1, Number(dd));
    if (!Number.isNaN(d.getTime())) return d;
  }
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

// Derive Gate Entry, Material In, and Supplier checkpoint status for a row
function getCheckpointStatuses(tx, relatedScans) {
  const baseScans = Array.isArray(tx?.rawScans)
    ? tx.rawScans
    : (tx?.typeKey === 'scan' && tx?.raw ? [tx.raw] : []);
  const scansList = Array.from(
    new Map([...baseScans, ...(relatedScans || [])].filter(Boolean).map((s) => [s.id, s])).values()
  );

  const findLatestByTypes = (types) => {
    const matches = scansList.filter((s) => types.includes(String(s.scan_type || '').toLowerCase().trim()));
    if (matches.length === 0) return null;
    return matches.sort((a, b) => new Date(b.scanned_at || 0) - new Date(a.scanned_at || 0))[0];
  };

  const gateScan = findLatestByTypes(['gate_entry', 'rgp_entry', 'printing_gate_out', 'gate_in']);
  const materialScan = findLatestByTypes(['material_in', 'material_received', 'rgp_return']);
  const supplierScan = findLatestByTypes(['supplier_entry', 'supplier', 'vendor_entry']);

  const raw = tx?.raw || {};
  const gateDone = Boolean(gateScan || raw.Gate_Entry_Person);
  const matDone = Boolean(materialScan || raw.Material_Received_By);
  const supDone = Boolean(supplierScan || raw.Supplier_Entry_Person);

  return {
    gate: gateDone ? {
      done: true,
      label: 'Done',
      by: gateScan?.person_name || raw.Gate_Entry_Person || 'Gate Staff',
      date: gateScan ? formatShortScanDate(gateScan.scanned_at) : formatShortScanDate(raw.Gate_Entry_Date)
    } : { done: false, label: 'Pending' },
    material: matDone ? {
      done: true,
      label: 'Received',
      by: materialScan?.person_name || raw.Material_Received_By || 'Store Staff',
      date: materialScan ? formatShortScanDate(materialScan.scanned_at) : formatShortScanDate(raw.Material_Received_Date)
    } : { done: false, label: 'Pending' },
    supplier: supDone ? {
      done: true,
      label: 'Entered',
      by: supplierScan?.person_name || supplierScan?.supplier_name || raw.Supplier_Entry_Person || 'Verified',
      date: supplierScan ? formatShortScanDate(supplierScan.scanned_at) : formatShortScanDate(raw.Material_Entry_Date)
    } : {
      done: false,
      label: 'Pending',
      hint: tx?.partyName && tx.partyName !== '—' ? tx.partyName : ''
    },
    totalCount: scansList.length
  };
}

// Modal component for cancelling any transaction
function CancelTransactionModal({
  isOpen,
  onClose,
  transaction,
  currentUser,
  onConfirmCancel
}) {
  const [reason, setReason] = useState('Wrong Entry / Punching Mistake');
  const [remarks, setRemarks] = useState('');
  const [cancelledBy, setCancelledBy] = useState(currentUser?.name || 'Store Incharge');
  const [confirmed, setConfirmed] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (isOpen) {
      setReason('Wrong Entry / Punching Mistake');
      setRemarks('');
      setCancelledBy(currentUser?.name || 'Store Incharge');
      setConfirmed(false);
      setError('');
    }
  }, [isOpen, currentUser]);

  if (!isOpen || !transaction) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!confirmed) {
      setError('Please tick the confirmation checkbox to authorize cancellation.');
      return;
    }
    if (!remarks.trim()) {
      setError('Please provide detailed cancellation remarks / audit reason.');
      return;
    }

    setSubmitting(true);
    setError('');
    try {
      await onConfirmCancel({
        transactionType: transaction.typeKey,
        transactionRef: transaction.refNo,
        reason,
        remarks: remarks.trim(),
        cancelledBy: cancelledBy.trim(),
        meta: {
          lotNo: transaction.lotNo,
          vendor: transaction.partyName,
          totalQty: transaction.totalQty,
          date: transaction.date
        }
      });
      onClose();
    } catch (err) {
      setError(err.message || 'Failed to cancel transaction.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(15, 23, 42, 0.75)',
      backdropFilter: 'blur(4px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 99999,
      padding: '16px'
    }}>
      <div style={{
        backgroundColor: '#ffffff',
        borderRadius: '16px',
        width: '100%',
        maxWidth: '560px',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
        border: '1px solid #fee2e2',
        overflow: 'hidden',
        animation: 'modalSlideUp 0.2s ease-out'
      }}>
        {/* Modal Header */}
        <div style={{
          padding: '18px 24px',
          background: 'linear-gradient(135deg, #ef4444 0%, #b91c1c 100%)',
          color: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              background: 'rgba(255, 255, 255, 0.2)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Ban size={22} color="#ffffff" />
            </div>
            <div>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800' }}>Cancel Transaction</h3>
              <p style={{ margin: '2px 0 0', fontSize: '12px', opacity: 0.9 }}>
                Official Void & Cancellation Form (Audit Logged)
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'rgba(255, 255, 255, 0.15)',
              border: 'none',
              borderRadius: '8px',
              color: '#ffffff',
              cursor: 'pointer',
              padding: '6px',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Transaction Summary Card */}
        <div style={{ padding: '16px 24px', background: '#fef2f2', borderBottom: '1px solid #fee2e2' }}>
          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '10px', fontSize: '12.5px' }}>
            <div>
              <span style={{ color: '#64748b', fontSize: '11px', display: 'block', textTransform: 'uppercase', fontWeight: '700' }}>Transaction Ref</span>
              <strong style={{ color: '#b91c1c', fontSize: '14px' }}>{transaction.refNo}</strong>
              <span style={{
                marginLeft: '8px',
                fontSize: '11px',
                padding: '2px 6px',
                borderRadius: '4px',
                background: '#fee2e2',
                color: '#991b1b',
                fontWeight: '700'
              }}>
                {transaction.typeLabel}
              </span>
            </div>
            <div>
              <span style={{ color: '#64748b', fontSize: '11px', display: 'block', textTransform: 'uppercase', fontWeight: '700' }}>Lot / Style</span>
              <span style={{ color: '#0f172a', fontWeight: '600' }}>{transaction.lotNo || 'N/A'} {transaction.style ? `(${transaction.style})` : ''}</span>
            </div>
            <div>
              <span style={{ color: '#64748b', fontSize: '11px', display: 'block', textTransform: 'uppercase', fontWeight: '700' }}>Party / Vendor</span>
              <span style={{ color: '#0f172a', fontWeight: '600' }}>{transaction.partyName || '—'}</span>
            </div>
            <div>
              <span style={{ color: '#64748b', fontSize: '11px', display: 'block', textTransform: 'uppercase', fontWeight: '700' }}>Quantity / Value</span>
              <span style={{ color: '#0f172a', fontWeight: '700' }}>
                {transaction.totalQty ? `${transaction.totalQty} ${transaction.unit || 'units'}` : '—'}
                {transaction.totalAmount ? ` (₹${Number(transaction.totalAmount).toLocaleString()})` : ''}
              </span>
            </div>
          </div>
        </div>

        {/* Cancellation Form */}
        <form onSubmit={handleSubmit} style={{ padding: '20px 24px' }}>
          {error && (
            <div style={{
              background: '#fee2e2',
              color: '#991b1b',
              padding: '10px 14px',
              borderRadius: '8px',
              fontSize: '12.5px',
              fontWeight: '600',
              display: 'flex',
              alignItems: 'center',
              gap: '8px',
              marginBottom: '16px'
            }}>
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {/* Reason Select */}
          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', color: '#1e293b', marginBottom: '6px' }}>
              Cancellation Reason Category <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <select
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              style={{
                width: '100%',
                padding: '9px 12px',
                borderRadius: '8px',
                border: '1.5px solid #cbd5e1',
                fontSize: '13px',
                fontWeight: '600',
                color: '#0f172a',
                outline: 'none',
                background: '#ffffff',
                boxSizing: 'border-box'
              }}
            >
              <option value="Wrong Entry / Punching Mistake">Wrong Entry / Punching Mistake</option>
              <option value="Order Cancelled by Buyer / Party">Order Cancelled by Buyer / Party</option>
              <option value="Fabric / Accessory Material Shortage">Fabric / Accessory Material Shortage</option>
              <option value="Supplier Delivery Refused / Returned">Supplier Delivery Refused / Returned</option>
              <option value="Quality Defect / Inspection Failed">Quality Defect / Inspection Failed</option>
              <option value="Duplicate Order / Duplicate PO">Duplicate Order / Duplicate PO</option>
              <option value="Incorrect Rate / Commercial Revision">Incorrect Rate / Commercial Revision</option>
              <option value="Other Audit Cancellation">Other Audit Cancellation</option>
            </select>
          </div>

          {/* Remarks Textarea */}
          <div style={{ marginBottom: '16px' }}>
            <label style={{ display: 'block', fontSize: '12.5px', fontWeight: '700', color: '#1e293b', marginBottom: '6px' }}>
              Detailed Cancellation Audit Remarks <span style={{ color: '#ef4444' }}>*</span>
            </label>
            <textarea
              rows={3}
              placeholder="Explain why this transaction is being cancelled (required for management audit)..."
              value={remarks}
              onChange={(e) => setRemarks(e.target.value)}
              required
              style={{
                width: '100%',
                padding: '9px 12px',
                borderRadius: '8px',
                border: '1.5px solid #cbd5e1',
                fontSize: '13px',
                color: '#0f172a',
                outline: 'none',
                boxSizing: 'border-box',
                resize: 'vertical'
              }}
            />
          </div>

          {/* Cancelled By & Date */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '16px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#475569', marginBottom: '4px' }}>
                Authorized By / Operator
              </label>
              <input
                type="text"
                value={cancelledBy}
                onChange={(e) => setCancelledBy(e.target.value)}
                required
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  fontSize: '12.5px',
                  boxSizing: 'border-box'
                }}
              />
            </div>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: '700', color: '#475569', marginBottom: '4px' }}>
                Cancellation Timestamp
              </label>
              <input
                type="text"
                disabled
                value={new Date().toLocaleString('en-GB')}
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  borderRadius: '6px',
                  border: '1px solid #e2e8f0',
                  background: '#f8fafc',
                  fontSize: '12.5px',
                  color: '#64748b',
                  boxSizing: 'border-box'
                }}
              />
            </div>
          </div>

          {/* Confirmation Checkbox */}
          <div style={{
            background: '#fff1f2',
            border: '1px solid #fecdd3',
            borderRadius: '8px',
            padding: '10px 14px',
            marginBottom: '20px'
          }}>
            <label style={{ display: 'flex', alignItems: 'flex-start', gap: '10px', cursor: 'pointer' }}>
              <input
                type="checkbox"
                checked={confirmed}
                onChange={(e) => setConfirmed(e.target.checked)}
                style={{ marginTop: '3px', cursor: 'pointer', width: '16px', height: '16px' }}
              />
              <span style={{ fontSize: '12px', color: '#881337', fontWeight: '600', lineHeight: 1.4 }}>
                I confirm that this transaction ({transaction.refNo}) should be permanently marked as <strong>CANCELLED</strong> in the database and audit trail.
              </span>
            </label>
          </div>

          {/* Modal Actions */}
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
            <button
              type="button"
              onClick={onClose}
              disabled={submitting}
              style={{
                padding: '9px 18px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#475569',
                fontSize: '13px',
                fontWeight: '600',
                cursor: 'pointer'
              }}
            >
              Close
            </button>
            <button
              type="submit"
              disabled={submitting || !confirmed}
              style={{
                padding: '9px 20px',
                borderRadius: '8px',
                border: 'none',
                background: confirmed ? 'linear-gradient(135deg, #dc2626 0%, #b91c1c 100%)' : '#cbd5e1',
                color: '#ffffff',
                fontSize: '13px',
                fontWeight: '700',
                cursor: confirmed ? 'pointer' : 'not-allowed',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                boxShadow: confirmed ? '0 4px 12px rgba(220, 38, 38, 0.25)' : 'none'
              }}
            >
              {submitting ? (
                <>
                  <RefreshCw size={15} className="spin" />
                  <span>Cancelling...</span>
                </>
              ) : (
                <>
                  <Ban size={15} />
                  <span>Confirm & Cancel Transaction</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

// ── Modal for viewing, printing, and downloading the REAL official PDF Bill ─
function BillVoucherModal({ isOpen, onClose, transaction, currencySymbol = '₹' }) {
  const [pdfUrl, setPdfUrl] = useState('');
  const [pdfDoc, setPdfDoc] = useState(null);
  const [fileName, setFileName] = useState('Bill.pdf');
  const [loadingPdf, setLoadingPdf] = useState(false);
  const [pdfError, setPdfError] = useState('');
  const iframeRef = useRef(null);

  useEffect(() => {
    let active = true;
    let createdUrl = '';

    const generateRealBill = async () => {
      if (!isOpen || !transaction) return;
      setLoadingPdf(true);
      setPdfError('');
      setPdfUrl('');
      setPdfDoc(null);

      try {
        let doc = null;
        let outName = `${transaction.refNo || 'Document'}.pdf`;

        if (transaction.typeKey === 'rgp' && transaction.raw) {
          const rgpNo = transaction.raw.rgpNo || transaction.refNo;
          const host = window.location.origin;
          const entryUrl = `${host}/?action=rgpEntryForm&rgp=${encodeURIComponent(rgpNo)}`;
          const returnUrl = `${host}/?action=rgpReturnForm&rgp=${encodeURIComponent(rgpNo)}`;
          const gateUrl = `${host}/?action=gateForm&rgp=${encodeURIComponent(rgpNo)}`;
          let entryQR = null, returnQR = null, gateQR = null;
          try {
            [entryQR, returnQR, gateQR] = await Promise.all([
              generateQRCode(entryUrl),
              generateQRCode(returnUrl),
              generateQRCode(gateUrl)
            ]);
          } catch (_) { }
          doc = generateRgpPDF({
            payload: transaction.raw,
            options: { qrEntryImage: entryQR, qrReturnImage: returnQR, qrGateImage: gateQR }
          });
          outName = `${rgpNo}.pdf`;
        } else if (transaction.typeKey === 'po' && transaction.raw) {
          const result = await buildStandardPoPdfDoc(transaction.raw);
          doc = result.doc;
          outName = result.fileName || `${transaction.refNo}.pdf`;
        } else if (transaction.typeKey === 'zip' && transaction.raw) {
          const result = await buildZipPoPdfDoc(transaction.raw);
          doc = result.doc;
          outName = result.fileName || `${transaction.refNo}.pdf`;
        } else if (transaction.typeKey === 'dori' && transaction.raw) {
          const result = await buildDoriPoPdfDoc(transaction.raw);
          doc = result.doc;
          outName = result.fileName || `${transaction.refNo}.pdf`;
        } else {
          // Scanner Checkpoint Audit Receipt
          doc = new jsPDF({ orientation: 'portrait', unit: 'pt', format: 'a4' });
          const pageWidth = doc.internal.pageSize.getWidth();
          doc.setFillColor(74, 24, 31);
          doc.rect(0, 0, pageWidth, 64, 'F');
          doc.setFont('helvetica', 'bold');
          doc.setFontSize(16);
          doc.setTextColor(255, 255, 255);
          doc.text('GATE & SCANNER CHECKPOINT RECEIPT', 40, 36);
          doc.setFontSize(10);
          doc.text(`Ref: ${transaction.refNo}`, pageWidth - 40, 36, { align: 'right' });

          autoTable(doc, {
            head: [['Checkpoint', 'Lot #', 'Material', 'Qty', 'Officer / Supplier', 'Timestamp']],
            body: (Array.isArray(transaction.rawScans) ? transaction.rawScans : [transaction.raw].filter(Boolean)).map(sc => [
              sc.scan_type || 'Checkpoint',
              sc.lot_number || transaction.lotNo || '—',
              sc.material_name || transaction.fabric || '—',
              `${sc.quantity || 0} Pcs`,
              `${sc.person_name || '—'}${sc.supplier_name ? ` (${sc.supplier_name})` : ''}`,
              sc.scanned_at ? new Date(sc.scanned_at).toLocaleString('en-GB') : '—'
            ]),
            startY: 88,
            styles: { fontSize: 9, cellPadding: 6 },
            headStyles: { fillColor: [74, 24, 31], textColor: [255, 255, 255], fontStyle: 'bold' }
          });
          outName = `${transaction.refNo}_Checkpoint.pdf`;
        }

        if (!active) return;
        const blob = doc.output('blob');
        createdUrl = URL.createObjectURL(blob);
        setPdfDoc(doc);
        setFileName(outName);
        setPdfUrl(createdUrl);
      } catch (err) {
        console.error('Failed to build real bill PDF:', err);
        if (active) setPdfError(err.message || 'Could not generate official PDF bill.');
      } finally {
        if (active) setLoadingPdf(false);
      }
    };

    generateRealBill();

    return () => {
      active = false;
      if (createdUrl) URL.revokeObjectURL(createdUrl);
    };
  }, [isOpen, transaction]);

  if (!isOpen || !transaction) return null;

  const handleDownloadPDF = () => {
    if (!pdfDoc) return;
    downloadPdfBlob(pdfDoc, fileName);
  };

  const handlePrint = () => {
    if (iframeRef.current?.contentWindow) {
      iframeRef.current.contentWindow.focus();
      iframeRef.current.contentWindow.print();
    } else if (pdfUrl) {
      window.open(pdfUrl, '_blank', 'noopener,noreferrer');
    }
  };

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(15, 23, 42, 0.8)',
      backdropFilter: 'blur(5px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 99999,
      padding: '16px'
    }}>
      <div style={{
        backgroundColor: THEME.taupeBg,
        borderRadius: '16px',
        width: '100%',
        maxWidth: '960px',
        height: '92vh',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.35)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden',
        border: `1px solid ${THEME.taupeBorder}`
      }}>
        {/* Top Control Bar */}
        <div className="no-print" style={{
          padding: '12px 20px',
          background: `linear-gradient(135deg, ${THEME.burgundy} 0%, ${THEME.burgundyDark} 100%)`,
          color: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          borderBottom: `1px solid ${THEME.burgundyLight}`
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <FileText size={20} color={THEME.taupeLight} />
            <div>
              <strong style={{ fontSize: '15px' }}>Official Bill / Order PDF</strong>
              <span style={{ fontSize: '12px', color: THEME.taupeLight, marginLeft: '10px' }}>
                {transaction.refNo} {transaction.lotNo ? `• Lot ${transaction.lotNo}` : ''}
              </span>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              onClick={handlePrint}
              disabled={!pdfUrl || loadingPdf}
              style={{
                padding: '7px 14px',
                borderRadius: '7px',
                border: `1px solid ${THEME.taupe}`,
                background: 'rgba(255,255,255,0.12)',
                color: '#ffffff',
                fontSize: '12.5px',
                fontWeight: '700',
                cursor: pdfUrl ? 'pointer' : 'not-allowed',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <Printer size={15} />
              <span>Print</span>
            </button>
            <button
              onClick={handleDownloadPDF}
              disabled={!pdfDoc || loadingPdf}
              style={{
                padding: '7px 16px',
                borderRadius: '7px',
                border: 'none',
                background: '#ffffff',
                color: THEME.burgundyDark,
                fontSize: '12.5px',
                fontWeight: '800',
                cursor: pdfDoc ? 'pointer' : 'not-allowed',
                display: 'flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <Download size={15} />
              <span>Download Real PDF</span>
            </button>
            <button
              onClick={onClose}
              style={{
                background: 'rgba(255, 255, 255, 0.15)',
                border: 'none',
                borderRadius: '7px',
                color: '#ffffff',
                cursor: 'pointer',
                padding: '6px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginLeft: '6px'
              }}
            >
              <X size={18} />
            </button>
          </div>
        </div>

        {/* Real PDF Preview Body */}
        <div style={{ flex: 1, background: '#525659', display: 'flex', alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          {loadingPdf ? (
            <div style={{ color: '#ffffff', textAlign: 'center', padding: '40px' }}>
              <RefreshCw size={28} className="spin" style={{ margin: '0 auto 10px' }} />
              <div style={{ fontSize: '14px', fontWeight: '700' }}>Generating official bill PDF...</div>
            </div>
          ) : pdfError ? (
            <div style={{ background: '#ffffff', padding: '24px 32px', borderRadius: '12px', color: '#991b1b', textAlign: 'center', maxWidth: '420px' }}>
              <AlertTriangle size={28} style={{ margin: '0 auto 8px' }} />
              <div style={{ fontWeight: '700', marginBottom: '6px' }}>Could not generate PDF</div>
              <div style={{ fontSize: '12.5px', color: '#64748b' }}>{pdfError}</div>
            </div>
          ) : pdfUrl ? (
            <iframe
              ref={iframeRef}
              src={`${pdfUrl}#toolbar=1&navpanes=0`}
              title={`Official Bill ${transaction.refNo}`}
              style={{ width: '100%', height: '100%', border: 'none', background: '#525659' }}
            />
          ) : null}
        </div>
      </div>
    </div>
  );
}

// Modal for viewing complete details & linked scanner logs
function TransactionDetailsModal({ isOpen, onClose, transaction, relatedScans, onCancelClick, onRestoreClick, onOpenBill }) {
  if (!isOpen || !transaction) return null;

  return (
    <div style={{
      position: 'fixed',
      top: 0,
      left: 0,
      right: 0,
      bottom: 0,
      backgroundColor: 'rgba(15, 23, 42, 0.7)',
      backdropFilter: 'blur(3px)',
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'center',
      zIndex: 99990,
      padding: '20px'
    }}>
      <div style={{
        backgroundColor: '#ffffff',
        borderRadius: '16px',
        width: '100%',
        maxWidth: '820px',
        maxHeight: '90vh',
        boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.25)',
        display: 'flex',
        flexDirection: 'column',
        overflow: 'hidden'
      }}>
        {/* Header */}
        <div style={{
          padding: '16px 24px',
          background: `linear-gradient(135deg, ${THEME.burgundy} 0%, ${THEME.burgundyDark} 100%)`,
          color: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{
                background: transaction.badgeBg || '#e2e8f0',
                color: transaction.badgeColor || '#334155',
                fontSize: '11px',
                fontWeight: '800',
                padding: '2px 8px',
                borderRadius: '4px',
                textTransform: 'uppercase'
              }}>
                {transaction.typeLabel}
              </span>
              <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800' }}>
                {transaction.refNo}
              </h3>
              {transaction.isCancelled && (
                <span style={{
                  background: '#fee2e2',
                  color: '#b91c1c',
                  fontSize: '11px',
                  fontWeight: '800',
                  padding: '2px 8px',
                  borderRadius: '4px'
                }}>
                  ⛔ CANCELLED
                </span>
              )}
            </div>
            <p style={{ margin: '3px 0 0', fontSize: '12px', color: '#94a3b8' }}>
              Created: {transaction.date || '—'} | Lot: {transaction.lotNo || 'Direct Entry'}
            </p>
          </div>
          <button
            onClick={onClose}
            style={{
              background: 'rgba(255, 255, 255, 0.1)',
              border: 'none',
              borderRadius: '8px',
              color: '#ffffff',
              cursor: 'pointer',
              padding: '6px'
            }}
          >
            <X size={18} />
          </button>
        </div>

        {/* Content Body */}
        <div style={{ padding: '20px 24px', overflowY: 'auto', flex: 1 }}>
          {/* Cancellation Notice if cancelled */}
          {transaction.isCancelled && (
            <div style={{
              background: '#fef2f2',
              border: '1.5px solid #fecdd3',
              borderRadius: '10px',
              padding: '14px 18px',
              marginBottom: '20px'
            }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', color: '#991b1b', fontWeight: '800', marginBottom: '6px' }}>
                <Ban size={18} />
                <span>THIS TRANSACTION WAS CANCELLED</span>
              </div>
              <div style={{ fontSize: '13px', color: '#7f1d1d', display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: '8px' }}>
                <div><strong>Reason:</strong> {transaction.cancellationReason || 'Standard Cancellation'}</div>
                <div><strong>Cancelled By:</strong> {transaction.cancelledBy || 'Admin'}</div>
                <div><strong>Cancelled At:</strong> {transaction.cancelledAt ? new Date(transaction.cancelledAt).toLocaleString('en-GB') : '—'}</div>
                <div><strong>Remarks:</strong> {transaction.cancellationRemarks || '—'}</div>
              </div>
            </div>
          )}

          {/* Overview Grid */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(4, 1fr)',
            gap: '12px',
            marginBottom: '24px',
            background: '#f8fafc',
            padding: '14px',
            borderRadius: '10px',
            border: '1px solid #e2e8f0'
          }}>
            <div>
              <span style={{ fontSize: '11px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase' }}>Party / Vendor</span>
              <div style={{ fontSize: '13px', fontWeight: '700', color: '#0f172a', marginTop: '2px' }}>{transaction.partyName || '—'}</div>
            </div>
            <div>
              <span style={{ fontSize: '11px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase' }}>Garment / Style</span>
              <div style={{ fontSize: '13px', fontWeight: '700', color: '#0f172a', marginTop: '2px' }}>{transaction.style || transaction.garmentType || '—'}</div>
            </div>
            <div>
              <span style={{ fontSize: '11px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase' }}>Fabric Quality</span>
              <div style={{ fontSize: '13px', fontWeight: '700', color: '#0f172a', marginTop: '2px' }}>{transaction.fabric || '—'}</div>
            </div>
            <div>
              <span style={{ fontSize: '11px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase' }}>Total Quantity</span>
              <div style={{ fontSize: '14px', fontWeight: '800', color: '#0284c7', marginTop: '2px' }}>
                {transaction.totalQty ? `${transaction.totalQty} ${transaction.unit || 'units'}` : '—'}
              </div>
            </div>
          </div>

          {/* Detailed Item List / Breakdown */}
          <div style={{ marginBottom: '24px' }}>
            <h4 style={{ margin: '0 0 10px', fontSize: '14px', fontWeight: '800', color: '#1e293b', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Package size={16} color="#0284c7" />
              <span>Material & Item Breakdown</span>
            </h4>
            {transaction.items && transaction.items.length > 0 ? (
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                <thead>
                  <tr style={{ background: '#f1f5f9', color: '#475569', textAlign: 'left', borderBottom: '1px solid #cbd5e1' }}>
                    <th style={{ padding: '8px 10px' }}>#</th>
                    <th style={{ padding: '8px 10px' }}>Item / Description</th>
                    <th style={{ padding: '8px 10px' }}>Placement / Type</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right' }}>Quantity</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right' }}>Rate</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right' }}>Total</th>
                  </tr>
                </thead>
                <tbody>
                  {transaction.items.map((it, idx) => {
                    const itemName = it.itemDesc || it.name || it.item || it.description || it.materialName || it.fabric || '—';
                    const itemType = it.placement || it.type || it.color || (it.department || it.purpose ? [it.department, it.purpose].filter(Boolean).join(' • ') : '') || '—';
                    const itemQty = Number(it.qty ?? it.qty1 ?? it.quantity ?? it.pieces ?? 0) || 0;
                    const itemUnit = it.unit || it.uom || '';
                    return (
                      <tr key={idx} style={{ borderBottom: '1px solid #f1f5f9' }}>
                        <td style={{ padding: '8px 10px', color: '#64748b' }}>{idx + 1}</td>
                        <td style={{ padding: '8px 10px', fontWeight: '600' }}>{itemName}</td>
                        <td style={{ padding: '8px 10px', color: '#64748b' }}>{itemType}</td>
                        <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '700' }}>{itemQty} {itemUnit}</td>
                        <td style={{ padding: '8px 10px', textAlign: 'right' }}>{it.rate ? `₹${it.rate}` : '—'}</td>
                        <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '700', color: '#0f172a' }}>
                          {it.total ? `₹${Number(it.total).toLocaleString()}` : (it.rate && itemQty ? `₹${(it.rate * itemQty).toLocaleString()}` : '—')}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            ) : (
              <div style={{ padding: '12px', background: '#f8fafc', borderRadius: '8px', color: '#64748b', fontSize: '12.5px' }}>
                No line items or raw entries recorded for this document.
              </div>
            )}
          </div>

          {/* Scanner Timeline Checkpoints */}
          <div>
            <h4 style={{ margin: '0 0 10px', fontSize: '14px', fontWeight: '800', color: '#1e293b', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <QrCode size={16} color="#8b5cf6" />
              <span>Linked Scanner Checkpoints & Gate Logs ({relatedScans.length})</span>
            </h4>
            {relatedScans.length > 0 ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                {relatedScans.map((sc, sIdx) => (
                  <div key={sIdx} style={{
                    padding: '10px 14px',
                    borderRadius: '8px',
                    border: '1px solid #e2e8f0',
                    background: '#faf5ff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: '12.5px'
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                      <span style={{
                        background: '#e9d5ff',
                        color: '#6b21a8',
                        padding: '3px 8px',
                        borderRadius: '6px',
                        fontWeight: '800',
                        fontSize: '11px',
                        textTransform: 'uppercase'
                      }}>
                        {sc.scan_type || 'Scan Checkpoint'}
                      </span>
                      <strong style={{ color: '#0f172a' }}>{sc.material_name || sc.lot_number}</strong>
                      <span style={{ color: '#64748b' }}>({sc.quantity || 0} pcs)</span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '16px', color: '#64748b', fontSize: '12px' }}>
                      <span><strong>Officer:</strong> {sc.person_name || 'Security'}</span>
                      <span><strong>Supplier:</strong> {sc.supplier_name || '—'}</span>
                      <span style={{ color: '#0f172a', fontWeight: '600' }}>
                        {sc.scanned_at ? new Date(sc.scanned_at).toLocaleString('en-GB') : '—'}
                      </span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div style={{ padding: '14px', background: '#f8fafc', borderRadius: '8px', color: '#94a3b8', fontSize: '12.5px', textAlign: 'center' }}>
                No security / QR scanner events recorded yet for this reference.
              </div>
            )}
          </div>
        </div>

        {/* Footer Actions */}
        <div style={{
          padding: '14px 24px',
          background: '#f8fafc',
          borderTop: '1px solid #e2e8f0',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between'
        }}>
          <div>
            {!transaction.isCancelled ? (
              <button
                onClick={() => {
                  onClose();
                  onCancelClick(transaction);
                }}
                style={{
                  padding: '7px 14px',
                  borderRadius: '6px',
                  border: '1.5px solid #f87171',
                  background: '#fee2e2',
                  color: '#b91c1c',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <Ban size={15} />
                <span>Cancel This Transaction</span>
              </button>
            ) : (
              <button
                onClick={() => {
                  onRestoreClick(transaction);
                }}
                style={{
                  padding: '7px 14px',
                  borderRadius: '6px',
                  border: '1.5px solid #86efac',
                  background: '#f0fdf4',
                  color: '#15803d',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <Undo2 size={15} />
                <span>Restore / Un-cancel</span>
              </button>
            )}
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <button
              onClick={() => {
                if (typeof onOpenBill === 'function') {
                  onOpenBill(transaction);
                }
              }}
              style={{
                padding: '7px 16px',
                borderRadius: '6px',
                border: '1.5px solid #0284c7',
                background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
                color: '#ffffff',
                fontSize: '13px',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                boxShadow: '0 2px 6px rgba(2, 132, 199, 0.25)'
              }}
              title="Open Official Printable Bill Voucher"
            >
              <FileText size={15} />
              <span>View Bill</span>
            </button>
            <button
              onClick={onClose}
              style={{
                padding: '7px 16px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                background: '#ffffff',
                color: '#334155',
                fontSize: '13px',
                fontWeight: '600',
                cursor: 'pointer'
              }}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

// ── Main Combined Transactions Hub Component ─────────────────────────────────
export default function CombinedTransactionsHubView({ currentUser = null, currencySymbol = '₹' }) {
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState('');

  // Raw data from API
  const [pos, setPos] = useState([]);
  const [rgps, setRgps] = useState([]);
  const [dooriOrders, setDooriOrders] = useState([]);
  const [zipOrders, setZipOrders] = useState([]);
  const [scans, setScans] = useState([]);
  const [cancellations, setCancellations] = useState([]);

  // Search & Multi-Select Filter States ([] = All)
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedTypes, setSelectedTypes] = useState([]); // [] = All Combined
  const [statusFilter, setStatusFilter] = useState('all'); // all, active, cancelled
  const [selectedMonths, setSelectedMonths] = useState([]); // [] = All Months, or ['0'..'11']
  const [selectedYears, setSelectedYears] = useState([]); // [] = All Years, or ['2026', ...]
  const [sortBy, setSortBy] = useState('latest'); // latest, oldest, qty_desc, amount_desc
  const [selectedCheckpoints, setSelectedCheckpoints] = useState([]); // [] = All
  const [selectedVendors, setSelectedVendors] = useState([]); // [] = All
  const [openDropdown, setOpenDropdown] = useState(null); // 'types' | 'months' | 'years' | 'checkpoints' | 'vendors' | null
  const filterBarRef = useRef(null);
  const [dateFrom, setDateFrom] = useState('');
  const [dateTo, setDateTo] = useState('');

  useEffect(() => {
    const handleOutsideClick = (e) => {
      if (filterBarRef.current && !filterBarRef.current.contains(e.target)) {
        setOpenDropdown(null);
      }
    };
    document.addEventListener('mousedown', handleOutsideClick);
    return () => document.removeEventListener('mousedown', handleOutsideClick);
  }, []);

  // Selected modals
  const [selectedTxForCancel, setSelectedTxForCancel] = useState(null);
  const [selectedTxForDetails, setSelectedTxForDetails] = useState(null);
  const [selectedTxForBill, setSelectedTxForBill] = useState(null);
  const [cancellationNotice, setCancellationNotice] = useState(null);

  // Fetch all combined data
  const fetchAllData = async (isSilent = false) => {
    if (!isSilent) setLoading(true);
    else setRefreshing(true);
    setError('');

    try {
      const backendUrl = getBackendUrl();
      const res = await fetch(`${backendUrl}/api/transactions/all-combined`);
      if (res.ok) {
        const data = await res.json();
        setPos(data.pos || []);
        setRgps(data.rgps || []);
        setDooriOrders(data.dooriOrders || []);
        setZipOrders(data.zipOrders || []);
        setScans(data.scans || []);
        setCancellations(data.cancellations || []);
      } else {
        // Fallback to individual endpoints if combined route has issue
        const [poRes, rgpRes, doriRes, zipRes, scanRes, cancelRes] = await Promise.all([
          fetch(`${backendUrl}/api/pos`).then(r => r.json()).catch(() => []),
          fetch(`${backendUrl}/api/rgp`).then(r => r.json()).catch(() => []),
          fetch(`${backendUrl}/api/doori-orders`).then(r => r.json()).catch(() => []),
          fetch(`${backendUrl}/api/zip-orders`).then(r => r.json()).catch(() => []),
          fetch(`${backendUrl}/api/scans`).then(r => r.json()).catch(() => []),
          fetch(`${backendUrl}/api/transactions/cancellations`).then(r => r.json()).catch(() => [])
        ]);
        setPos(Array.isArray(poRes) ? poRes : []);
        setRgps(Array.isArray(rgpRes) ? rgpRes : []);
        setDooriOrders(Array.isArray(doriRes) ? doriRes : []);
        setZipOrders(Array.isArray(zipRes) ? zipRes : []);
        setScans(Array.isArray(scanRes) ? scanRes : []);
        setCancellations(Array.isArray(cancelRes) ? cancelRes : []);
      }
    } catch (err) {
      console.error('Failed to fetch combined transactions:', err);
      setError('Could not connect to database. Please check backend server.');
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  useEffect(() => {
    fetchAllData();
  }, []);

  // Map cancellations into a lookup map
  const cancellationMap = useMemo(() => {
    const map = new Map();
    cancellations.forEach(c => {
      const key = `${c.transactionType}_${String(c.transactionRef).trim().toLowerCase()}`;
      map.set(key, c);
    });
    return map;
  }, [cancellations]);

  // Normalize all transactions into unified format
  const normalizedTransactions = useMemo(() => {
    const list = [];

    // 1. Returnable Gate Pass (RGP)
    rgps.forEach(r => {
      const ref = r.rgpNo || `RGP-${r.id}`;
      const cancelInfo = cancellationMap.get(`rgp_${ref.toLowerCase()}`);
      const isCancelled = r.status === 'Cancelled' || Boolean(cancelInfo);

      let items = [];
      try {
        if (Array.isArray(r.entries)) items = r.entries;
        else if (typeof r.entries === 'string') items = JSON.parse(r.entries);
      } catch (_) { }

      const totalQty = items.reduce((acc, it) => acc + (Number(it.qty1) || Number(it.qty) || Number(it.quantity) || Number(it.pieces) || 0), 0);

      list.push({
        id: `RGP_${r.id}_${ref}`,
        rawId: r.id,
        refNo: ref,
        typeKey: 'rgp',
        typeLabel: 'Returnable Gate Pass (RGP)',
        badgeBg: '#f3e8ff',
        badgeColor: '#7e22ce',
        lotNo: items[0]?.lotNo || '',
        partyName: r.vendor || '—',
        style: r.purpose || items[0]?.purpose || r.department || items[0]?.department || '',
        fabric: r.rgpType || 'General Returnable',
        date: r.date || (r.createdAt ? new Date(r.createdAt).toLocaleDateString('en-GB') : '—'),
        timestamp: r.createdAt ? new Date(r.createdAt).getTime() : 0,
        totalQty: totalQty || Number(r.qty) || items.length,
        unit: items[0]?.unit || items[0]?.uom || r.uom || 'Items',
        totalAmount: 0,
        operator: r.preparedBy || 'Store Incharge',
        items,
        status: isCancelled ? 'Cancelled' : (r.status || 'Dispatched'),
        isCancelled,
        cancellationReason: cancelInfo?.reason || r.cancellation_reason || '',
        cancelledBy: cancelInfo?.cancelledBy || r.cancelled_by || '',
        cancelledAt: cancelInfo?.cancelledAt || r.cancelled_at || null,
        cancellationRemarks: cancelInfo?.remarks || '',
        raw: r
      });
    });

    // 2. Standard Purchase Orders (PO)
    pos.forEach(p => {
      const ref = p.poNumber || `PO-${p.id}`;
      const cancelInfo = cancellationMap.get(`po_${ref.toLowerCase()}`);
      const isCancelled = p.status === 'Cancelled' || Boolean(cancelInfo);

      let items = [];
      try {
        if (Array.isArray(p.items)) items = p.items;
        else if (typeof p.items === 'string') items = JSON.parse(p.items);
      } catch (_) { }

      const totalQty = items.reduce((acc, it) => acc + (Number(it.qty) || Number(it.quantity) || 0), 0);

      list.push({
        id: `PO_${p.id}_${ref}`,
        rawId: p.id,
        refNo: ref,
        typeKey: 'po',
        typeLabel: 'Standard Purchase Order (PO)',
        badgeBg: '#e0f2fe',
        badgeColor: '#0369a1',
        lotNo: p.designName || (items[0]?.lotNumber || ''),
        partyName: p.vendorName || '—',
        style: p.designName || '',
        fabric: p.designCategory || 'General Accessories',
        date: p.date || '—',
        timestamp: p.date ? new Date(p.date).getTime() : 0,
        totalQty: totalQty || items.length,
        unit: items[0]?.unit || 'Pcs',
        totalAmount: p.total || 0,
        operator: 'Store Manager',
        items,
        status: isCancelled ? 'Cancelled' : (p.status || 'Active'),
        isCancelled,
        cancellationReason: cancelInfo?.reason || p.cancellation_reason || '',
        cancelledBy: cancelInfo?.cancelledBy || p.cancelled_by || '',
        cancelledAt: cancelInfo?.cancelledAt || p.cancelled_at || null,
        cancellationRemarks: cancelInfo?.remarks || '',
        raw: p
      });
    });

    const buildZipOrDoriItems = (rec, kind) => {
      const isDori = kind === 'dori';
      const defaultLabel = isDori ? 'Dori Accessory' : 'Zipper Component';
      let payload = {};
      try {
        const rawPayload = isDori ? rec.dori_payload : rec.zip_payload;
        if (rawPayload) payload = typeof rawPayload === 'string' ? JSON.parse(rawPayload) : rawPayload;
      } catch (_) { }

      let sel = payload?.zipSelections || {};
      if (!Object.keys(sel).length) {
        try {
          const rawSel = isDori ? rec.Dori_Selections : rec.Zip_Selections;
          if (rawSel) sel = typeof rawSel === 'string' ? JSON.parse(rawSel) : rawSel;
        } catch (_) { }
      }

      let placements = Array.isArray(payload?.selectedPlacements) ? payload.selectedPlacements : [];
      if (placements.length === 0 && rec.Selected_Placements) {
        try {
          const parsedP = typeof rec.Selected_Placements === 'string' ? JSON.parse(rec.Selected_Placements) : rec.Selected_Placements;
          if (Array.isArray(parsedP)) placements = parsedP;
        } catch (_) { }
      }
      if (placements.length === 0) placements = ['DEFAULT'];

      let placementQtys = payload?.placementQuantities || {};
      if (!Object.keys(placementQtys).length && rec.Placement_Quantities) {
        try {
          placementQtys = typeof rec.Placement_Quantities === 'string' ? JSON.parse(rec.Placement_Quantities) : rec.Placement_Quantities;
        } catch (_) { }
      }

      let placementTypes = payload?.placementZipTypes || {};
      if (!Object.keys(placementTypes).length) {
        try {
          const rawTypes = isDori ? rec.Placement_Dori_Types : rec.Placement_Zip_Types;
          if (rawTypes) placementTypes = typeof rawTypes === 'string' ? JSON.parse(rawTypes) : rawTypes;
        } catch (_) { }
      }

      const qualityList = Array.isArray(payload?.zipQualityData) ? payload.zipQualityData : [];
      const colorRows = Array.isArray(payload?.colorRows) ? payload.colorRows : [];
      const colorPcsMap = new Map();
      colorRows.forEach(cr => {
        if (cr?.color) colorPcsMap.set(String(cr.color).trim().toLowerCase(), Number(cr.totalPcs) || 0);
      });

      const colorKeys = sel && typeof sel === 'object' ? Object.keys(sel).filter(k => sel[k]) : [];
      const totalPcs = Number(payload?.selectedPieces || payload?.totalPieces || rec.Total_Pieces || rec.Total_Pieces_CH) || 0;
      const fallbackPerColor = colorKeys.length > 0 ? Math.round(totalPcs / colorKeys.length) : totalPcs;

      const built = [];
      colorKeys.forEach(colorKey => {
        const selVal = sel[colorKey];
        const chosenColor = typeof selVal === 'string' ? selVal : (selVal?.color || selVal?.type || '');
        const baseColorPcs = colorPcsMap.has(colorKey.trim().toLowerCase())
          ? colorPcsMap.get(colorKey.trim().toLowerCase())
          : (typeof selVal === 'object' && selVal?.qty ? Number(selVal.qty) : fallbackPerColor);

        placements.forEach(pl => {
          const perPc = Number(placementQtys[pl]) || 1;
          const typeName = placementTypes[pl] || (typeof selVal === 'object' ? selVal?.type : '') || defaultLabel;
          const qty = baseColorPcs * perPc;
          const normType = String(typeName).trim().toLowerCase();
          const normColor = String(chosenColor || '').trim().toLowerCase();
          const qMatch =
            qualityList.find(q =>
              String(q.type || q.name || '').trim().toLowerCase() === normType &&
              String(q.color || '').trim().toLowerCase() === normColor
            ) ||
            qualityList.find(q =>
              String(q.type || q.name || '').trim().toLowerCase() === normType
            );
          const parseRate = (val) => {
            if (typeof val === 'number') return val;
            const n = parseFloat(String(val || '').replace(/[^0-9.]/g, ''));
            return isNaN(n) ? 0 : n;
          };
          const rate = qMatch ? parseRate(qMatch.price ?? qMatch.rate ?? qMatch.blackPrice) : 0;

          built.push({
            name: chosenColor ? `${typeName} (${chosenColor})` : typeName,
            placement: `${colorKey}${pl !== 'DEFAULT' ? ` • ${pl}` : ''} (${perPc}/pc)`,
            qty,
            unit: isDori ? 'Pcs' : 'Pcs',
            rate,
            total: rate > 0 ? rate * qty : 0
          });
        });
      });

      if (built.length === 0 && placements.length > 0 && totalPcs > 0) {
        placements.forEach(pl => {
          const typeName = placementTypes[pl] || defaultLabel;
          built.push({ name: typeName, placement: pl, qty: totalPcs, unit: 'Pcs', rate: 0, total: 0 });
        });
      }
      return built;
    };

    // 3. Dori PO Orders
    dooriOrders.forEach(d => {
      const ref = d.po_number || `DORI-LOT-${d.Lot_Number}`;
      const cancelInfo = cancellationMap.get(`dori_${ref.toLowerCase()}`) || cancellationMap.get(`dori_${String(d.Lot_Number).toLowerCase()}`);
      const isCancelled = d.status === 'Cancelled' || Boolean(cancelInfo);
      const items = buildZipOrDoriItems(d, 'dori');

      list.push({
        id: `DORI_${d.id}_${d.Lot_Number}`,
        rawId: d.id,
        refNo: ref,
        version: d.version ? `V${d.version}` : '',
        typeKey: 'dori',
        typeLabel: 'Dori PO Order',
        badgeBg: '#ccfbf1',
        badgeColor: '#0f766e',
        lotNo: d.Lot_Number,
        partyName: d.Supplier_Name || 'Dori Supplier',
        style: d.Style || d.Garment_Type || 'Dori Order',
        fabric: d.Fabric || '',
        date: d.Issue_Date || d.Material_Entry_Date || (d.Saved_At ? new Date(d.Saved_At).toLocaleDateString('en-GB') : '—'),
        timestamp: d.Saved_At ? new Date(d.Saved_At).getTime() : 0,
        totalQty: d.Total_Pieces || 0,
        unit: 'Mtrs / Pcs',
        totalAmount: d.Total_Cost || 0,
        operator: d.Supervisor || 'Dori Supervisor',
        items,
        status: isCancelled ? 'Cancelled' : (d.status || 'Active'),
        isCancelled,
        cancellationReason: cancelInfo?.reason || d.cancellation_reason || '',
        cancelledBy: cancelInfo?.cancelledBy || d.cancelled_by || '',
        cancelledAt: cancelInfo?.cancelledAt || d.cancelled_at || null,
        cancellationRemarks: cancelInfo?.remarks || '',
        raw: d
      });
    });

    // 4. Zip PO Orders (from zip table)
    zipOrders.forEach(z => {
      const ref = z.po_number || `ZIP-PO-${String(z.id).padStart(4, '0')}`;
      const cancelInfo = cancellationMap.get(`zip_${ref.toLowerCase()}`) || cancellationMap.get(`zip_${String(z.Lot_Number).toLowerCase()}`);
      const isCancelled = z.status === 'Cancelled' || z.WIP_Status === 'Cancelled' || Boolean(cancelInfo);
      const items = buildZipOrDoriItems(z, 'zip');

      list.push({
        id: `ZIP_${z.id}_${z.Lot_Number}`,
        rawId: z.id,
        refNo: ref,
        version: z.version ? `V${z.version}` : '',
        typeKey: 'zip',
        typeLabel: 'Zip PO Order',
        badgeBg: '#ffedd5',
        badgeColor: '#c2410c',
        lotNo: z.Lot_Number,
        partyName: z.Supplier_Name || z.Brand || 'Zip Supplier',
        style: [z.Garment_Type, z.Style].filter(Boolean).join(' — ') || 'Zipper Order',
        fabric: z.Fabric || '',
        date: z.Issue_Date || z.Material_Entry_Date || (z.Saved_At ? new Date(z.Saved_At).toLocaleDateString('en-GB') : '—'),
        timestamp: z.Saved_At ? new Date(z.Saved_At).getTime() : 0,
        totalQty: z.Total_Pieces || z.Total_Pieces_CH || 0,
        unit: 'Pcs',
        totalAmount: z.Total_Cost || 0,
        operator: z.Supervisor || 'Cutting Supervisor',
        items,
        status: isCancelled ? 'Cancelled' : (z.status || 'Active'),
        isCancelled,
        cancellationReason: cancelInfo?.reason || z.cancellation_reason || '',
        cancelledBy: cancelInfo?.cancelledBy || z.cancelled_by || '',
        cancelledAt: cancelInfo?.cancelledAt || z.cancelled_at || null,
        cancellationRemarks: cancelInfo?.remarks || '',
        raw: z
      });
    });

    // Track all lots & refs already represented by RGP / PO / Dori / Zip transactions
    const coveredKeys = new Set();
    list.forEach((tx) => {
      if (tx.lotNo) coveredKeys.add(String(tx.lotNo).toLowerCase().trim());
      if (tx.refNo) coveredKeys.add(String(tx.refNo).toLowerCase().trim());
    });

    // 5. Scans (Combined by Lot + Material so all 3 checkpoints show in 1 row)
    const scanGroups = new Map();
    scans.forEach((s) => {
      const lotKey = s.lot_number ? String(s.lot_number).toLowerCase().trim() : `single_${s.id}`;
      const matKey = s.material_name ? String(s.material_name).toLowerCase().trim() : '';
      const groupKey = `${lotKey}::${matKey}`;
      if (!scanGroups.has(groupKey)) scanGroups.set(groupKey, []);
      scanGroups.get(groupKey).push(s);
    });

    scanGroups.forEach((group) => {
      const sorted = [...group].sort((a, b) => new Date(b.scanned_at || 0) - new Date(a.scanned_at || 0));
      const latest = sorted[0];
      const ref = sorted.length > 1
        ? `SCAN-#${sorted[sorted.length - 1].id}–#${latest.id}`
        : `SCAN-#${latest.id}`;
      const anyActive = sorted.some((s) => s.status !== 'Cancelled' && !cancellationMap.get(`scan_${s.id}`));
      const cancelInfo = !anyActive ? cancellationMap.get(`scan_${latest.id}`) : null;
      const isCancelled = !anyActive;

      const lotKey = latest.lot_number ? String(latest.lot_number).toLowerCase().trim() : '';
      const matKey = latest.material_name ? String(latest.material_name).toLowerCase().trim() : '';
      const isLinkedToOrder = Boolean((lotKey && coveredKeys.has(lotKey)) || (matKey && coveredKeys.has(matKey)));

      const maxQty = sorted.reduce((m, s) => Math.max(m, Number(s.quantity) || 0), 0);
      const supplierName = sorted.map((s) => s.supplier_name).find((v) => v && v !== '—') || '—';
      const operators = Array.from(new Set(sorted.map((s) => s.person_name).filter(Boolean)));
      const scanTypes = Array.from(new Set(sorted.map((s) => s.scan_type).filter(Boolean)));

      list.push({
        id: `SCAN_GRP_${latest.lot_number || latest.id}_${latest.id}`,
        rawId: latest.id,
        refNo: ref,
        typeKey: 'scan',
        typeLabel: sorted.length > 1 ? `Scanner (${sorted.length} Checkpoints)` : `Scanner: ${latest.scan_type || 'Checkpoint'}`,
        badgeBg: '#fef3c7',
        badgeColor: '#b45309',
        lotNo: latest.lot_number || '',
        partyName: supplierName,
        style: scanTypes.join(', '),
        fabric: latest.material_name || '',
        date: latest.scanned_at ? new Date(latest.scanned_at).toLocaleString('en-GB') : '—',
        timestamp: latest.scanned_at ? new Date(latest.scanned_at).getTime() : 0,
        totalQty: maxQty,
        unit: 'Pcs',
        totalAmount: 0,
        operator: operators.join(', ') || 'Security Officer',
        items: sorted.map((s) => ({ name: s.material_name, qty: s.quantity, placement: s.scan_type })),
        status: isCancelled ? 'Cancelled' : 'Verified Checkpoint',
        isCancelled,
        isLinkedToOrder,
        cancellationReason: cancelInfo?.reason || latest.cancellation_reason || '',
        cancelledBy: cancelInfo?.cancelledBy || latest.cancelled_by || '',
        cancelledAt: cancelInfo?.cancelledAt || latest.cancelled_at || null,
        cancellationRemarks: cancelInfo?.remarks || '',
        raw: latest,
        rawScans: sorted
      });
    });

    // Sort by most recent
    return list.sort((a, b) => b.timestamp - a.timestamp);
  }, [rgps, pos, dooriOrders, zipOrders, scans, cancellationMap]);

  // Map scans to lots / references for instant correlation
  const scansByRefMap = useMemo(() => {
    const map = new Map();
    scans.forEach(sc => {
      const candidates = [
        sc.lot_number ? String(sc.lot_number).toLowerCase().trim() : '',
        sc.material_name ? String(sc.material_name).toLowerCase().trim() : ''
      ].filter(Boolean);

      candidates.forEach(cand => {
        if (!map.has(cand)) map.set(cand, []);
        map.get(cand).push(sc);
      });
    });
    return map;
  }, [scans]);

  // Dynamic filter options (Years, Vendors, Type Counts)
  const { availableYears, availableVendors, typeCounts } = useMemo(() => {
    const yearsSet = new Set();
    const vendorsSet = new Set();
    const counts = { all: 0, rgp: 0, po: 0, dori: 0, zip: 0, scan: 0, cancelled: 0 };

    normalizedTransactions.forEach((tx) => {
      if (!(tx.typeKey === 'scan' && tx.isLinkedToOrder)) counts.all += 1;
      if (counts[tx.typeKey] !== undefined) counts[tx.typeKey] += 1;
      if (tx.isCancelled) counts.cancelled += 1;

      const d = getTxDateObj(tx);
      if (d) yearsSet.add(String(d.getFullYear()));
      if (tx.partyName && tx.partyName !== '—') vendorsSet.add(tx.partyName);
    });

    return {
      availableYears: Array.from(yearsSet).sort((a, b) => Number(b) - Number(a)),
      availableVendors: Array.from(vendorsSet).sort((a, b) => a.localeCompare(b)),
      typeCounts: counts
    };
  }, [normalizedTransactions]);

  const toggleArrayFilter = (setter, key) => {
    if (key === 'all') {
      setter([]);
      return;
    }
    setter((prev) => (prev.includes(key) ? prev.filter((k) => k !== key) : [...prev, key]));
  };

  const toggleDropdown = (sectionKey) => {
    setOpenDropdown((prev) => (prev === sectionKey ? null : sectionKey));
  };

  const resetAllFilters = () => {
    setSearchTerm('');
    setSelectedTypes([]);
    setStatusFilter('all');
    setSelectedMonths([]);
    setSelectedYears([]);
    setSortBy('latest');
    setSelectedCheckpoints([]);
    setSelectedVendors([]);
    setDateFrom('');
    setDateTo('');
  };

  // Filtered & Sorted List (supports all combinations)
  const filteredTransactions = useMemo(() => {
    const filtered = normalizedTransactions.filter(tx => {
      // 1. Search Query
      const q = searchTerm.toLowerCase().trim();
      const matSummary = getMaterialSummary(tx);
      const matchesSearch = !q ||
        tx.refNo.toLowerCase().includes(q) ||
        (tx.lotNo && String(tx.lotNo).toLowerCase().includes(q)) ||
        (tx.partyName && tx.partyName.toLowerCase().includes(q)) ||
        (tx.style && tx.style.toLowerCase().includes(q)) ||
        (tx.fabric && tx.fabric.toLowerCase().includes(q)) ||
        (tx.operator && tx.operator.toLowerCase().includes(q)) ||
        (tx.typeLabel && tx.typeLabel.toLowerCase().includes(q)) ||
        matSummary.title.toLowerCase().includes(q) ||
        matSummary.description.toLowerCase().includes(q);

      // 2. Vertical Selective Report Type Filter (empty = All RGP & POs; Scan rows hidden unless explicitly checked)
      let matchesType = true;
      if (selectedTypes.length === 0) {
        matchesType = tx.typeKey !== 'scan';
      } else {
        const wantsCancelled = selectedTypes.includes('cancelled');
        const typeKeys = selectedTypes.filter((k) => k !== 'cancelled');
        matchesType = (wantsCancelled && tx.isCancelled) || (typeKeys.length > 0 && typeKeys.includes(tx.typeKey));
      }

      // 3. Status Filter
      let matchesStatus = true;
      if (statusFilter === 'active') matchesStatus = !tx.isCancelled;
      else if (statusFilter === 'cancelled') matchesStatus = tx.isCancelled;

      // 4. Multi-Month, Multi-Year & Date Range
      const txDate = getTxDateObj(tx);
      let matchesMonth = true;
      if (selectedMonths.length > 0) {
        matchesMonth = txDate ? selectedMonths.includes(String(txDate.getMonth())) : false;
      }
      let matchesYear = true;
      if (selectedYears.length > 0) {
        matchesYear = txDate ? selectedYears.includes(String(txDate.getFullYear())) : false;
      }

      let matchesDate = true;
      if (dateFrom || dateTo) {
        const txTime = txDate ? txDate.getTime() : 0;
        if (dateFrom) {
          const from = new Date(dateFrom).getTime();
          if (!txTime || txTime < from) matchesDate = false;
        }
        if (dateTo) {
          const to = new Date(dateTo).setHours(23, 59, 59, 999);
          if (!txTime || txTime > to) matchesDate = false;
        }
      }

      // 5. Multi-Vendor / Party Filter
      const matchesVendor = selectedVendors.length === 0 || selectedVendors.includes(tx.partyName);

      // 6. Multi-Checkpoint / Scanner Filter (OR across selected checkpoint criteria)
      let matchesCheckpoint = true;
      if (selectedCheckpoints.length > 0) {
        const rel = getRelatedScans(tx);
        const cp = getCheckpointStatuses(tx, rel);
        matchesCheckpoint = selectedCheckpoints.some((ck) => {
          if (ck === 'gate_done') return cp.gate.done;
          if (ck === 'gate_pending') return !cp.gate.done;
          if (ck === 'mat_done') return cp.material.done;
          if (ck === 'mat_pending') return !cp.material.done;
          if (ck === 'sup_done') return cp.supplier.done;
          if (ck === 'all_done') return cp.gate.done && cp.material.done && cp.supplier.done;
          return false;
        });
      }

      return matchesSearch && matchesType && matchesStatus && matchesMonth && matchesYear && matchesDate && matchesVendor && matchesCheckpoint;
    });

    // Sort
    return [...filtered].sort((a, b) => {
      const tA = getTxDateObj(a)?.getTime() || a.timestamp || 0;
      const tB = getTxDateObj(b)?.getTime() || b.timestamp || 0;
      if (sortBy === 'oldest') return tA - tB;
      if (sortBy === 'qty_desc') return (Number(b.totalQty) || 0) - (Number(a.totalQty) || 0);
      if (sortBy === 'amount_desc') return (Number(b.totalAmount) || 0) - (Number(a.totalAmount) || 0);
      return tB - tA; // latest
    });
  }, [normalizedTransactions, searchTerm, selectedTypes, statusFilter, selectedMonths, selectedYears, dateFrom, dateTo, selectedVendors, selectedCheckpoints, sortBy, scansByRefMap]);

  // Handle Cancellation Submission
  const handleConfirmCancel = async (cancelPayload) => {
    const backendUrl = getBackendUrl();
    const res = await fetch(`${backendUrl}/api/transactions/cancel`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(cancelPayload)
    });

    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || 'Failed to cancel transaction.');
    }

    // Refresh data
    await fetchAllData(true);
    setCancellationNotice({
      refNo: cancelPayload.transactionRef,
      reason: cancelPayload.reason,
      cancelledBy: cancelPayload.cancelledBy,
      date: new Date().toLocaleString('en-GB')
    });
  };

  // Handle Restore
  const handleRestore = async (tx) => {
    if (!window.confirm(`Are you sure you want to restore / un-cancel ${tx.refNo}?`)) return;

    try {
      const backendUrl = getBackendUrl();
      const res = await fetch(`${backendUrl}/api/transactions/restore`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          transactionType: tx.typeKey,
          transactionRef: tx.refNo
        })
      });

      if (!res.ok) {
        throw new Error('Failed to restore transaction.');
      }

      await fetchAllData(true);
      if (selectedTxForDetails) setSelectedTxForDetails(null);
    } catch (err) {
      alert(err.message);
    }
  };

  // Export to Excel / CSV
  const handleExportCSV = () => {
    const headers = ['ID / Ref No', 'Type', 'Lot Number', 'Material', 'Description', 'Party / Vendor', 'Quantity', 'Amount', 'Date', 'Operator', 'Status', 'Cancellation Reason'];
    const rows = filteredTransactions.map(tx => {
      const mat = getMaterialSummary(tx);
      return [
        `"${tx.refNo}"`,
        `"${tx.typeLabel}"`,
        `"${tx.lotNo || ''}"`,
        `"${(mat.title || '').replace(/"/g, '""')}"`,
        `"${(mat.description || '').replace(/"/g, '""')}"`,
        `"${(tx.partyName || '').replace(/"/g, '""')}"`,
        `"${tx.totalQty || 0} ${tx.unit || ''}"`,
        `"${tx.totalAmount || 0}"`,
        `"${tx.date || ''}"`,
        `"${(tx.operator || '').replace(/"/g, '""')}"`,
        `"${tx.isCancelled ? 'CANCELLED' : tx.status}"`,
        `"${(tx.cancellationReason || '').replace(/"/g, '""')}"`
      ];
    });

    const csvContent = '\uFEFF' + [headers.join(','), ...rows.map(r => r.join(','))].join('\r\n');
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const link = document.createElement('a');
    const url = URL.createObjectURL(blob);
    link.setAttribute('href', url);
    link.setAttribute('download', `Combined_Transactions_Audit_${new Date().toISOString().split('T')[0]}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Export PDF Report
  const handleExportPDF = () => {
    const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(18);
    doc.setTextColor(74, 24, 31);
    doc.text('Combined Transactions Master Audit Report', 40, 45);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(106, 91, 86);
    doc.text(`Generated: ${new Date().toLocaleString('en-GB')} | Scope: RGP, Standard PO, Dori PO, Zip PO, & Scanners | Total: ${filteredTransactions.length} Records`, 40, 62);

    const headers = [['#', 'ID / Ref No', 'Type', 'Lot #', 'Material & Description', 'Party / Vendor', 'Quantity', 'Date', 'Status']];
    const data = filteredTransactions.map((tx, idx) => {
      const mat = getMaterialSummary(tx);
      return [
        idx + 1,
        tx.refNo,
        tx.typeLabel,
        tx.lotNo || '—',
        `${mat.title}${mat.description ? ` - ${mat.description}` : ''}`,
        tx.partyName || '—',
        `${tx.totalQty} ${tx.unit || ''}`,
        tx.date || '—',
        tx.isCancelled ? `CANCELLED (${tx.cancellationReason || 'Void'})` : tx.status
      ];
    });

    autoTable(doc, {
      head: headers,
      body: data,
      startY: 75,
      styles: { fontSize: 8, cellPadding: 5 },
      headStyles: { fillColor: [74, 24, 31], textColor: [250, 248, 245], fontStyle: 'bold' },
      alternateRowStyles: { fillColor: [250, 248, 245] },
      didParseCell: function (data) {
        if (data.column.index === 8 && String(data.cell.raw).startsWith('CANCELLED')) {
          data.cell.styles.textColor = [185, 28, 28];
          data.cell.styles.fontStyle = 'bold';
        }
      }
    });

    doc.save(`Combined_Transactions_${new Date().toISOString().split('T')[0]}.pdf`);
  };

  // Calculate linked scans for a transaction (function declaration so filter useMemo can call it)
  function getRelatedScans(tx) {
    if (!tx) return [];
    const keys = [
      tx.lotNo ? String(tx.lotNo).toLowerCase().trim() : '',
      tx.refNo ? String(tx.refNo).toLowerCase().trim() : ''
    ].filter(Boolean);

    const found = Array.isArray(tx.rawScans) ? [...tx.rawScans] : [];
    keys.forEach(k => {
      const match = scansByRefMap.get(k);
      if (match) found.push(...match);
    });

    // Unique by scan ID
    return Array.from(new Map(found.map(s => [s.id, s])).values());
  }

  return (
    <div className="cth-root" style={{
      padding: '8px 10px',
      width: '100%',
      maxWidth: '100%',
      margin: '0',
      color: THEME.ink,
      background: '#ffffff',
      minHeight: '100vh',
      boxSizing: 'border-box'
    }}>
      <style>{`
        .cth-root {
          --cth-primary: #1E3A8A;
          --cth-primary-dark: #1E40AF;
          --cth-primary-light: #2563EB;
          --cth-primary-tint: #EFF6FF;
          --cth-primary-border: #BFDBFE;
          --cth-accent: #3B82F6;
          --cth-accent-dark: #1D4ED8;
          --cth-accent-light: #93C5FD;
          --cth-bg: #FFFFFF;
          --cth-surface: #FFFFFF;
          --cth-border: #CBD5E1;
          --cth-ink: #0F172A;
          --cth-ink-muted: #64748B;
          --cth-card: #FFFFFF;
        }
        .cth-root table {
          border-collapse: collapse !important;
          width: 100% !important;
        }
        .cth-root table th,
        .cth-root table td {
          border: 1px solid var(--cth-border) !important;
        }
        .cth-root table tbody tr:hover td {
          background-color: #f8fafc !important;
        }
        body.dark-theme .cth-root {
          background: #0B1220 !important;
          --cth-primary: #1E3A8A;
          --cth-primary-dark: #60A5FA;
          --cth-primary-light: #3B82F6;
          --cth-primary-tint: rgba(59, 130, 246, 0.16);
          --cth-primary-border: #1E3A8A;
          --cth-accent: #3B82F6;
          --cth-accent-dark: #93C5FD;
          --cth-accent-light: #93C5FD;
          --cth-bg: #0B1220;
          --cth-surface: #1E293B;
          --cth-border: #334155;
          --cth-ink: #E2E8F0;
          --cth-ink-muted: #94A3B8;
          --cth-card: #111A2B;
        }
        body.dark-theme .cth-root input,
        body.dark-theme .cth-root select,
        body.dark-theme .cth-root textarea {
          background-color: #1E293B !important;
          color: #E2E8F0 !important;
          border-color: #334155 !important;
        }
        body.dark-theme .cth-root input::placeholder {
          color: #64748B !important;
        }
        body.dark-theme .cth-root tr:hover td {
          background-color: rgba(59, 130, 246, 0.08) !important;
        }
      `}</style>
      {/* Page Title & Controls */}
      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '16px',
        marginBottom: '20px',
        padding: '18px 22px',
        background: THEME.white,
        borderRadius: '14px',
        border: `1px solid ${THEME.taupeBorder}`,
        boxShadow: '0 2px 10px rgba(74, 24, 31, 0.05)'
      }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '44px',
              height: '44px',
              borderRadius: '12px',
              background: `linear-gradient(135deg, ${THEME.burgundy} 0%, ${THEME.burgundyDark} 100%)`,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: THEME.taupeSurface,
              boxShadow: '0 4px 12px rgba(74, 24, 31, 0.25)'
            }}>
              <Layers size={22} />
            </div>
            <div>
              <h1 style={{ margin: 0, fontSize: '22px', fontWeight: '800', letterSpacing: '-0.4px', color: THEME.burgundyDark }}>
                Combined Transactions & Scans Hub
              </h1>
              <p style={{ margin: '3px 0 0', fontSize: '12.5px', color: THEME.inkMuted }}>
                All RGP, Standard PO, Dori PO, Zip PO & Gate Scanner Checkpoints in one master audit ledger
              </p>
            </div>
          </div>
        </div>

        {/* Global Header Actions */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <button
            onClick={() => fetchAllData(true)}
            disabled={refreshing}
            style={{
              padding: '8px 14px',
              borderRadius: '8px',
              border: `1px solid ${THEME.taupeBorder}`,
              background: THEME.taupeSurface,
              color: THEME.ink,
              fontSize: '12.5px',
              fontWeight: '700',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <RefreshCw size={14} className={refreshing ? 'spin' : ''} color={THEME.burgundy} />
            <span>Refresh</span>
          </button>
          <button
            onClick={handleExportCSV}
            style={{
              padding: '8px 14px',
              borderRadius: '8px',
              border: `1px solid ${THEME.taupe}`,
              background: THEME.white,
              color: THEME.taupeDark,
              fontSize: '12.5px',
              fontWeight: '700',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px'
            }}
          >
            <FileSpreadsheet size={14} />
            <span>Export Excel</span>
          </button>
          <button
            onClick={handleExportPDF}
            style={{
              padding: '8px 16px',
              borderRadius: '8px',
              border: 'none',
              background: `linear-gradient(135deg, ${THEME.burgundy} 0%, ${THEME.burgundyDark} 100%)`,
              color: '#ffffff',
              fontSize: '12.5px',
              fontWeight: '700',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '6px',
              boxShadow: '0 4px 12px rgba(74, 24, 31, 0.22)'
            }}
          >
            <Printer size={14} />
            <span>Print Audit PDF</span>
          </button>
        </div>
      </div>

      {/* Horizontal Search & Multi-Select Combination Filter Bar */}
      <div
        ref={filterBarRef}
        style={{
          background: THEME.white,
          padding: '12px 16px',
          borderRadius: '12px',
          border: `1px solid ${THEME.taupeBorder}`,
          marginBottom: '14px',
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          boxShadow: '0 2px 8px rgba(74, 24, 31, 0.05)',
          position: 'relative',
          zIndex: 20
        }}
      >
        {/* Row 1: Search + Multi-Select Filter Dropdowns */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
          {/* Search Input */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            background: THEME.taupeSurface,
            border: `1px solid ${THEME.taupeBorder}`,
            borderRadius: '8px',
            padding: '7px 11px',
            minWidth: '220px',
            flex: '1 1 240px'
          }}>
            <Search size={14} color={THEME.taupeDark} />
            <input
              type="text"
              placeholder="Search by ID, Lot#, Material, Description, Vendor..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              style={{
                border: 'none',
                background: 'transparent',
                outline: 'none',
                width: '100%',
                fontSize: '12px',
                color: THEME.ink
              }}
            />
            {searchTerm && (
              <button
                onClick={() => setSearchTerm('')}
                style={{ background: 'none', border: 'none', cursor: 'pointer', padding: 0, color: THEME.taupeDark }}
              >
                <X size={14} />
              </button>
            )}
          </div>

          {/* Horizontal Multi-Select Filter Popovers */}
          {[
            {
              id: 'types',
              title: 'Report Types',
              selected: selectedTypes,
              setter: setSelectedTypes,
              allLabel: 'All Combined',
              allCount: typeCounts.all,
              options: [
                { key: 'rgp', label: 'RGP Gate Pass', count: typeCounts.rgp },
                { key: 'po', label: 'Standard PO', count: typeCounts.po },
                { key: 'dori', label: 'Dori PO', count: typeCounts.dori },
                { key: 'zip', label: 'Zip PO', count: typeCounts.zip },
                { key: 'scan', label: 'Scanners', count: typeCounts.scan },
                { key: 'cancelled', label: 'Cancelled', count: typeCounts.cancelled, isDanger: true }
              ]
            },
            {
              id: 'months',
              title: 'Months',
              selected: selectedMonths,
              setter: setSelectedMonths,
              allLabel: 'All Months',
              options: ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'].map((m, idx) => ({
                key: String(idx),
                label: m
              }))
            },
            {
              id: 'years',
              title: 'Years',
              selected: selectedYears,
              setter: setSelectedYears,
              allLabel: 'All Years',
              options: availableYears.map((yr) => ({ key: yr, label: yr }))
            },
            {
              id: 'checkpoints',
              title: 'Checkpoints',
              selected: selectedCheckpoints,
              setter: setSelectedCheckpoints,
              allLabel: 'All Checkpoints',
              options: [
                { key: 'gate_done', label: 'Gate Entry: Done' },
                { key: 'gate_pending', label: 'Gate Entry: Pending' },
                { key: 'mat_done', label: 'Material In: Received' },
                { key: 'mat_pending', label: 'Material In: Pending' },
                { key: 'sup_done', label: 'Supplier: Entered' },
                { key: 'all_done', label: 'All 3 Completed' }
              ]
            },
            {
              id: 'vendors',
              title: 'Vendors',
              selected: selectedVendors,
              setter: setSelectedVendors,
              allLabel: 'All Vendors',
              options: availableVendors.map((v) => ({ key: v, label: v }))
            }
          ].map((section) => {
            const isOpen = openDropdown === section.id;
            const selCount = section.selected.length;

            return (
              <div key={section.id} style={{ position: 'relative' }}>
                <button
                  type="button"
                  onClick={() => toggleDropdown(section.id)}
                  style={{
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    padding: '7px 11px',
                    borderRadius: '8px',
                    border: `1px solid ${selCount > 0 || isOpen ? THEME.burgundy : THEME.taupeBorder}`,
                    background: selCount > 0 ? THEME.burgundy : (isOpen ? THEME.burgundyTint : THEME.taupeSurface),
                    color: selCount > 0 ? '#FFFFFF' : THEME.burgundyDark,
                    fontSize: '12px',
                    fontWeight: '700',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap'
                  }}
                >
                  <span>{section.title}</span>
                  <span style={{
                    fontSize: '10.5px',
                    fontWeight: '800',
                    padding: '1px 6px',
                    borderRadius: '999px',
                    background: selCount > 0 ? 'rgba(255,255,255,0.22)' : THEME.white,
                    color: selCount > 0 ? '#FFFFFF' : THEME.taupeDark,
                    border: selCount > 0 ? 'none' : `1px solid ${THEME.taupeBorder}`
                  }}>
                    {selCount > 0 ? `${selCount}` : 'All'}
                  </span>
                  <span style={{ fontSize: '10px', opacity: 0.8 }}>{isOpen ? '▴' : '▾'}</span>
                </button>

                {isOpen && (
                  <div style={{
                    position: 'absolute',
                    top: 'calc(100% + 6px)',
                    left: 0,
                    minWidth: '225px',
                    maxWidth: '260px',
                    background: THEME.white,
                    border: `1px solid ${THEME.taupeBorder}`,
                    borderRadius: '10px',
                    boxShadow: '0 14px 30px rgba(74, 24, 31, 0.16)',
                    padding: '8px',
                    zIndex: 50,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '4px',
                    maxHeight: '280px',
                    overflowY: 'auto'
                  }}>
                    <button
                      type="button"
                      onClick={() => toggleArrayFilter(section.setter, 'all')}
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '6px',
                        padding: '6px 8px',
                        borderRadius: '6px',
                        border: `1px solid ${selCount === 0 ? THEME.burgundy : THEME.taupeBorder}`,
                        background: selCount === 0 ? THEME.burgundy : THEME.taupeSurface,
                        color: selCount === 0 ? '#FFFFFF' : THEME.ink,
                        fontSize: '11.5px',
                        fontWeight: '700',
                        cursor: 'pointer',
                        textAlign: 'left'
                      }}
                    >
                      <span style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{
                          width: '13px',
                          height: '13px',
                          borderRadius: '3px',
                          border: `1.5px solid ${selCount === 0 ? '#FFFFFF' : THEME.taupe}`,
                          background: selCount === 0 ? '#FFFFFF' : 'transparent',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0
                        }}>
                          {selCount === 0 && <Check size={9} strokeWidth={3} color={THEME.burgundy} />}
                        </span>
                        <span>{section.allLabel}</span>
                      </span>
                      {section.allCount !== undefined && (
                        <span style={{ fontSize: '10px', fontWeight: '800', opacity: 0.9 }}>{section.allCount}</span>
                      )}
                    </button>

                    {section.options.map((opt) => {
                      const checked = section.selected.includes(opt.key);
                      return (
                        <button
                          key={opt.key}
                          type="button"
                          onClick={() => toggleArrayFilter(section.setter, opt.key)}
                          style={{
                            width: '100%',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'space-between',
                            gap: '6px',
                            padding: '5px 8px',
                            borderRadius: '6px',
                            border: `1px solid ${checked ? (opt.isDanger ? '#FCA5A5' : THEME.burgundy) : THEME.taupeBorder}`,
                            background: checked ? (opt.isDanger ? '#FEE2E2' : THEME.burgundyTint) : THEME.white,
                            color: checked ? (opt.isDanger ? '#991B1B' : THEME.burgundyDark) : THEME.ink,
                            fontSize: '11.5px',
                            fontWeight: checked ? '700' : '600',
                            cursor: 'pointer',
                            textAlign: 'left'
                          }}
                        >
                          <span style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                            <span style={{
                              width: '13px',
                              height: '13px',
                              borderRadius: '3px',
                              border: `1.5px solid ${checked ? (opt.isDanger ? '#991B1B' : THEME.burgundy) : THEME.taupe}`,
                              background: checked ? (opt.isDanger ? '#991B1B' : THEME.burgundy) : 'transparent',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              flexShrink: 0
                            }}>
                              {checked && <Check size={9} strokeWidth={3} color="#FFFFFF" />}
                            </span>
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{opt.label}</span>
                          </span>
                          {opt.count !== undefined && (
                            <span style={{ fontSize: '10px', fontWeight: '700', color: THEME.taupeDark }}>{opt.count}</span>
                          )}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {/* Row 2: Status, Sort, Date Range, Reset & Shown Count */}
        <div style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '10px',
          paddingTop: '8px',
          borderTop: `1px solid ${THEME.taupeBorder}`
        }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px' }}>
            {/* Record Status Toggle */}
            <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', background: THEME.taupeSurface, padding: '3px', borderRadius: '7px', border: `1px solid ${THEME.taupeBorder}` }}>
              {[
                { key: 'all', label: 'All Status' },
                { key: 'active', label: 'Active' },
                { key: 'cancelled', label: 'Void' }
              ].map((st) => (
                <button
                  key={st.key}
                  type="button"
                  onClick={() => setStatusFilter(st.key)}
                  style={{
                    padding: '4px 9px',
                    borderRadius: '5px',
                    border: 'none',
                    background: statusFilter === st.key ? THEME.burgundy : 'transparent',
                    color: statusFilter === st.key ? '#FFFFFF' : THEME.inkMuted,
                    fontSize: '11px',
                    fontWeight: '700',
                    cursor: 'pointer'
                  }}
                >
                  {st.label}
                </button>
              ))}
            </div>

            {/* Latest / Sort Filter */}
            <select
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value)}
              style={{
                padding: '6px 10px',
                borderRadius: '7px',
                border: `1px solid ${THEME.taupeBorder}`,
                background: THEME.taupeSurface,
                color: THEME.burgundyDark,
                fontSize: '11.5px',
                fontWeight: '700',
                outline: 'none',
                cursor: 'pointer'
              }}
            >
              <option value="latest">Sort: Latest First</option>
              <option value="oldest">Sort: Oldest First</option>
              <option value="qty_desc">Sort: Highest Qty</option>
              <option value="amount_desc">Sort: Highest Amount</option>
            </select>

            {/* Date Range */}
            <div style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11.5px', color: THEME.taupeDark }}>
              <Calendar size={13} />
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => setDateFrom(e.target.value)}
                style={{
                  padding: '4px 7px',
                  borderRadius: '6px',
                  border: `1px solid ${THEME.taupeBorder}`,
                  background: THEME.taupeSurface,
                  color: THEME.ink,
                  fontSize: '11.5px',
                  outline: 'none'
                }}
              />
              <span>to</span>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => setDateTo(e.target.value)}
                style={{
                  padding: '4px 7px',
                  borderRadius: '6px',
                  border: `1px solid ${THEME.taupeBorder}`,
                  background: THEME.taupeSurface,
                  color: THEME.ink,
                  fontSize: '11.5px',
                  outline: 'none'
                }}
              />
            </div>

            {(searchTerm || selectedTypes.length > 0 || statusFilter !== 'all' || selectedMonths.length > 0 || selectedYears.length > 0 || selectedCheckpoints.length > 0 || selectedVendors.length > 0 || dateFrom || dateTo || sortBy !== 'latest') && (
              <button
                onClick={resetAllFilters}
                style={{
                  background: THEME.burgundyTint,
                  border: `1px solid ${THEME.burgundyBorder}`,
                  borderRadius: '7px',
                  padding: '5px 10px',
                  fontSize: '11.5px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  color: THEME.burgundy
                }}
              >
                Reset All
              </button>
            )}
          </div>

          <div style={{ fontSize: '12px', color: THEME.inkMuted, fontWeight: '600' }}>
            Showing <strong style={{ color: THEME.burgundyDark }}>{filteredTransactions.length}</strong> records
          </div>
        </div>
      </div>

      {/* Main Full-Width Structured Table */}
      <div style={{
        background: THEME.white,
        borderRadius: '14px',
        border: `1px solid ${THEME.taupeBorder}`,
        boxShadow: '0 4px 16px rgba(74, 24, 31, 0.06)',
        overflow: 'hidden'
      }}>
        <div style={{ overflowX: 'auto' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '12px' }}>
            <thead>
              <tr style={{
                background: `linear-gradient(90deg, ${THEME.burgundyDark} 0%, ${THEME.burgundy} 100%)`,
                borderBottom: `2px solid ${THEME.taupe}`,
                color: THEME.taupeSurface,
                fontSize: '10.5px',
                fontWeight: '800',
                textTransform: 'uppercase',
                letterSpacing: '0.4px'
              }}>
                <th style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>ID / Ref No.</th>
                <th style={{ padding: '10px 8px', whiteSpace: 'nowrap' }}>Lot No.</th>
                <th style={{ padding: '10px 8px', minWidth: '135px' }}>Material & Description</th>
                <th style={{ padding: '10px 8px', minWidth: '105px' }}>Party / Date</th>
                <th style={{ padding: '10px 8px', textAlign: 'right', whiteSpace: 'nowrap' }}>Qty</th>
                <th style={{ padding: '10px 6px', textAlign: 'center', whiteSpace: 'nowrap' }}>Gate Entry</th>
                <th style={{ padding: '10px 6px', textAlign: 'center', whiteSpace: 'nowrap' }}>Material In</th>
                <th style={{ padding: '10px 6px', textAlign: 'center', whiteSpace: 'nowrap' }}>Supplier</th>
                <th style={{ padding: '10px 6px', textAlign: 'center', whiteSpace: 'nowrap' }}>Status</th>
                <th style={{ padding: '10px 8px', textAlign: 'center', whiteSpace: 'nowrap' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={10} style={{ padding: '44px', textAlign: 'center', color: THEME.inkMuted }}>
                    <RefreshCw size={24} className="spin" color={THEME.burgundy} style={{ margin: '0 auto 8px' }} />
                    <p style={{ margin: 0, fontWeight: '700', color: THEME.burgundyDark }}>Loading combined transactions and scanner checkpoints...</p>
                  </td>
                </tr>
              ) : filteredTransactions.length === 0 ? (
                <tr>
                  <td colSpan={10} style={{ padding: '44px', textAlign: 'center', color: THEME.inkMuted }}>
                    <AlertCircle size={28} color={THEME.taupe} style={{ margin: '0 auto 8px' }} />
                    <p style={{ margin: 0, fontWeight: '700', fontSize: '14px', color: THEME.burgundyDark }}>No transactions found</p>
                    <p style={{ margin: '4px 0 0', fontSize: '12px' }}>Try adjusting your search criteria or filters.</p>
                  </td>
                </tr>
              ) : (
                filteredTransactions.map((tx, rowIdx) => {
                  const relatedScans = getRelatedScans(tx);
                  const isCancelled = tx.isCancelled;
                  const matSummary = getMaterialSummary(tx);
                  const checkpoints = getCheckpointStatuses(tx, relatedScans);

                  const renderCheckpointCell = (cp) => (
                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
                      {cp.done ? (
                        <>
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '2px 9px',
                            borderRadius: '999px',
                            fontSize: '11px',
                            fontWeight: '700',
                            background: '#F0FDF4',
                            color: '#15803D',
                            border: '1px solid #86EFAC'
                          }}>
                            <Check size={11} strokeWidth={3} />
                            <span>{cp.label}</span>
                          </span>
                          <span style={{ fontSize: '10.5px', fontWeight: '600', color: THEME.ink, maxWidth: '110px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                            {cp.by}
                          </span>
                          {cp.date && (
                            <span style={{ fontSize: '10px', color: THEME.inkMuted }}>{cp.date}</span>
                          )}
                        </>
                      ) : (
                        <>
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '2px 9px',
                            borderRadius: '999px',
                            fontSize: '11px',
                            fontWeight: '700',
                            background: '#FFFBEB',
                            color: '#B45309',
                            border: '1px solid #FCD34D'
                          }}>
                            <span style={{ fontSize: '8px' }}>●</span>
                            <span>{cp.label}</span>
                          </span>
                          {cp.hint && (
                            <span style={{ fontSize: '10px', color: THEME.inkMuted, maxWidth: '110px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {cp.hint}
                            </span>
                          )}
                        </>
                      )}
                    </div>
                  );

                  return (
                    <tr
                      key={tx.id}
                      style={{
                        borderBottom: `1px solid ${THEME.taupeBorder}`,
                        background: isCancelled
                          ? '#FEF2F2'
                          : (rowIdx % 2 === 0 ? THEME.white : THEME.taupeSurface),
                        transition: 'background 0.15s ease'
                      }}
                    >
                      {/* ID / Ref No. */}
                      <td style={{ padding: '9px 8px', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '4px' }}>
                          <span style={{
                            fontWeight: '700',
                            fontSize: '11.5px',
                            padding: '3px 8px',
                            borderRadius: '6px',
                            whiteSpace: 'nowrap',
                            border: `1px solid ${isCancelled ? '#FECACA' : THEME.taupeBorder}`,
                            background: isCancelled ? '#FEE2E2' : THEME.taupeBg,
                            color: isCancelled ? '#991B1B' : THEME.burgundyDark,
                            letterSpacing: '0.1px'
                          }}>
                            {tx.refNo}
                          </span>
                          {tx.version && (
                            <span style={{
                              fontSize: '10px',
                              fontWeight: '700',
                              padding: '2px 5px',
                              borderRadius: '5px',
                              background: THEME.burgundyTint,
                              color: THEME.burgundy,
                              border: `1px solid ${THEME.burgundyBorder}`
                            }}>
                              {tx.version}
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Lot No. */}
                      <td style={{ padding: '9px 8px', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>
                        {tx.lotNo ? (
                          <span style={{
                            display: 'inline-block',
                            padding: '3px 8px',
                            borderRadius: '6px',
                            border: `1px solid ${THEME.taupeBorder}`,
                            background: THEME.white,
                            fontWeight: '700',
                            fontSize: '11.5px',
                            color: THEME.burgundy,
                            whiteSpace: 'nowrap',
                            maxWidth: '95px',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            verticalAlign: 'middle'
                          }} title={tx.lotNo}>
                            {tx.lotNo}
                          </span>
                        ) : (
                          <span style={{ color: THEME.taupe, fontWeight: '600', fontSize: '11.5px' }}>—</span>
                        )}
                      </td>

                      {/* Material & Description */}
                      <td style={{ padding: '9px 8px', maxWidth: '200px', verticalAlign: 'middle' }}>
                        <div style={{ fontWeight: '700', color: THEME.ink, fontSize: '12px', lineHeight: 1.25, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={matSummary.title}>
                          {matSummary.title}
                        </div>
                        <div style={{
                          fontSize: '11px',
                          color: THEME.inkMuted,
                          marginTop: '2px',
                          lineHeight: 1.25,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap'
                        }} title={matSummary.description}>
                          {matSummary.description}
                        </div>
                      </td>

                      {/* Party / Issue Info */}
                      <td style={{ padding: '9px 8px', maxWidth: '140px', verticalAlign: 'middle' }}>
                        <div style={{ fontWeight: '700', color: THEME.ink, fontSize: '11.5px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={tx.partyName || '—'}>
                          {tx.partyName || '—'}
                        </div>
                        <div style={{ fontSize: '10.5px', color: THEME.inkMuted, marginTop: '2px', whiteSpace: 'nowrap' }}>
                          {tx.date || '—'}
                        </div>
                      </td>

                      {/* Quantity & Value */}
                      <td style={{ padding: '9px 8px', textAlign: 'right', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>
                        <div style={{ fontWeight: '800', fontSize: '12px', color: THEME.burgundyDark }}>
                          {tx.totalQty ? `${tx.totalQty} ${tx.unit || ''}` : '—'}
                        </div>
                        {Number(tx.totalAmount) > 0 && (
                          <div style={{ fontSize: '10.5px', fontWeight: '700', color: THEME.taupeDark, marginTop: '1px' }}>
                            {currencySymbol}{Number(tx.totalAmount).toLocaleString('en-IN')}
                          </div>
                        )}
                      </td>

                      {/* Gate Entry Checkpoint */}
                      <td style={{ padding: '9px 6px', textAlign: 'center', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>
                        {renderCheckpointCell(checkpoints.gate)}
                      </td>

                      {/* Material In Checkpoint */}
                      <td style={{ padding: '9px 6px', textAlign: 'center', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>
                        {renderCheckpointCell(checkpoints.material)}
                      </td>

                      {/* Supplier Checkpoint */}
                      <td style={{ padding: '9px 6px', textAlign: 'center', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>
                        {renderCheckpointCell(checkpoints.supplier)}
                      </td>

                      {/* Status */}
                      <td style={{ padding: '9px 6px', textAlign: 'center', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>
                        {isCancelled ? (
                          <span
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '3px',
                              padding: '2px 7px',
                              borderRadius: '999px',
                              fontSize: '10.5px',
                              fontWeight: '800',
                              background: '#FEE2E2',
                              color: '#991B1B',
                              border: '1px solid #FECACA'
                            }}
                            title={`Cancelled by ${tx.cancelledBy}: ${tx.cancellationReason}`}
                          >
                            <Ban size={10} />
                            <span>CANCELLED</span>
                          </span>
                        ) : (
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '3px',
                            padding: '2px 7px',
                            borderRadius: '999px',
                            fontSize: '10.5px',
                            fontWeight: '700',
                            background: '#F0FDF4',
                            color: '#15803D',
                            border: '1px solid #BBF7D0'
                          }}>
                            <CheckCircle2 size={10} />
                            <span>{tx.status}</span>
                          </span>
                        )}
                      </td>

                      {/* Actions */}
                      <td style={{ padding: '9px 8px', textAlign: 'center', whiteSpace: 'nowrap', verticalAlign: 'middle' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}>
                          <button
                            onClick={() => setSelectedTxForDetails(tx)}
                            style={{
                              padding: '4px 7px',
                              borderRadius: '6px',
                              border: `1px solid ${THEME.taupeBorder}`,
                              background: THEME.white,
                              color: THEME.ink,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '3px',
                              fontSize: '11px',
                              fontWeight: '700'
                            }}
                            title="View Full Details & Linked Scans"
                          >
                            <Eye size={11} color={THEME.burgundy} />
                            <span>Details</span>
                          </button>

                          <button
                            onClick={() => setSelectedTxForBill(tx)}
                            style={{
                              padding: '4px 7px',
                              borderRadius: '6px',
                              border: `1px solid ${THEME.burgundyBorder}`,
                              background: THEME.burgundyTint,
                              color: THEME.burgundy,
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '3px',
                              fontSize: '11px',
                              fontWeight: '700'
                            }}
                            title="View & Download Official Bill PDF"
                          >
                            <FileText size={11} />
                            <span>Bill</span>
                          </button>

                          {!isCancelled ? (
                            <button
                              onClick={() => setSelectedTxForCancel(tx)}
                              style={{
                                padding: '4px 7px',
                                borderRadius: '6px',
                                border: '1px solid #FCA5A5',
                                background: '#FEE2E2',
                                color: '#B91C1C',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px',
                                fontSize: '11px',
                                fontWeight: '700'
                              }}
                              title="Cancel this transaction with reason"
                            >
                              <Ban size={11} />
                              <span>Cancel</span>
                            </button>
                          ) : (
                            <button
                              onClick={() => handleRestore(tx)}
                              style={{
                                padding: '4px 7px',
                                borderRadius: '6px',
                                border: '1px solid #BBF7D0',
                                background: '#F0FDF4',
                                color: '#15803D',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '3px',
                                fontSize: '11px',
                                fontWeight: '700'
                              }}
                              title="Restore cancelled transaction"
                            >
                              <Undo2 size={11} />
                              <span>Restore</span>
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

      {/* Cancellation Confirmation Toast / Banner */}
      {cancellationNotice && (
        <div style={{
          position: 'fixed',
          bottom: '24px',
          right: '24px',
          background: '#1e293b',
          color: '#ffffff',
          borderRadius: '12px',
          padding: '16px 20px',
          boxShadow: '0 20px 25px -5px rgba(0, 0, 0, 0.3)',
          display: 'flex',
          alignItems: 'center',
          gap: '14px',
          zIndex: 99998,
          border: '1px solid #ef4444',
          maxWidth: '420px',
          animation: 'modalSlideUp 0.25s ease-out'
        }}>
          <div style={{
            width: '36px',
            height: '36px',
            borderRadius: '50%',
            background: '#ef4444',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}>
            <Ban size={20} color="#ffffff" />
          </div>
          <div style={{ flex: 1 }}>
            <strong style={{ fontSize: '14px', display: 'block' }}>Transaction Cancelled!</strong>
            <p style={{ margin: '2px 0 0', fontSize: '12px', color: '#cbd5e1' }}>
              <strong>{cancellationNotice.refNo}</strong> marked void. Reason: {cancellationNotice.reason}
            </p>
          </div>
          <button
            onClick={() => setCancellationNotice(null)}
            style={{ background: 'none', border: 'none', color: '#94a3b8', cursor: 'pointer', padding: 0 }}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Cancellation Modal Form */}
      <CancelTransactionModal
        isOpen={Boolean(selectedTxForCancel)}
        onClose={() => setSelectedTxForCancel(null)}
        transaction={selectedTxForCancel}
        currentUser={currentUser}
        onConfirmCancel={handleConfirmCancel}
      />

      {/* Details & Scanner Modal */}
      <TransactionDetailsModal
        isOpen={Boolean(selectedTxForDetails)}
        onClose={() => setSelectedTxForDetails(null)}
        transaction={selectedTxForDetails}
        relatedScans={getRelatedScans(selectedTxForDetails)}
        onCancelClick={(tx) => setSelectedTxForCancel(tx)}
        onRestoreClick={handleRestore}
        onOpenBill={(tx) => {
          setSelectedTxForBill(tx);
        }}
      />

      {/* Bill & Voucher Modal */}
      <BillVoucherModal
        isOpen={Boolean(selectedTxForBill)}
        onClose={() => setSelectedTxForBill(null)}
        transaction={selectedTxForBill}
        currencySymbol={currencySymbol}
      />
    </div>
  );
}
