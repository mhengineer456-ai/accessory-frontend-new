import React, { useState, useEffect, useRef, useMemo } from 'react';
import { createPortal } from 'react-dom';
import {
  Layers, FileSpreadsheet, PlusCircle, AlertCircle, TrendingDown, DollarSign,
  Search, Printer, Barcode, ChevronDown, ChevronUp, ChevronLeft, ChevronRight,
  Trash2, ClipboardCheck, CheckCircle, Activity, FileText, QrCode, Truck,
  Scissors, RotateCcw, Download, ExternalLink, ShieldCheck, CheckCircle2,
  PackageCheck, Package, Box, Tag, Filter, RefreshCw, Hash,
  Camera, Upload, Eye, Image as ImageIcon, X, Clock,
  ArrowDownLeft, ArrowUpRight, ArrowRightLeft, ClipboardList
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { getBackendUrl } from '../utils/api';
import { getCleanImageUrl } from '../utils/designHelpers';
import useDebounce from '../utils/useDebounce';

// ─── Brand Detection Helper ─────────────────────────────────────────────────
// Detects known fashion/garment brands from material name or fields
const KNOWN_BRANDS = [
  'brooks brother', 'brooks brothers', 'criminal damage', 'stone island', 'cp company',
  'calvin klein', 'ralph lauren', 'hugo boss', 'under armour', 'loro piana', 'fashion patti',
  'stain off', 'adidas', 'addidas', 'nike', 'coach', 'gucci', 'prada', 'hermes', 'herms',
  'diesel', 'deisel', 'h&m', 'hm', 'zara', 'levis', "levi's", 'gap',
  'versace', 'armani', 'puma', 'reebok', 'fila', 'tommy', 'hilfiger',
  'hacket', 'hackett', 'burberry', 'ralph', 'lauren', 'calvin', 'klein',
  'dior', 'chanel', 'louis', 'vuitton', 'balenciaga', 'off-white', 'supreme',
  'moncler', 'lacoste', 'hugo', 'boss',
  'jack', 'jones', 'pepe', 'wrangler', 'arrow', 'van heusen', 'raymond',
  'brooksb', 'brooks', 'criminal', 'represent', 'youngla', 'gymshark', 'uniqlo',
  'essentials', 'jordan', 'casablanca', 'ovo', 'barbour', 'rlx', 'superdry',
  'allsaints', 'terrex', 'fendi', 'skechers', 'asics', 'gant', 'loropiane',
  'kapil', 'bengen', 'acitone', 'pasting'
];

// Brand color palette — each brand gets a distinct hue
const BRAND_COLORS = {
  adidas: { bg: 'rgba(0,0,0,0.07)', color: 'var(--text-main)', border: 'rgba(100,116,139,0.3)' },
  addidas: { bg: 'rgba(0,0,0,0.07)', color: 'var(--text-main)', border: 'rgba(100,116,139,0.3)' },
  nike: { bg: 'rgba(239,68,68,0.1)', color: '#dc2626', border: 'rgba(239,68,68,0.3)' },
  coach: { bg: 'rgba(180,83,9,0.1)', color: '#b45309', border: 'rgba(180,83,9,0.3)' },
  gucci: { bg: 'rgba(22,101,52,0.1)', color: '#16a34a', border: 'rgba(22,101,52,0.3)' },
  hermes: { bg: 'rgba(234,88,12,0.12)', color: '#ea580c', border: 'rgba(234,88,12,0.3)' },
  herms: { bg: 'rgba(234,88,12,0.12)', color: '#ea580c', border: 'rgba(234,88,12,0.3)' },
  diesel: { bg: 'rgba(99,102,241,0.12)', color: '#6366f1', border: 'rgba(99,102,241,0.3)' },
  deisel: { bg: 'rgba(99,102,241,0.12)', color: '#6366f1', border: 'rgba(99,102,241,0.3)' },
  zara: { bg: 'rgba(15,23,42,0.08)', color: 'var(--text-main)', border: 'rgba(15,23,42,0.25)' },
  dior: { bg: 'rgba(236,72,153,0.1)', color: '#db2777', border: 'rgba(236,72,153,0.3)' },
  gant: { bg: 'rgba(14,165,233,0.1)', color: '#0284c7', border: 'rgba(14,165,233,0.3)' },
  hackett: { bg: 'rgba(79,70,229,0.1)', color: '#4f46e5', border: 'rgba(79,70,229,0.3)' },
  hacket: { bg: 'rgba(79,70,229,0.1)', color: '#4f46e5', border: 'rgba(79,70,229,0.3)' },
  tommy: { bg: 'rgba(225,29,72,0.1)', color: '#e11d48', border: 'rgba(225,29,72,0.3)' },
  puma: { bg: 'rgba(249,115,22,0.1)', color: '#ea580c', border: 'rgba(249,115,22,0.3)' },
  default: { bg: 'rgba(59,130,246,0.09)', color: '#2563eb', border: 'rgba(59,130,246,0.25)' }
};

const getBrandFromName = (name) => {
  if (!name) return null;
  const lower = String(name).toLowerCase();
  for (const brand of KNOWN_BRANDS) {
    if (lower.includes(brand)) {
      return brand;
    }
  }
  return null;
};

const getBrandDisplay = (brand) => {
  if (!brand) return '—';
  const clean = String(brand).toLowerCase().trim();
  const map = {
    adidas: 'ADIDAS', addidas: 'ADIDAS',
    nike: 'NIKE',
    coach: 'COACH',
    gucci: 'GUCCI',
    hermes: 'HERMÈS', herms: 'HERMÈS',
    diesel: 'DIESEL', deisel: 'DIESEL',
    'h&m': 'H&M', hm: 'H&M',
    zara: 'ZARA',
    levis: "LEVI'S", "levi's": "LEVI'S",
    gap: 'GAP',
    versace: 'VERSACE',
    armani: 'ARMANI',
    puma: 'PUMA',
    reebok: 'REEBOK',
    fila: 'FILA',
    tommy: 'TOMMY',
    hilfiger: 'HILFIGER',
    hacket: 'HACKETT', hackett: 'HACKETT',
    burberry: 'BURBERRY',
    ralph: 'RALPH LAUREN',
    calvin: 'CALVIN KLEIN',
    'calvin klein': 'CALVIN KLEIN',
    dior: 'DIOR',
    chanel: 'CHANEL',
    lacoste: 'LACOSTE',
    hugo: 'HUGO BOSS', boss: 'HUGO BOSS',
    'hugo boss': 'HUGO BOSS',
    'brooks brother': 'BROOKS BROTHERS', 'brooks brothers': 'BROOKS BROTHERS',
    brooksb: 'BROOKS BROTHERS', brooks: 'BROOKS BROTHERS',
    'criminal damage': 'CRIMINAL DAMAGE', criminal: 'CRIMINAL DAMAGE',
    represent: 'REPRESENT',
    youngla: 'YOUNGLA',
    gymshark: 'GYMSHARK',
    uniqlo: 'UNIQLO',
    essentials: 'ESSENTIALS',
    jordan: 'JORDAN',
    'under armour': 'UNDER ARMOUR',
    casablanca: 'CASABLANCA',
    ovo: 'OVO',
    barbour: 'BARBOUR',
    rlx: 'RLX',
    superdry: 'SUPERDRY',
    allsaints: 'ALLSAINTS',
    terrex: 'TERREX',
    fendi: 'FENDI',
    skechers: 'SKECHERS',
    asics: 'ASICS',
    gant: 'GANT',
    'loro piana': 'LORO PIANA', loropiane: 'LORO PIANA',
    kapil: 'KAPIL',
    'fashion patti': 'FASHION PATTI',
    'stain off': 'STAIN OFF',
    bengen: 'BENGEN',
    acitone: 'ACITONE',
    pasting: 'PASTING'
  };
  return map[clean] || clean.toUpperCase();
};

const getMaterialBrand = (m) => {
  if (!m) return '—';
  const rawBrand = m.brand || m.brandName || m.brand_name;
  if (rawBrand && typeof rawBrand === 'string') {
    const trimmed = rawBrand.trim();
    if (
      trimmed &&
      trimmed !== '—' &&
      trimmed !== '-' &&
      trimmed.toLowerCase() !== 'n/a' &&
      trimmed.toLowerCase() !== 'null' &&
      trimmed.toLowerCase() !== 'undefined' &&
      trimmed.toLowerCase() !== 'general' &&
      trimmed.toLowerCase() !== 'default'
    ) {
      const detected = getBrandFromName(trimmed);
      return detected ? getBrandDisplay(detected) : getBrandDisplay(trimmed);
    }
  }

  const nameBrand = getBrandFromName(m.name);
  if (nameBrand) {
    return getBrandDisplay(nameBrand);
  }

  if (m.style && typeof m.style === 'string') {
    const styleBrand = getBrandFromName(m.style);
    if (styleBrand) return getBrandDisplay(styleBrand);
  }

  return '—';
};

const getBrandColorStyle = (brandName) => {
  if (!brandName || brandName === '—') {
    return { bg: 'transparent', color: 'var(--text-muted)', border: 'transparent' };
  }
  const lower = brandName.toLowerCase();
  for (const [key, val] of Object.entries(BRAND_COLORS)) {
    if (key !== 'default' && lower.includes(key)) {
      return val;
    }
  }
  return BRAND_COLORS.default;
};

// ─── Format Date & Time Helper ────────────────────────────────────────────────
const formatDateTime = (rawDate) => {
  if (!rawDate) {
    const d = new Date();
    const day = String(d.getDate()).padStart(2, '0');
    const mon = String(d.getMonth() + 1).padStart(2, '0');
    const year = d.getFullYear();
    let hours = d.getHours();
    const mins = String(d.getMinutes()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    return `${day}-${mon}-${year} ${String(hours).padStart(2, '0')}:${mins} ${ampm}`;
  }
  const d = new Date(rawDate);
  if (isNaN(d.getTime())) return String(rawDate);
  const day = String(d.getDate()).padStart(2, '0');
  const mon = String(d.getMonth() + 1).padStart(2, '0');
  const year = d.getFullYear();
  let hours = d.getHours();
  const mins = String(d.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${day}-${mon}-${year} ${String(hours).padStart(2, '0')}:${mins} ${ampm}`;
};

// ─── Precise Ledger Date Parser & Formatter (Identical to Item Code Master) ───
const parseToDateObject = (dateVal) => {
  if (!dateVal) return new Date(0);
  const str = String(dateVal).trim();
  const dmyRegex = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:\s+(\d{1,2}):(\d{2})(?::\d{2})?)?(?:\s*(AM|PM))?/i;
  const match = str.match(dmyRegex);

  if (match) {
    const day = parseInt(match[1], 10);
    const month = parseInt(match[2], 10) - 1;
    const year = parseInt(match[3], 10);
    let hour = match[4] ? parseInt(match[4], 10) : 0;
    const minute = match[5] ? parseInt(match[5], 10) : 0;
    const ampm = match[6];

    if (ampm) {
      if (ampm.toUpperCase() === 'PM' && hour < 12) hour += 12;
      if (ampm.toUpperCase() === 'AM' && hour === 12) hour = 0;
    }
    return new Date(year, month, day, hour, minute);
  }

  const parsed = new Date(dateVal);
  if (!isNaN(parsed.getTime())) return parsed;
  return new Date(0);
};

const formatLedgerDateTime = (dateVal) => {
  if (!dateVal) return '—';
  const str = String(dateVal).trim();

  const dmyRegex = /^(\d{1,2})[/-](\d{1,2})[/-](\d{4})(?:\s+(\d{1,2}):(\d{2})(?::\d{2})?)?(?:\s*(AM|PM))?/i;
  const match = str.match(dmyRegex);

  if (match) {
    const day = match[1].padStart(2, '0');
    const month = match[2].padStart(2, '0');
    const year = match[3];
    const hour = match[4];
    const minute = match[5];
    const ampm = match[6];

    if (hour && minute) {
      if (ampm) {
        return `${day}/${month}/${year} ${hour.padStart(2, '0')}:${minute} ${ampm.toUpperCase()}`;
      }
      let hr = parseInt(hour, 10);
      const calculatedAmPm = hr >= 12 ? 'PM' : 'AM';
      hr = hr % 12;
      hr = hr ? hr : 12;
      return `${day}/${month}/${year} ${String(hr).padStart(2, '0')}:${minute} ${calculatedAmPm}`;
    }
    return `${day}/${month}/${year}`;
  }

  try {
    const parsed = new Date(dateVal);
    if (!isNaN(parsed.getTime())) {
      return parsed.toLocaleString('en-GB', {
        day: '2-digit',
        month: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true
      }).replace(',', '');
    }
  } catch (e) { }

  return str;
};

// ─── Pagination Bar Component ──────────────────────────────────────────────────
const PaginationBar = ({ page, setPage, rpp, setRpp, totalItems, rppOptions = [5, 10, 20, 50, 100] }) => {
  const totalPages = Math.max(1, Math.ceil(totalItems / rpp));
  const cur = Math.min(page, totalPages - 1);
  const start = totalItems === 0 ? 0 : cur * rpp + 1;
  const end = Math.min(totalItems, (cur + 1) * rpp);

  return (
    <div style={{
      display: 'flex',
      alignItems: 'center',
      justifyContent: 'space-between',
      padding: '12px 16px',
      borderTop: '1.5px solid var(--border-color)',
      backgroundColor: 'var(--bg-secondary)',
      flexWrap: 'wrap',
      gap: '10px',
      fontSize: '12.5px',
      color: 'var(--text-muted)'
    }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
        <span>Showing <strong style={{ color: 'var(--text-main)' }}>{start}–{end}</strong> of <strong style={{ color: 'var(--text-main)' }}>{totalItems}</strong> materials</span>
        <span style={{ color: 'var(--border-color)' }}>|</span>
        <label style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
          <span>Rows:</span>
          <select
            value={rpp}
            onChange={(e) => {
              setRpp(Number(e.target.value));
              setPage(0);
            }}
            style={{
              padding: '3px 8px',
              borderRadius: '6px',
              border: '1px solid var(--border-color)',
              backgroundColor: 'var(--bg-primary)',
              color: 'var(--text-main)',
              fontSize: '12px',
              cursor: 'pointer'
            }}
          >
            {rppOptions.map(opt => (
              <option key={opt} value={opt}>{opt}</option>
            ))}
          </select>
        </label>
      </div>

      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
        <button
          className="btn btn-secondary btn-sm"
          disabled={cur === 0}
          onClick={() => setPage(p => Math.max(0, p - 1))}
          style={{ padding: '4px 10px', fontSize: '11.5px', display: 'flex', alignItems: 'center', gap: '3px', opacity: cur === 0 ? 0.45 : 1, cursor: cur === 0 ? 'not-allowed' : 'pointer' }}
        >
          <ChevronLeft size={13} />
          <span>Prev</span>
        </button>

        <span style={{ padding: '3px 10px', fontWeight: '700', color: 'var(--accent-color)', backgroundColor: 'var(--bg-primary)', borderRadius: '6px', border: '1px solid var(--border-color)', fontSize: '11.5px' }}>
          Page {cur + 1} / {totalPages}
        </span>

        <button
          className="btn btn-secondary btn-sm"
          disabled={cur >= totalPages - 1}
          onClick={() => setPage(p => Math.min(totalPages - 1, p + 1))}
          style={{ padding: '4px 10px', fontSize: '11.5px', display: 'flex', alignItems: 'center', gap: '3px', opacity: cur >= totalPages - 1 ? 0.45 : 1, cursor: cur >= totalPages - 1 ? 'not-allowed' : 'pointer' }}
        >
          <span>Next</span>
          <ChevronRight size={13} />
        </button>
      </div>
    </div>
  );
};

// Barcode Renderer Component (Guaranteed crisp black/white Code-128 visual style, bold bars, enhanced spacing)
const BarcodeVisual = ({ code }) => {
  const str = String(code || 'MT1000-A01');
  let currentX = 6;
  const bars = [];

  // Code 128 Start B pattern [2, 1, 1, 2, 1, 4]
  const startPattern = [2, 1, 1, 2, 1, 4];
  let isBar = true;
  startPattern.forEach((w, idx) => {
    if (isBar) {
      bars.push(<rect key={`st-${idx}`} x={currentX} y={0} width={w * 1.8} height={55} fill="#000000" />);
    }
    currentX += w * 1.8;
    isBar = !isBar;
  });

  // Render ASCII character bars with guaranteed white space gaps
  for (let i = 0; i < str.length; i++) {
    const charCode = str.charCodeAt(i);
    const b1 = (charCode % 3) + 1;
    const s1 = ((charCode >> 1) % 2) + 1;
    const b2 = ((charCode >> 2) % 3) + 1;
    const s2 = ((charCode >> 3) % 2) + 1;
    const b3 = ((charCode >> 4) % 2) + 1;
    const s3 = 11 - (b1 + s1 + b2 + s2 + b3);

    const widths = [b1, Math.max(1, s1), b2, Math.max(1, s2), b3, Math.max(1, s3)];
    let barFlag = true;
    widths.forEach((w, wIdx) => {
      if (barFlag) {
        bars.push(<rect key={`c-${i}-${wIdx}`} x={currentX} y={0} width={w * 1.6} height={55} fill="#000000" />);
      }
      currentX += w * 1.6;
      barFlag = !barFlag;
    });
  }

  // Stop pattern [2, 3, 3, 1, 1, 1, 2]
  [2, 3, 3, 1, 1, 1, 2].forEach((w, idx) => {
    bars.push(<rect key={`sp-${idx}`} x={currentX} y={0} width={w * 1.6} height={55} fill="#000000" />);
    currentX += w * 1.6;
  });

  const totalWidth = Math.max(160, Math.ceil(currentX + 12));

  return (
    <div style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      backgroundColor: '#ffffff',
      padding: '10px 14px',
      border: '1.5px solid #222222',
      borderRadius: '6px',
      width: '100%',
      maxWidth: '280px',
      boxSizing: 'border-box',
      color: '#000000',
      textAlign: 'center',
      margin: '0 auto'
    }}>
      <svg width="100%" height="55" viewBox={`0 0 ${totalWidth} 55`} preserveAspectRatio="xMidYMid meet">
        <g>{bars}</g>
      </svg>
      <span style={{
        fontSize: '12px',
        fontFamily: 'monospace',
        fontWeight: '900',
        marginTop: '6px',
        letterSpacing: '2px',
        color: '#000000'
      }}>
        {str}
      </span>
    </div>
  );
};

export default function MaterialDetailsView({
  materials = [],
  issueLogs = [],
  onAddMaterial,
  onDeleteMaterial,
  onUpdateMaterial = null,
  currencySymbol = 'R',
  currentUser = null,
  onSubmitApproval = null,
  allowMaterialPhotoEdit = true
}) {
  const isAdmin = currentUser?.role === 'Admin';
  const canEditPhoto = Boolean(allowMaterialPhotoEdit);
  const [isAdding, setIsAdding] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const debouncedSearchQuery = useDebounce(searchQuery, 300);
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [page, setPage] = useState(0);
  const [rpp, setRpp] = useState(10);
  const [expandedMaterialId, setExpandedMaterialId] = useState(null);
  const [printQueue, setPrintQueue] = useState(null);

  // Material Photo Management Modal State
  const [photoModalData, setPhotoModalData] = useState(null); // material object
  const [photoModalImage, setPhotoModalImage] = useState('');
  const [photoModalUrlInput, setPhotoModalUrlInput] = useState('');
  const [photoModalMode, setPhotoModalMode] = useState('upload'); // 'upload' | 'url'
  const [photoModalSaving, setPhotoModalSaving] = useState(false);
  const [photoModalSuccess, setPhotoModalSuccess] = useState('');
  const photoFileInputRef = useRef(null);

  const handleOpenPhotoModal = (material) => {
    setPhotoModalData(material);
    setPhotoModalImage(material.imageUrl || '');
    setPhotoModalUrlInput(material.imageUrl || '');
    setPhotoModalMode('upload');
    setPhotoModalSaving(false);
    setPhotoModalSuccess('');
  };

  const handlePhotoFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      alert('Image size exceeds 10MB limit. Please select a smaller photo.');
      return;
    }
    const reader = new FileReader();
    reader.onload = (ev) => {
      setPhotoModalImage(ev.target.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleSavePhoto = async () => {
    if (!photoModalData) return;
    setPhotoModalSaving(true);
    setPhotoModalSuccess('');

    const finalImg = photoModalMode === 'url' ? photoModalUrlInput.trim() : photoModalImage;
    const updatedMat = {
      ...photoModalData,
      imageUrl: finalImg
    };

    try {
      if (onUpdateMaterial) {
        await onUpdateMaterial(updatedMat);
      } else {
        await fetch(`${getBackendUrl()}/api/materials/${photoModalData.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updatedMat)
        });
      }

      // Update in local memory
      photoModalData.imageUrl = finalImg;
      const targetInList = materials.find(m => m.id === photoModalData.id);
      if (targetInList) targetInList.imageUrl = finalImg;

      setPhotoModalSuccess('✅ Material photo updated successfully!');
      setTimeout(() => {
        setPhotoModalSuccess('');
        setPhotoModalData(null);
      }, 1000);
    } catch (err) {
      console.error('Failed to update material photo:', err);
      alert('Failed to update photo: ' + err.message);
    } finally {
      setPhotoModalSaving(false);
    }
  };

  const handleRemovePhoto = async () => {
    if (!photoModalData) return;
    if (!window.confirm(`Are you sure you want to remove the photo for ${photoModalData.name}?`)) return;

    setPhotoModalSaving(true);
    const updatedMat = {
      ...photoModalData,
      imageUrl: ''
    };

    try {
      if (onUpdateMaterial) {
        await onUpdateMaterial(updatedMat);
      } else {
        await fetch(`${getBackendUrl()}/api/materials/${photoModalData.id}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(updatedMat)
        });
      }

      photoModalData.imageUrl = '';
      const targetInList = materials.find(m => m.id === photoModalData.id);
      if (targetInList) targetInList.imageUrl = '';

      setPhotoModalImage('');
      setPhotoModalUrlInput('');
      setPhotoModalSuccess('✅ Photo removed successfully!');
      setTimeout(() => {
        setPhotoModalSuccess('');
        setPhotoModalData(null);
      }, 1000);
    } catch (err) {
      alert('Failed to remove photo: ' + err.message);
    } finally {
      setPhotoModalSaving(false);
    }
  };

  // Custom UI Dialog & Validation States
  const [confirmModal, setConfirmModal] = useState(null); // { message, onConfirm, isDanger }
  const [validationError, setValidationError] = useState('');
  const [formError, setFormError] = useState('');

  // Delete request modal state (for non-admin users)
  const [deleteRequestModal, setDeleteRequestModal] = useState(null); // { material }
  const [deleteReason, setDeleteReason] = useState('');
  const [deleteRequestSuccess, setDeleteRequestSuccess] = useState('');

  const handleDeleteClick = (m) => {
    if (isAdmin) {
      setConfirmModal({
        message: `Are you sure you want to delete the material "${m.name}"? This action is permanent.`,
        isDanger: true,
        onConfirm: () => onDeleteMaterial(m.id)
      });
    } else {
      setDeleteRequestModal(m);
      setDeleteReason('');
      setValidationError('');
    }
  };

  const handleSubmitDeleteRequest = () => {
    if (!deleteReason.trim()) {
      setValidationError('Please provide a reason for deletion.');
      return;
    }
    if (onSubmitApproval) {
      onSubmitApproval('material_delete', {
        materialId: deleteRequestModal.id,
        materialName: deleteRequestModal.name,
        reason: deleteReason.trim()
      }, currentUser);
    }
    setDeleteRequestModal(null);
    setDeleteReason('');
    setValidationError('');
    setDeleteRequestSuccess(`Delete request for "${deleteRequestModal.name}" has been submitted for Admin approval.`);
    setTimeout(() => setDeleteRequestSuccess(''), 6000);
  };

  // Traceability Modal State & Handlers
  const [traceModalData, setTraceModalData] = useState(null); // { material, traceInfo, loading }
  const [traceActiveTab, setTraceActiveTab] = useState('statement'); // 'statement' | 'packets' | 'lifecycle'
  const [traceLedgerSubTab, setTraceLedgerSubTab] = useState('all'); // 'all' | 'inward' | 'issue' | 'transfer'
  const [traceSearch, setTraceSearch] = useState('');
  const [traceSort, setTraceSort] = useState('newest'); // 'newest' | 'oldest'

  // Close Trace Modal on ESC
  useEffect(() => {
    if (!traceModalData) return;
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') setTraceModalData(null);
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [traceModalData]);

  const formatIssueDateTime = (iss) => {
    if (!iss) return { datePart: 'N/A', timePart: '' };
    const rawDate = String(iss.date || '').trim();

    // Check if rawDate already contains date and time (e.g. "05/11/2026, 06:03 pm" or "14/11/2026 11:18")
    const dtMatch = rawDate.match(/^(\d{1,4}[/-]\d{1,2}[/-]\d{1,4})(?:[,\s]+(\d{1,2}:\d{2}(?::\d{2})?(?:\s*[AaPp][Mm])?))?/);
    if (dtMatch && dtMatch[2]) {
      return {
        datePart: dtMatch[1],
        timePart: dtMatch[2]
      };
    }

    // If timestamp is available
    if (iss.timestamp && typeof iss.timestamp === 'number') {
      const d = new Date(iss.timestamp);
      if (!isNaN(d.getTime())) {
        const datePart = d.toLocaleDateString('en-GB'); // DD/MM/YYYY
        const hr = d.getHours();
        const min = d.getMinutes();
        if (hr !== 0 || min !== 0) {
          const timePart = d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true });
          return { datePart, timePart };
        }
        return { datePart: rawDate || datePart, timePart: '' };
      }
    }

    return { datePart: rawDate || 'N/A', timePart: '' };
  };

  const handleOpenTraceability = async (material) => {
    setTraceModalData({ material, traceInfo: null, loading: true });
    setTraceActiveTab('statement');
    setTraceLedgerSubTab('all');
    setTraceSearch('');
    setTraceSort('newest');

    try {
      const backendUrl = getBackendUrl();
      const targetQuery = material.itemCode || material.id || material.name;
      const [icRes, wcRes, issRes, trRes, traceRes] = await Promise.all([
        fetch(`${backendUrl}/api/item-codes`).catch(() => null),
        fetch(`${backendUrl}/api/weight-capture`).catch(() => null),
        fetch(`${backendUrl}/api/issue-logs`).catch(() => null),
        fetch(`${backendUrl}/api/transfers`).catch(() => null),
        fetch(`${backendUrl}/api/materials/traceability?query=${encodeURIComponent(targetQuery)}&itemCode=${encodeURIComponent(material.itemCode || '')}&id=${encodeURIComponent(material.id || '')}`).catch(() => null)
      ]);

      let itemCodesList = [];
      if (icRes && icRes.ok) {
        try {
          const icData = await icRes.json();
          itemCodesList = icData.success && Array.isArray(icData.data) ? icData.data : (Array.isArray(icData) ? icData : []);
        } catch (_) { }
      }

      let rawWeightCaptures = [];
      if (wcRes && wcRes.ok) {
        try {
          const wData = await wcRes.json();
          rawWeightCaptures = wData.success && Array.isArray(wData.data) ? wData.data : (Array.isArray(wData) ? wData : []);
        } catch (_) { }
      }

      let allIssueLogs = [];
      if (issRes && issRes.ok) {
        try {
          const iData = await issRes.json();
          allIssueLogs = Array.isArray(iData) ? iData : (iData.data || []);
        } catch (_) { }
      }
      if (!allIssueLogs.length && Array.isArray(issueLogs) && issueLogs.length > 0) {
        allIssueLogs = issueLogs;
      }

      let rawTransfers = [];
      if (trRes && trRes.ok) {
        try {
          const tData = await trRes.json();
          rawTransfers = Array.isArray(tData) ? tData : (tData.data || []);
        } catch (_) { }
      }

      let traceBackendData = null;
      if (traceRes && traceRes.ok) {
        try {
          traceBackendData = await traceRes.json();
        } catch (_) { }
      }

      // Match Item Code record strictly by ST / MT code first (never mix different ST IDs with same name)
      const mItemCode = String(material.itemCode || '').trim();
      const mId = String(material.id || '').trim();
      const mName = String(material.name || '').trim();

      const matchedItemCode = itemCodesList.find(ic => {
        const icCode = String(ic.item_code || '').trim().toLowerCase();
        const icMt = String(ic.mt_code || '').trim().toLowerCase();
        if (mItemCode && icCode === mItemCode.toLowerCase()) return true;
        if (mId && (icCode === mId.toLowerCase() || icMt === mId.toLowerCase())) return true;
        return false;
      }) || (!mItemCode && !mId ? itemCodesList.find(ic => {
        const icName = String(ic.item_name || '').trim().toLowerCase();
        return Boolean(mName && icName && icName === mName.toLowerCase());
      }) : null);

      const code = matchedItemCode?.item_code || mItemCode || (mId.toUpperCase().startsWith('ST') ? mId : '');
      const mt = matchedItemCode?.mt_code || (mId.toUpperCase().startsWith('M') ? mId : (material.legacyCode || ''));
      const name = matchedItemCode?.item_name || mName;
      const uom = matchedItemCode?.uom || material.unit || 'Pcs';

      const norm = (val) => String(val || '').trim().toLowerCase();
      const normCode = norm(code);
      const normMt = norm(mt);
      const normMatId = norm(mId);
      const normName = norm(name);

      const isRecordMatchByStId = (recCode, recMatId, recName) => {
        const c = norm(recCode);
        const mid = norm(recMatId);
        const rName = norm(recName);

        if (normCode && (c === normCode || mid === normCode)) return true;
        if (normMt && (c === normMt || mid === normMt)) return true;
        if (normMatId && (c === normMatId || mid === normMatId)) return true;

        // If this material has an ST ID, never match records that belong to a different ST ID or only share the same name
        if (normCode) {
          return false;
        }

        // Only for legacy materials without any ST ID: allow name match if record also has no ST code
        const hasRecCode = Boolean(c || mid);
        if (!hasRecCode && normName && rName && rName === normName) return true;
        return false;
      };

      // 1. Inwards Matching (strictly by ST ID / MT Code / Material ID)
      const matchedInwards = rawWeightCaptures.filter(w =>
        isRecordMatchByStId(w.itemCode, w.materialCode || w.materialId, w.materialName)
      );

      // 2. Issues & Returns Matching (strictly by ST ID / MT Code / Material ID)
      const matchedIssues = [];
      allIssueLogs.forEach(log => {
        let matItems = [];
        try {
          matItems = typeof log.materials === 'string' ? JSON.parse(log.materials) : (log.materials || []);
        } catch (_) { matItems = []; }

        matItems.forEach(m => {
          const isMatch = isRecordMatchByStId(m.itemCode, m.materialId || m.materialCode, m.name || m.materialName);

          if (isMatch) {
            const isRet = log.isReturn === true || log.isReturn === 1 || String(log.isReturn).toLowerCase() === 'true';
            const qVal = Number(m.qty != null ? m.qty : m.totalRequired) || 0;
            matchedIssues.push({
              issueId: log.id,
              lotId: log.lotId || 'N/A',
              isReissue: Boolean(log.isReissue),
              isReturn: isRet,
              qtyIssued: qVal,
              unit: m.unit || uom,
              bomItemName: m.bomItemName || log.category || 'Accessory',
              personName: log.personName || 'Store Staff',
              receiverName: log.receiverName || '',
              receiverDept: log.receiverDept || '',
              date: log.date || 'N/A',
              timestamp: parseToDateObject(log.date || log.timestamp || log.createdAt).getTime(),
              createdAt: log.createdAt || log.timestamp,
              slipNo: log.slipNo || '',
              issueType: log.category || (log.id && String(log.id).startsWith('WO-') ? 'Without BOM Issue' : 'BOM Lot Issue'),
              remarks: log.remarks || '',
              matchedMaterial: m
            });
          }
        });
      });

      // 3. Location Transfers Matching (strictly by ST ID / MT Code / Material ID)
      const matchedTransfers = rawTransfers.filter(t =>
        isRecordMatchByStId(t.itemCode, t.materialCode || t.materialId, t.materialName)
      );

      // ── Build Unified Transaction Statement / Ledger ─────────────────────────────
      const txList = [];

      // A. Inward Receipts
      matchedInwards.forEach(w => {
        const dObj = parseToDateObject(w.capturedAt || w.date || w.createdAt);
        txList.push({
          id: `IN-${w.id || Math.random()}`,
          rawId: w.id,
          txType: 'inward',
          badgeColor: 'var(--success, #10b981)',
          badgeBg: 'var(--success-light, #ecfdf5)',
          typeLabel: 'Inward Receipt',
          date: formatLedgerDateTime(w.capturedAt || w.date || w.createdAt),
          dateObj: dObj,
          refNo: w.invoiceNo && w.invoiceNo !== 'N/A' ? `Inv: ${w.invoiceNo}` : (w.poNumber && w.poNumber !== 'N/A' ? `PO: ${w.poNumber}` : `Inward #${w.id || 'N/A'}`),
          poNumber: w.poNumber || '—',
          invoiceNo: w.invoiceNo || '—',
          source: w.supplier || w.vendor || 'Vendor / Supplier',
          destination: w.storeLocation || material.location || 'Main Store',
          inwardQty: Number(w.pieces) || 0,
          outwardQty: 0,
          uom: w.unit || uom,
          weightKg: Number(w.netWeightKg || w.grossWeightKg) || 0,
          packets: Number(w.packets) || 1,
          operator: w.storeIncharge || 'Store Operator',
          mode: (w.entryMode === 'Manual' || w.entryMode === 'Manually' || w.status === 'Manual' || w.status === 'Manually') ? 'Manual Entry' : 'Weight Scale',
          remarks: w.remarks || `Inward received at ${w.storeLocation || material.location || 'Main Store'}`
        });
      });

      // B. Outward Issues & Returns
      matchedIssues.forEach(log => {
        const dObj = parseToDateObject(log.date || log.timestamp || log.createdAt);
        const isRet = log.isReturn === true;
        const qVal = Number(log.qtyIssued) || 0;
        const receiverStr = log.receiverName || log.personName || '';
        txList.push({
          id: `ISS-${log.issueId}-${log.lotId || ''}-${qVal}`,
          rawId: log.issueId,
          txType: isRet ? 'return' : 'issue',
          badgeColor: isRet ? 'var(--accent-color, #0284c7)' : 'var(--danger, #ef4444)',
          badgeBg: isRet ? 'var(--accent-light, #e0f2fe)' : 'var(--danger-light, #fef2f2)',
          typeLabel: isRet ? 'Material Return' : 'Store Issue',
          date: formatLedgerDateTime(log.date || log.timestamp || log.createdAt),
          dateObj: dObj,
          refNo: `Lot #${log.lotId || 'N/A'}`,
          poNumber: '—',
          invoiceNo: '—',
          source: isRet ? (log.receiverDept || 'Cutting') : (material.location || 'Main Store'),
          destination: isRet ? (material.location || 'Main Store') : `${log.receiverDept || 'Cutting Dept'}${receiverStr ? ` (${receiverStr})` : ''}`,
          inwardQty: isRet ? qVal : 0,
          outwardQty: isRet ? 0 : qVal,
          uom: log.unit || uom,
          weightKg: 0,
          packets: 0,
          operator: log.personName || 'Store Incharge',
          mode: log.slipNo ? `Slip: ${log.slipNo}` : (log.issueType || 'BOM Lot Issue'),
          remarks: log.remarks || (isRet ? `Leftovers returned from Lot #${log.lotId}` : `Issued for Lot #${log.lotId} manufacturing`)
        });
      });

      // C. Transfers
      matchedTransfers.forEach(t => {
        const dObj = parseToDateObject(t.transferredAt || t.date || t.timestamp);
        txList.push({
          id: `TR-${t.id || Math.random()}`,
          rawId: t.id,
          txType: 'transfer',
          badgeColor: '#8b5cf6',
          badgeBg: 'rgba(139, 92, 246, 0.1)',
          typeLabel: 'Bin Transfer',
          date: formatLedgerDateTime(t.transferredAt || t.date || t.timestamp),
          dateObj: dObj,
          refNo: `Transfer #${t.id || 'N/A'}`,
          poNumber: '—',
          invoiceNo: '—',
          source: t.fromLocation || 'Store',
          destination: t.toLocation || 'Rack Bin',
          inwardQty: 0,
          outwardQty: 0,
          transferQty: Number(t.quantity || t.qty) || 1,
          uom: 'Packets',
          weightKg: 0,
          packets: Number(t.quantity || t.qty) || 1,
          operator: t.transferredBy || t.operator || 'Admin',
          mode: 'Internal Relocation',
          remarks: `Relocated from ${t.fromLocation || 'Store'} to ${t.toLocation}`
        });
      });

      // Sort ascending chronologically to compute accurate running balance
      txList.sort((a, b) => a.dateObj.getTime() - b.dateObj.getTime());

      let running = 0;
      txList.forEach((tx, idx) => {
        running += (tx.inwardQty || 0) - (tx.outwardQty || 0);
        tx.runningBalance = running;
        tx.slNo = idx + 1;
      });

      // Summary KPIs
      const totalInwardPieces = matchedInwards.reduce((s, c) => s + (Number(c.pieces) || 0), 0);
      const totalInwardKg = matchedInwards.reduce((s, c) => s + (Number(c.netWeightKg || c.grossWeightKg) || 0), 0);
      const totalInwardPackets = matchedInwards.reduce((s, c) => s + (Number(c.packets) || 1), 0);
      const totalIssuedPieces = matchedIssues.filter(i => !i.isReturn).reduce((sum, i) => sum + (Number(i.qtyIssued) || 0), 0);
      const totalReturnedPieces = matchedIssues.filter(i => i.isReturn).reduce((sum, i) => sum + (Number(i.qtyIssued) || 0), 0);
      const totalTransferredPkts = matchedTransfers.reduce((s, t) => s + (Number(t.quantity || t.qty) || 1), 0);

      const primaryRecord = traceBackendData?.data?.[0] || null;

      const traceInfoToUse = {
        material: {
          ...material,
          itemCode: code,
          id: material.id || code,
          name: name,
          brand: matchedItemCode?.brand || material.brand || getMaterialBrand(material),
          vendor: matchedItemCode?.vendor || material.vendor || '—',
          unit: uom,
          rate: matchedItemCode?.rate || material.rate || 0,
          category: matchedItemCode?.category || material.category || 'Accessories',
          location: material.location || (matchedInwards[0]?.storeLocation) || 'Main Store',
          stock: Number(material.stock) != null ? Number(material.stock) : Math.max(0, totalInwardPieces - totalIssuedPieces + totalReturnedPieces)
        },
        captures: matchedInwards,
        issues: matchedIssues,
        transfers: matchedTransfers,
        packets: primaryRecord?.packets || [],
        scans: primaryRecord?.scans || [],
        transactions: txList,
        totalInwardPieces,
        totalInwardKg,
        totalInwardPackets,
        totalIssuedPieces,
        totalReturnedPieces,
        totalTransferredPkts,
        currentStock: Number(material.stock) || 0,
        packetsCount: primaryRecord?.packetsCount || Math.max(1, totalInwardPackets),
        primaryBarcode: code || material.id
      };

      setTraceModalData({ material: traceInfoToUse.material, traceInfo: traceInfoToUse, loading: false });
    } catch (err) {
      console.warn("Failed to load material traceability:", err);
      setTraceModalData({
        material,
        traceInfo: {
          material,
          captures: [],
          issues: [],
          transfers: [],
          packets: [],
          scans: [],
          transactions: [],
          totalInwardPieces: 0,
          totalInwardKg: 0,
          totalInwardPackets: 0,
          totalIssuedPieces: 0,
          totalReturnedPieces: 0,
          totalTransferredPkts: 0,
          currentStock: Number(material.stock) || 0,
          packetsCount: 1,
          primaryBarcode: material.id
        },
        loading: false
      });
    }
  };

  // Filtered detail transactions for the Traceability Ledger
  const filteredTraceTransactions = useMemo(() => {
    if (!traceModalData?.traceInfo?.transactions) return [];
    let list = [...traceModalData.traceInfo.transactions];

    // Sub-tab filter
    if (traceLedgerSubTab === 'inward') {
      list = list.filter(t => t.txType === 'inward' || t.txType === 'return');
    } else if (traceLedgerSubTab === 'issue') {
      list = list.filter(t => t.txType === 'issue');
    } else if (traceLedgerSubTab === 'transfer') {
      list = list.filter(t => t.txType === 'transfer');
    }

    // Search query
    if (traceSearch && traceSearch.trim()) {
      const q = traceSearch.toLowerCase().trim();
      list = list.filter(t =>
        (t.refNo || '').toLowerCase().includes(q) ||
        (t.source || '').toLowerCase().includes(q) ||
        (t.destination || '').toLowerCase().includes(q) ||
        (t.operator || '').toLowerCase().includes(q) ||
        (t.mode || '').toLowerCase().includes(q) ||
        (t.remarks || '').toLowerCase().includes(q) ||
        (t.date || '').toLowerCase().includes(q)
      );
    }

    // Sort order
    if (traceSort === 'newest') {
      list.sort((a, b) => b.dateObj.getTime() - a.dateObj.getTime());
    } else {
      list.sort((a, b) => a.dateObj.getTime() - b.dateObj.getTime());
    }

    return list;
  }, [traceModalData, traceLedgerSubTab, traceSearch, traceSort]);

  const handlePrintSinglePacket = (material, packet) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    const barcodeText = material.itemCode || packet.barcode || material.id || 'MT1000';
    const locationText = packet.location || getPacketLocationForMaterial(material, packet.packetNo || 1) || material.location || 'Main Store';
    const poNumberText = material.poNumber || material.po || material.poNo || material.billNo || material.invoiceNo || 'N/A';
    const dateTimeText = formatDateTime(material.createdAt || material.inwardDate || material.date);
    const receivedByText = material.receivedBy || material.storeIncharge || material.operator || currentUser?.name || currentUser?.username || 'Paras';
    const totalPackets = Math.max(1, parseInt(material.packets || 1, 10));
    const pktQty = Math.round((Number(material.stock || 0) / totalPackets) * 100) / 100;
    const qtyText = `${pktQty} ${material.unit || 'Pcs'}`;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Barcode Label - ${barcodeText}</title>
        <style>
          @page { size: 100mm 70mm; margin: 3mm; }
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; margin: 0; padding: 6px; color: #000; }
          .label-card { border: 2px solid #000; padding: 10px; border-radius: 4px; }
          .grid-table { width: 100%; border-collapse: collapse; font-size: 11px; margin-bottom: 8px; border: 1.5px solid #000; }
          .grid-table td { border: 1px solid #333; padding: 4px 6px; }
          .grid-table td.lbl { background: #f4f4f4; font-weight: bold; width: 38%; }
          .grid-table td.val { font-weight: bold; }
          .barcode-box { margin: 6px 0; font-family: monospace; font-size: 14px; font-weight: bold; letter-spacing: 2px; border: 1px solid #000; padding: 6px; background: #fafafa; text-align: center; }
        </style>
      </head>
      <body>
        <div class="label-card">
          <table class="grid-table">
            <tr><td class="lbl">BARCODE ID</td><td class="val" style="font-family: monospace;">${barcodeText}</td></tr>
            <tr><td class="lbl">MAT NAME</td><td class="val">${material.name || material.materialName || 'MT'}</td></tr>
            <tr><td class="lbl">PO NO</td><td class="val">${poNumberText}</td></tr>
            <tr><td class="lbl">QUANTITY</td><td class="val">${qtyText}</td></tr>
            <tr><td class="lbl">LOCATION</td><td class="val">📍 ${locationText}</td></tr>
            <tr><td class="lbl">DATE & TIME</td><td class="val">${dateTimeText}</td></tr>
            <tr><td class="lbl">RECEIVED BY</td><td class="val">${receivedByText}</td></tr>
          </table>
          <div class="barcode-box">
            <div>||||| | |||| ||||| ||| | ||| |||||</div>
            <div style="font-family: monospace; font-size: 13px; font-weight: bold; margin-top: 2px;">${barcodeText}</div>
          </div>
        </div>
        <script>window.onload = () => { window.print(); window.close(); };</script>
      </body>
      </html>
    `);
    printWindow.document.close();
  };

  const handlePrintTraceReport = (material, traceInfo) => {
    const printWindow = window.open('', '_blank');
    if (!printWindow) return;
    const captures = traceInfo?.captures || [];
    const issues = traceInfo?.issues || [];
    const transfers = traceInfo?.transfers || [];
    const matImg = material.imageUrl || material.image || material.photo || material.photoUrl;
    const cleanImgUrl = matImg ? getCleanImageUrl(matImg) : null;

    printWindow.document.write(`
      <!DOCTYPE html>
      <html>
      <head>
        <title>Material Traceability Report - ${material.name}</title>
        <style>
          @page { size: A4; margin: 0mm; }
          body { font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, sans-serif; color: #111; padding: 14mm; margin: 0; line-height: 1.4; }
          .header-box { border-bottom: 2px solid #000; padding-bottom: 8px; margin-bottom: 15px; display: flex; justify-content: space-between; align-items: flex-end; }
          h2 { margin: 0; font-size: 18px; text-transform: uppercase; }
          table { width: 100%; border-collapse: collapse; margin-top: 10px; font-size: 11px; }
          th, td { border: 1px solid #000; padding: 6px; text-align: left; }
          th { background-color: #f3f4f6; }
          .section-title { font-size: 13px; font-weight: bold; margin-top: 18px; margin-bottom: 4px; text-transform: uppercase; border-left: 3px solid #000; padding-left: 6px; }
          .grid { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 12px; }
          .card { border: 1px solid #000; padding: 8px; border-radius: 4px; text-align: center; }
          .card-val { font-size: 16px; font-weight: bold; }
          .card-lbl { font-size: 10px; text-transform: uppercase; color: #555; }
          .sig-row { display: flex; justify-content: space-between; margin-top: 35px; font-size: 11px; }
          .sig-box { border-top: 1.5px solid #000; width: 180px; text-align: center; padding-top: 4px; font-weight: bold; }
          img { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        </style>
      </head>
      <body>
        <div class="header-box">
          <div style="display: flex; align-items: center; gap: 12px;">
            ${cleanImgUrl ? `<img src="${cleanImgUrl}" style="width: 48px; height: 48px; object-fit: cover; border-radius: 4px; border: 1px solid #000; flex-shrink: 0;" />` : ''}
            <div>
              <h2>Garment PDMS — Material Lifecycle & Traceability Audit</h2>
              <div style="font-size: 11px; color: #555;">Item Code: <strong>${material.itemCode || material.id}</strong> • Material: <strong>${material.name}</strong> • Brand: <strong>${getMaterialBrand(material)}</strong> (${material.category})</div>
            </div>
          </div>
          <div style="text-align: right; font-size: 10.5px;">
            <div>Generated: ${new Date().toLocaleString()}</div>
            <div>Storage Location: <strong>${material.location || 'Main Store'}</strong></div>
          </div>
        </div>

        <div class="grid">
          <div class="card"><div class="card-val">${traceInfo?.totalInwardPieces || 0} ${material.unit}</div><div class="card-lbl">Total Inward Qty</div></div>
          <div class="card"><div class="card-val">${traceInfo?.totalIssuedPieces || 0} ${material.unit}</div><div class="card-lbl">Total Issued to Lots</div></div>
          <div class="card"><div class="card-val">${traceInfo?.totalReturnedPieces || 0} ${material.unit}</div><div class="card-lbl">Total Returned Qty</div></div>
          <div class="card"><div class="card-val" style="color: #047857;">${material.stock} ${material.unit}</div><div class="card-lbl">Live In-Stock Balance</div></div>
        </div>

        <div class="section-title">1. Inward Weighbridge Receipts History</div>
        <table>
          <thead>
            <tr><th># Capture</th><th>Date</th><th>Invoice / Bill No</th><th>Supplier</th><th>Gross / Net Wt</th><th>Pieces</th><th>Rack Slot</th><th>Approval</th></tr>
          </thead>
          <tbody>
            ${captures.length === 0 ? '<tr><td colspan="8" style="text-align:center;">No inward captures logged</td></tr>' : captures.map(c => `
              <tr>
                <td>${c.itemCode || c.barcodeId || c.materialCode || c.id}</td>
                <td>${c.capturedAt ? new Date(c.capturedAt).toLocaleDateString('en-GB') : (c.date || 'N/A')}</td>
                <td>${c.invoiceNo || 'N/A'} (PO: ${c.poNumber || 'N/A'})</td>
                <td>${c.supplier || 'N/A'}</td>
                <td>${c.grossWeightKg || 0} kg / ${c.netWeightKg || 0} kg</td>
                <td><strong>${c.pieces} pcs</strong> (${c.packets || 1} pkts)</td>
                <td>${c.storeLocation || 'Main Store'}</td>
                <td>${c.approvalStatus || 'Approved'}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <div class="section-title">2. Cutting Lot Issuance & Production Consumption (Latest on Top)</div>
        <table>
          <thead>
            <tr><th>#</th><th>Date & Time</th><th>Quantity Issued</th><th>Lot #</th><th>Issue ID / Slip</th><th>Channel</th><th>Garment Style</th><th>Issued To</th><th>Supervisor</th><th>Remarks</th></tr>
          </thead>
          <tbody>
            ${issues.length === 0 ? '<tr><td colspan="10" style="text-align:center;">No production issues recorded yet</td></tr>' : issues.map((i, idx) => `
              <tr>
                <td style="text-align:center;">${idx === 0 ? '<strong>#1 LATEST</strong>' : (idx + 1)}</td>
                <td><strong>${i.date}</strong></td>
                <td style="color:${i.isReturn ? '#047857' : '#b45309'}; font-weight:bold;">${i.isReturn ? `+${i.qtyIssued} (Return)` : `-${i.qtyIssued}`} ${i.unit}</td>
                <td><strong>${String(i.lotId).startsWith('Lot') ? i.lotId : `Lot #${i.lotId}`}</strong></td>
                <td>${i.issueId}</td>
                <td>${i.issueType || 'Floor Issue'}</td>
                <td>${i.garmentType || 'Garment'} ${i.style ? `(${i.style})` : ''}</td>
                <td>${i.receiverName || i.personName || '—'}</td>
                <td>${i.supervisor || '—'}</td>
                <td>${i.remarks || '—'}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <div class="section-title">3. Warehouse Rack Transfers & Movement</div>
        <table>
          <thead>
            <tr><th># Transfer</th><th>From Location</th><th>To Location</th><th>Quantity</th><th>Operator</th><th>Date</th></tr>
          </thead>
          <tbody>
            ${transfers.length === 0 ? '<tr><td colspan="6" style="text-align:center;">No internal transfers recorded</td></tr>' : transfers.map(t => `
              <tr>
                <td>#${t.id}</td>
                <td>${t.fromLocation}</td>
                <td><strong>${t.toLocation}</strong></td>
                <td>${t.quantity} (${t.transferType || 'packet'})</td>
                <td>${t.operator || 'Admin'}</td>
                <td>${t.transferredAt ? new Date(t.transferredAt).toLocaleDateString('en-GB') : 'N/A'}</td>
              </tr>
            `).join('')}
          </tbody>
        </table>

        <div class="sig-row">
          <div class="sig-box">Store In-Charge Signature</div>
          <div class="sig-box">Production Supervisor Signature</div>
          <div class="sig-box">Admin / Quality Auditor</div>
        </div>

        <script>window.onload = () => { window.print(); window.close(); };</script>
      </body>
      </html>
    `);
    printWindow.document.close();
  };

  // WebSocket print service connection state
  const [printServiceStatus, setPrintServiceStatus] = useState('disconnected');
  const [printerName, setPrinterName] = useState('');
  const wsRef = useRef(null);

  const connectRef = useRef(null);

  useEffect(() => {
    let active = true;
    let socket = null;
    let reconnectTimeout = null;
    let retries = 0;
    const maxRetries = 1; // Try initial connect; if daemon is offline, do not keep spamming

    const connect = () => {
      if (!active) return;
      setPrintServiceStatus('connecting');

      try {
        socket = new WebSocket('ws://localhost:8765');
        wsRef.current = socket;

        socket.onopen = () => {
          if (!active) return;
          retries = 0;
          socket.send(JSON.stringify({
            type: 'auth',
            token: 'fabric-print-secret-key-2024'
          }));
          setPrintServiceStatus('connected');
        };

        socket.onclose = () => {
          if (!active) return;
          setPrintServiceStatus('disconnected');
          retries++;
          if (retries < maxRetries) {
            reconnectTimeout = setTimeout(connect, 10000);
          }
        };

        socket.onerror = () => {
          if (!active) return;
          setPrintServiceStatus('disconnected');
        };

        socket.onmessage = (e) => {
          if (!active) return;
          try {
            const res = JSON.parse(e.data);
            if (res.type === 'auth_success') {
              socket.send(JSON.stringify({ type: 'status' }));
            } else if (res.type === 'status') {
              setPrinterName(res.printerName || 'USB Printer');
            }
          } catch (err) {
            // Ignore parse errors
          }
        };
      } catch (err) {
        setPrintServiceStatus('disconnected');
      }
    };

    connect();
    connectRef.current = () => {
      retries = 0;
      connect();
    };

    return () => {
      active = false;
      if (socket) socket.close();
      if (reconnectTimeout) clearTimeout(reconnectTimeout);
    };
  }, []);

  const parseLocationString = (locStr) => {
    if (!locStr) return { mode: 'same', groups: [] };
    if (locStr.includes('pkt') || locStr.includes('pkt')) {
      const parts = locStr.split(',');
      const groups = [];
      parts.forEach(p => {
        const match = p.match(/^\s*(.+?)\s*\((\d+)\s*pkts?\)\s*$/i);
        if (match) {
          groups.push({
            location: match[1],
            count: parseInt(match[2], 10)
          });
        }
      });
      if (groups.length > 0) {
        return { mode: 'multiple', groups };
      }
    }
    return { mode: 'same', groups: [] };
  };

  const [materialPackets, setMaterialPackets] = useState({});
  const [materialLocationModes, setMaterialLocationModes] = useState({});
  const [materialLocationGroups, setMaterialLocationGroups] = useState({});
  const [saveStatus, setSaveStatus] = useState({}); // { [matId]: 'saving' | 'saved' | 'error' | null }

  // Auto-populate location assignment modes and groups when material is expanded
  useEffect(() => {
    if (!expandedMaterialId) return;
    const m = materials.find(x => x.id === expandedMaterialId);
    if (!m) return;

    if (materialLocationModes[m.id] === undefined) {
      const parsed = parseLocationString(m.location);
      setMaterialLocationModes(prev => ({ ...prev, [m.id]: parsed.mode }));
      if (parsed.mode === 'multiple') {
        setMaterialLocationGroups(prev => ({ ...prev, [m.id]: parsed.groups }));
      } else {
        setMaterialLocationGroups(prev => ({ ...prev, [m.id]: [] }));
      }
    }
  }, [expandedMaterialId, materials, materialLocationModes]);

  const handleSaveLocationSetup = (material) => {
    setSaveStatus(prev => ({ ...prev, [material.id]: 'saving' }));

    const mode = materialLocationModes[material.id] || 'same';
    let finalLocation = material.location || 'Main Store';
    const totalPackets = Math.max(1, parseInt(materialPackets[material.id] ?? material.packets ?? 1, 10));

    if (mode === 'multiple') {
      const groups = materialLocationGroups[material.id] || [];
      const parts = groups
        .filter(g => g.location.trim() && parseInt(g.count, 10) > 0)
        .map(g => `${g.location.trim()} (${g.count} pkt${parseInt(g.count, 10) > 1 ? 's' : ''})`);
      if (parts.length > 0) {
        finalLocation = parts.join(', ');
      }
    }

    const updatedMaterial = {
      ...material,
      location: finalLocation,
      packets: totalPackets
    };

    const handleSuccess = () => {
      setSaveStatus(prev => ({ ...prev, [material.id]: 'saved' }));
      setTimeout(() => {
        setSaveStatus(prev => ({ ...prev, [material.id]: null }));
      }, 2000);
    };

    const handleError = () => {
      setSaveStatus(prev => ({ ...prev, [material.id]: 'error' }));
      setTimeout(() => {
        setSaveStatus(prev => ({ ...prev, [material.id]: null }));
      }, 2000);
    };

    if (onUpdateMaterial) {
      onUpdateMaterial(updatedMaterial)
        .then(() => handleSuccess())
        .catch(() => handleSuccess()); // fallback for non-promise responses
    } else {
      fetch(`${getBackendUrl()}/api/materials/${material.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedMaterial)
      })
        .then(r => {
          if (r.ok) handleSuccess();
          else handleError();
        })
        .catch(() => handleError());
    }
  };

  const getPacketLocationForMaterial = (m, packetNo) => {
    const mode = materialLocationModes[m.id] || 'same';
    const groups = materialLocationGroups[m.id] || [];
    const baseLoc = (m.location && m.location !== 'Default')
      ? m.location
      : ((m.storeLocation && m.storeLocation !== 'Default')
        ? m.storeLocation
        : ((m.color && m.color !== 'Default') ? m.color : 'Main Store'));

    if (mode === 'same' || groups.length === 0) {
      return baseLoc;
    }
    let offset = 0;
    for (const group of groups) {
      const cnt = parseInt(group.count, 10) || 0;
      if (packetNo > offset && packetNo <= offset + cnt) {
        return group.location?.trim() || baseLoc;
      }
      offset += cnt;
    }
    return baseLoc;
  };

  const getMaterialBarcodes = (m) => {
    // Generate barcodes according to Item Code (ST Code): all packets have the ST Code barcode (e.g. ST00561)
    const packetsCount = Math.max(1, parseInt(materialPackets[m.id] ?? m.packets ?? 1, 10));
    const generated = [];
    const stCode = m.itemCode || m.id;
    for (let i = 1; i <= packetsCount; i++) {
      generated.push(stCode);
    }
    return generated;
  };

  const sendDirectMachinePrint = (material, totalPkts = 1, customFields = {}) => {
    const pkts = Math.max(1, totalPkts);
    const d = new Date();
    let hours = d.getHours();
    const mins = String(d.getMinutes()).padStart(2, '0');
    const ampm = hours >= 12 ? 'PM' : 'AM';
    hours = hours % 12 || 12;
    const printDate =
      String(d.getDate()).padStart(2, '0') + '-' +
      String(d.getMonth() + 1).padStart(2, '0') + '-' +
      d.getFullYear() + ' ' +
      String(hours).padStart(2, '0') + ':' + mins + ' ' + ampm;

    setPrintStatus({
      type: 'info',
      message: `🖨️ Connecting to Machine Thermal Printer for ${material.name} (${pkts} sticker${pkts > 1 ? 's' : ''})...`
    });

    try {
      const pws = new WebSocket('ws://localhost:8765');
      let nextPkt = 1;

      const sendNext = () => {
        if (nextPkt > pkts) {
          setPrintStatus({
            type: 'success',
            message: `✅ Successfully sent ${pkts} sticker(s) directly to Machine Printer!`
          });
          setTimeout(() => setPrintStatus(null), 5000);
          pws.close();
          return;
        }

        const pktLoc = getPacketLocationForMaterial(material, nextPkt);
        const pktBarcodeId = material.itemCode || material.id;
        const pktQty = Math.round((Number(material.stock || 0) / pkts) * 100) / 100;
        const qtyFormatted = `${pktQty} ${material.unit || 'Pcs'}`;
        const poNumberVal = customFields.poNumber || material.poNumber || material.po || material.poNo || material.billNo || material.invoiceNo || 'N/A';
        const receivedByVal = customFields.receivedBy || material.receivedBy || material.storeIncharge || material.operator || currentUser?.name || currentUser?.username || 'Paras';

        const payload = {
          type: 'print_accessory',
          data: {
            cmp: customFields.supplier || material.supplier || 'MH STORE',
            materialName: material.name || material.materialName || 'MT',
            materialCode: material.itemCode || material.id,
            category: material.category || 'Accessory',
            shade: material.color || 'Default',
            weight: qtyFormatted,
            pieces: String(pktQty),
            quantity: qtyFormatted,
            totalQty: `${material.stock || pktQty} ${material.unit || 'Pcs'}`,
            unit: material.unit || 'Pcs',
            location: pktLoc || material.location || 'Main Store',
            date: printDate,
            printDate: printDate,
            poNumber: poNumberVal,
            billNo: customFields.invoiceNo || material.invoiceNo || material.billNo || 'N/A',
            lotNo: material.itemCode || material.id,
            operator: receivedByVal,
            receivedBy: receivedByVal,
            authorized: receivedByVal,
            packetNo: nextPkt,
            totalPackets: pkts,
            barcodeId: pktBarcodeId
          }
        };

        setPrintStatus({
          type: 'info',
          message: `🖨️ Direct printing sticker ${nextPkt} of ${pkts} on machine (${material.itemCode || material.id})...`
        });

        pws.send(JSON.stringify(payload));
        nextPkt++;
      };

      pws.onopen = () => {
        pws.send(JSON.stringify({ type: 'auth', token: 'fabric-print-secret-key-2024' }));
      };

      pws.onmessage = (ev) => {
        try {
          const msg = JSON.parse(ev.data);
          if (msg.type === 'auth_success') {
            sendNext();
          } else if (msg.type === 'print_accessory_result' || msg.type === 'print_result') {
            if (msg.success !== false) {
              if (nextPkt > pkts) {
                setPrintStatus({
                  type: 'success',
                  message: `✅ All ${pkts} sticker(s) printed directly on machine!`
                });
                setTimeout(() => setPrintStatus(null), 5000);
                pws.close();
              } else {
                sendNext();
              }
            } else {
              setPrintStatus({
                type: 'error',
                message: `⚠️ Sticker ${msg.packetNo || ''} warning: ${msg.message || 'Check printer'}`
              });
              sendNext();
            }
          } else if (msg.type === 'auth_failed' || msg.type === 'error') {
            setPrintStatus({
              type: 'error',
              message: `❌ Python Print Service: ${msg.message}`
            });
            pws.close();
          }
        } catch (e) {
          sendNext();
        }
      };

      pws.onerror = () => {
        setPrintStatus({
          type: 'error',
          message: `⚠️ Python Print Service is offline on ws://localhost:8765. Please run "python print_service.py" in terminal.`
        });
        setTimeout(() => setPrintStatus(null), 8000);
      };
    } catch (err) {
      setPrintStatus({
        type: 'error',
        message: `⚠️ Direct machine print failed: ${err.message}`
      });
    }
  };

  const handlePrintBarcodes = (barcodesList, material) => {
    if (!barcodesList || barcodesList.length === 0) return;
    sendDirectMachinePrint(material, barcodesList.length);
  };

  const handlePrint = () => {
    document.body.classList.add('print-materials-mode');
    const cleanup = () => {
      document.body.classList.remove('print-materials-mode');
      window.removeEventListener('afterprint', cleanup);
    };
    window.addEventListener('afterprint', cleanup);
    setTimeout(() => {
      window.print();
    }, 250);
  };

  // Extract unique material categories with casing normalization
  const categoriesList = useMemo(() => {
    const map = new Map();
    (materials || []).forEach(m => {
      if (m && m.category) {
        const raw = String(m.category).trim();
        if (raw) {
          const key = raw.toLowerCase();
          if (!map.has(key)) {
            // Capitalize appropriately: e.g. "Fabric" -> "Fabric", "ZIP" / "zip" -> "Zip", "zippers / trims" -> "Zippers / Trims"
            const formatted = raw
              .split('/')
              .map(part => {
                const p = part.trim();
                return p.length <= 3 ? p.toUpperCase() : p.charAt(0).toUpperCase() + p.slice(1).toLowerCase();
              })
              .join(' / ');
            map.set(key, formatted);
          }
        }
      }
    });
    return Array.from(map.values()).sort();
  }, [materials]);

  // Filtered materials
  const filteredMaterials = useMemo(() => {
    return (materials || []).filter(m => {
      if (!m) return false;
      const query = debouncedSearchQuery.toLowerCase().trim();
      const matchesSearch = !query || (
        String(m.itemCode || '').toLowerCase().includes(query) ||
        String(m.id || '').toLowerCase().includes(query) ||
        String(m.name || '').toLowerCase().includes(query) ||
        String(m.brand || '').toLowerCase().includes(query) ||
        String(getMaterialBrand(m) || '').toLowerCase().includes(query) ||
        String(m.category || '').toLowerCase().includes(query) ||
        String(m.color || '').toLowerCase().includes(query) ||
        String(m.location || '').toLowerCase().includes(query) ||
        String(m.poNumber || '').toLowerCase().includes(query) ||
        String(m.invoiceNo || '').toLowerCase().includes(query)
      );

      const matchesCategory = selectedCategory === 'all' ||
        String(m.category || '').trim().toLowerCase() === selectedCategory.toLowerCase();

      const numStock = Number(m.stock) || 0;
      const numThresh = Number(m.threshold) || 50;
      const isInStock = numStock > numThresh;
      const isLowStock = numStock <= numThresh && numStock > 0;
      const isZeroStock = numStock <= 0;

      const matchesStatus = statusFilter === 'all' ||
        (statusFilter === 'in_stock' && isInStock) ||
        (statusFilter === 'low_stock' && isLowStock) ||
        (statusFilter === 'zero_stock' && isZeroStock);

      return matchesSearch && matchesCategory && matchesStatus;
    });
  }, [materials, debouncedSearchQuery, selectedCategory, statusFilter]);

  // Reset page when filters change
  useEffect(() => {
    setPage(0);
  }, [debouncedSearchQuery, selectedCategory, statusFilter]);

  // Paginated materials
  const paginatedMaterials = useMemo(() => {
    const start = page * rpp;
    return filteredMaterials.slice(start, start + rpp);
  }, [filteredMaterials, page, rpp]);

  // Summary Metrics
  const metrics = useMemo(() => {
    let inStock = 0;
    let lowStock = 0;
    let zeroStock = 0;
    let totalStockPcs = 0;

    (materials || []).forEach(m => {
      const s = Number(m.stock) || 0;
      const t = Number(m.threshold) || 50;
      totalStockPcs += s;
      if (s <= 0) zeroStock++;
      else if (s <= t) lowStock++;
      else inStock++;
    });

    return {
      total: (materials || []).length,
      inStock,
      lowStock,
      zeroStock,
      totalStockPcs
    };
  }, [materials]);

  // Add Material Form State
  const [itemCode, setItemCode] = useState('');
  const [name, setName] = useState('');
  const [brand, setBrand] = useState('');
  const [category, setCategory] = useState('Fabric');
  const [stock, setStock] = useState(0);
  const [unit, setUnit] = useState('meters');
  const [cost, setCost] = useState(0);
  const [threshold, setThreshold] = useState(50);
  const [color, setColor] = useState('');
  const [location, setLocation] = useState('');
  const [supplier, setSupplier] = useState('');
  const [poNumber, setPoNumber] = useState('');
  const [invoiceNo, setInvoiceNo] = useState('');
  const [packetsToPrint, setPacketsToPrint] = useState(1);
  const [directPrintOnAdd, setDirectPrintOnAdd] = useState(true);
  const [printStatus, setPrintStatus] = useState(null); // { message, type: 'info' | 'success' | 'error' }
  const [imageUrl, setImageUrl] = useState('');
  const [imageInputMode, setImageInputMode] = useState('upload'); // 'upload' | 'url'
  const [imageUploading, setImageUploading] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);

  const availableItemCodes = useMemo(() => {
    const set = new Set();
    (materials || []).forEach(m => {
      if (m.itemCode) set.add(m.itemCode);
      if (m.stCode) set.add(m.stCode);
    });
    return Array.from(set).sort();
  }, [materials]);

  const matchedExistingMaterial = useMemo(() => {
    if (!itemCode.trim()) return null;
    const clean = itemCode.trim().toLowerCase();
    return (materials || []).find(m =>
      (m.itemCode && m.itemCode.toLowerCase() === clean) ||
      (m.stCode && m.stCode.toLowerCase() === clean) ||
      (m.id && m.id.toLowerCase() === clean)
    ) || null;
  }, [itemCode, materials]);

  const handleItemCodeChange = (newCode) => {
    setItemCode(newCode);
    const clean = newCode.trim().toLowerCase();
    if (!clean) return;
    const matched = (materials || []).find(m =>
      (m.itemCode && m.itemCode.toLowerCase() === clean) ||
      (m.stCode && m.stCode.toLowerCase() === clean) ||
      (m.id && m.id.toLowerCase() === clean)
    );
    if (matched) {
      if (!name || name === matched.name) setName(matched.name);
      if (matched.brand) setBrand(matched.brand);
      else if (matched.name) {
        const dBrand = getBrandFromName(matched.name);
        if (dBrand) setBrand(getBrandDisplay(dBrand));
      }
      if (matched.category) setCategory(matched.category);
      if (matched.unit) setUnit(matched.unit);
      if (matched.location && !location) setLocation(matched.location);
      if (matched.color && !color) setColor(matched.color);
      if (matched.cost) setCost(matched.cost);
      if (matched.threshold) setThreshold(matched.threshold);
    }
  };

  const handleImageFileUpload = (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (file.size > 10 * 1024 * 1024) {
      alert('Image size exceeds 10MB limit. Please select a smaller photo.');
      return;
    }
    setImageUploading(true);
    const reader = new FileReader();
    reader.onload = (event) => {
      setImageUrl(event.target.result || '');
      setImageUploading(false);
    };
    reader.onerror = () => {
      alert('Failed to read image file.');
      setImageUploading(false);
    };
    reader.readAsDataURL(file);
  };

  const handleExcelExport = () => {
    // Structure data for Excel sheet from filtered selection
    const listToExport = filteredMaterials && filteredMaterials.length > 0 ? filteredMaterials : materials;
    const excelData = listToExport.map((m, idx) => ({
      '#': idx + 1,
      'Item Code': m.itemCode || m.stCode || (String(m.id || '').toUpperCase().startsWith('MT') ? String(m.id).toUpperCase().replace(/^MT/, 'ST') : (/^M\d+/i.test(m.id) ? `ST${String(m.id).replace(/\D/g, '').padStart(5, '0')}` : m.id)),
      'Material Name': m.name,
      'Brand': getMaterialBrand(m),
      'Category': m.category || 'Accessory',
      'Color/Style': m.color || 'Default',
      'Location': (m.location || 'Main Store').trim(),
      'PO Number': (m.poNumber && m.poNumber !== 'N/A') ? m.poNumber : 'Direct / No PO',
      'Invoice No': (m.invoiceNo && m.invoiceNo !== 'N/A') ? m.invoiceNo : '—',
      'Stock Level': Number(m.stock) || 0,
      'Unit Of Measure': m.unit || 'pcs',
      'Unit Cost': m.cost || 0,
      'Reorder Threshold': m.threshold || 50,
      'Status': Number(m.stock) <= 0 ? 'Zero Stock' : (Number(m.stock) <= Number(m.threshold || 50) ? 'Low Stock' : 'In Stock')
    }));

    // Create worksheet
    const worksheet = XLSX.utils.json_to_sheet(excelData);

    // Create workbook and append worksheet
    const workbook = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(workbook, worksheet, 'Materials Inventory');

    // Auto-fit column widths
    const maxColumnLengths = {};
    excelData.forEach(row => {
      Object.keys(row).forEach(key => {
        const value = row[key] ? row[key].toString() : '';
        maxColumnLengths[key] = Math.max(maxColumnLengths[key] || key.length, value.length);
      });
    });
    worksheet['!cols'] = Object.keys(maxColumnLengths).map(key => ({
      wch: maxColumnLengths[key] + 3
    }));

    // Download spreadsheet with date & selected category
    const todayStr = new Date().toISOString().slice(0, 10);
    const catSlug = selectedCategory && selectedCategory !== 'all'
      ? `${selectedCategory.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '')}_`
      : '';
    XLSX.writeFile(workbook, `${catSlug}Raw_Materials_Inventory_${todayStr}.xlsx`);
  };

  // Helper to convert image URL or data URI to Base64 for jsPDF
  const getBase64ImageFromUrl = (url) => {
    if (!url) return Promise.resolve(null);
    const cleanUrl = getCleanImageUrl(url);
    if (!cleanUrl) return Promise.resolve(null);
    if (cleanUrl.startsWith('data:image/')) return Promise.resolve(cleanUrl);

    return new Promise((resolve) => {
      const img = new Image();
      img.crossOrigin = 'Anonymous';
      const timer = setTimeout(() => resolve(null), 2500);

      img.onload = () => {
        clearTimeout(timer);
        try {
          const canvas = document.createElement('canvas');
          const maxDim = 100;
          let w = img.naturalWidth || img.width || maxDim;
          let h = img.naturalHeight || img.height || maxDim;
          if (w > h) {
            if (w > maxDim) {
              h = Math.round((h * maxDim) / w);
              w = maxDim;
            }
          } else {
            if (h > maxDim) {
              w = Math.round((w * maxDim) / h);
              h = maxDim;
            }
          }
          canvas.width = Math.max(1, w);
          canvas.height = Math.max(1, h);
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, canvas.width, canvas.height);
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          const dataUrl = canvas.toDataURL('image/jpeg', 0.8);
          resolve(dataUrl);
        } catch (err) {
          resolve(null);
        }
      };

      img.onerror = () => {
        clearTimeout(timer);
        resolve(null);
      };

      img.src = cleanUrl;
    });
  };

  // Download Formal PDF Inventory Report with Material Photos saved directly to computer
  const handleDownloadPdf = async () => {
    setIsDownloadingPdf(true);
    try {
      const listToDownload = filteredMaterials && filteredMaterials.length > 0 ? filteredMaterials : materials;
      if (!listToDownload || listToDownload.length === 0) {
        alert('No material records found to download.');
        setIsDownloadingPdf(false);
        return;
      }

      // Preload Base64 images for all materials in list (parallel)
      const base64Images = await Promise.all(
        listToDownload.map(m => getBase64ImageFromUrl(m.imageUrl || m.image || m.photo || m.photoUrl))
      );

      const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
      const pageWidth = doc.internal.pageSize.getWidth();
      const pageHeight = doc.internal.pageSize.getHeight();

      // Top Header Dark Banner
      doc.setFillColor(15, 23, 42); // #0f172a
      doc.rect(0, 0, pageWidth, 52, 'F');

      const activeCatLabel = selectedCategory && selectedCategory !== 'all' ? selectedCategory.toUpperCase() : '';
      const activeStatusLabel = statusFilter === 'all' ? 'All Status' : statusFilter === 'in_stock' ? 'In Stock' : statusFilter === 'low_stock' ? 'Low Stock' : 'Zero Stock';
      const reportMainTitle = activeCatLabel
        ? `MH STORE — ${activeCatLabel} REPORT (MATERIALS INVENTORY AUDIT)`
        : 'MH STORE — RAW MATERIALS STOCK DATABASE & INVENTORY AUDIT REPORT';

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13);
      doc.setTextColor(255, 255, 255);
      doc.text(reportMainTitle, 24, 23);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(203, 213, 225);
      doc.text(
        activeCatLabel
          ? `Filtered Category: ${selectedCategory} | Status: ${activeStatusLabel}${searchQuery?.trim() ? ` | Search: "${searchQuery.trim()}"` : ''}`
          : 'Textile fabrics, buttons, zippers, trims, and stock distribution across warehouse locations.',
        24,
        38
      );

      // Metadata on Right of Banner
      doc.setFontSize(8);
      doc.setTextColor(241, 245, 249);
      const rightText = `Date: ${new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })} ${new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })} | By: ${currentUser?.name || 'Ayush'} (${currentUser?.role || 'Admin'})`;
      doc.text(rightText, pageWidth - 24, 23, { align: 'right' });

      const catText = `Category: ${selectedCategory === 'all' ? 'All Categories' : selectedCategory} | Status: ${activeStatusLabel}`;
      doc.text(catText, pageWidth - 24, 38, { align: 'right' });

      // KPI Overview Strip
      const kpiY = 60;
      const kpiWidth = (pageWidth - 48 - 24) / 4;
      const kpis = [
        { label: 'TOTAL MATERIALS', val: `${metrics.total} Items`, bg: [248, 250, 252], text: [15, 23, 42] },
        { label: 'IN-STOCK OPTIMAL', val: `${metrics.inStock} Items`, bg: [240, 253, 244], text: [22, 101, 52] },
        { label: 'LOW STOCK ALERT', val: `${metrics.lowStock} Items`, bg: [255, 251, 235], text: [146, 64, 14] },
        { label: 'ZERO STOCK / PENDING', val: `${metrics.zeroStock} Items`, bg: [254, 242, 242], text: [153, 27, 27] }
      ];

      kpis.forEach((kpi, idx) => {
        const x = 24 + idx * (kpiWidth + 8);
        doc.setFillColor(kpi.bg[0], kpi.bg[1], kpi.bg[2]);
        doc.setDrawColor(203, 213, 225);
        doc.roundedRect(x, kpiY, kpiWidth, 26, 3, 3, 'FD');

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7);
        doc.setTextColor(100, 116, 139);
        doc.text(kpi.label, x + kpiWidth / 2, kpiY + 10, { align: 'center' });

        doc.setFontSize(10);
        doc.setTextColor(kpi.text[0], kpi.text[1], kpi.text[2]);
        doc.text(kpi.val, x + kpiWidth / 2, kpiY + 22, { align: 'center' });
      });

      // Data Table Head & Rows (INCLUDING PHOTO COLUMN)
      const tableHead = [
        ['#', 'ITEM ID', 'PHOTO', 'MATERIAL NAME & DESCRIPTION', 'BRAND', 'CATEGORY', 'COLOR / SHADE', 'STORAGE LOCATION', 'PO & BILL REF', 'STOCK QTY', 'STATUS']
      ];

      const tableBody = listToDownload.map((m, idx) => {
        const numStock = Number(m.stock) || 0;
        const numThresh = Number(m.threshold) || 50;
        const isLow = numStock <= numThresh && numStock > 0;
        const isZero = numStock <= 0;
        const brand = getMaterialBrand(m);
        const itemCodeStr = m.itemCode || m.stCode || (String(m.id || '').toUpperCase().startsWith('MT') ? String(m.id).toUpperCase().replace(/^MT/, 'ST') : (/^M\d+/i.test(m.id) ? `ST${String(m.id).replace(/\D/g, '').padStart(5, '0')}` : m.id));

        const poInfo = (m.poNumber && m.poNumber !== 'N/A') ? `PO: ${m.poNumber}` : 'Direct / No PO';
        const invInfo = (m.invoiceNo && m.invoiceNo !== 'N/A') ? `\nInv: ${m.invoiceNo}` : '';

        return [
          idx + 1,
          itemCodeStr,
          '', // Photo drawn by didDrawCell
          `${m.name}\n(Threshold: ${m.threshold || 50} ${m.unit || 'pcs'})`,
          brand && brand !== '—' && brand !== '-' ? brand : '—',
          m.category || 'Accessory',
          m.color || 'Default',
          (m.location || 'Main Store').trim(),
          `${poInfo}${invInfo}`,
          `${numStock.toLocaleString()} ${m.unit || 'pcs'}`,
          isZero ? 'Zero Stock' : isLow ? 'Low Stock' : 'In Stock'
        ];
      });

      autoTable(doc, {
        startY: 94,
        margin: { left: 24, right: 24, bottom: 26 },
        head: tableHead,
        body: tableBody,
        theme: 'grid',
        headStyles: {
          fillColor: [30, 41, 59],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 8,
          halign: 'left'
        },
        styles: {
          font: 'helvetica',
          fontSize: 7.5,
          textColor: [15, 23, 42],
          cellPadding: 4,
          valign: 'middle',
          minCellHeight: 28,
          lineColor: [226, 232, 240],
          lineWidth: 0.5,
          overflow: 'linebreak'
        },
        columnStyles: {
          0: { cellWidth: 24, halign: 'center', fontStyle: 'bold' },
          1: { cellWidth: 58, font: 'courier', fontStyle: 'bold' },
          2: { cellWidth: 36, halign: 'center' }, // PHOTO column
          3: { cellWidth: 'auto' },
          4: { cellWidth: 62, halign: 'center' },
          5: { cellWidth: 56, halign: 'center' },
          6: { cellWidth: 62 },
          7: { cellWidth: 78 },
          8: { cellWidth: 72, fontSize: 7 },
          9: { cellWidth: 66, halign: 'right', fontStyle: 'bold' },
          10: { cellWidth: 60, halign: 'center', fontStyle: 'bold' }
        },
        didDrawCell: (data) => {
          // Draw Material Photo Thumbnail in Column 2
          if (data.section === 'body' && data.column.index === 2) {
            const photoBase64 = base64Images[data.row.index];
            if (photoBase64) {
              try {
                const imgSize = 22;
                const imgX = data.cell.x + (data.cell.width - imgSize) / 2;
                const imgY = data.cell.y + (data.cell.height - imgSize) / 2;
                doc.addImage(photoBase64, 'JPEG', imgX, imgY, imgSize, imgSize);
                doc.setDrawColor(203, 213, 225);
                doc.setLineWidth(0.5);
                doc.rect(imgX, imgY, imgSize, imgSize, 'S');
              } catch (err) {
                // Ignore draw error
              }
            } else {
              doc.setFontSize(7.5);
              doc.setTextColor(148, 163, 184);
              doc.text('—', data.cell.x + data.cell.width / 2, data.cell.y + data.cell.height / 2 + 2, { align: 'center' });
            }
          }

          // Status column (Column index 10)
          if (data.section === 'body' && data.column.index === 10) {
            const statusText = data.cell.text[0];
            if (statusText === 'Zero Stock') {
              doc.setTextColor(220, 38, 38);
            } else if (statusText === 'Low Stock') {
              doc.setTextColor(217, 119, 6);
            } else if (statusText === 'In Stock') {
              doc.setTextColor(22, 163, 74);
            }
          }
        },
        didDrawPage: (data) => {
          const pageCount = doc.internal.getNumberOfPages();
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.5);
          doc.setTextColor(148, 163, 184);
          doc.text(
            'MH STORE • Raw Materials Requirements & Inventory Audit Register • CONFIDENTIAL',
            24,
            pageHeight - 10
          );
          doc.text(
            `Page ${data.pageNumber} of ${pageCount}`,
            pageWidth - 24,
            pageHeight - 10,
            { align: 'right' }
          );
        }
      });

      const todayStr = new Date().toISOString().slice(0, 10);
      const pdfCatSlug = selectedCategory && selectedCategory !== 'all'
        ? `${selectedCategory.replace(/[^a-z0-9]+/gi, '_').replace(/^_|_$/g, '')}_`
        : '';
      doc.save(`${pdfCatSlug}Materials_Inventory_Report_${todayStr}.pdf`);
    } catch (err) {
      console.error('Failed to generate PDF:', err);
      alert('Error downloading PDF report: ' + err.message);
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  const handleSubmit = (e, shouldDirectPrint = directPrintOnAdd) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!name.trim()) {
      setFormError('Please enter material name');
      return;
    }
    if (stock < 0 || cost < 0) {
      setFormError('Stock level and cost values cannot be negative');
      return;
    }
    setFormError('');

    const isAccumulate = Boolean(matchedExistingMaterial);
    const materialId = matchedExistingMaterial ? matchedExistingMaterial.id : `M${Math.floor(1400 + Math.random() * 8000)}`;
    const finalItemCode = itemCode.trim() || (matchedExistingMaterial ? (matchedExistingMaterial.itemCode || matchedExistingMaterial.stCode) : undefined);
    const numPackets = Math.max(1, parseInt(packetsToPrint, 10) || 1);
    const generatedBarcodes = Array.from(
      { length: numPackets },
      () => materialId
    );

    const newMaterial = {
      id: materialId,
      itemCode: finalItemCode,
      name: name.trim(),
      brand: brand.trim() || matchedExistingMaterial?.brand || undefined,
      category,
      stock: Number(stock),
      unit,
      cost: Number(cost),
      threshold: Number(threshold),
      color: color.trim() || 'Default',
      location: location.trim() || (matchedExistingMaterial?.location || 'Main Store'),
      imageUrl: imageUrl.trim() || matchedExistingMaterial?.imageUrl || undefined,
      poNumber: poNumber.trim() || undefined,
      invoiceNo: invoiceNo.trim() || undefined,
      supplier: supplier.trim() || undefined,
      packets: numPackets,
      barcodes: generatedBarcodes,
      accumulateStock: isAccumulate
    };

    onAddMaterial(newMaterial);

    if (shouldDirectPrint) {
      sendDirectMachinePrint(newMaterial, numPackets, {
        supplier: supplier.trim(),
        poNumber: poNumber.trim(),
        invoiceNo: invoiceNo.trim()
      });
    }

    // Reset state
    setItemCode('');
    setName('');
    setBrand('');
    setStock(0);
    setCost(0);
    setThreshold(50);
    setColor('');
    setLocation('');
    setSupplier('');
    setPoNumber('');
    setInvoiceNo('');
    setPacketsToPrint(1);
    setImageUrl('');
    setIsAdding(false);
  };

  return (
    <div className="animate-fade mdv-navy-shell">
      <style>{`
        .mdv-navy-shell {
          width: 100%;
          max-width: 100%;
          display: flex;
          flex-direction: column;
          gap: 14px;
        }
        .mdv-hero-banner {
          background: linear-gradient(135deg, #071330 0%, #0b1d51 55%, #1e3a8a 100%);
          border-radius: 14px;
          padding: 16px 20px;
          color: #ffffff;
          display: flex;
          justify-content: space-between;
          align-items: center;
          flex-wrap: wrap;
          gap: 14px;
          box-shadow: 0 8px 24px -6px rgba(11, 29, 81, 0.32);
          border: 1px solid rgba(255, 255, 255, 0.12);
        }
        .mdv-hero-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 8px 13px;
          border-radius: 9px;
          font-size: 12.5px;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.16s ease;
          border: 1px solid rgba(255, 255, 255, 0.22);
          background: rgba(255, 255, 255, 0.12);
          color: #ffffff;
          backdrop-filter: blur(6px);
        }
        .mdv-hero-btn:hover:not(:disabled) {
          background: #ffffff;
          color: #0b1d51;
          transform: translateY(-1px);
          box-shadow: 0 4px 12px rgba(0, 0, 0, 0.18);
        }
        .mdv-hero-btn.primary-white {
          background: #ffffff;
          color: #0b1d51;
          border-color: #ffffff;
        }
        .mdv-hero-btn.primary-white:hover:not(:disabled) {
          background: #eff6ff;
          color: #071330;
        }
        .mdv-kpi-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 12px;
        }
        @media (max-width: 1024px) {
          .mdv-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        @media (max-width: 560px) {
          .mdv-kpi-grid { grid-template-columns: 1fr; }
        }
        .mdv-kpi-card {
          background: #ffffff;
          border: 1.5px solid #e2e8f0;
          border-radius: 12px;
          padding: 12px 16px;
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          cursor: pointer;
          transition: all 0.16s ease;
          box-shadow: 0 1px 3px rgba(15, 23, 42, 0.04);
        }
        .mdv-kpi-card:hover {
          border-color: #93c5fd;
          transform: translateY(-1px);
          box-shadow: 0 6px 16px -4px rgba(11, 29, 81, 0.12);
        }
        .mdv-kpi-card.active {
          border-color: #0b1d51;
          background: linear-gradient(180deg, #ffffff 0%, #f0f6ff 100%);
          box-shadow: 0 4px 14px -3px rgba(11, 29, 81, 0.18);
        }
        .mdv-main-card {
          background: #ffffff;
          border: 1.5px solid #dbeafe;
          border-radius: 14px;
          overflow: hidden;
          box-shadow: 0 4px 18px -4px rgba(15, 23, 42, 0.06);
        }
        .mdv-cat-scroll {
          display: flex;
          align-items: center;
          gap: 6px;
          overflow-x: auto;
          padding: 8px 18px;
          background: #f8fafc;
          border-bottom: 1px solid #e2e8f0;
          scrollbar-width: thin;
        }
        .mdv-cat-scroll::-webkit-scrollbar {
          height: 5px;
        }
        .mdv-cat-scroll::-webkit-scrollbar-thumb {
          background: #cbd5e1;
          border-radius: 99px;
        }
        .mdv-navy-shell .custom-table thead th {
          background: #0b1d51 !important;
          color: #ffffff !important;
          font-size: 11px !important;
          font-weight: 700 !important;
          letter-spacing: 0.05em !important;
          text-transform: uppercase !important;
          border-bottom: 2px solid #1e3a8a !important;
        }
        .mdv-navy-shell .custom-table tbody tr:hover td {
          background-color: #f0f6ff !important;
        }
      `}</style>

      {/* Royal Navy Hero Header */}
      <div className="mdv-hero-banner print-hide">
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{
            width: '44px',
            height: '44px',
            borderRadius: '11px',
            background: 'rgba(255, 255, 255, 0.14)',
            border: '1px solid rgba(255, 255, 255, 0.25)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            flexShrink: 0
          }}>
            <Layers size={22} color="#ffffff" />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <h2 style={{ fontFamily: 'var(--font-family-title)', fontSize: '20px', fontWeight: '800', margin: 0, letterSpacing: '-0.02em', color: '#ffffff' }}>
                Raw Materials Inventory
              </h2>
              <span style={{
                fontSize: '11px',
                fontWeight: '700',
                padding: '2px 9px',
                borderRadius: '99px',
                background: 'rgba(255, 255, 255, 0.16)',
                border: '1px solid rgba(255, 255, 255, 0.25)',
                color: '#dbeafe'
              }}>
                {materials.length} Total SKUs
              </span>
            </div>
            <div style={{ fontSize: '12px', color: '#bfdbfe', marginTop: '2px', fontWeight: '500' }}>
              Live Warehouse Stock Catalog, Rack Locations &amp; Barcode Audit
            </div>
          </div>
        </div>

        <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
          <button
            className="mdv-hero-btn"
            onClick={() => connectRef.current && connectRef.current()}
            title="Click to reconnect print service"
          >
            <span style={{
              width: '7px',
              height: '7px',
              borderRadius: '50%',
              backgroundColor: printServiceStatus === 'connected' ? '#34d399' : printServiceStatus === 'connecting' ? '#fbbf24' : '#cbd5e1',
              display: 'inline-block'
            }} />
            <span>
              {printServiceStatus === 'connected'
                ? `USB Print (${printerName || 'Ready'})`
                : printServiceStatus === 'connecting'
                  ? 'Connecting...'
                  : 'Print Offline'}
            </span>
          </button>

          <button
            className="mdv-hero-btn"
            onClick={handleExcelExport}
            title="Download material inventory details as Excel file (.xlsx)"
          >
            <FileSpreadsheet size={15} style={{ color: '#34d399' }} />
            <span>Export Excel</span>
          </button>

          <button
            className="mdv-hero-btn"
            onClick={handleDownloadPdf}
            disabled={isDownloadingPdf}
            style={{ cursor: isDownloadingPdf ? 'wait' : 'pointer', opacity: isDownloadingPdf ? 0.75 : 1 }}
            title="Download and save formal Inventory Audit Report with Photos as PDF (.pdf)"
          >
            {isDownloadingPdf ? (
              <>
                <RefreshCw size={15} className="spin" />
                <span>Generating PDF...</span>
              </>
            ) : (
              <>
                <Download size={15} style={{ color: '#7dd3fc' }} />
                <span>Download PDF</span>
              </>
            )}
          </button>

          <button
            className="mdv-hero-btn primary-white"
            onClick={handlePrint}
            title="Open printable inventory audit layout"
          >
            <Printer size={15} />
            <span>Print Inventory</span>
          </button>
        </div>
      </div>

      {/* Direct Machine Print Status Banner */}
      {printStatus && (
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          padding: '10px 16px',
          borderRadius: '10px',
          backgroundColor: printStatus.type === 'success' ? 'rgba(16, 185, 129, 0.12)' : printStatus.type === 'error' ? 'rgba(239, 68, 68, 0.12)' : 'rgba(11, 29, 81, 0.08)',
          border: `1.5px solid ${printStatus.type === 'success' ? 'rgba(16, 185, 129, 0.35)' : printStatus.type === 'error' ? 'rgba(239, 68, 68, 0.35)' : 'rgba(11, 29, 81, 0.25)'}`,
          color: printStatus.type === 'success' ? '#059669' : printStatus.type === 'error' ? '#dc2626' : '#0b1d51',
          fontSize: '13px',
          fontWeight: '700',
          boxShadow: '0 2px 8px rgba(0,0,0,0.04)',
          animation: 'fadeIn 0.2s ease-out'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <Printer size={16} />
            <span>{printStatus.message}</span>
          </div>
          <button
            onClick={() => setPrintStatus(null)}
            style={{ background: 'none', border: 'none', color: 'inherit', cursor: 'pointer', padding: '2px', display: 'flex' }}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Interactive Compact KPI Strip */}
      <div className="mdv-kpi-grid print-hide">
        <div
          className={`mdv-kpi-card ${statusFilter === 'all' ? 'active' : ''}`}
          onClick={() => setStatusFilter('all')}
          title="Show all materials"
        >
          <div>
            <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Total Materials</div>
            <div style={{ fontSize: '21px', fontWeight: '800', color: '#0b1d51', marginTop: '2px', lineHeight: 1.1 }}>{metrics.total} <span style={{ fontSize: '12px', fontWeight: '600', color: '#64748b' }}>Items</span></div>
          </div>
          <div style={{ width: '40px', height: '40px', borderRadius: '10px', backgroundColor: '#eff6ff', color: '#0b1d51', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, border: '1px solid #dbeafe' }}>
            <Layers size={20} />
          </div>
        </div>

        <div
          className={`mdv-kpi-card ${statusFilter === 'in_stock' ? 'active' : ''}`}
          onClick={() => setStatusFilter(statusFilter === 'in_stock' ? 'all' : 'in_stock')}
          title="Filter: In-Stock Optimal"
        >
          <div>
            <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>In-Stock Optimal</div>
            <div style={{ fontSize: '21px', fontWeight: '800', color: '#059669', marginTop: '2px', lineHeight: 1.1 }}>{metrics.inStock} <span style={{ fontSize: '12px', fontWeight: '600', color: '#64748b' }}>Items</span></div>
          </div>
          <div style={{ width: '40px', height: '40px', borderRadius: '10px', backgroundColor: '#ecfdf5', color: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, border: '1px solid #a7f3d0' }}>
            <CheckCircle2 size={20} />
          </div>
        </div>

        <div
          className={`mdv-kpi-card ${statusFilter === 'low_stock' ? 'active' : ''}`}
          onClick={() => setStatusFilter(statusFilter === 'low_stock' ? 'all' : 'low_stock')}
          title="Filter: Low Stock Alert"
        >
          <div>
            <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Low Stock Alert</div>
            <div style={{ fontSize: '21px', fontWeight: '800', color: '#d97706', marginTop: '2px', lineHeight: 1.1 }}>{metrics.lowStock} <span style={{ fontSize: '12px', fontWeight: '600', color: '#64748b' }}>Items</span></div>
          </div>
          <div style={{ width: '40px', height: '40px', borderRadius: '10px', backgroundColor: '#fffbeb', color: '#f59e0b', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, border: '1px solid #fde68a' }}>
            <AlertCircle size={20} />
          </div>
        </div>

        <div
          className={`mdv-kpi-card ${statusFilter === 'zero_stock' ? 'active' : ''}`}
          onClick={() => setStatusFilter(statusFilter === 'zero_stock' ? 'all' : 'zero_stock')}
          title="Filter: Zero Stock / Pending"
        >
          <div>
            <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.05em' }}>Zero Stock / Pending</div>
            <div style={{ fontSize: '21px', fontWeight: '800', color: '#dc2626', marginTop: '2px', lineHeight: 1.1 }}>{metrics.zeroStock} <span style={{ fontSize: '12px', fontWeight: '600', color: '#64748b' }}>Items</span></div>
          </div>
          <div style={{ width: '40px', height: '40px', borderRadius: '10px', backgroundColor: '#fef2f2', color: '#ef4444', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0, border: '1px solid #fecaca' }}>
            <TrendingDown size={20} />
          </div>
        </div>
      </div>

      {isAdding && (
        /* Add Material Form panel */
        <div className="panel animate-scale" style={{ marginBottom: '20px' }}>
          <div className="panel-header">
            <h3 className="panel-title">Add Raw Material to Catalog</h3>
            <button className="btn btn-secondary btn-sm" onClick={() => setIsAdding(false)}>Cancel</button>
          </div>

          <form onSubmit={handleSubmit}>
            {formError && (
              <div className="auth-alert error" style={{ padding: '8px 12px', marginBottom: '16px', display: 'flex', gap: '6px', alignItems: 'center' }}>
                <AlertCircle size={15} style={{ flexShrink: 0 }} />
                <span>{formError}</span>
              </div>
            )}

            <div className="form-grid" style={{ marginBottom: '14px' }}>
              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label className="form-label" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                  <span>Item Code / ST Code (Select existing to accumulate stock, or leave blank / enter new)</span>
                  {matchedExistingMaterial && (
                    <span style={{ fontSize: '11.5px', color: '#10b981', fontWeight: '700' }}>
                      ✓ Existing Item Code Found: {matchedExistingMaterial.itemCode || matchedExistingMaterial.stCode || matchedExistingMaterial.id} ({matchedExistingMaterial.stock} {matchedExistingMaterial.unit} currently in stock)
                    </span>
                  )}
                </label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. ST00019 (type or select existing to ADD / accumulate stock)"
                  value={itemCode}
                  onChange={(e) => handleItemCodeChange(e.target.value)}
                  list="mdv-itemcode-suggestions"
                  autoComplete="off"
                  style={{
                    fontWeight: '700',
                    fontFamily: 'monospace',
                    fontSize: '14px',
                    letterSpacing: '0.04em',
                    borderColor: matchedExistingMaterial ? '#10b981' : undefined,
                    backgroundColor: matchedExistingMaterial ? 'rgba(16, 185, 129, 0.05)' : undefined
                  }}
                />
                <datalist id="mdv-itemcode-suggestions">
                  {availableItemCodes.map((code, idx) => (
                    <option key={idx} value={code} />
                  ))}
                </datalist>
                {matchedExistingMaterial && (
                  <div style={{ marginTop: '8px', fontSize: '12px', color: '#047857', backgroundColor: 'rgba(16, 185, 129, 0.12)', border: '1px solid rgba(16, 185, 129, 0.3)', padding: '8px 12px', borderRadius: '8px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <CheckCircle2 size={16} style={{ flexShrink: 0, color: '#10b981' }} />
                    <span>
                      <strong>Logically Adding Stock:</strong> Adding {stock || 0} {unit} will be accumulated into existing material <strong>{matchedExistingMaterial.name}</strong> (Total will become {(Number(matchedExistingMaterial.stock) || 0) + (Number(stock) || 0)} {unit}, {(Number(matchedExistingMaterial.packets) || 0) + (Number(packetsToPrint) || 1)} packets). No duplicate row will be created.
                    </span>
                  </div>
                )}
              </div>
            </div>
            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Material Name <span style={{ color: '#ef4444' }}>*</span></label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Indigo Denim Raw Roll"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Brand Name</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. ADIDAS, NIKE, DIESEL, ZARA"
                  value={brand}
                  onChange={(e) => setBrand(e.target.value)}
                  list="mdv-brand-suggestions"
                  autoComplete="on"
                />
                <datalist id="mdv-brand-suggestions">
                  {['ADIDAS', 'NIKE', 'COACH', 'GUCCI', 'HERMÈS', 'DIESEL', 'H&M', 'ZARA', "LEVI'S", 'GAP', 'VERSACE', 'ARMANI', 'PUMA', 'REEBOK', 'FILA', 'TOMMY', 'HACKETT', 'BURBERRY', 'RALPH LAUREN', 'CALVIN KLEIN', 'DIOR', 'CHANEL', 'LACOSTE', 'HUGO BOSS', 'BROOKS BROTHERS', 'CRIMINAL DAMAGE', 'REPRESENT', 'YOUNGLA', 'GYMSHARK', 'UNIQLO', 'ESSENTIALS', 'JORDAN', 'UNDER ARMOUR', 'CASABLANCA', 'OVO', 'BARBOUR', 'RLX', 'SUPERDRY', 'ALLSAINTS', 'TERREX', 'FENDI', 'SKECHERS', 'ASICS', 'GANT', 'LORO PIANA', 'KAPIL', 'FASHION PATTI', 'STAIN OFF', 'BENGEN', 'ACITONE', 'PASTING'].map((b, idx) => (
                    <option key={idx} value={b} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="form-grid">
              <div className="form-group" style={{ gridColumn: '1 / -1' }}>
                <label className="form-label">Material Category <span style={{ color: '#ef4444' }}>*</span></label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. ZIPPERS / TRIMS (type or select)"
                  value={category}
                  onChange={(e) => setCategory(e.target.value)}
                  list="mdv-category-suggestions"
                  autoComplete="on"
                  style={{ fontWeight: '600' }}
                  required
                />
                <datalist id="mdv-category-suggestions">
                  {['ZIPPERS', 'BUTTONS', 'ELASTICS', 'TRIMS', 'FABRICS', 'ACCESSORIES', 'LABELS', 'PACKAGING', 'THREADS', 'CORDS', 'BUCKLES', 'RIVETS', 'TAPES', 'HOOKS', 'FABRIC', 'TRIM', 'ACCESSORY'].map((c, idx) => (
                    <option key={idx} value={c} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Stock Quantity</label>
                <input
                  type="number"
                  className="form-input"
                  placeholder="0"
                  value={stock}
                  onChange={(e) => setStock(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Unit of Measure</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Pcs, Mtr, Kg (type or select)"
                  value={unit}
                  onChange={(e) => setUnit(e.target.value)}
                  list="mdv-unit-suggestions"
                  autoComplete="on"
                />
                <datalist id="mdv-unit-suggestions">
                  {['Pcs', 'Mtr', 'Kg', 'Gm', 'Pair', 'Cone', 'Roll', 'Set', 'Doz', 'Box', 'Pkt', 'Bundle', 'Yds', 'Cm', 'Inch', 'meters', 'yards', 'rolls', 'pieces', 'kg'].map((u, idx) => (
                    <option key={idx} value={u} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Unit Cost Price ({currencySymbol})</label>
                <input
                  type="number"
                  step="any"
                  className="form-input"
                  placeholder="e.g. 15.50"
                  value={cost}
                  onChange={(e) => setCost(e.target.value)}
                  required
                />
              </div>

              <div className="form-group">
                <label className="form-label">Critical Reorder Threshold (Min Qty)</label>
                <input
                  type="number"
                  className="form-input"
                  placeholder="50"
                  value={threshold}
                  onChange={(e) => setThreshold(e.target.value)}
                  required
                />
              </div>
            </div>

            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Color / Style Reference Description</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Pure White, Matte Gold, Neutral Gray"
                  value={color}
                  onChange={(e) => setColor(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Location Reference</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Hall 1 Rack 2, Main Store"
                  value={location}
                  onChange={(e) => setLocation(e.target.value)}
                />
              </div>
            </div>

            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">PO Reference Number</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. PO-8924 or N/A"
                  value={poNumber}
                  onChange={(e) => setPoNumber(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Bill / Invoice Number</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. INV-2024-001 or N/A"
                  value={invoiceNo}
                  onChange={(e) => setInvoiceNo(e.target.value)}
                />
              </div>
            </div>

            <div className="form-grid">
              <div className="form-group">
                <label className="form-label">Supplier / Vendor Name</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Paras, Vardhman, Coats..."
                  value={supplier}
                  onChange={(e) => setSupplier(e.target.value)}
                />
              </div>

              <div className="form-group">
                <label className="form-label">Total Packets / Sticker Labels to Generate</label>
                <input
                  type="number"
                  min="1"
                  max="200"
                  className="form-input"
                  placeholder="1"
                  value={packetsToPrint}
                  onChange={(e) => setPacketsToPrint(Math.max(1, parseInt(e.target.value, 10) || 1))}
                  required
                />
              </div>
            </div>

            {/* Direct Machine Print Settings Card */}
            <div style={{
              marginTop: '8px',
              marginBottom: '16px',
              padding: '14px 16px',
              borderRadius: '8px',
              backgroundColor: 'rgba(99, 102, 241, 0.05)',
              border: '1.5px solid rgba(99, 102, 241, 0.25)',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px'
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '13px', fontWeight: '800', color: 'var(--text-main)', cursor: 'pointer', margin: 0 }}>
                  <input
                    type="checkbox"
                    checked={directPrintOnAdd}
                    onChange={(e) => setDirectPrintOnAdd(e.target.checked)}
                    style={{ width: '16px', height: '16px', accentColor: 'var(--accent-color)', cursor: 'pointer' }}
                  />
                  <span>🖨️ Direct Print on Thermal Machine (ws://localhost:8765)</span>
                </label>
                <span style={{
                  fontSize: '11px', fontWeight: '700',
                  color: printServiceStatus === 'connected' ? '#059669' : '#d97706',
                  backgroundColor: printServiceStatus === 'connected' ? 'rgba(16, 185, 129, 0.12)' : 'rgba(245, 158, 11, 0.12)',
                  padding: '3px 8px', borderRadius: '6px', border: '1px solid currentColor'
                }}>
                  {printServiceStatus === 'connected' ? `Machine Ready (${printerName || 'Thermal Printer'})` : 'Print Service: ' + printServiceStatus}
                </span>
              </div>
              <p style={{ margin: 0, fontSize: '11.5px', color: 'var(--text-muted)', lineHeight: '1.4' }}>
                Prints barcode stickers directly to the thermal printer on machine via Python print daemon. No file download or browser print dialog required.
              </p>
            </div>

            {/* Image / Photo Attachment (Optional) */}
            <div style={{
              marginTop: '6px',
              marginBottom: '16px',
              padding: '14px 16px',
              borderRadius: '8px',
              backgroundColor: 'var(--bg-secondary)',
              border: '1.5px dashed var(--border-color)',
            }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: '800', color: 'var(--text-main)', margin: 0 }}>
                  <Camera size={15} style={{ color: 'var(--accent-color)' }} />
                  <span>Material Photo / Sample Image</span>
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: 'normal' }}>(Optional)</span>
                </label>
                <div style={{ display: 'flex', gap: '4px' }}>
                  <button
                    type="button"
                    onClick={() => setImageInputMode('upload')}
                    style={{
                      padding: '3px 10px', fontSize: '11px', fontWeight: '700', borderRadius: '4px', cursor: 'pointer',
                      border: imageInputMode === 'upload' ? '1px solid var(--accent-color)' : '1px solid var(--border-color)',
                      backgroundColor: imageInputMode === 'upload' ? 'var(--accent-light)' : 'var(--bg-primary)',
                      color: imageInputMode === 'upload' ? 'var(--accent-color)' : 'var(--text-muted)'
                    }}
                  >
                    Upload File
                  </button>
                  <button
                    type="button"
                    onClick={() => setImageInputMode('url')}
                    style={{
                      padding: '3px 10px', fontSize: '11px', fontWeight: '700', borderRadius: '4px', cursor: 'pointer',
                      border: imageInputMode === 'url' ? '1px solid var(--accent-color)' : '1px solid var(--border-color)',
                      backgroundColor: imageInputMode === 'url' ? 'var(--accent-light)' : 'var(--bg-primary)',
                      color: imageInputMode === 'url' ? 'var(--accent-color)' : 'var(--text-muted)'
                    }}
                  >
                    Paste URL / Drive Link
                  </button>
                </div>
              </div>

              {imageInputMode === 'upload' ? (
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
                  <label style={{
                    display: 'inline-flex', alignItems: 'center', gap: '6px',
                    padding: '8px 14px', borderRadius: '6px',
                    backgroundColor: 'var(--bg-primary)', border: '1px solid var(--border-color)',
                    cursor: 'pointer', fontSize: '12px', fontWeight: '700', color: 'var(--text-main)'
                  }}>
                    <Upload size={14} style={{ color: 'var(--accent-color)' }} />
                    <span>{imageUploading ? 'Loading...' : 'Choose Image File'}</span>
                    <input
                      type="file"
                      accept="image/*"
                      onChange={handleImageFileUpload}
                      style={{ display: 'none' }}
                    />
                  </label>
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>Supported: JPG, PNG, WEBP (Max 10MB)</span>
                </div>
              ) : (
                <input
                  type="text"
                  className="form-input"
                  placeholder="Paste image link or Google Drive direct link here..."
                  value={imageUrl}
                  onChange={(e) => setImageUrl(e.target.value)}
                  style={{ fontSize: '12px' }}
                />
              )}

              {/* Image Preview if provided */}
              {imageUrl && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px', marginTop: '12px', padding: '8px 12px', borderRadius: '6px', backgroundColor: 'var(--bg-primary)', border: '1px solid var(--border-color)' }}>
                  <img
                    src={getCleanImageUrl(imageUrl)}
                    alt="Sample Preview"
                    style={{ width: '48px', height: '48px', objectFit: 'cover', borderRadius: '6px', border: '1px solid var(--border-color)', cursor: 'pointer' }}
                    onClick={() => setPreviewModalImage(imageUrl)}
                  />
                  <div style={{ flex: 1, overflow: 'hidden' }}>
                    <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-main)' }}>Photo Attached</div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted)', textOverflow: 'ellipsis', overflow: 'hidden', whiteSpace: 'nowrap' }}>
                      {imageUrl.startsWith('data:image') ? 'Base64 Local Image Upload' : imageUrl}
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setPreviewModalImage(imageUrl)}
                    style={{ display: 'flex', alignItems: 'center', gap: '4px', padding: '4px 8px', fontSize: '11px' }}
                  >
                    <Eye size={12} /> View
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setImageUrl('')}
                    style={{ color: 'var(--danger)', padding: '4px 8px', fontSize: '11px' }}
                  >
                    <X size={12} /> Remove
                  </button>
                </div>
              )}
            </div>

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '16px', flexWrap: 'wrap' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setIsAdding(false)}>Cancel</button>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={(e) => handleSubmit(e, false)}
                style={{ fontWeight: '600' }}
              >
                Catalog Only
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={(e) => handleSubmit(e, true)}
                style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '700' }}
              >
                <Printer size={15} />
                <span>Catalog & Direct Print ({packetsToPrint} Sticker{packetsToPrint > 1 ? 's' : ''})</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Materials Table Listing Panel */}
      <div className="mdv-main-card materials-panel">
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          padding: '14px 18px',
          borderBottom: '1px solid #e2e8f0',
          background: '#ffffff'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '30px',
              height: '30px',
              borderRadius: '8px',
              background: '#0b1d51',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <Layers size={16} />
            </div>
            <div>
              <h3 className="panel-title" style={{ margin: 0, fontSize: '15px', fontWeight: '800', color: '#0f172a' }}>Materials Stock Database</h3>
            </div>
            <span style={{
              fontSize: '11px', fontWeight: '800', backgroundColor: '#eff6ff',
              color: '#0b1d51', padding: '3px 10px', borderRadius: '99px', border: '1px solid #bfdbfe'
            }}>
              {filteredMaterials.length} of {materials.length} records
            </span>
          </div>

          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', flexWrap: 'wrap' }} className="print-hide">
            {/* Search Box */}
            <div style={{ position: 'relative', width: '250px' }}>
              <span style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#64748b', display: 'flex', alignItems: 'center' }}>
                <Search size={14} />
              </span>
              <input
                type="text"
                className="form-input"
                placeholder="Search code, name, brand, rack..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                style={{ paddingLeft: '32px', height: '34px', fontSize: '12.5px', border: '1.5px solid #cbd5e1', borderRadius: '8px', width: '100%', backgroundColor: '#f8fafc' }}
              />
            </div>
            {searchQuery && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setSearchQuery('')}
                style={{ height: '34px', padding: '0 10px', fontSize: '11.5px', borderRadius: '8px' }}
              >
                Clear
              </button>
            )}

            {/* Quick Category Select Dropdown */}
            <select
              value={selectedCategory}
              onChange={(e) => setSelectedCategory(e.target.value)}
              style={{
                height: '34px',
                padding: '0 10px',
                borderRadius: '8px',
                border: '1.5px solid #cbd5e1',
                backgroundColor: '#ffffff',
                color: '#0f172a',
                fontSize: '12px',
                fontWeight: '700',
                cursor: 'pointer'
              }}
              title="Filter by Category"
            >
              <option value="all">All Categories ({materials.length})</option>
              {categoriesList.map(cat => {
                const count = materials.filter(m => String(m.category || '').trim().toLowerCase() === cat.toLowerCase()).length;
                return (
                  <option key={cat} value={cat}>{cat} ({count})</option>
                );
              })}
            </select>

            {/* Status Segmented Pills */}
            <div style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '4px',
              background: '#f1f5f9',
              padding: '3px',
              borderRadius: '9px',
              border: '1px solid #e2e8f0'
            }}>
              <button
                onClick={() => setStatusFilter('all')}
                style={{
                  padding: '4px 10px',
                  borderRadius: '6px',
                  fontSize: '11.5px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  border: 'none',
                  backgroundColor: statusFilter === 'all' ? '#0b1d51' : 'transparent',
                  color: statusFilter === 'all' ? '#ffffff' : '#475569'
                }}
              >
                All
              </button>
              <button
                onClick={() => setStatusFilter('in_stock')}
                style={{
                  padding: '4px 10px',
                  borderRadius: '6px',
                  fontSize: '11.5px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  border: 'none',
                  backgroundColor: statusFilter === 'in_stock' ? '#10b981' : 'transparent',
                  color: statusFilter === 'in_stock' ? '#ffffff' : '#059669'
                }}
              >
                In Stock ({metrics.inStock})
              </button>
              <button
                onClick={() => setStatusFilter('low_stock')}
                style={{
                  padding: '4px 10px',
                  borderRadius: '6px',
                  fontSize: '11.5px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  border: 'none',
                  backgroundColor: statusFilter === 'low_stock' ? '#f59e0b' : 'transparent',
                  color: statusFilter === 'low_stock' ? '#ffffff' : '#d97706'
                }}
              >
                Low ({metrics.lowStock})
              </button>
              <button
                onClick={() => setStatusFilter('zero_stock')}
                style={{
                  padding: '4px 10px',
                  borderRadius: '6px',
                  fontSize: '11.5px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  border: 'none',
                  backgroundColor: statusFilter === 'zero_stock' ? '#ef4444' : 'transparent',
                  color: statusFilter === 'zero_stock' ? '#ffffff' : '#dc2626'
                }}
              >
                Zero ({metrics.zeroStock})
              </button>
            </div>
          </div>
        </div>

        {/* Single-Line Horizontally Scrollable Category Strip */}
        <div className="mdv-cat-scroll print-hide">
          <span style={{ fontSize: '11px', fontWeight: '800', color: '#475569', display: 'inline-flex', alignItems: 'center', gap: '4px', marginRight: '4px', flexShrink: 0, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
            <Filter size={12} style={{ color: '#0b1d51' }} /> Category:
          </span>
          <button
            onClick={() => setSelectedCategory('all')}
            style={{
              padding: '4px 11px',
              borderRadius: '99px',
              fontSize: '11.5px',
              fontWeight: '700',
              cursor: 'pointer',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              flexShrink: 0,
              whiteSpace: 'nowrap',
              transition: 'all 0.15s ease',
              border: selectedCategory === 'all' ? '1.5px solid #0b1d51' : '1px solid #cbd5e1',
              backgroundColor: selectedCategory === 'all' ? '#0b1d51' : '#ffffff',
              color: selectedCategory === 'all' ? '#ffffff' : '#334155',
              boxShadow: selectedCategory === 'all' ? '0 2px 6px rgba(11, 29, 81, 0.25)' : 'none'
            }}
          >
            <span>All</span>
            <span style={{
              fontSize: '10px',
              padding: '1px 6px',
              borderRadius: '99px',
              backgroundColor: selectedCategory === 'all' ? 'rgba(255,255,255,0.2)' : '#f1f5f9',
              color: selectedCategory === 'all' ? '#ffffff' : '#475569',
              fontWeight: '800'
            }}>
              {materials.length}
            </span>
          </button>
          {categoriesList.map(cat => {
            const count = materials.filter(m => String(m.category || '').trim().toLowerCase() === cat.toLowerCase()).length;
            const isSelected = selectedCategory.toLowerCase() === cat.toLowerCase();
            return (
              <button
                key={cat}
                onClick={() => setSelectedCategory(cat)}
                style={{
                  padding: '4px 11px',
                  borderRadius: '99px',
                  fontSize: '11.5px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '5px',
                  flexShrink: 0,
                  whiteSpace: 'nowrap',
                  transition: 'all 0.15s ease',
                  border: isSelected ? '1.5px solid #0b1d51' : '1px solid #cbd5e1',
                  backgroundColor: isSelected ? '#0b1d51' : '#ffffff',
                  color: isSelected ? '#ffffff' : '#334155',
                  boxShadow: isSelected ? '0 2px 6px rgba(11, 29, 81, 0.25)' : 'none'
                }}
              >
                <span>{cat}</span>
                <span style={{
                  fontSize: '10px',
                  padding: '1px 6px',
                  borderRadius: '99px',
                  backgroundColor: isSelected ? 'rgba(255,255,255,0.2)' : '#f1f5f9',
                  color: isSelected ? '#ffffff' : '#475569',
                  fontWeight: '800'
                }}>
                  {count}
                </span>
              </button>
            );
          })}
        </div>

        <div className="custom-table-container" style={{ borderRadius: '0', overflowX: 'auto', fontFamily: "'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif", border: 'none' }}>
          <table className="custom-table" style={{ width: '100%', borderCollapse: 'collapse', fontFamily: "'Inter', 'Segoe UI', system-ui, -apple-system, sans-serif", fontSize: '12.5px' }}>
            <thead>
              <tr>
                <th style={{ width: '118px', padding: '11px 12px', whiteSpace: 'nowrap' }}>Item Code</th>
                <th style={{ width: '58px', padding: '11px 8px', textAlign: 'center', whiteSpace: 'nowrap' }}>Photo</th>
                <th style={{ minWidth: '175px', padding: '11px 12px', whiteSpace: 'nowrap' }}>Material Details</th>
                <th style={{ minWidth: '110px', padding: '11px 12px', whiteSpace: 'nowrap' }}>Brand Name</th>
                <th style={{ minWidth: '95px', padding: '11px 12px', whiteSpace: 'nowrap' }}>Category</th>
                <th style={{ minWidth: '150px', padding: '11px 12px', whiteSpace: 'nowrap' }}>Storage Rack</th>
                <th style={{ width: '115px', padding: '11px 12px', textAlign: 'center', whiteSpace: 'nowrap' }}>Stock Quantity</th>
                <th style={{ width: '100px', padding: '11px 10px', textAlign: 'center', whiteSpace: 'nowrap' }}>Status</th>
                <th className="print-hide" style={{ textAlign: 'right', width: '92px', padding: '11px 12px', whiteSpace: 'nowrap' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {filteredMaterials.length === 0 ? (
                <tr>
                  <td colSpan="9" style={{ textAlign: 'center', padding: '40px 20px', color: 'var(--text-muted)' }}>
                    <Layers size={36} style={{ margin: '0 auto 10px auto', opacity: 0.35, color: 'var(--accent-color)' }} />
                    <div style={{ fontWeight: '700', fontSize: '14.5px', color: 'var(--text-main)' }}>No Materials Found</div>
                    <div style={{ fontSize: '12px', marginTop: '4px' }}>No raw materials match the current filters or search term.</div>
                  </td>
                </tr>
              ) : (
                paginatedMaterials.map((m, rowIdx) => {
                  const numStock = Number(m.stock) || 0;
                  const numThresh = Number(m.threshold) || 50;
                  const isLow = numStock <= numThresh && numStock > 0;
                  const isZero = numStock <= 0;
                  const percentage = Math.min((numStock / (numThresh * 3.5)) * 100, 100);
                  const barColor = isZero ? '#ef4444' : isLow ? '#f59e0b' : '#10b981';
                  const barcodes = getMaterialBarcodes(m);

                  return (
                    <React.Fragment key={m.id}>
                      <tr style={{ transition: 'background-color 0.15s ease' }}>
                        <td
                          style={{ padding: '10px 12px', verticalAlign: 'middle', fontWeight: 'bold', cursor: 'pointer', whiteSpace: 'nowrap' }}
                          onClick={() => setExpandedMaterialId(expandedMaterialId === m.id ? null : m.id)}
                          title="Click to view/print item barcodes"
                        >
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                            {expandedMaterialId === m.id ? <ChevronUp size={15} style={{ color: 'var(--accent-color)' }} /> : <ChevronDown size={15} style={{ color: 'var(--text-muted)' }} />}
                            <span style={{ color: 'var(--accent-color)', fontWeight: '700', fontSize: '12.5px' }}>{m.itemCode || m.id}</span>
                            <Barcode size={14} style={{ color: 'var(--accent-color)', opacity: 0.75 }} />
                          </div>
                        </td>
                        <td style={{ textAlign: 'center', verticalAlign: 'middle', padding: '8px 4px' }}>
                          {m.imageUrl ? (
                            <div
                              onClick={(e) => { e.stopPropagation(); handleOpenPhotoModal(m); }}
                              style={{
                                width: '42px',
                                height: '42px',
                                borderRadius: '8px',
                                border: '1.5px solid var(--border-color)',
                                overflow: 'hidden',
                                cursor: 'pointer',
                                margin: '0 auto',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                backgroundColor: 'var(--bg-secondary)',
                                boxShadow: '0 1px 3px rgba(0,0,0,0.06)',
                                position: 'relative',
                                transition: 'all 0.15s ease'
                              }}
                              title={canEditPhoto ? "Click to view, change, or delete photo" : "Click to view photo preview"}
                              onMouseEnter={(e) => { e.currentTarget.style.transform = 'scale(1.08)'; e.currentTarget.style.borderColor = 'var(--accent-color)'; }}
                              onMouseLeave={(e) => { e.currentTarget.style.transform = 'scale(1)'; e.currentTarget.style.borderColor = 'var(--border-color)'; }}
                            >
                              <img
                                src={getCleanImageUrl(m.imageUrl)}
                                alt={m.name}
                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                onError={(e) => { e.target.style.display = 'none'; }}
                              />
                              <div style={{
                                position: 'absolute', bottom: 0, right: 0, left: 0,
                                background: 'rgba(0,0,0,0.6)', color: '#fff', fontSize: '8px',
                                display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '1px',
                                opacity: 0.85
                              }}>
                                {canEditPhoto ? <Camera size={10} /> : <Eye size={10} />}
                              </div>
                            </div>
                          ) : canEditPhoto ? (
                            <button
                              type="button"
                              onClick={(e) => { e.stopPropagation(); handleOpenPhotoModal(m); }}
                              style={{
                                width: '40px',
                                height: '40px',
                                borderRadius: '8px',
                                backgroundColor: 'var(--bg-secondary)',
                                border: '1.5px dashed var(--accent-color, #6366f1)',
                                display: 'flex',
                                flexDirection: 'column',
                                alignItems: 'center',
                                justifyContent: 'center',
                                margin: '0 auto',
                                color: 'var(--accent-color, #6366f1)',
                                cursor: 'pointer',
                                transition: 'all 0.15s ease',
                                padding: '2px',
                                outline: 'none'
                              }}
                              title="Click to add photo for this material"
                              onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = 'rgba(99, 102, 241, 0.12)'; e.currentTarget.style.transform = 'scale(1.05)'; }}
                              onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = 'var(--bg-secondary)'; e.currentTarget.style.transform = 'scale(1)'; }}
                            >
                              <Camera size={13} />
                              <span style={{ fontSize: '7.5px', fontWeight: '800', marginTop: '1px' }}>+PHOTO</span>
                            </button>
                          ) : (
                            <div
                              style={{
                                width: '40px',
                                height: '40px',
                                borderRadius: '8px',
                                backgroundColor: 'var(--bg-secondary)',
                                border: '1px solid var(--border-color)',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                margin: '0 auto',
                                color: 'var(--text-muted)',
                                opacity: 0.45
                              }}
                              title="No photo attached (view-only mode)"
                            >
                              <ImageIcon size={16} />
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '10px 12px', verticalAlign: 'middle' }}>
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <strong style={{ display: 'block', fontSize: '12.5px', color: 'var(--text-main)', fontWeight: '700', lineHeight: '1.3' }}>{m.name}</strong>
                            <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: '500' }}>Threshold: {m.threshold} {m.unit}</span>
                          </div>
                        </td>
                        <td style={{ padding: '10px 12px', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                          {(() => {
                            const brand = getMaterialBrand(m);
                            if (!brand || brand === '—') {
                              return <span style={{ color: 'var(--text-muted)', fontSize: '12.5px', fontWeight: '500' }}>—</span>;
                            }
                            const brandStyle = getBrandColorStyle(brand);
                            return (
                              <span style={{
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '3px 8px',
                                borderRadius: '6px',
                                fontSize: '11px',
                                fontWeight: '800',
                                letterSpacing: '0.04em',
                                backgroundColor: brandStyle.bg,
                                color: brandStyle.color,
                                border: `1px solid ${brandStyle.border}`,
                                textTransform: 'uppercase',
                                whiteSpace: 'nowrap'
                              }}>
                                🏢 {brand}
                              </span>
                            );
                          })()}
                        </td>
                        <td style={{ padding: '10px 12px', verticalAlign: 'middle', whiteSpace: 'nowrap' }}>
                          <span className="status-badge" style={{ backgroundColor: 'var(--bg-secondary)', color: 'var(--text-main)', border: '1px solid var(--border-color)', fontSize: '11px', fontWeight: '600', padding: '3px 8px', borderRadius: '6px' }}>
                            {m.category || 'Accessory'}
                          </span>
                        </td>
                        <td style={{ padding: '10px 12px', verticalAlign: 'middle', fontSize: '12.5px' }}>
                          {(() => {
                            const raw = (m.location || 'Main Store').trim().replace(/^[\s,]+|[\s,]+$/g, '');
                            const parts = raw.split(',').map(s => s.trim().replace(/^[\s,]+|[\s,]+$/g, '')).filter(Boolean);
                            const locList = parts.length > 0 ? parts : ['Main Store'];

                            return (
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px', alignItems: 'flex-start' }}>
                                {locList.map((loc, lIdx) => (
                                  <span
                                    key={lIdx}
                                    style={{
                                      padding: '3px 9px',
                                      borderRadius: '6px',
                                      fontSize: '11px',
                                      fontWeight: '600',
                                      backgroundColor: 'rgba(99, 102, 241, 0.08)',
                                      color: 'var(--accent-color)',
                                      border: '1px solid rgba(99, 102, 241, 0.2)',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px',
                                      whiteSpace: 'nowrap'
                                    }}
                                    title={loc}
                                  >
                                    📍 {loc}
                                  </span>
                                ))}
                              </div>
                            );
                          })()}
                        </td>
                        <td style={{ padding: '10px 12px', verticalAlign: 'middle', textAlign: 'center', whiteSpace: 'nowrap' }}>
                          <strong style={{ fontSize: '12.5px', fontWeight: '800', color: isZero ? '#ef4444' : isLow ? '#f59e0b' : 'var(--text-main)' }}>
                            {numStock.toLocaleString()}
                          </strong> <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: '600' }}>{m.unit}</span>
                          <div className="stock-progress-bar" style={{ width: '76px', height: '5px', borderRadius: '3px', margin: '5px auto 0 auto', backgroundColor: 'var(--bg-secondary)' }}>
                            <div
                              className="stock-progress-fill"
                              style={{ width: `${Math.max(5, percentage)}%`, backgroundColor: barColor, borderRadius: '3px', height: '100%' }}
                            />
                          </div>
                        </td>

                        <td style={{ padding: '10px 10px', verticalAlign: 'middle', textAlign: 'center', whiteSpace: 'nowrap' }}>
                          {isZero ? (
                            <span className="status-badge" style={{ backgroundColor: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: '1px solid rgba(239, 68, 68, 0.25)', fontSize: '11px', fontWeight: '700', padding: '3px 9px', borderRadius: '6px', whiteSpace: 'nowrap' }}>
                              Zero Stock
                            </span>
                          ) : isLow ? (
                            <span className="status-badge" style={{ backgroundColor: 'rgba(245, 158, 11, 0.1)', color: '#f59e0b', border: '1px solid rgba(245, 158, 11, 0.25)', fontSize: '11px', fontWeight: '700', padding: '3px 9px', borderRadius: '6px', whiteSpace: 'nowrap' }}>
                              Low Stock
                            </span>
                          ) : (
                            <span className="status-badge verified" style={{ fontSize: '11px', fontWeight: '700', padding: '3px 9px', borderRadius: '6px', whiteSpace: 'nowrap' }}>
                              In Stock
                            </span>
                          )}
                        </td>
                        <td className="print-hide" style={{ padding: '10px 12px', verticalAlign: 'middle', textAlign: 'right' }}>
                          <div style={{ display: 'flex', justifyContent: 'flex-end', alignItems: 'center' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-xs"
                              onClick={() => handleOpenTraceability(m)}
                              style={{
                                padding: '5px 10px',
                                backgroundColor: 'var(--accent-light)',
                                border: '1px solid var(--accent-color)',
                                color: 'var(--accent-color)',
                                borderRadius: '6px',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                fontWeight: '700',
                                fontSize: '11.5px',
                                boxShadow: '0 1px 2px rgba(99, 102, 241, 0.12)',
                                transition: 'all 0.15s ease'
                              }}
                              title={`Trace lifecycle & movement history for ${m.name}`}
                            >
                              <Activity size={13} />
                              <span>Trace</span>
                            </button>
                          </div>
                        </td>
                      </tr>
                      {expandedMaterialId === m.id && (
                        <tr>
                          <td colSpan="9" style={{ padding: '16px', backgroundColor: 'var(--bg-primary)' }}>
                            <div style={{
                              backgroundColor: 'var(--bg-secondary)',
                              border: '1px solid var(--border-color)',
                              borderRadius: 'var(--border-radius-sm)',
                              padding: '16px'
                            }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                                <div>
                                  <h4 style={{ margin: 0, fontSize: '14px', fontWeight: '700', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <Barcode size={16} className="text-accent" />
                                    Packet-Wise Barcode Registry ({barcodes.length} Packets | {m.stock.toLocaleString()} {m.unit} Total)
                                  </h4>
                                  <p style={{ margin: '2px 0 0 0', fontSize: '11px', color: 'var(--text-muted)' }}>
                                    Labels are generated packet-wise (1 sticker per packet). Total stock: {m.stock.toLocaleString()} {m.unit}.
                                  </p>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '8px', fontSize: '12px' }}>
                                    <span style={{ fontWeight: '700', color: 'var(--text-main)' }}>📦 Total Packets:</span>
                                    <input
                                      type="number"
                                      min="1"
                                      max="200"
                                      value={materialPackets[m.id] ?? m.packets ?? 1}
                                      onChange={(e) => {
                                        const val = parseInt(e.target.value, 10);
                                        setMaterialPackets(prev => ({ ...prev, [m.id]: isNaN(val) || val < 1 ? 1 : val }));
                                      }}
                                      style={{
                                        width: '65px', padding: '3px 8px', borderRadius: '4px',
                                        border: '1.5px solid var(--border-color)', background: 'var(--bg-primary)',
                                        color: 'var(--text-main)', textAlign: 'center', fontWeight: '800'
                                      }}
                                    />
                                    <span style={{ fontSize: '11px', color: '#6366f1', fontWeight: '700' }}>({barcodes.length} Packet Sticker Labels)</span>
                                  </div>

                                  {/* Packet Location Assignment UI */}
                                  <div style={{
                                    marginTop: '10px',
                                    padding: '10px 12px',
                                    background: 'var(--bg-primary)',
                                    border: '1px solid var(--border-color)',
                                    borderRadius: '6px'
                                  }}>
                                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                                      <span style={{ fontSize: '11.5px', fontWeight: '800', color: 'var(--text-main)' }}>
                                        📍 Packet Location Assignment:
                                      </span>
                                      <div style={{ display: 'flex', gap: '6px' }}>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setMaterialLocationModes(prev => ({ ...prev, [m.id]: 'same' }));
                                          }}
                                          style={{
                                            padding: '3px 8px', fontSize: '10px', fontWeight: '800', borderRadius: '4px', cursor: 'pointer',
                                            background: (materialLocationModes[m.id] || 'same') === 'same' ? 'var(--accent-color)' : 'var(--bg-secondary)',
                                            color: (materialLocationModes[m.id] || 'same') === 'same' ? '#fff' : 'var(--text-main)',
                                            border: (materialLocationModes[m.id] || 'same') === 'same' ? 'none' : '1px solid var(--border-color)'
                                          }}
                                        >
                                          📍 Same Location (All Packets)
                                        </button>
                                        <button
                                          type="button"
                                          onClick={() => {
                                            setMaterialLocationModes(prev => ({ ...prev, [m.id]: 'multiple' }));
                                            const total = parseInt(materialPackets[m.id] ?? m.packets ?? 1, 10);
                                            if (!materialLocationGroups[m.id] || materialLocationGroups[m.id].length <= 1) {
                                              setMaterialLocationGroups(prev => ({
                                                ...prev,
                                                [m.id]: [
                                                  { location: m.location || 'hall 1 rack 2', count: Math.ceil(total / 2) },
                                                  { location: 'hall 2 rack 3', count: Math.floor(total / 2) || 1 }
                                                ]
                                              }));
                                            }
                                          }}
                                          style={{
                                            padding: '3px 8px', fontSize: '10px', fontWeight: '800', borderRadius: '4px', cursor: 'pointer',
                                            background: (materialLocationModes[m.id] || 'same') === 'multiple' ? 'var(--accent-color)' : 'var(--bg-secondary)',
                                            color: (materialLocationModes[m.id] || 'same') === 'multiple' ? '#fff' : 'var(--text-main)',
                                            border: (materialLocationModes[m.id] || 'same') === 'multiple' ? 'none' : '1px solid var(--border-color)'
                                          }}
                                        >
                                          🔀 Split Across Locations
                                        </button>
                                      </div>
                                    </div>

                                    {(materialLocationModes[m.id] || 'same') === 'same' ? (
                                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px', marginTop: '4px' }}>
                                        <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                                          Location: <strong style={{ color: 'var(--text-main)' }}>{m.location || 'Main Store'}</strong> (All {barcodes.length} packet stickers use this location)
                                        </div>
                                        <button
                                          type="button"
                                          onClick={() => handleSaveLocationSetup(m)}
                                          disabled={saveStatus[m.id] === 'saving'}
                                          style={{
                                            fontSize: '10px', fontWeight: '800', padding: '3px 10px', borderRadius: '4px',
                                            border: 'none',
                                            background: saveStatus[m.id] === 'saved' ? '#059669' : saveStatus[m.id] === 'error' ? '#ef4444' : '#10b981',
                                            color: '#ffffff', cursor: 'pointer',
                                            display: 'inline-flex', alignItems: 'center',
                                            transition: 'all 0.2s ease'
                                          }}
                                        >
                                          {saveStatus[m.id] === 'saving' ? '⏳ Saving...' :
                                            saveStatus[m.id] === 'saved' ? '✓ Saved!' :
                                              saveStatus[m.id] === 'error' ? '❌ Error!' :
                                                '💾 Save Setup'}
                                        </button>
                                      </div>
                                    ) : (
                                      <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '8px' }}>
                                        {(materialLocationGroups[m.id] || []).map((grp, idx) => (
                                          <div key={idx} style={{ display: 'flex', gap: '6px', alignItems: 'center' }}>
                                            <div style={{ flex: 2 }}>
                                              <input
                                                type="text"
                                                placeholder="e.g. hall 1 rack 2"
                                                value={grp.location}
                                                onChange={e => {
                                                  const val = e.target.value;
                                                  setMaterialLocationGroups(prev => ({
                                                    ...prev,
                                                    [m.id]: (prev[m.id] || []).map((g, i) => i === idx ? { ...g, location: val } : g)
                                                  }));
                                                }}
                                                style={{
                                                  width: '100%', padding: '3px 6px', fontSize: '11.5px', borderRadius: '4px',
                                                  border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', color: 'var(--text-main)'
                                                }}
                                              />
                                            </div>
                                            <div style={{ flex: 1, display: 'flex', alignItems: 'center', gap: '4px' }}>
                                              <input
                                                type="number"
                                                min="1"
                                                value={grp.count}
                                                onChange={e => {
                                                  const val = parseInt(e.target.value, 10) || 1;
                                                  setMaterialLocationGroups(prev => ({
                                                    ...prev,
                                                    [m.id]: (prev[m.id] || []).map((g, i) => i === idx ? { ...g, count: val } : g)
                                                  }));
                                                }}
                                                style={{
                                                  width: '50px', padding: '3px 4px', fontSize: '11.5px', borderRadius: '4px',
                                                  border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', color: 'var(--text-main)',
                                                  textAlign: 'center', fontWeight: '800'
                                                }}
                                              />
                                              <span style={{ fontSize: '10px', color: 'var(--text-muted)' }}>pkts</span>
                                            </div>
                                          </div>
                                        ))}

                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '2px', width: '100%' }}>
                                          <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                                            <button
                                              type="button"
                                              onClick={() => {
                                                const total = parseInt(materialPackets[m.id] ?? m.packets ?? 1, 10);
                                                const currentGroups = materialLocationGroups[m.id] || [];
                                                const allocated = currentGroups.reduce((s, g) => s + (parseInt(g.count, 10) || 0), 0);
                                                const remaining = Math.max(1, total - allocated);
                                                setMaterialLocationGroups(prev => ({
                                                  ...prev,
                                                  [m.id]: [...(prev[m.id] || []), { location: '', count: remaining }]
                                                }));
                                              }}
                                              style={{
                                                fontSize: '10px', fontWeight: '700', padding: '3px 8px', borderRadius: '4px',
                                                border: '1px solid var(--border-color)', background: 'var(--bg-secondary)', cursor: 'pointer'
                                              }}
                                            >
                                              + Add Location
                                            </button>
                                            <button
                                              type="button"
                                              onClick={() => handleSaveLocationSetup(m)}
                                              disabled={saveStatus[m.id] === 'saving'}
                                              style={{
                                                fontSize: '10px', fontWeight: '800', padding: '3px 10px', borderRadius: '4px',
                                                border: 'none',
                                                background: saveStatus[m.id] === 'saved' ? '#059669' : saveStatus[m.id] === 'error' ? '#ef4444' : '#10b981',
                                                color: '#ffffff', cursor: 'pointer',
                                                display: 'inline-flex', alignItems: 'center',
                                                transition: 'all 0.2s ease'
                                              }}
                                            >
                                              {saveStatus[m.id] === 'saving' ? '⏳ Saving...' :
                                                saveStatus[m.id] === 'saved' ? '✓ Saved!' :
                                                  saveStatus[m.id] === 'error' ? '❌ Error!' :
                                                    '💾 Save Location Setup'}
                                            </button>
                                          </div>

                                          {(() => {
                                            const total = parseInt(materialPackets[m.id] ?? m.packets ?? 1, 10);
                                            const currentGroups = materialLocationGroups[m.id] || [];
                                            const allocated = currentGroups.reduce((s, g) => s + (parseInt(g.count, 10) || 0), 0);
                                            return (
                                              <span style={{ fontSize: '10px', fontWeight: '800', color: allocated === total ? '#10b981' : '#f59e0b' }}>
                                                {allocated === total ? `✅ ${allocated}/${total} Allocated` : `⚠️ ${allocated}/${total} Allocated`}
                                              </span>
                                            );
                                          })()}
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                </div>
                                <button
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => handlePrintBarcodes(barcodes, m)}
                                  disabled={barcodes.length === 0}
                                  style={{ display: 'flex', alignItems: 'center', gap: '4px', height: '32px', fontSize: '11px' }}
                                >
                                  <Printer size={13} />
                                  <span>Print All {barcodes.length} Packet Labels</span>
                                </button>
                              </div>

                              {barcodes.length === 0 ? (
                                <div style={{ textAlign: 'center', padding: '16px', color: 'var(--text-muted)', fontSize: '12px' }}>
                                  No items registered (Stock level is 0).
                                </div>
                              ) : (
                                <div style={{
                                  display: 'grid',
                                  gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                                  gap: '14px',
                                  maxHeight: '360px',
                                  overflowY: 'auto',
                                  padding: '4px 6px 4px 2px'
                                }}>
                                  {barcodes.map((code, idx) => (
                                    <div
                                      key={`${m.id}-pkt-${idx + 1}`}
                                      style={{
                                        display: 'flex',
                                        flexDirection: 'column',
                                        backgroundColor: 'var(--bg-primary)',
                                        padding: '12px',
                                        borderRadius: '8px',
                                        border: '1.5px solid var(--border-color)',
                                        boxShadow: 'var(--shadow-sm)',
                                        gap: '8px',
                                        boxSizing: 'border-box',
                                        minWidth: 0
                                      }}
                                    >
                                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                                        <span style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-muted)' }}>
                                          Packet #{idx + 1} of {barcodes.length}
                                        </span>
                                        <span style={{ fontSize: '10.5px', fontWeight: '700', padding: '2px 7px', borderRadius: '4px', background: 'rgba(99, 102, 241, 0.1)', color: '#6366f1', whiteSpace: 'nowrap' }}>
                                          {m.category || 'Accessory'}
                                        </span>
                                      </div>

                                      <div style={{ fontSize: '13px', fontWeight: '800', color: 'var(--text-main)', borderBottom: '1px solid var(--border-color)', paddingBottom: '4px', wordBreak: 'break-word', lineHeight: '1.3' }}>
                                        {m.name}
                                      </div>

                                      <div style={{
                                        backgroundColor: 'var(--bg-secondary)',
                                        borderRadius: '6px',
                                        padding: '8px 10px',
                                        border: '1px solid var(--border-color)',
                                        fontSize: '11.5px',
                                        display: 'flex',
                                        flexDirection: 'column',
                                        gap: '5px'
                                      }}>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                                          <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>Item Code:</span>
                                          <strong style={{ fontFamily: 'monospace', color: 'var(--text-main)', fontSize: '12px' }}>{m.itemCode || m.id}</strong>
                                        </div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                                          <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>MAT Name:</span>
                                          <strong style={{ color: 'var(--text-main)', fontSize: '11.5px', textAlign: 'right', wordBreak: 'break-word' }}>{m.name || m.materialName || '-'}</strong>
                                        </div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                                          <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>PO No:</span>
                                          <strong style={{ color: 'var(--text-main)', fontSize: '11.5px' }}>{m.poNumber || m.po || m.poNo || m.billNo || m.invoiceNo || 'N/A'}</strong>
                                        </div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                                          <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>Quantity:</span>
                                          <strong style={{ color: 'var(--text-main)', fontSize: '11.5px', fontWeight: '800' }}>
                                            {Math.round((Number(m.stock || 0) / Math.max(1, barcodes.length)) * 100) / 100} {m.unit || 'Pcs'}
                                          </strong>
                                        </div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline', gap: '8px' }}>
                                          <span style={{ color: 'var(--text-muted)', fontSize: '11px', flexShrink: 0 }}>Location:</span>
                                          <strong style={{ color: '#059669', textAlign: 'right', fontSize: '11.5px', wordBreak: 'break-word' }}>
                                            📍 {getPacketLocationForMaterial(m, idx + 1)}
                                          </strong>
                                        </div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                                          <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>Date & Time:</span>
                                          <strong style={{ color: 'var(--text-main)', fontSize: '11px' }}>{formatDateTime(m.createdAt || m.inwardDate || m.date)}</strong>
                                        </div>
                                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                                          <span style={{ color: 'var(--text-muted)', fontSize: '11px' }}>Received By:</span>
                                          <strong style={{ color: 'var(--text-main)', fontSize: '11.5px' }}>{m.receivedBy || m.storeIncharge || m.operator || currentUser?.name || currentUser?.username || 'Paras'}</strong>
                                        </div>
                                      </div>

                                      <BarcodeVisual code={code || m.itemCode || m.id} />

                                      <button
                                        className="btn btn-secondary btn-sm"
                                        style={{ marginTop: '2px', width: '100%', fontSize: '11px', height: '28px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px' }}
                                        onClick={() => handlePrintBarcodes([code || m.itemCode || m.id], m)}
                                      >
                                        <Printer size={12} />
                                        <span>Print Label</span>
                                      </button>
                                    </div>
                                  ))}
                                </div>
                              )}
                            </div>
                          </td>
                        </tr>
                      )}
                    </React.Fragment>
                  );
                })
              )}
            </tbody>
          </table>
          <PaginationBar
            page={page}
            setPage={setPage}
            rpp={rpp}
            setRpp={setRpp}
            totalItems={filteredMaterials.length}
            rppOptions={[5, 10, 20, 50, 100]}
          />
        </div>
      </div>
      {/* Invisible print-only barcode sheet matching physical label format */}
      {printQueue && (
        <div className="barcode-print-sheet" style={{ display: 'none' }}>
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(2, 1fr)',
            gap: '12px',
            backgroundColor: '#ffffff',
            padding: '12px',
            color: '#000000',
            fontFamily: 'Arial, sans-serif'
          }}>
            {printQueue.barcodes.map((code, idx) => {
              const m = printQueue.material || {};
              const rollNum = idx + 1;
              const barcodeId = code || m.itemCode || m.id || 'MT1000';
              const pktLoc = getPacketLocationForMaterial(m, rollNum);
              const poNo = m.poNumber || m.po || m.poNo || m.billNo || m.invoiceNo || 'N/A';
              const receivedBy = m.receivedBy || m.storeIncharge || m.operator || currentUser?.name || currentUser?.username || 'Paras';
              const entryDate = formatDateTime(m.createdAt || m.inwardDate || m.date);
              const totalPackets = Math.max(1, printQueue.barcodes.length);
              const pktQty = Math.round((Number(m.stock || 0) / totalPackets) * 100) / 100;
              const pktQtyText = `${pktQty} ${m.unit || 'Pcs'}`;

              return (
                <div
                  key={`${m.id || 'mat'}-print-${idx + 1}`}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    padding: '8px',
                    border: '1.5px solid #000000',
                    borderRadius: '4px',
                    pageBreakInside: 'avoid',
                    backgroundColor: '#ffffff',
                    boxSizing: 'border-box'
                  }}
                >
                  {/* Grid Table matching user's exact specification */}
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '10.5px', margin: '0 0 8px 0', border: '1.5px solid #000' }}>
                    <tbody>
                      <tr>
                        <td style={{ border: '1px solid #444', background: '#f4f4f4', padding: '3px 5px', fontWeight: 'bold', width: '38%' }}>BARCODE ID</td>
                        <td style={{ border: '1px solid #444', padding: '3px 5px', fontWeight: 'bold', fontFamily: 'monospace' }}>{barcodeId}</td>
                      </tr>
                      <tr>
                        <td style={{ border: '1px solid #444', background: '#f4f4f4', padding: '3px 5px', fontWeight: 'bold' }}>MAT NAME</td>
                        <td style={{ border: '1px solid #444', padding: '3px 5px', fontWeight: 'bold' }}>{m.name || m.materialName || 'KT-5060'}</td>
                      </tr>
                      <tr>
                        <td style={{ border: '1px solid #444', background: '#f4f4f4', padding: '3px 5px', fontWeight: 'bold' }}>PO NO</td>
                        <td style={{ border: '1px solid #444', padding: '3px 5px', fontWeight: 'bold' }}>{poNo}</td>
                      </tr>
                      <tr>
                        <td style={{ border: '1px solid #444', background: '#f4f4f4', padding: '3px 5px', fontWeight: 'bold' }}>QUANTITY</td>
                        <td style={{ border: '1px solid #444', padding: '3px 5px', fontWeight: 'bold' }}>{pktQtyText}</td>
                      </tr>
                      <tr>
                        <td style={{ border: '1px solid #444', background: '#f4f4f4', padding: '3px 5px', fontWeight: 'bold' }}>LOCATION</td>
                        <td style={{ border: '1px solid #444', padding: '3px 5px', fontWeight: 'bold' }}>📍 {pktLoc}</td>
                      </tr>
                      <tr>
                        <td style={{ border: '1px solid #444', background: '#f4f4f4', padding: '3px 5px', fontWeight: 'bold' }}>DATE & TIME</td>
                        <td style={{ border: '1px solid #444', padding: '3px 5px' }}>{entryDate}</td>
                      </tr>
                      <tr>
                        <td style={{ border: '1px solid #444', background: '#f4f4f4', padding: '3px 5px', fontWeight: 'bold' }}>RECEIVED BY</td>
                        <td style={{ border: '1px solid #444', padding: '3px 5px' }}>{receivedBy}</td>
                      </tr>
                    </tbody>
                  </table>

                  {/* 1D Barcode */}
                  <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', marginTop: '4px' }}>
                    <BarcodeVisual code={barcodeId} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}
      {/* Delete Request Modal (Non-Admin Users) */}
      {deleteRequestModal && typeof document !== 'undefined' && createPortal(
        <div className="modal-overlay" style={{ position: 'fixed', inset: 0, zIndex: 99998, display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(15, 23, 42, 0.72)', backdropFilter: 'blur(5px)' }}>
          <div className="modal-content animate-scale" style={{ maxWidth: '460px' }}>
            <div className="modal-header">
              <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Trash2 size={18} style={{ color: 'var(--danger)' }} />
                Request Material Deletion
              </h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setDeleteRequestModal(null)}>Cancel</button>
            </div>

            <div style={{ padding: '4px 0 16px' }}>
              {/* Material Info */}
              <div style={{
                padding: '12px 14px', borderRadius: 'var(--border-radius-sm)', marginBottom: '16px',
                backgroundColor: 'var(--danger-light)', border: '1px solid rgba(239,68,68,0.2)'
              }}>
                <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--danger)', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: '4px' }}>Material to Delete</div>
                <div style={{ fontWeight: '700', fontSize: '14px', color: 'var(--text-main)' }}>{deleteRequestModal.name}</div>
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', marginTop: '2px' }}>
                  ID: {deleteRequestModal.id} &bull; {deleteRequestModal.category} &bull; Stock: {deleteRequestModal.stock} {deleteRequestModal.unit}
                </div>
              </div>
              <p style={{ color: 'var(--text-muted)', fontSize: '13px', marginBottom: '16px' }}>
                You do not have permission to delete materials directly. Your request will be sent to an Admin for review.
              </p>
              {validationError && (
                <div className="auth-alert error" style={{ padding: '8px 12px', marginBottom: '16px', display: 'flex', gap: '6px', alignItems: 'center' }}>
                  <AlertCircle size={15} style={{ flexShrink: 0 }} />
                  <span>{validationError}</span>
                </div>
              )}

              <div className="form-group">
                <label className="form-label">Reason for Deletion <span style={{ color: 'var(--danger)' }}>*</span></label>
                <textarea
                  className="form-input"
                  rows={3}
                  placeholder="e.g. Obsolete material, replaced by new stock, duplicated entry..."
                  value={deleteReason}
                  onChange={(e) => {
                    setDeleteReason(e.target.value);
                    if (validationError) setValidationError('');
                  }}
                  style={{ resize: 'vertical', minHeight: '80px', fontFamily: 'inherit' }}
                />
              </div>
            </div>

            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', borderTop: '1px solid var(--border-color)', paddingTop: '16px' }}>
              <button className="btn btn-secondary" onClick={() => setDeleteRequestModal(null)}>Cancel</button>
              <button
                className="btn"
                onClick={handleSubmitDeleteRequest}
                style={{
                  backgroundColor: 'var(--accent-color)', color: '#fff', border: 'none',
                  padding: '8px 20px', borderRadius: 'var(--border-radius-sm)',
                  fontWeight: '700', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '6px'
                }}
              >
                <ClipboardCheck size={14} />
                Submit for Admin Approval
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Custom Confirmation Modal */}
      {confirmModal && typeof document !== 'undefined' && createPortal(
        <div className="modal-overlay" style={{ position: 'fixed', inset: 0, zIndex: 99998, display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'rgba(15, 23, 42, 0.72)', backdropFilter: 'blur(5px)' }}>
          <div className="modal-content animate-scale" style={{ maxWidth: '400px', padding: '24px' }}>
            <h3 style={{ margin: '0 0 12px 0', fontSize: '16px', fontWeight: '700', color: confirmModal.isDanger ? 'var(--danger)' : 'var(--text-main)' }}>Confirm Action</h3>
            <p style={{ color: 'var(--text-muted)', fontSize: '14px', marginBottom: '20px', lineHeight: '1.4' }}>
              {confirmModal.message}
            </p>
            <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setConfirmModal(null)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => {
                  confirmModal.onConfirm();
                  setConfirmModal(null);
                }}
                style={{
                  backgroundColor: confirmModal.isDanger ? 'var(--danger)' : 'var(--accent-color)',
                  color: '#fff',
                  border: 'none'
                }}
              >
                Confirm
              </button>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* Material Traceability & Movement Audit Modal */}
      {traceModalData && typeof document !== 'undefined' && createPortal(
        <div
          className="modal-overlay"
          style={{
            position: 'fixed',
            inset: 0,
            width: '100vw',
            height: '100vh',
            backgroundColor: 'rgba(15, 23, 42, 0.72)',
            backdropFilter: 'blur(5px)',
            WebkitBackdropFilter: 'blur(5px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 99999,
            padding: '16px',
            boxSizing: 'border-box'
          }}
          onClick={() => setTraceModalData(null)}
        >
          <div
            className="modal-content animate-scale"
            style={{
              maxWidth: '1360px',
              width: '96vw',
              maxHeight: '94vh',
              overflowY: 'auto',
              padding: '24px 28px',
              borderRadius: '16px',
              backgroundColor: 'var(--bg-card, #ffffff)',
              boxShadow: '0 25px 60px -15px rgba(0, 0, 0, 0.5)',
              border: '1.5px solid var(--border-color, #dbeafe)',
              position: 'relative',
              boxSizing: 'border-box'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1px solid var(--border-color)', paddingBottom: '16px', marginBottom: '20px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                {traceModalData.material.imageUrl ? (
                  <div
                    onClick={() => setPhotoModalData(traceModalData.material)}
                    style={{
                      width: '58px', height: '58px', borderRadius: '10px',
                      border: '2px solid var(--accent-color)', overflow: 'hidden',
                      cursor: 'pointer', flexShrink: 0, boxShadow: '0 3px 8px rgba(0,0,0,0.12)',
                      backgroundColor: 'var(--bg-secondary)',
                      display: 'flex', alignItems: 'center', justifyContent: 'center'
                    }}
                    title="Click to view material photo"
                  >
                    <img
                      src={getCleanImageUrl(traceModalData.material.imageUrl)}
                      alt={traceModalData.material.name}
                      style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                    />
                  </div>
                ) : (
                  <div style={{
                    width: '58px', height: '58px', borderRadius: '10px',
                    backgroundColor: 'var(--bg-secondary)', border: '1.5px dashed var(--border-color)',
                    display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0,
                    color: 'var(--text-muted)'
                  }}>
                    <ImageIcon size={26} style={{ opacity: 0.4 }} />
                  </div>
                )}
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                    <span style={{ backgroundColor: 'var(--accent-light, #e0f2fe)', color: 'var(--accent-color, #0284c7)', padding: '5px 12px', borderRadius: '6px', fontSize: '13px', fontWeight: '800', fontFamily: 'monospace', letterSpacing: '0.03em', border: '1px solid var(--border-color, #bae6fd)', display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                      <QrCode size={13} /> Item Code: {traceModalData.material.itemCode || traceModalData.material.id}
                    </span>
                    {traceModalData.material.itemCode && traceModalData.material.id && String(traceModalData.material.id).toLowerCase() !== String(traceModalData.material.itemCode).toLowerCase() && (
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)', backgroundColor: 'var(--bg-secondary)', padding: '3px 8px', borderRadius: '4px', border: '1px solid var(--border-color)', fontWeight: '600' }}>
                        Legacy Code: {traceModalData.material.id}
                      </span>
                    )}
                    <h3 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: 'var(--text-main)' }}>
                      {traceModalData.material.name}
                    </h3>
                  </div>
                  <p style={{ margin: '4px 0 0 0', fontSize: '12.5px', color: 'var(--text-muted)' }}>
                    Category: <strong>{traceModalData.material.category}</strong> • Storage Location: <strong>{traceModalData.material.location || 'Main Store'}</strong> • Unit: <strong>{traceModalData.material.unit || 'Pcs'}</strong>
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                {traceModalData.traceInfo && (
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => handlePrintTraceReport(traceModalData.material, traceModalData.traceInfo)}
                    style={{ display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '700', fontSize: '12px', padding: '6px 14px', borderRadius: '8px' }}
                  >
                    <Printer size={14} />
                    <span>Print Audit Report</span>
                  </button>
                )}
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setTraceModalData(null)}
                  style={{ padding: '6px 12px', fontWeight: '800', fontSize: '15px', borderRadius: '8px', cursor: 'pointer', lineHeight: 1 }}
                  title="Close modal (Esc)"
                >
                  ✕
                </button>
              </div>
            </div>

            {traceModalData.loading ? (
              <div style={{ textAlign: 'center', padding: '48px', color: 'var(--text-muted)' }}>
                <div className="spinner" style={{ margin: '0 auto 12px auto' }}></div>
                <span>Aggregating complete lifecycle & movement trail...</span>
              </div>
            ) : !traceModalData.traceInfo ? (
              <div style={{ textAlign: 'center', padding: '36px', color: 'var(--text-muted)' }}>
                <AlertCircle size={36} style={{ margin: '0 auto 10px auto', color: 'var(--warning)' }} />
                <h4>No Inward or Movement Logs Recorded Yet</h4>
                <p style={{ fontSize: '13px' }}>This material was created manually. When weighbridge inward captures or lot issues occur, the full trail will appear here.</p>
              </div>
            ) : (
              <div>
                {/* ── Top Item Profile Card & Live Available Stock ── */}
                <div style={{
                  background: 'var(--bg-card, #ffffff)',
                  borderRadius: 'var(--border-radius-lg, 12px)',
                  border: '1px solid var(--border-color, #dbeafe)',
                  padding: '16px 20px',
                  boxShadow: 'var(--shadow-sm, 0 1px 3px rgba(0,0,0,0.04))',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'flex-start',
                  flexWrap: 'wrap',
                  gap: '14px',
                  marginBottom: '16px'
                }}>
                  <div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '6px', flexWrap: 'wrap' }}>
                      <span style={{
                        background: 'var(--accent-light, #e0f2fe)',
                        color: 'var(--accent-color, #0284c7)',
                        fontSize: '13px',
                        fontWeight: '800',
                        padding: '3px 10px',
                        borderRadius: '6px',
                        border: '1px solid var(--border-color, #dbeafe)',
                        display: 'inline-flex',
                        alignItems: 'center',
                        gap: '4px'
                      }}>
                        <QrCode size={13} />
                        {traceModalData.material.itemCode || traceModalData.material.id}
                      </span>
                      {traceModalData.material.category && (
                        <span style={{
                          background: 'var(--bg-primary, #f1f5f9)',
                          color: 'var(--text-muted, #475569)',
                          fontSize: '11px',
                          fontWeight: '700',
                          padding: '3px 8px',
                          borderRadius: '4px',
                          border: '1px solid var(--border-color, #cbd5e1)'
                        }}>
                          {traceModalData.material.category}
                        </span>
                      )}
                      {(traceModalData.material.brand || getMaterialBrand(traceModalData.material)) && (
                        <span style={{
                          background: 'var(--bg-primary, #f1f5f9)',
                          color: 'var(--text-muted, #475569)',
                          fontSize: '11px',
                          fontWeight: '700',
                          padding: '3px 8px',
                          borderRadius: '4px',
                          border: '1px solid var(--border-color, #cbd5e1)'
                        }}>
                          Brand: {traceModalData.material.brand || getMaterialBrand(traceModalData.material)}
                        </span>
                      )}
                      {traceModalData.material.vendor && (
                        <span style={{
                          background: 'var(--bg-primary, #f1f5f9)',
                          color: 'var(--text-muted, #475569)',
                          fontSize: '11px',
                          fontWeight: '700',
                          padding: '3px 8px',
                          borderRadius: '4px',
                          border: '1px solid var(--border-color, #cbd5e1)'
                        }}>
                          Vendor: {traceModalData.material.vendor}
                        </span>
                      )}
                      {traceModalData.material.itemCode && traceModalData.material.id && String(traceModalData.material.id).toLowerCase() !== String(traceModalData.material.itemCode).toLowerCase() && (
                        <span style={{
                          background: 'var(--bg-secondary, #f8fafc)',
                          color: 'var(--text-muted, #64748b)',
                          fontSize: '11px',
                          fontWeight: '600',
                          padding: '2px 6px',
                          borderRadius: '4px',
                          border: '1px solid var(--border-color, #e2e8f0)'
                        }}>
                          Legacy: {traceModalData.material.id}
                        </span>
                      )}
                    </div>
                    <h2 style={{ margin: 0, fontSize: '18px', fontWeight: '800', color: 'var(--text-main, #0f172a)' }}>
                      {traceModalData.material.name}
                    </h2>
                    <div style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)', marginTop: '4px' }}>
                      Style / Lot: <strong style={{ color: 'var(--text-main, #0f172a)' }}>{traceModalData.material.style || 'N/A'}</strong> • Unit: <strong style={{ color: 'var(--text-main, #0f172a)' }}>{traceModalData.material.unit || 'PCS'}</strong> • Standard Rate: <strong style={{ color: 'var(--text-main, #0f172a)' }}>{currencySymbol} {Number(traceModalData.material.rate || 0).toFixed(2)}</strong>
                    </div>
                  </div>

                  <div style={{
                    background: 'var(--accent-light, #e0f2fe)',
                    padding: '10px 18px',
                    borderRadius: '8px',
                    textAlign: 'right',
                    border: '1px solid var(--border-color, #dbeafe)',
                    minWidth: '160px'
                  }}>
                    <div style={{ fontSize: '10.5px', textTransform: 'uppercase', color: 'var(--text-muted, #64748b)', fontWeight: '700' }}>Available Stock</div>
                    <div style={{ fontSize: '20px', fontWeight: '800', color: 'var(--accent-color, #0284c7)', marginTop: '1px' }}>
                      {Number(traceModalData.material.stock || 0).toLocaleString()} <span style={{ fontSize: '12px', fontWeight: '600' }}>{traceModalData.material.unit || 'Pcs'}</span>
                    </div>
                    <div style={{ fontSize: '11px', color: 'var(--text-muted, #64748b)', marginTop: '1px' }}>
                      📍 Bin: <strong style={{ color: 'var(--text-main, #0f172a)' }}>{traceModalData.material.location || 'Main Store'}</strong>
                    </div>
                    {(() => {
                      const ledgerNet = (Number(traceModalData.traceInfo?.totalInwardPieces) || 0) - (Number(traceModalData.traceInfo?.totalIssuedPieces) || 0);
                      const stockDiff = Number((Number(traceModalData.material?.stock || 0) - ledgerNet).toFixed(2));
                      if (Math.abs(stockDiff) < 0.01) return null;
                      return (
                        <div
                          title="Difference between current Available Stock and logged Inwards minus Issues (e.g. opening stock or direct manual edit)"
                          style={{
                            marginTop: '5px',
                            display: 'inline-block',
                            fontSize: '10px',
                            fontWeight: '700',
                            padding: '2px 7px',
                            borderRadius: '99px',
                            background: '#fffbeb',
                            color: '#b45309',
                            border: '1px solid #fde68a'
                          }}
                        >
                          Opening / Manual Adj: {stockDiff > 0 ? `+${stockDiff}` : stockDiff} {traceModalData.material.unit || 'Pcs'}
                        </div>
                      );
                    })()}
                  </div>
                </div>

                {/* ── 4 KPI Metrics ── */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: '10px',
                  marginBottom: '16px'
                }}>
                  <div style={{
                    background: 'var(--bg-primary, #f8fafc)',
                    borderRadius: '8px',
                    padding: '10px 14px',
                    border: '1px solid var(--border-color, #dbeafe)'
                  }}>
                    <div style={{ fontSize: '10.5px', textTransform: 'uppercase', color: 'var(--text-muted, #64748b)', fontWeight: '700' }}>Total Inward Received</div>
                    <div style={{ fontSize: '16px', fontWeight: '800', marginTop: '2px', color: 'var(--success, #10b981)' }}>
                      +{traceModalData.traceInfo.totalInwardPieces.toLocaleString()} {traceModalData.material.unit || 'Pcs'}
                    </div>
                    <div style={{ fontSize: '10.5px', color: 'var(--text-muted, #64748b)', marginTop: '1px' }}>
                      {traceModalData.traceInfo.captures?.length || 0} receipts ({Number(traceModalData.traceInfo.totalInwardKg || 0).toFixed(2)} Kg)
                    </div>
                  </div>

                  <div style={{
                    background: 'var(--bg-primary, #f8fafc)',
                    borderRadius: '8px',
                    padding: '10px 14px',
                    border: '1px solid var(--border-color, #dbeafe)'
                  }}>
                    <div style={{ fontSize: '10.5px', textTransform: 'uppercase', color: 'var(--text-muted, #64748b)', fontWeight: '700' }}>Total Store Issues</div>
                    <div style={{ fontSize: '16px', fontWeight: '800', marginTop: '2px', color: 'var(--danger, #ef4444)' }}>
                      -{traceModalData.traceInfo.totalIssuedPieces.toLocaleString()} {traceModalData.material.unit || 'Pcs'}
                    </div>
                    <div style={{ fontSize: '10.5px', color: 'var(--text-muted, #64748b)', marginTop: '1px' }}>
                      {traceModalData.traceInfo.issues?.filter(i => !i.isReturn).length || 0} lots consumed
                    </div>
                  </div>

                  <div style={{
                    background: 'var(--bg-primary, #f8fafc)',
                    borderRadius: '8px',
                    padding: '10px 14px',
                    border: '1px solid var(--border-color, #dbeafe)'
                  }}>
                    <div style={{ fontSize: '10.5px', textTransform: 'uppercase', color: 'var(--text-muted, #64748b)', fontWeight: '700' }}>Location Transfers</div>
                    <div style={{ fontSize: '16px', fontWeight: '800', marginTop: '2px', color: '#8b5cf6' }}>
                      {traceModalData.traceInfo.transfers?.length || 0} Relocations
                    </div>
                    <div style={{ fontSize: '10.5px', color: 'var(--text-muted, #64748b)', marginTop: '1px' }}>
                      {traceModalData.traceInfo.totalTransferredPkts || 0} packets moved
                    </div>
                  </div>

                  <div style={{
                    background: 'var(--bg-primary, #f8fafc)',
                    borderRadius: '8px',
                    padding: '10px 14px',
                    border: '1px solid var(--border-color, #dbeafe)'
                  }}>
                    <div style={{ fontSize: '10.5px', textTransform: 'uppercase', color: 'var(--text-muted, #64748b)', fontWeight: '700' }}>Total Transactions</div>
                    <div style={{ fontSize: '16px', fontWeight: '800', marginTop: '2px', color: 'var(--text-main, #0f172a)' }}>
                      {traceModalData.traceInfo.transactions?.length || 0} Entries
                    </div>
                    <div style={{ fontSize: '10.5px', color: 'var(--text-muted, #64748b)', marginTop: '1px' }}>
                      Full lifecycle statement
                    </div>
                  </div>
                </div>

                {/* ── Mode Selection Tabs ── */}
                <div style={{ display: 'flex', borderBottom: '2px solid var(--border-color, #dbeafe)', marginBottom: '16px', gap: '8px', flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    onClick={() => setTraceActiveTab('statement')}
                    style={{
                      padding: '8px 16px',
                      border: 'none',
                      background: 'none',
                      borderBottom: traceActiveTab === 'statement' ? '2.5px solid var(--accent-color, #0284c7)' : '2.5px solid transparent',
                      color: traceActiveTab === 'statement' ? 'var(--accent-color, #0284c7)' : 'var(--text-muted, #64748b)',
                      fontWeight: '800',
                      fontSize: '13px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <ClipboardList size={15} />
                    <span>Statement &amp; Ledger ({traceModalData.traceInfo.transactions?.length || 0})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTraceActiveTab('packets')}
                    style={{
                      padding: '8px 16px',
                      border: 'none',
                      background: 'none',
                      borderBottom: traceActiveTab === 'packets' ? '2.5px solid var(--accent-color, #0284c7)' : '2.5px solid transparent',
                      color: traceActiveTab === 'packets' ? 'var(--accent-color, #0284c7)' : 'var(--text-muted, #64748b)',
                      fontWeight: '700',
                      fontSize: '13px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <Barcode size={15} />
                    <span>Packet Barcodes ({traceModalData.traceInfo.packets?.length || 0})</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setTraceActiveTab('lifecycle')}
                    style={{
                      padding: '8px 16px',
                      border: 'none',
                      background: 'none',
                      borderBottom: traceActiveTab === 'lifecycle' ? '2.5px solid var(--accent-color, #0284c7)' : '2.5px solid transparent',
                      color: traceActiveTab === 'lifecycle' ? 'var(--accent-color, #0284c7)' : 'var(--text-muted, #64748b)',
                      fontWeight: '700',
                      fontSize: '13px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '6px'
                    }}
                  >
                    <Activity size={15} />
                    <span>Timeline</span>
                  </button>
                </div>

                {/* Tab 1: Full Lifecycle Timeline */}
                {traceActiveTab === 'lifecycle' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
                    {/* Inward Capture Step */}
                    <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-start' }}>
                      <div style={{ width: '36px', height: '36px', borderRadius: '50%', backgroundColor: 'rgba(16, 185, 129, 0.15)', color: '#10b981', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', flexShrink: 0 }}>
                        <PackageCheck size={18} />
                      </div>
                      <div style={{ flex: 1, backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '14px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                          <strong style={{ fontSize: '13.5px', color: 'var(--text-main)' }}>Step 1: Weighbridge Inward Capture</strong>
                          <span style={{ fontSize: '11px', color: '#047857', backgroundColor: '#d1fae5', padding: '2px 8px', borderRadius: '4px', fontWeight: 'bold' }}>
                            {traceModalData.traceInfo.captures.length} Inward Event{traceModalData.traceInfo.captures.length !== 1 ? 's' : ''}
                          </span>
                        </div>
                        {traceModalData.traceInfo.captures.map((c, idx) => (
                          <div key={idx} style={{ display: 'flex', gap: '12px', alignItems: 'center', padding: '8px 0', borderTop: idx > 0 ? '1px solid var(--border-color)' : 'none' }}>
                            {c.imageUrl && (
                              <div
                                onClick={() => setPreviewModalImage(c.imageUrl)}
                                style={{
                                  width: '44px', height: '44px', borderRadius: '6px',
                                  border: '1.5px solid var(--border-color)', overflow: 'hidden',
                                  cursor: 'pointer', flexShrink: 0,
                                  backgroundColor: 'var(--bg-primary)',
                                  display: 'flex', alignItems: 'center', justifyContent: 'center'
                                }}
                                title="Click to view inward capture photo"
                              >
                                <img
                                  src={getCleanImageUrl(c.imageUrl)}
                                  alt="Inward capture"
                                  style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                />
                              </div>
                            )}
                            <div style={{ flex: 1, fontSize: '12px', color: 'var(--text-muted)' }}>
                              <div>• Invoice: <strong>{c.invoiceNo || 'N/A'}</strong> (PO: <strong>{c.poNumber || 'N/A'}</strong>) | Supplier: <strong>{c.supplier || 'N/A'}</strong></div>
                              <div>• Captured: <strong>{c.pieces} pcs</strong> ({c.packets || 1} pkts) • Gross: {c.grossWeightKg}kg / Net: {c.netWeightKg}kg • Operator: <strong>{c.storeIncharge || 'Pooja'}</strong></div>
                              <div>• Location: <span style={{ color: 'var(--accent-color)', fontWeight: 'bold' }}>📍 {c.storeLocation || 'Main Store'}</span> • Status: <strong style={{ color: '#047857' }}>{c.approvalStatus || 'Approved'}</strong></div>
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>

                    {/* Warehouse Rack Assignment Step */}
                    <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-start' }}>
                      <div style={{ width: '36px', height: '36px', borderRadius: '50%', backgroundColor: 'rgba(99, 102, 241, 0.15)', color: 'var(--accent-color)', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', flexShrink: 0 }}>
                        <Layers size={18} />
                      </div>
                      <div style={{ flex: 1, backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '14px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                          <strong style={{ fontSize: '13.5px', color: 'var(--text-main)' }}>Step 2: Warehouse Location & Rack Placement</strong>
                          <span style={{ fontSize: '11px', color: 'var(--accent-color)', backgroundColor: 'var(--accent-light)', padding: '2px 8px', borderRadius: '4px', fontWeight: 'bold' }}>
                            Stored in {traceModalData.material.location || 'Main Store'}
                          </span>
                        </div>
                        <p style={{ margin: '0 0 6px 0', fontSize: '12px', color: 'var(--text-muted)' }}>
                          Allocated to <strong>{traceModalData.material.location || 'Main Store'}</strong> with barcode prefix <code>{traceModalData.traceInfo.primaryBarcode}</code>.
                        </p>
                      </div>
                    </div>

                    {/* Production Issuance Step */}
                    <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-start' }}>
                      <div style={{ width: '36px', height: '36px', borderRadius: '50%', backgroundColor: 'rgba(245, 158, 11, 0.15)', color: '#f59e0b', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', flexShrink: 0 }}>
                        <Scissors size={18} />
                      </div>
                      <div style={{ flex: 1, backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '14px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                          <strong style={{ fontSize: '13.5px', color: 'var(--text-main)' }}>Step 3: Cutting Lot Consumption & Issuance</strong>
                          <span style={{ fontSize: '11px', color: '#b45309', backgroundColor: '#fef3c7', padding: '2px 8px', borderRadius: '4px', fontWeight: 'bold' }}>
                            {traceModalData.traceInfo.totalIssuedPieces} {traceModalData.material.unit} Dispatched
                          </span>
                        </div>
                        {traceModalData.traceInfo.issues.length === 0 ? (
                          <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontStyle: 'italic' }}>No material issued to cutting lots yet.</div>
                        ) : (
                          <div>
                            {traceModalData.traceInfo.issues.slice(0, 10).map((iss, idx) => (
                              <div key={idx} style={{ fontSize: '12px', color: 'var(--text-muted)', padding: '5px 0', borderBottom: idx < Math.min(10, traceModalData.traceInfo.issues.length) - 1 ? '1px dashed var(--border-color)' : 'none', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '6px' }}>
                                <div>
                                  {idx === 0 && <span style={{ fontSize: '9px', fontWeight: '800', background: '#f59e0b', color: '#fff', padding: '1px 4px', borderRadius: '3px', marginRight: '5px' }}>LATEST</span>}
                                  <strong>{iss.issueId}</strong>: Issued <strong>{iss.qtyIssued} {iss.unit}</strong> to Lot <strong>#{iss.lotId}</strong> ({iss.garmentType} {iss.style ? `- ${iss.style}` : ''})
                                  {iss.receiverName && <span style={{ color: 'var(--text-muted)' }}> • Receiver: <strong>{iss.receiverName}</strong></span>}
                                </div>
                                <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: '600' }}>
                                  📅 {iss.date}
                                </div>
                              </div>
                            ))}
                            {traceModalData.traceInfo.issues.length > 10 && (
                              <button
                                onClick={() => setTraceActiveTab('issues')}
                                style={{ marginTop: '8px', fontSize: '11.5px', color: 'var(--accent-color)', background: 'none', border: 'none', cursor: 'pointer', fontWeight: '700', padding: 0 }}
                              >
                                View all {traceModalData.traceInfo.issues.length} issues in Issue History tab →
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    </div>

                    {/* Final Available Stock Balance Step */}
                    <div style={{ display: 'flex', gap: '14px', alignItems: 'flex-start' }}>
                      <div style={{ width: '36px', height: '36px', borderRadius: '50%', backgroundColor: 'rgba(16, 185, 129, 0.2)', color: '#047857', display: 'flex', alignItems: 'center', justifyContent: 'center', fontWeight: 'bold', flexShrink: 0 }}>
                        <ShieldCheck size={18} />
                      </div>
                      <div style={{ flex: 1, backgroundColor: 'rgba(16, 185, 129, 0.06)', border: '1.5px solid #10b981', borderRadius: '8px', padding: '14px' }}>
                        <strong style={{ fontSize: '13.5px', color: '#047857' }}>Step 4: Current In-Stock Verified Balance</strong>
                        <div style={{ fontSize: '12px', color: '#065f46', marginTop: '4px' }}>
                          Verified Available Balance: <strong>{traceModalData.material.stock} {traceModalData.material.unit}</strong> across <strong>{traceModalData.traceInfo.packetsCount} packets</strong> ready for dispatch.
                        </div>
                      </div>
                    </div>
                  </div>
                )}

                {/* Tab 2: Packet Barcodes Grid */}
                {traceActiveTab === 'packets' && (
                  <div>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(260px, 1fr))', gap: '12px' }}>
                      {traceModalData.traceInfo.packets?.map((pkt) => (
                        <div key={pkt.packetNo} style={{ backgroundColor: 'var(--bg-secondary)', border: '1px solid var(--border-color)', borderRadius: '8px', padding: '12px', textAlign: 'left' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                            <span style={{ fontSize: '11px', fontWeight: '800', backgroundColor: 'var(--accent-light)', color: 'var(--accent-color)', padding: '2px 6px', borderRadius: '4px' }}>
                              Packet #{pkt.packetNo} of {pkt.totalPackets}
                            </span>
                            <span style={{ fontSize: '10.5px', color: '#047857', backgroundColor: '#d1fae5', padding: '2px 6px', borderRadius: '4px', fontWeight: 'bold' }}>
                              {pkt.status}
                            </span>
                          </div>

                          <div style={{ fontSize: '13px', fontWeight: '800', color: 'var(--text-main)', marginBottom: '6px' }}>
                            {traceModalData.material.name}
                          </div>

                          <div style={{ fontSize: '11.5px', display: 'flex', flexDirection: 'column', gap: '3px', marginBottom: '8px', color: 'var(--text-muted)' }}>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span>Barcode ID (Item Code):</span>
                              <strong style={{ fontFamily: 'monospace', color: 'var(--text-main)' }}>{traceModalData.material.itemCode || pkt.barcode || traceModalData.material.id}</strong>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span>MAT Name:</span>
                              <strong style={{ color: 'var(--text-main)', textAlign: 'right', wordBreak: 'break-word' }}>{traceModalData.material.name || traceModalData.material.materialName || '-'}</strong>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span>PO No:</span>
                              <strong style={{ color: 'var(--text-main)' }}>{traceModalData.material.poNumber || traceModalData.material.po || traceModalData.material.poNo || traceModalData.material.billNo || traceModalData.material.invoiceNo || 'N/A'}</strong>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span>Quantity:</span>
                              <strong style={{ color: 'var(--text-main)', fontWeight: '800' }}>
                                {Math.round((Number(traceModalData.material.stock || 0) / Math.max(1, traceModalData.traceInfo?.packetsCount || 1)) * 100) / 100} {traceModalData.material.unit || 'Pcs'}
                              </strong>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span>Location:</span>
                              <strong style={{ color: '#059669' }}>📍 {pkt.location || getPacketLocationForMaterial(traceModalData.material, pkt.packetNo || 1)}</strong>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span>Date & Time:</span>
                              <strong style={{ color: 'var(--text-main)', fontSize: '11px' }}>{formatDateTime(traceModalData.material.createdAt || traceModalData.material.inwardDate || traceModalData.material.date)}</strong>
                            </div>
                            <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                              <span>Received By:</span>
                              <strong style={{ color: 'var(--text-main)' }}>{traceModalData.material.receivedBy || traceModalData.material.storeIncharge || traceModalData.material.operator || currentUser?.name || currentUser?.username || 'Paras'}</strong>
                            </div>
                          </div>

                          <BarcodeVisual code={traceModalData.material.itemCode || pkt.barcode || traceModalData.material.id} />

                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => handlePrintSinglePacket(traceModalData.material, { ...pkt, barcode: traceModalData.material.itemCode || pkt.barcode || traceModalData.material.id })}
                            style={{ width: '100%', marginTop: '8px', fontSize: '11px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '4px' }}
                          >
                            <Printer size={12} />
                            <span>Print Packet Label</span>
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                {/* ── TAB 1: Unified Statement & Ledger (Inward & Outgoing Issues) ── */}
                {traceActiveTab === 'statement' && (
                  <div style={{
                    background: 'var(--bg-card, #ffffff)',
                    borderRadius: 'var(--border-radius-lg, 12px)',
                    border: '1px solid var(--border-color, #dbeafe)',
                    padding: '16px 20px',
                    boxShadow: 'var(--shadow-sm, 0 1px 3px rgba(0,0,0,0.04))'
                  }}>
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '10px',
                      borderBottom: '1px solid var(--border-color, #dbeafe)',
                      paddingBottom: '12px',
                      marginBottom: '16px'
                    }}>
                      <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          onClick={() => setTraceLedgerSubTab('all')}
                          style={{
                            padding: '6px 14px',
                            borderRadius: 'var(--border-radius-sm, 6px)',
                            border: 'none',
                            fontWeight: '700',
                            fontSize: '12px',
                            cursor: 'pointer',
                            background: traceLedgerSubTab === 'all' ? 'var(--accent-color, #0284c7)' : 'var(--bg-primary, #f1f5f9)',
                            color: traceLedgerSubTab === 'all' ? '#ffffff' : 'var(--text-main, #475569)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '5px'
                          }}
                        >
                          <ClipboardList size={13} />
                          <span>Statement ({traceModalData.traceInfo.transactions?.length || 0})</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setTraceLedgerSubTab('inward')}
                          style={{
                            padding: '6px 14px',
                            borderRadius: 'var(--border-radius-sm, 6px)',
                            border: 'none',
                            fontWeight: '700',
                            fontSize: '12px',
                            cursor: 'pointer',
                            background: traceLedgerSubTab === 'inward' ? 'var(--success, #10b981)' : 'var(--bg-primary, #f1f5f9)',
                            color: traceLedgerSubTab === 'inward' ? '#ffffff' : 'var(--text-main, #475569)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '5px'
                          }}
                        >
                          <ArrowDownLeft size={13} />
                          <span>Inwards ({traceModalData.traceInfo.captures?.length || 0})</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setTraceLedgerSubTab('issue')}
                          style={{
                            padding: '6px 14px',
                            borderRadius: 'var(--border-radius-sm, 6px)',
                            border: 'none',
                            fontWeight: '700',
                            fontSize: '12px',
                            cursor: 'pointer',
                            background: traceLedgerSubTab === 'issue' ? 'var(--danger, #ef4444)' : 'var(--bg-primary, #f1f5f9)',
                            color: traceLedgerSubTab === 'issue' ? '#ffffff' : 'var(--text-main, #475569)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '5px'
                          }}
                        >
                          <ArrowUpRight size={13} />
                          <span>Issues ({traceModalData.traceInfo.issues?.filter(i => !i.isReturn).length || 0})</span>
                        </button>

                        <button
                          type="button"
                          onClick={() => setTraceLedgerSubTab('transfer')}
                          style={{
                            padding: '6px 14px',
                            borderRadius: 'var(--border-radius-sm, 6px)',
                            border: 'none',
                            fontWeight: '700',
                            fontSize: '12px',
                            cursor: 'pointer',
                            background: traceLedgerSubTab === 'transfer' ? '#8b5cf6' : 'var(--bg-primary, #f1f5f9)',
                            color: traceLedgerSubTab === 'transfer' ? '#ffffff' : 'var(--text-main, #475569)',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '5px'
                          }}
                        >
                          <ArrowRightLeft size={13} />
                          <span>Transfers ({traceModalData.traceInfo.transfers?.length || 0})</span>
                        </button>
                      </div>

                      {/* Search & Sort inside Transactions */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <div style={{ position: 'relative' }}>
                          <input
                            type="text"
                            placeholder="Search PO, Invoice, Lot #, Person..."
                            value={traceSearch}
                            onChange={(e) => setTraceSearch(e.target.value)}
                            style={{
                              height: '32px',
                              padding: '0 10px 0 28px',
                              borderRadius: 'var(--border-radius-sm, 6px)',
                              border: '1px solid var(--border-color, #dbeafe)',
                              fontSize: '12px',
                              outline: 'none',
                              background: 'var(--bg-secondary, #ffffff)',
                              color: 'var(--text-main, #0f172a)',
                              width: '210px'
                            }}
                          />
                          <Search size={13} color="var(--text-muted)" style={{ position: 'absolute', left: '8px', top: '50%', transform: 'translateY(-50%)' }} />
                        </div>

                        <select
                          value={traceSort}
                          onChange={(e) => setTraceSort(e.target.value)}
                          style={{
                            height: '32px',
                            padding: '0 10px',
                            borderRadius: 'var(--border-radius-sm, 6px)',
                            border: '1px solid var(--border-color, #dbeafe)',
                            fontSize: '12px',
                            fontWeight: '600',
                            background: 'var(--bg-secondary, #ffffff)',
                            color: 'var(--text-main, #334155)'
                          }}
                        >
                          <option value="newest">Latest First</option>
                          <option value="oldest">Oldest First</option>
                        </select>
                      </div>
                    </div>

                    {/* Detailed Ledger Table */}
                    <div style={{ overflowX: 'auto', maxHeight: '52vh', overflowY: 'auto', border: '1.5px solid var(--border-color, #dbeafe)', borderRadius: 'var(--border-radius-md, 8px)' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
                        <thead style={{ position: 'sticky', top: 0, zIndex: 10 }}>
                          <tr style={{ background: '#1e3a8a', color: '#ffffff' }}>
                            <th style={{ position: 'sticky', top: 0, zIndex: 10, background: '#1e3a8a', padding: '11px 8px', width: '38px', textAlign: 'center', fontWeight: '800', color: '#ffffff', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.4px' }}>#</th>
                            <th style={{ position: 'sticky', top: 0, zIndex: 10, background: '#1e3a8a', padding: '11px 10px', width: '135px', fontWeight: '800', color: '#ffffff', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.4px' }}>DATE &amp; TIME</th>
                            <th style={{ position: 'sticky', top: 0, zIndex: 10, background: '#1e3a8a', padding: '11px 10px', width: '110px', fontWeight: '800', color: '#ffffff', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.4px' }}>TYPE</th>
                            <th style={{ position: 'sticky', top: 0, zIndex: 10, background: '#1e3a8a', padding: '11px 10px', width: '120px', fontWeight: '800', color: '#ffffff', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.4px' }}>REF / DOC NO</th>
                            <th style={{ position: 'sticky', top: 0, zIndex: 10, background: '#1e3a8a', padding: '11px 10px', fontWeight: '800', color: '#ffffff', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.4px' }}>SOURCE → DESTINATION</th>
                            <th style={{ position: 'sticky', top: 0, zIndex: 10, background: '#1e3a8a', padding: '11px 10px', width: '90px', textAlign: 'right', fontWeight: '800', color: '#ffffff', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.4px' }}>INWARD (+)</th>
                            <th style={{ position: 'sticky', top: 0, zIndex: 10, background: '#1e3a8a', padding: '11px 10px', width: '90px', textAlign: 'right', fontWeight: '800', color: '#ffffff', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.4px' }}>OUTWARD (-)</th>
                            <th style={{ position: 'sticky', top: 0, zIndex: 10, background: '#1e3a8a', padding: '11px 12px', width: '110px', textAlign: 'right', fontWeight: '800', color: '#ffffff', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.4px' }}>BALANCE</th>
                            <th style={{ position: 'sticky', top: 0, zIndex: 10, background: '#1e3a8a', padding: '11px 10px', width: '90px', textAlign: 'center', fontWeight: '800', color: '#ffffff', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.4px' }}>WEIGHT/PKTS</th>
                            <th style={{ position: 'sticky', top: 0, zIndex: 10, background: '#1e3a8a', padding: '11px 10px', width: '110px', fontWeight: '800', color: '#ffffff', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.4px' }}>OPERATOR</th>
                            <th style={{ position: 'sticky', top: 0, zIndex: 10, background: '#1e3a8a', padding: '11px 10px', fontWeight: '800', color: '#ffffff', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.4px' }}>REMARKS</th>
                          </tr>
                        </thead>
                        <tbody>
                          {filteredTraceTransactions.length === 0 ? (
                            <tr>
                              <td colSpan="11" style={{ padding: '30px', textAlign: 'center', color: 'var(--text-muted)', fontWeight: '600' }}>
                                No transactions found for the selected filter.
                              </td>
                            </tr>
                          ) : (
                            filteredTraceTransactions.map((tx, idx) => (
                              <tr
                                key={tx.id || idx}
                                style={{
                                  borderBottom: '1px solid var(--border-color, #dbeafe)',
                                  background: idx % 2 === 1 ? 'var(--bg-primary, #f8fafc)' : 'var(--bg-card, #ffffff)'
                                }}
                              >
                                <td style={{ padding: '10px 8px', textAlign: 'center', color: 'var(--text-muted)', fontWeight: '600' }}>
                                  {tx.slNo || idx + 1}
                                </td>

                                <td style={{ padding: '10px', whiteSpace: 'nowrap', fontSize: '11.5px', color: 'var(--text-main)', fontWeight: '600' }}>
                                  {tx.date}
                                </td>

                                <td style={{ padding: '10px' }}>
                                  <span style={{
                                    display: 'inline-block',
                                    padding: '2px 7px',
                                    borderRadius: '4px',
                                    background: tx.badgeBg,
                                    color: tx.badgeColor,
                                    fontWeight: '700',
                                    fontSize: '11px'
                                  }}>
                                    {tx.typeLabel}
                                  </span>
                                </td>

                                <td style={{ padding: '10px', fontWeight: '700', color: 'var(--accent-color, #0284c7)' }}>
                                  {tx.refNo}
                                  <div style={{ fontSize: '10px', color: 'var(--text-muted)', fontWeight: 'normal' }}>
                                    {tx.mode}
                                  </div>
                                </td>

                                <td style={{ padding: '10px', fontSize: '11.5px' }}>
                                  <span style={{ color: 'var(--text-muted)' }}>{tx.source}</span> → <strong style={{ color: 'var(--text-main)' }}>{tx.destination}</strong>
                                </td>

                                <td style={{ padding: '10px', textAlign: 'right', fontWeight: '700', color: 'var(--success, #10b981)', fontSize: '12.5px' }}>
                                  {tx.inwardQty > 0 ? `+${tx.inwardQty.toLocaleString()}` : '—'}
                                </td>

                                <td style={{ padding: '10px', textAlign: 'right', fontWeight: '700', color: 'var(--danger, #ef4444)', fontSize: '12.5px' }}>
                                  {tx.outwardQty > 0 ? `-${tx.outwardQty.toLocaleString()}` : '—'}
                                </td>

                                <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '800', color: 'var(--accent-color, #0284c7)', fontSize: '12.5px', background: 'var(--accent-subtle, #f0f9ff)' }}>
                                  {tx.runningBalance != null ? `${tx.runningBalance.toLocaleString()} ${tx.uom || ''}` : '—'}
                                </td>

                                <td style={{ padding: '10px', textAlign: 'center', fontSize: '11.5px', color: 'var(--text-muted)', fontWeight: '600' }}>
                                  {tx.weightKg > 0 ? `${tx.weightKg.toFixed(2)} Kg` : (tx.packets > 0 ? `${tx.packets} Pkts` : '—')}
                                </td>

                                <td style={{ padding: '10px', fontSize: '11.5px', color: 'var(--text-main)', fontWeight: '600' }}>
                                  {tx.operator}
                                </td>

                                <td style={{ padding: '10px', fontSize: '11.5px', color: 'var(--text-muted)' }}>
                                  {tx.remarks}
                                </td>
                              </tr>
                            ))
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}
              </div>
            )}
          </div>
        </div>,
        document.body
      )}

      {/* ── MATERIAL PHOTO PREVIEW & CHANGE MODAL ───────────────────────── */}
      {photoModalData && typeof document !== 'undefined' && createPortal(
        <div
          className="modal-overlay"
          style={{
            position: 'fixed',
            inset: 0,
            width: '100vw',
            height: '100vh',
            display: 'flex', alignItems: 'center', justifyContent: 'center',
            zIndex: 100000, background: 'rgba(15, 23, 42, 0.75)', backdropFilter: 'blur(5px)',
            WebkitBackdropFilter: 'blur(5px)',
            boxSizing: 'border-box', padding: '16px'
          }}
          onClick={() => setPhotoModalData(null)}
        >
          <div
            className="panel animate-scale"
            style={{
              maxWidth: '680px', width: '92%', padding: '24px',
              borderRadius: '16px', background: 'var(--panel-bg, var(--bg-primary, #ffffff))',
              border: '1px solid var(--border-color, #e2e8f0)',
              color: 'var(--text-main, #0f172a)',
              boxShadow: '0 25px 50px -12px rgba(0,0,0,0.35)',
              position: 'relative', display: 'flex', flexDirection: 'column', gap: '16px',
              maxHeight: '90vh', overflowY: 'auto'
            }}
            onClick={(e) => e.stopPropagation()}
          >
            {/* Hidden File Input (Only if canEditPhoto) */}
            {canEditPhoto && (
              <input
                type="file"
                ref={photoFileInputRef}
                accept="image/*"
                style={{ display: 'none' }}
                onChange={handlePhotoFileUpload}
              />
            )}

            {/* Modal Header */}
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', borderBottom: '1.5px solid var(--border-color, #e2e8f0)', paddingBottom: '12px' }}>
              <div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                  <h3 style={{ margin: 0, fontSize: '1.1rem', fontWeight: '800', color: 'var(--text-main, #0f172a)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    {canEditPhoto ? (
                      <>
                        <Camera size={20} style={{ color: '#6366f1' }} /> Material Photo
                      </>
                    ) : (
                      <>
                        <Eye size={20} style={{ color: '#6366f1' }} /> Material Photo Preview
                      </>
                    )}
                  </h3>
                  {!canEditPhoto && (
                    <span style={{
                      fontSize: '10.5px',
                      fontWeight: '800',
                      padding: '2px 8px',
                      borderRadius: '6px',
                      backgroundColor: 'rgba(100, 116, 139, 0.12)',
                      color: 'var(--text-muted)',
                      border: '1px solid rgba(100, 116, 139, 0.2)'
                    }}>
                      Normal View Panel
                    </span>
                  )}
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span style={{
                    fontSize: '11.5px', fontWeight: '800', color: '#4f46e5',
                    background: 'rgba(99, 102, 241, 0.1)', padding: '2px 8px', borderRadius: '6px'
                  }}>
                    {photoModalData.id}
                  </span>
                  <span style={{ fontSize: '13px', fontWeight: '700', color: 'var(--text-main)' }}>
                    {photoModalData.name}
                  </span>
                  <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                    ({photoModalData.category || 'Accessory'})
                  </span>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setPhotoModalData(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-muted, #64748b)', padding: '4px' }}
              >
                <X size={20} />
              </button>
            </div>

            {/* Success Toast */}
            {photoModalSuccess && (
              <div style={{
                padding: '10px 14px', borderRadius: '8px',
                background: 'rgba(16, 185, 129, 0.12)', color: '#059669',
                fontSize: '12.5px', fontWeight: '800', border: '1px solid rgba(16, 185, 129, 0.25)',
                display: 'flex', alignItems: 'center', gap: '8px'
              }}>
                <CheckCircle size={16} /> {photoModalSuccess}
              </div>
            )}

            {/* Mode Switcher Tabs (Only if canEditPhoto) */}
            {canEditPhoto && (
              <div style={{ display: 'flex', gap: '8px', alignItems: 'center' }}>
                <button
                  type="button"
                  onClick={() => setPhotoModalMode('upload')}
                  style={{
                    padding: '6px 14px', borderRadius: '8px',
                    border: photoModalMode === 'upload' ? '1.5px solid #6366f1' : '1px solid var(--border-color, #cbd5e1)',
                    background: photoModalMode === 'upload' ? 'rgba(99, 102, 241, 0.1)' : 'var(--bg-secondary, #f8fafc)',
                    color: photoModalMode === 'upload' ? '#4f46e5' : 'var(--text-muted, #64748b)',
                    fontSize: '12px', fontWeight: '800', cursor: 'pointer',
                    display: 'inline-flex', alignItems: 'center', gap: '6px'
                  }}
                >
                  <Upload size={14} /> Upload from Computer
                </button>
                <button
                  type="button"
                  onClick={() => setPhotoModalMode('url')}
                  style={{
                    padding: '6px 14px', borderRadius: '8px',
                    border: photoModalMode === 'url' ? '1.5px solid #6366f1' : '1px solid var(--border-color, #cbd5e1)',
                    background: photoModalMode === 'url' ? 'rgba(99, 102, 241, 0.1)' : 'var(--bg-secondary, #f8fafc)',
                    color: photoModalMode === 'url' ? '#4f46e5' : 'var(--text-muted, #64748b)',
                    fontSize: '12px', fontWeight: '800', cursor: 'pointer',
                    display: 'inline-flex', alignItems: 'center', gap: '6px'
                  }}
                >
                  <ExternalLink size={14} /> Enter Web Image URL
                </button>
              </div>
            )}

            {/* URL Input Box if in URL mode (Only if canEditPhoto) */}
            {canEditPhoto && photoModalMode === 'url' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-muted)' }}>
                  IMAGE URL
                </label>
                <input
                  type="text"
                  placeholder="https://example.com/photos/material.jpg"
                  value={photoModalUrlInput}
                  onChange={(e) => {
                    setPhotoModalUrlInput(e.target.value);
                    setPhotoModalImage(e.target.value);
                  }}
                  style={{
                    padding: '8px 12px', borderRadius: '8px',
                    border: '1.5px solid var(--border-color, #cbd5e1)',
                    background: 'var(--bg-primary, #ffffff)', color: 'var(--text-main)',
                    fontSize: '12.5px', outline: 'none'
                  }}
                />
              </div>
            )}

            {/* Image Preview Container */}
            <div style={{
              width: '100%', minHeight: '260px', maxHeight: '420px',
              display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center',
              background: 'var(--bg-secondary, #f8fafc)', borderRadius: '12px',
              border: '2px dashed var(--border-color, #cbd5e1)', overflow: 'hidden', padding: '16px',
              position: 'relative'
            }}>
              {photoModalImage ? (
                <div style={{ width: '100%', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '12px' }}>
                  <img
                    src={getCleanImageUrl(photoModalImage)}
                    alt="Material preview"
                    style={{
                      maxWidth: '100%', maxHeight: '320px', objectFit: 'contain',
                      borderRadius: '8px', boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
                    }}
                    onError={(e) => {
                      e.target.style.display = 'none';
                    }}
                  />
                  {canEditPhoto && (
                    <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', justifyContent: 'center' }}>
                      <button
                        type="button"
                        onClick={() => photoFileInputRef.current?.click()}
                        style={{
                          padding: '6px 14px', borderRadius: '8px',
                          border: '1px solid #6366f1', background: '#6366f1', color: '#ffffff',
                          fontSize: '12px', fontWeight: '700', cursor: 'pointer',
                          display: 'inline-flex', alignItems: 'center', gap: '6px',
                          boxShadow: '0 2px 6px rgba(99,102,241,0.25)'
                        }}
                      >
                        <Upload size={13} /> Change Photo
                      </button>
                      <button
                        type="button"
                        onClick={handleRemovePhoto}
                        disabled={photoModalSaving}
                        style={{
                          padding: '6px 14px', borderRadius: '8px',
                          border: '1px solid rgba(239, 68, 68, 0.3)', background: 'rgba(239, 68, 68, 0.08)',
                          color: '#dc2626', fontSize: '12px', fontWeight: '700', cursor: 'pointer',
                          display: 'inline-flex', alignItems: 'center', gap: '6px'
                        }}
                      >
                        <Trash2 size={13} /> Remove Photo
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '10px', padding: '20px', textAlign: 'center' }}>
                  <div style={{
                    width: '60px', height: '60px', borderRadius: '50%',
                    background: 'rgba(99, 102, 241, 0.1)', color: '#6366f1',
                    display: 'flex', alignItems: 'center', justifyContent: 'center'
                  }}>
                    <Camera size={28} />
                  </div>
                  <div>
                    <strong style={{ fontSize: '14px', color: 'var(--text-main)', display: 'block', marginBottom: '2px' }}>
                      No Photo Added Yet
                    </strong>
                    <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                      {canEditPhoto
                        ? 'Upload an image file or paste a web URL to attach a photo to this material.'
                        : 'No image is currently uploaded for this raw material item.'}
                    </span>
                  </div>
                  {canEditPhoto && (
                    <button
                      type="button"
                      onClick={() => photoFileInputRef.current?.click()}
                      style={{
                        marginTop: '6px',
                        padding: '8px 18px', borderRadius: '8px',
                        border: 'none', background: '#6366f1', color: '#ffffff',
                        fontSize: '13px', fontWeight: '800', cursor: 'pointer',
                        display: 'inline-flex', alignItems: 'center', gap: '8px',
                        boxShadow: '0 3px 10px rgba(99,102,241,0.3)'
                      }}
                    >
                      <Upload size={15} /> Upload Photo from Computer
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Modal Footer Controls */}
            <div style={{
              display: 'flex', justifyContent: 'space-between', alignItems: 'center',
              borderTop: '1px solid var(--border-color, #e2e8f0)', paddingTop: '14px', marginTop: '4px'
            }}>
              <span style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                {canEditPhoto ? '💡 Tip: High quality JPG, PNG, or WebP recommended.' : '🔒 View-Only Mode: Photo modifications are managed in Settings by Admin.'}
              </span>
              <div style={{ display: 'flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setPhotoModalData(null)}
                  style={{
                    padding: '8px 18px', borderRadius: '8px',
                    border: '1px solid var(--border-color, #cbd5e1)',
                    background: canEditPhoto ? 'var(--bg-primary, #ffffff)' : '#6366f1',
                    color: canEditPhoto ? 'var(--text-main, #0f172a)' : '#ffffff',
                    fontSize: '13px', fontWeight: '700', cursor: 'pointer'
                  }}
                >
                  {canEditPhoto ? 'Cancel' : 'Close Preview'}
                </button>
                {canEditPhoto && (
                  <button
                    type="button"
                    disabled={photoModalSaving || (!photoModalImage && !photoModalUrlInput)}
                    onClick={handleSavePhoto}
                    style={{
                      padding: '8px 20px', borderRadius: '8px',
                      border: 'none', background: '#10b981', color: '#ffffff',
                      fontSize: '13px', fontWeight: '800',
                      cursor: (photoModalSaving || (!photoModalImage && !photoModalUrlInput)) ? 'not-allowed' : 'pointer',
                      opacity: (photoModalSaving || (!photoModalImage && !photoModalUrlInput)) ? 0.6 : 1,
                      display: 'inline-flex', alignItems: 'center', gap: '6px',
                      boxShadow: '0 3px 10px rgba(16,185,129,0.3)'
                    }}
                  >
                    {photoModalSaving ? 'Saving Photo...' : '💾 Save Photo'}
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>,
        document.body
      )}

      {/* =========================================================================
          Dedicated Clean Printable Raw Materials Inventory Report (Print Mode Only)
          ========================================================================= */}
      <div className="materials-inventory-print-layout" style={{
        border: '2px solid #000000',
        borderRadius: '6px',
        padding: '16px 20px',
        backgroundColor: '#ffffff',
        boxSizing: 'border-box'
      }}>
        {/* Report Header */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'flex-start',
          borderBottom: '2.5px solid #000000',
          paddingBottom: '10px',
          marginBottom: '12px'
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <h1 style={{ margin: 0, fontSize: '20px', fontWeight: '900', letterSpacing: '0.04em', textTransform: 'uppercase', color: '#000000' }}>
                MH STORE
              </h1>
              <span style={{ fontSize: '11px', fontWeight: '800', padding: '2px 8px', border: '1.5px solid #000000', borderRadius: '4px', textTransform: 'uppercase' }}>
                Inventory System
              </span>
              {selectedCategory && selectedCategory !== 'all' && (
                <span style={{ fontSize: '11.5px', fontWeight: '900', padding: '2px 10px', backgroundColor: '#000000', color: '#ffffff', borderRadius: '4px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  {selectedCategory} Report
                </span>
              )}
            </div>
            <p style={{ margin: '5px 0 0 0', fontSize: '14px', fontWeight: '900', color: '#000000', textTransform: 'uppercase' }}>
              {selectedCategory && selectedCategory !== 'all'
                ? `${selectedCategory.toUpperCase()} — MATERIALS STOCK & INVENTORY AUDIT REPORT`
                : 'RAW MATERIALS STOCK DATABASE & INVENTORY AUDIT REPORT'}
            </p>
            <p style={{ margin: '2px 0 0 0', fontSize: '10.5px', color: '#555555' }}>
              {selectedCategory && selectedCategory !== 'all'
                ? `Filtered Report for Category: ${selectedCategory}${statusFilter !== 'all' ? ` | Status: ${statusFilter === 'in_stock' ? 'In Stock' : statusFilter === 'low_stock' ? 'Low Stock' : 'Zero Stock'}` : ''}`
                : 'Textile fabrics, buttons, zippers, trims, and stock distribution across warehouse locations.'}
            </p>
          </div>

          <div style={{ textAlign: 'right', fontSize: '10.5px', lineHeight: '1.5', color: '#000000' }}>
            <div><strong>Date:</strong> {new Date().toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' })}</div>
            <div><strong>Time:</strong> {new Date().toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit', hour12: true })}</div>
            <div><strong>Generated By:</strong> {currentUser?.name || 'Ayush'} ({currentUser?.role || 'Designer'})</div>
            <div><strong>Category Filter:</strong> {selectedCategory === 'all' ? 'All Categories' : selectedCategory}</div>
            <div><strong>Status Filter:</strong> {statusFilter === 'all' ? 'All Status' : statusFilter === 'in_stock' ? 'In Stock' : statusFilter === 'low_stock' ? 'Low Stock' : 'Zero Stock'}</div>
          </div>
        </div>

        {/* KPI Overview Summary Banner */}
        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(4, 1fr)',
          gap: '8px',
          marginBottom: '14px'
        }}>
          <div style={{ border: '1.5px solid #000000', borderRadius: '4px', padding: '6px 10px', textAlign: 'center', background: '#f8fafc' }}>
            <div style={{ fontSize: '9.5px', fontWeight: '800', textTransform: 'uppercase', color: '#475569' }}>Total Materials</div>
            <div style={{ fontSize: '16px', fontWeight: '900', color: '#000000', marginTop: '2px' }}>{metrics.total} Items</div>
          </div>
          <div style={{ border: '1.5px solid #000000', borderRadius: '4px', padding: '6px 10px', textAlign: 'center', background: '#f0fdf4' }}>
            <div style={{ fontSize: '9.5px', fontWeight: '800', textTransform: 'uppercase', color: '#166534' }}>In-Stock Optimal</div>
            <div style={{ fontSize: '16px', fontWeight: '900', color: '#166534', marginTop: '2px' }}>{metrics.inStock} Items</div>
          </div>
          <div style={{ border: '1.5px solid #000000', borderRadius: '4px', padding: '6px 10px', textAlign: 'center', background: '#fffbeb' }}>
            <div style={{ fontSize: '9.5px', fontWeight: '800', textTransform: 'uppercase', color: '#92400e' }}>Low Stock Alert</div>
            <div style={{ fontSize: '16px', fontWeight: '900', color: '#92400e', marginTop: '2px' }}>{metrics.lowStock} Items</div>
          </div>
          <div style={{ border: '1.5px solid #000000', borderRadius: '4px', padding: '6px 10px', textAlign: 'center', background: '#fef2f2' }}>
            <div style={{ fontSize: '9.5px', fontWeight: '800', textTransform: 'uppercase', color: '#991b1b' }}>Zero Stock / Pending</div>
            <div style={{ fontSize: '16px', fontWeight: '900', color: '#991b1b', marginTop: '2px' }}>{metrics.zeroStock} Items</div>
          </div>
        </div>

        {/* Filter / Record Count Strip */}
        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          padding: '5px 8px',
          border: '1.5px solid #000000',
          backgroundColor: '#f1f5f9',
          marginBottom: '10px',
          fontSize: '10.5px',
          fontWeight: '700',
          color: '#000000'
        }}>
          <span>Showing <strong>{filteredMaterials.length}</strong> of <strong>{materials.length}</strong> total material records</span>
          {debouncedSearchQuery && <span>Search Filter: "{debouncedSearchQuery}"</span>}
        </div>

        {/* Complete Inventory Table */}
        <table style={{
          width: '100%',
          borderCollapse: 'collapse',
          fontSize: '10px',
          color: '#000000',
          marginBottom: '20px',
          border: '1.5px solid #000000'
        }}>
          <thead>
            <tr style={{ backgroundColor: '#e2e8f0', borderBottom: '1.5px solid #000000' }}>
              <th style={{ border: '1px solid #000000', padding: '6px 4px', textAlign: 'center', width: '28px', fontWeight: '800' }}>#</th>
              <th style={{ border: '1px solid #000000', padding: '6px 6px', textAlign: 'left', width: '70px', fontWeight: '800' }}>ITEM ID</th>
              <th style={{ border: '1px solid #000000', padding: '6px 4px', textAlign: 'center', width: '48px', fontWeight: '800' }}>PHOTO</th>
              <th style={{ border: '1px solid #000000', padding: '6px 8px', textAlign: 'left', fontWeight: '800' }}>MATERIAL NAME & DESCRIPTION</th>
              <th style={{ border: '1px solid #000000', padding: '6px 6px', textAlign: 'center', width: '80px', fontWeight: '800' }}>BRAND</th>
              <th style={{ border: '1px solid #000000', padding: '6px 6px', textAlign: 'center', width: '75px', fontWeight: '800' }}>CATEGORY</th>
              <th style={{ border: '1px solid #000000', padding: '6px 6px', textAlign: 'left', width: '85px', fontWeight: '800' }}>COLOR / SHADE</th>
              <th style={{ border: '1px solid #000000', padding: '6px 6px', textAlign: 'left', width: '95px', fontWeight: '800' }}>STORAGE LOCATION</th>
              <th style={{ border: '1px solid #000000', padding: '6px 6px', textAlign: 'left', width: '85px', fontWeight: '800' }}>PO & BILL REF</th>
              <th style={{ border: '1px solid #000000', padding: '6px 6px', textAlign: 'right', width: '80px', fontWeight: '800' }}>STOCK QTY</th>
              <th style={{ border: '1px solid #000000', padding: '6px 6px', textAlign: 'center', width: '70px', fontWeight: '800' }}>STATUS</th>
            </tr>
          </thead>
          <tbody>
            {filteredMaterials.length === 0 ? (
              <tr>
                <td colSpan="11" style={{ border: '1px solid #000000', textAlign: 'center', padding: '20px', fontStyle: 'italic' }}>
                  No materials match the current filter selection.
                </td>
              </tr>
            ) : (
              filteredMaterials.map((m, idx) => {
                const numStock = Number(m.stock) || 0;
                const numThresh = Number(m.threshold) || 50;
                const isLow = numStock <= numThresh && numStock > 0;
                const isZero = numStock <= 0;
                const brand = getMaterialBrand(m);
                const matPhoto = m.imageUrl || m.image || m.photo || m.photoUrl;

                return (
                  <tr key={m.id || idx} style={{ pageBreakInside: 'avoid', borderBottom: '1px solid #000000' }}>
                    <td style={{ border: '1px solid #000000', padding: '5px 4px', textAlign: 'center', fontWeight: '700' }}>
                      {idx + 1}
                    </td>
                    <td style={{ border: '1px solid #000000', padding: '5px 6px', fontFamily: 'monospace', fontWeight: '800', fontSize: '10.5px' }}>
                      {m.itemCode || m.stCode || (String(m.id || '').toUpperCase().startsWith('MT') ? String(m.id).toUpperCase().replace(/^MT/, 'ST') : (/^M\d+/i.test(m.id) ? `ST${String(m.id).replace(/\D/g, '').padStart(5, '0')}` : m.id))}
                    </td>
                    <td style={{ border: '1px solid #000000', padding: '3px 4px', textAlign: 'center', verticalAlign: 'middle', width: '48px' }}>
                      {matPhoto ? (
                        <div style={{
                          width: '40px',
                          height: '40px',
                          margin: '0 auto',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          overflow: 'hidden',
                          borderRadius: '4px',
                          border: '1px solid #cbd5e1',
                          backgroundColor: '#f8fafc'
                        }}>
                          <img
                            src={getCleanImageUrl(matPhoto)}
                            alt={m.name || 'material'}
                            style={{
                              width: '100%',
                              height: '100%',
                              objectFit: 'cover',
                              display: 'block'
                            }}
                            onError={(e) => {
                              e.target.style.display = 'none';
                              if (e.target.parentElement) {
                                e.target.parentElement.innerHTML = '<span style="font-size:7px;color:#94a3b8;font-weight:700;">No Img</span>';
                              }
                            }}
                          />
                        </div>
                      ) : (
                        <span style={{ fontSize: '9px', color: '#94a3b8', fontStyle: 'italic' }}>—</span>
                      )}
                    </td>
                    <td style={{ border: '1px solid #000000', padding: '5px 8px' }}>
                      <div style={{ fontWeight: '700', fontSize: '10.5px' }}>{m.name}</div>
                      <div style={{ fontSize: '9px', color: '#555555' }}>
                        Threshold: {m.threshold} {m.unit || 'pcs'}
                      </div>
                    </td>
                    <td style={{ border: '1px solid #000000', padding: '5px 6px', textAlign: 'center' }}>
                      {brand && brand !== '—' && brand !== '-' ? (
                        <span style={{
                          display: 'inline-block',
                          padding: '1.5px 6px',
                          borderRadius: '3px',
                          border: '1px solid #334155',
                          background: '#f8fafc',
                          color: '#0f172a',
                          fontWeight: '800',
                          fontSize: '8.5px',
                          letterSpacing: '0.3px',
                          textTransform: 'uppercase'
                        }}>
                          {brand}
                        </span>
                      ) : (
                        <span style={{ color: '#94a3b8', fontSize: '10px' }}>—</span>
                      )}
                    </td>
                    <td style={{ border: '1px solid #000000', padding: '5px 6px', textAlign: 'center', fontWeight: '600' }}>
                      {m.category || 'Accessory'}
                    </td>
                    <td style={{ border: '1px solid #000000', padding: '5px 6px' }}>
                      {m.color || 'Default'}
                    </td>
                    <td style={{ border: '1px solid #000000', padding: '5px 6px', fontWeight: '600' }}>
                      📍 {(m.location || 'Main Store').trim().replace(/^[\s,]+|[\s,]+$/g, '')}
                    </td>
                    <td style={{ border: '1px solid #000000', padding: '5px 6px', fontSize: '9.5px', whiteSpace: 'nowrap' }}>
                      {m.poNumber && m.poNumber !== 'N/A' ? (
                        <div><strong>PO:</strong> {m.poNumber}</div>
                      ) : (
                        <div style={{ color: '#666' }}>Direct / No PO</div>
                      )}
                      {m.invoiceNo && m.invoiceNo !== 'N/A' && (
                        <div style={{ color: '#555555' }}>Inv: {m.invoiceNo}</div>
                      )}
                    </td>
                    <td style={{ border: '1px solid #000000', padding: '5px 6px', textAlign: 'right', fontWeight: '800', fontSize: '11px' }}>
                      {numStock.toLocaleString()} <span style={{ fontSize: '9.5px', fontWeight: '600' }}>{m.unit || 'pcs'}</span>
                    </td>
                    <td style={{ border: '1px solid #000000', padding: '5px 6px', textAlign: 'center' }}>
                      <span style={{
                        display: 'inline-block',
                        padding: '1px 5px',
                        borderRadius: '3px',
                        fontSize: '9px',
                        fontWeight: '800',
                        border: isZero ? '1.5px solid #dc2626' : isLow ? '1.5px solid #d97706' : '1.5px solid #16a34a',
                        color: isZero ? '#dc2626' : isLow ? '#d97706' : '#16a34a'
                      }}>
                        {isZero ? 'Zero Stock' : isLow ? 'Low Stock' : 'In Stock'}
                      </span>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>

        {/* Verification Signatures Block */}
        <div style={{
          marginTop: '28px',
          display: 'grid',
          gridTemplateColumns: 'repeat(3, 1fr)',
          gap: '24px',
          pageBreakInside: 'avoid'
        }}>
          <div style={{ borderTop: '1.5px solid #000000', paddingTop: '6px', textAlign: 'center' }}>
            <div style={{ fontWeight: '800', fontSize: '10.5px' }}>Prepared By</div>
            <div style={{ fontSize: '9.5px', color: '#555555', marginTop: '1px' }}>Store Keeper / Operator</div>
          </div>
          <div style={{ borderTop: '1.5px solid #000000', paddingTop: '6px', textAlign: 'center' }}>
            <div style={{ fontWeight: '800', fontSize: '10.5px' }}>Verified By</div>
            <div style={{ fontSize: '9.5px', color: '#555555', marginTop: '1px' }}>Inventory In-Charge / QC</div>
          </div>
          <div style={{ borderTop: '1.5px solid #000000', paddingTop: '6px', textAlign: 'center' }}>
            <div style={{ fontWeight: '800', fontSize: '10.5px' }}>Authorized Signature</div>
            <div style={{ fontSize: '9.5px', color: '#555555', marginTop: '1px' }}>Plant Manager / Admin</div>
          </div>
        </div>

        {/* System Watermark & Security Footer */}
        <div style={{
          marginTop: '18px',
          paddingTop: '6px',
          borderTop: '1px dashed #000000',
          display: 'flex',
          justifyContent: 'space-between',
          fontSize: '8.5px',
          color: '#333333',
          pageBreakInside: 'avoid'
        }}>
          <span>MH STORE • Material Requirements & Inventory Management System</span>
          <span>CONFIDENTIAL • FOR INTERNAL USE ONLY</span>
        </div>
      </div>
    </div>
  );
}
