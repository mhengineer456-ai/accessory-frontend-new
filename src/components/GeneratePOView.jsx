import { getBackendUrl } from '../utils/api';
import { getCleanImageUrl } from '../utils/designHelpers';
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import {
  FileText, PlusCircle, Trash2, Download, RefreshCw,
  CheckCircle, AlertTriangle, Play, Settings, X, Search,
  Briefcase, Truck, Award, UserCheck, Shield, ChevronDown, History,
  ChevronLeft, ChevronRight, Layers, Check, Edit2, Save, Eye, Clock
} from 'lucide-react';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import PoShadeOrderView from './PoShadeOrderView';

// ─── Searchable PO Item Select (Search + Select Dropdown via Portal) ─────────
function SearchablePoItemSelect({
  value,
  options = [],
  placeholder = '-- Select Item Name --',
  fallbackLabel = '',
  isWarning = false,
  onChange
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [query, setQuery] = useState('');
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 320, isAbove: false });
  const triggerRef = useRef(null);
  const searchInputRef = useRef(null);
  const menuRef = useRef(null);

  const selectedOpt = useMemo(
    () => options.find(o => o.key === value) || null,
    [options, value]
  );

  const displayLabel = selectedOpt
    ? selectedOpt.label
    : (value && fallbackLabel ? fallbackLabel : '');

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return options;
    const tokens = q.split(/\s+/).filter(Boolean);
    return options.filter(opt => {
      const hay = `${opt.label || ''} ${opt.name || ''} ${opt.itemCode || ''} ${opt.brand || ''}`.toLowerCase();
      return tokens.every(t => hay.includes(t));
    });
  }, [options, query]);

  const updateCoords = useCallback(() => {
    if (!triggerRef.current) return;
    const rect = triggerRef.current.getBoundingClientRect();
    const spaceBelow = window.innerHeight - rect.bottom;
    const isAbove = spaceBelow < 280 && rect.top > 280;
    setCoords({
      top: isAbove ? rect.top - 4 : rect.bottom + 4,
      left: rect.left,
      width: Math.max(rect.width, 280),
      isAbove
    });
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    updateCoords();
    setTimeout(() => searchInputRef.current?.focus(), 0);
    const handleOutside = (e) => {
      if (triggerRef.current?.contains(e.target) || menuRef.current?.contains(e.target)) return;
      setIsOpen(false);
    };
    const handleScrollOrResize = () => updateCoords();
    document.addEventListener('mousedown', handleOutside);
    window.addEventListener('resize', handleScrollOrResize);
    window.addEventListener('scroll', handleScrollOrResize, true);
    return () => {
      document.removeEventListener('mousedown', handleOutside);
      window.removeEventListener('resize', handleScrollOrResize);
      window.removeEventListener('scroll', handleScrollOrResize, true);
    };
  }, [isOpen, updateCoords]);

  return (
    <div style={{ position: 'relative', width: '100%' }}>
      <div
        ref={triggerRef}
        role="button"
        tabIndex={0}
        onClick={() => {
          setQuery('');
          setIsOpen(prev => !prev);
        }}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            setQuery('');
            setIsOpen(prev => !prev);
          }
        }}
        style={{
          width: '100%',
          minHeight: '38px',
          padding: '6px 10px',
          fontSize: '12.5px',
          fontWeight: '700',
          borderRadius: '8px',
          border: isWarning ? '1.5px dashed #f59e0b' : '1.5px solid #93c5fd',
          background: isWarning ? '#fffbeb' : '#ffffff',
          color: displayLabel ? (isWarning ? '#92400e' : '#0f172a') : '#64748b',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: '6px',
          cursor: 'pointer',
          boxSizing: 'border-box'
        }}
      >
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', flex: 1 }}>
          {displayLabel || placeholder}
        </span>
        <div style={{ display: 'flex', alignItems: 'center', gap: '4px', flexShrink: 0 }}>
          {value && (
            <span
              role="button"
              title="Clear item"
              onClick={(e) => {
                e.stopPropagation();
                onChange('');
                setIsOpen(false);
              }}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                justifyContent: 'center',
                width: '18px',
                height: '18px',
                borderRadius: '50%',
                color: '#64748b',
                background: '#f1f5f9'
              }}
            >
              <X size={11} />
            </span>
          )}
          <ChevronDown size={15} style={{ color: '#475569' }} />
        </div>
      </div>

      {isOpen && createPortal(
        <div
          ref={menuRef}
          style={{
            position: 'fixed',
            top: coords.isAbove ? 'auto' : coords.top,
            bottom: coords.isAbove ? (window.innerHeight - coords.top) : 'auto',
            left: coords.left,
            width: coords.width,
            background: '#ffffff',
            border: '1.5px solid #1e3a8a',
            borderRadius: '10px',
            boxShadow: '0 14px 32px rgba(11, 29, 81, 0.2)',
            zIndex: 99999,
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column'
          }}
        >
          <div style={{
            padding: '8px',
            background: '#f8fafc',
            borderBottom: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            gap: '6px'
          }}>
            <Search size={14} style={{ color: '#1e3a8a', flexShrink: 0 }} />
            <input
              ref={searchInputRef}
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Escape') setIsOpen(false);
                if (e.key === 'Enter' && filtered.length > 0) {
                  e.preventDefault();
                  onChange(filtered[0].key);
                  setIsOpen(false);
                }
              }}
              placeholder="Search item name, ST code, or brand..."
              style={{
                width: '100%',
                border: '1px solid #cbd5e1',
                borderRadius: '6px',
                padding: '6px 8px',
                fontSize: '12.5px',
                fontWeight: '600',
                outline: 'none',
                color: '#0f172a',
                background: '#ffffff'
              }}
            />
          </div>

          <div style={{ maxHeight: '260px', overflowY: 'auto' }}>
            {filtered.length === 0 ? (
              <div style={{ padding: '14px', textAlign: 'center', fontSize: '12px', color: '#64748b' }}>
                No matching items found
              </div>
            ) : (
              filtered.map((opt) => {
                const isSelected = opt.key === value;
                return (
                  <div
                    key={opt.key}
                    onClick={() => {
                      onChange(opt.key);
                      setIsOpen(false);
                    }}
                    style={{
                      padding: '8px 11px',
                      fontSize: '12.5px',
                      fontWeight: isSelected ? '800' : '600',
                      color: isSelected ? '#ffffff' : '#0f172a',
                      background: isSelected ? '#0b1d51' : 'transparent',
                      borderBottom: '1px solid #f1f5f9',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px'
                    }}
                    onMouseEnter={(e) => {
                      if (!isSelected) e.currentTarget.style.background = '#eff6ff';
                    }}
                    onMouseLeave={(e) => {
                      if (!isSelected) e.currentTarget.style.background = 'transparent';
                    }}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {opt.label}
                    </span>
                    {isSelected && <Check size={14} style={{ flexShrink: 0 }} />}
                  </div>
                );
              })
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

// ─── Reusable Pagination Bar ──────────────────────────────────────────────────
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
        <span>Showing <strong style={{ color: 'var(--text-main)' }}>{start}–{end}</strong> of <strong style={{ color: 'var(--text-main)' }}>{totalItems}</strong> PO records</span>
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
          type="button"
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
          type="button"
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

/** =========================
 * CONFIG
 * ========================= */
const WEB_APP_BASE = "";
const SHEET_ID = "13ArpFOD7idmpv7QIRJQkD-tfswtkH6rNnEANtv2M7Ek";
const RANGE_A1 = "Index!A:C";
const API_KEY = "";
const PO_DATA_RANGE = "PO_Items!A:I";

/** =========================
 * Local Storage Keys
 * ========================= */
const LOCAL_STORAGE_KEYS = {
  BRAND_ENABLED: "po_brand_enabled",
  BRANDS: "po_brands",
  SHADE_ENABLED: "po_shade_enabled",
  DESCRIPTIONS: "po_descriptions",
  SHADES: "po_shades",
  GST_ENABLED: "po_gst_enabled",
  GST_PERCENTAGE: "po_gst_percentage",
  LAST_PO_NUMBER: "po_last_number",
  REQUISITION_NAMES: "po_requisition_names",
  PREPARED_NAMES: "po_prepared_names",
  APPROVED_NAMES: "po_approved_names",
  DEPARTMENTS: "po_custom_departments",
};

const DEFAULT_DEPARTMENTS = ["Trims", "Fabric", "Packaging", "Accessories", "Labels", "Threads", "Cords", "Buttons", "Zippers"];
const DEFAULT_REQUISITION_NAMES = ["JAYBIR", "NITIN KHANNA", "SONU MASTER JI", "EA"];
const DEFAULT_PREPARED_NAMES = ["RASHMI"];
const DEFAULT_APPROVED_NAMES = ["SAHIL SIR", "EA", "MOHIT GOYAL"];

const UOM_OPTIONS = [
  "PCS", "SET", "PAIR", "DOZEN", "GROSS", "NOS", "UNIT",
  "MG", "GRAM", "KG", "QUINTAL", "TON",
  "MM", "CM", "MTR", "INCH", "FEET", "YARD", "KM",
  "SQMM", "SQCM", "SQM", "SQFT", "SQYD", "SFT",
  "ML", "LTR", "KL", "CC", "CUM",
  "ROLL", "BUNDLE", "BOX", "PACK", "BAG", "SACK", "CARTON", "PALLET",
  "MTRS", "KGS", "CONES", "HANK", "BALE",
  "SEC", "MIN", "HOUR", "DAY", "WEEK", "MONTH",
  "JOB", "SHIFT", "LOT", "ORDER", "LOAD"
];

/** =========================
 * Utilities
 * ========================= */
const fmtMoney = (n) =>
  (Number.isFinite(+n) ? +n : 0).toLocaleString(undefined, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });

function extractPoYear(yearOrDate) {
  if (typeof yearOrDate === 'number' && yearOrDate >= 2000 && yearOrDate <= 2100) {
    return yearOrDate;
  }
  const s = String(yearOrDate || '').trim();
  if (/^\d{4}$/.test(s)) {
    const y = parseInt(s, 10);
    if (y >= 2000 && y <= 2100) return y;
  }
  const isoMatch = s.match(/^(\d{4})[-/]/);
  if (isoMatch) {
    const y = parseInt(isoMatch[1], 10);
    if (y >= 2000 && y <= 2100) return y;
  }
  const dmyMatch = s.match(/[-/](\d{4})(?:\s|$)/);
  if (dmyMatch) {
    const y = parseInt(dmyMatch[1], 10);
    if (y >= 2000 && y <= 2100) return y;
  }
  return new Date().getFullYear();
}

function isValidYearPoFormat(poStr, targetYear = null) {
  const m = String(poStr || '').trim().match(/^PO\/(\d{4})\/(\d+)$/i);
  if (!m) return false;
  if (targetYear !== null && parseInt(m[1], 10) !== targetYear) return false;
  return true;
}

function poSortValue(poStr) {
  const s = String(poStr || '').trim();
  const yrMatch = s.match(/^PO\/(\d{4})\/(\d+)$/i);
  if (yrMatch) {
    return parseInt(yrMatch[1], 10) * 1000000 + parseInt(yrMatch[2], 10);
  }
  return parseInt(s.replace(/\D/g, ''), 10) || 0;
}

function getPoPrefixForMode(mode) {
  if (mode === 'shade_po') return 'SHADE-PO';
  if (mode === 'lot_po') return 'LOT-PO';
  return 'PO';
}

function generateNextPoNumber(existingPoNumbers, yearOrDate = null, mode = 'create') {
  const targetYear = extractPoYear(yearOrDate);
  const prefix = getPoPrefixForMode(mode);
  const escapedPrefix = prefix.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`^${escapedPrefix}\\/(\\d{4})\\/(\\d+)$`, 'i');
  let maxSeq = 0;
  if (Array.isArray(existingPoNumbers)) {
    existingPoNumbers.forEach(poStr => {
      if (poStr) {
        const match = String(poStr).trim().match(regex);
        if (match) {
          const y = parseInt(match[1], 10);
          const seq = parseInt(match[2], 10);
          if (y === targetYear && seq > maxSeq) {
            maxSeq = seq;
          }
        }
      }
    });
  }

  return `${prefix}/${targetYear}/${maxSeq + 1}`;
}

const blankRow = () => ({
  openCategory: "",
  department: "",
  description: "",
  brand: "",
  shade: "",
  uom: "",
  qty: 0,
  rate: 0
});

const todayISO = () => new Date().toISOString().slice(0, 10);
const nowTime = () => {
  const d = new Date();
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
};

const toDate = (dateStr, timeStr) => {
  if (!dateStr) return null;
  const [h, m] = (timeStr || "00:00").split(":").map((x) => parseInt(x || "0", 10));
  const [Y, M, D] = dateStr.split("-").map((x) => parseInt(x, 10));
  return new Date(Y, (M || 1) - 1, D || 1, h || 0, m || 0, 0);
};

const humanDuration = (ms) => {
  if (ms == null) return "";
  const sign = ms < 0 ? -1 : 1;
  ms = Math.abs(ms);
  const hours = Math.floor(ms / 36e5);
  const days = Math.floor(hours / 24);
  const remH = hours % 24;
  const mins = Math.floor((ms % 36e5) / 60000);
  const parts = [];
  if (days) parts.push(`${days}d`);
  if (remH) parts.push(`${remH}h`);
  if (!days && !remH) parts.push(`${mins}m`);
  const txt = parts.join(" ");
  return sign < 0 ? `-${txt}` : txt;
};

async function fetchSheetRows(sheetId, rangeA1, apiKey) {
  if (!sheetId || !apiKey) return [];
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(rangeA1)}?key=${apiKey}`;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Sheets API error: ${resp.status}`);
  const data = await resp.json();
  const values = data.values || [];
  const rows = [];
  for (let i = 1; i < values.length; i++) {
    const [dept = "", item = "", rate = ""] = values[i] || [];
    const numRate = Number(rate) || 0;
    if (dept || item) rows.push({ dept: String(dept).trim(), item: String(item).trim(), rate: numRate });
  }
  return rows;
}

async function fetchPODataByNumber(poNumber, sheetId, apiKey) {
  if (!sheetId || !apiKey) throw new Error("Google Sheets configurations are not set.");
  const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(PO_DATA_RANGE)}?key=${apiKey}`;
  const resp = await fetch(url);
  if (!resp.ok) throw new Error(`Sheets API error: ${resp.status}`);
  const data = await resp.json();
  const values = data.values || [];
  if (values.length < 2) throw new Error("No data found in PO sheet");

  const headers = values[0];
  const poNumberColIndex = headers.findIndex(h => h?.toLowerCase().includes("po") || h?.toLowerCase().includes("po number") || h === "PO #");
  const lineColIndex = headers.findIndex(h => h?.toLowerCase().includes("line") || h?.toLowerCase().includes("line #"));
  const deptColIndex = headers.findIndex(h => h?.toLowerCase().includes("department") || h?.toLowerCase().includes("dept"));
  const descColIndex = headers.findIndex(h => h?.toLowerCase().includes("description") || h?.toLowerCase().includes("item"));
  const uomColIndex = headers.findIndex(h => h?.toLowerCase().includes("uom") || h?.toLowerCase().includes("unit"));
  const qtyColIndex = headers.findIndex(h => h?.toLowerCase().includes("qty") || h?.toLowerCase().includes("quantity"));
  const rateColIndex = headers.findIndex(h => h?.toLowerCase().includes("rate") || h?.toLowerCase().includes("price"));

  const matchingRows = [];
  for (let i = 1; i < values.length; i++) {
    const row = values[i];
    if (String(row[poNumberColIndex]).trim() === String(poNumber).trim()) {
      matchingRows.push({
        line: row[lineColIndex] || i,
        department: row[deptColIndex] || "",
        description: row[descColIndex] || "",
        uom: row[uomColIndex] || "",
        qty: parseFloat(row[qtyColIndex]) || 0,
        rate: parseFloat(row[rateColIndex]) || 0,
      });
    }
  }

  if (matchingRows.length === 0) throw new Error(`No data found for PO number: ${poNumber}`);
  return matchingRows;
}

async function fetchAllPONumbers(sheetId, apiKey) {
  if (!sheetId || !apiKey) return [];
  try {
    const url = `https://sheets.googleapis.com/v4/spreadsheets/${sheetId}/values/${encodeURIComponent(PO_DATA_RANGE)}?key=${apiKey}`;
    const resp = await fetch(url);
    if (!resp.ok) throw new Error(`Sheets API error: ${resp.status}`);
    const data = await resp.json();
    const values = data.values || [];
    if (values.length < 2) return [];

    const headers = values[0];
    const poNumberColIndex = headers.findIndex(h => h?.toLowerCase().includes("po") || h?.toLowerCase().includes("po number") || h === "PO #");
    if (poNumberColIndex === -1) return [];

    const poNumbers = new Set();
    for (let i = 1; i < values.length; i++) {
      const poNumber = values[i][poNumberColIndex];
      if (poNumber && poNumber.trim()) {
        poNumbers.add(poNumber.trim());
      }
    }
    return Array.from(poNumbers).sort().reverse();
  } catch (error) {
    console.error("Error fetching PO numbers:", error);
    return [];
  }
}

export async function resolveLocalSystemUrl() {
  const hostname = window.location.hostname;

  // Check if we are browsing via a local host address
  const isLocalHostOrIP =
    hostname === 'localhost' ||
    hostname === '127.0.0.1' ||
    hostname.startsWith('192.168.') ||
    hostname.startsWith('10.') ||
    hostname.startsWith('172.');

  if (!isLocalHostOrIP) {
    // We are on a public domain/tunnelling address (e.g. ngrok, public domain), use origin directly
    return `${window.location.origin}/`;
  }

  let serverIp = hostname;
  try {
    const res = await fetch(`${getBackendUrl()}/api/public/server-ip`);
    if (res.ok) {
      const data = await res.json();
      if (data.ip) {
        serverIp = data.ip;
      }
    }
  } catch (err) {
    console.warn("Failed to fetch server IP, falling back to hostname:", err);
  }
  const port = window.location.port ? `:${window.location.port}` : '';
  return `http://${serverIp}${port}/`;
}

export function buildPoQrUrls({ base, poNo, orderDate, expectedDate, supervisorName }) {
  const enc = encodeURIComponent;
  const who = supervisorName ? `&who=${enc(supervisorName)}` : "";
  const resolvedBase = base && (base.includes("/exec") || base.startsWith("http")) ? base : `${window.location.origin}/`;
  const gateUrl = `${resolvedBase}?action=gate&po=${enc(poNo)}&date=${enc(orderDate || "")}${who}`;
  const recvUrl = `${resolvedBase}?action=receive&po=${enc(poNo)}&rdate=${enc(expectedDate || "")}${who}`;
  const storeUrl = `${resolvedBase}?action=store&po=${enc(poNo)}&rdate=${enc(expectedDate || "")}${who}`;
  return { gateUrl, recvUrl, storeUrl };
}

export async function toDataURL_QR(qrText, size = 320) {
  try {
    return await QRCode.toDataURL(qrText, { width: size, margin: 1 });
  } catch (err) {
    console.error("Failed to generate local QR:", err);
    return null;
  }
}

function getLocalStorageItem(key, defaultValue) {
  try {
    const item = localStorage.getItem(key);
    return item ? JSON.parse(item) : defaultValue;
  } catch (e) {
    console.error(`Error reading ${key} from localStorage:`, e);
    return defaultValue;
  }
}

function setLocalStorageItem(key, value) {
  try {
    localStorage.setItem(key, JSON.stringify(value));
  } catch (e) {
    console.error(`Error saving ${key} to localStorage:`, e);
  }
}

/** =========================
 * Save autocomplete debouncers
 * ========================= */
// Autocomplete savers will be defined inside Component scope for state interaction.

function saveNameToLocalStorage(key, name) {
  if (!name || !name.trim()) return;
  const trimmedName = name.trim();
  if (trimmedName.length < 2) return;
  const savedNames = getLocalStorageItem(key, []);
  if (!savedNames.includes(trimmedName)) {
    const updatedNames = [trimmedName, ...savedNames.filter(n => n !== trimmedName)];
    setLocalStorageItem(key, updatedNames.slice(0, 50));
  }
}

/** =========================
 * PDF Photo Preloader helper
 * ========================= */
async function loadSingleImageAsJpegDataUrl(url) {
  if (!url || typeof url !== 'string') return null;
  const trimmed = url.trim();
  if (!trimmed) return null;
  return new Promise((resolve) => {
    try {
      const img = new Image();
      img.crossOrigin = 'anonymous';
      const timer = setTimeout(() => resolve(null), 4000);
      img.onload = () => {
        clearTimeout(timer);
        try {
          const size = 96;
          const canvas = document.createElement('canvas');
          canvas.width = size;
          canvas.height = size;
          const ctx = canvas.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, size, size);
          const scale = Math.min(size / img.width, size / img.height);
          const w = img.width * scale;
          const h = img.height * scale;
          ctx.drawImage(img, (size - w) / 2, (size - h) / 2, w, h);
          resolve(canvas.toDataURL('image/jpeg', 0.85));
        } catch (_) {
          resolve(trimmed.startsWith('data:image/jpeg') || trimmed.startsWith('data:image/png') ? trimmed : null);
        }
      };
      img.onerror = () => {
        clearTimeout(timer);
        resolve(trimmed.startsWith('data:image/jpeg') || trimmed.startsWith('data:image/png') ? trimmed : null);
      };
      img.src = trimmed;
    } catch (_) {
      resolve(null);
    }
  });
}

async function preloadPdfRowPhotos(rows) {
  if (!Array.isArray(rows) || rows.length === 0) return rows;
  return Promise.all(
    rows.map(async (r) => {
      if (r._pdfPhotoDataUrl) return r;
      const src = r.photoUrl || r.photo_url || r.imageUrl || r.image_url || '';
      if (!src) return r;
      const dataUrl = await loadSingleImageAsJpegDataUrl(src);
      return { ...r, _pdfPhotoDataUrl: dataUrl };
    })
  );
}

/** =========================
 * PDF Generation function
 * ========================= */
export function generatePurchaseOrderPDF({ payload, options = {} }) {
  const {
    qrGateImage = null,
    qrRecvImage = null,
    qrStoreImage = null,
    qrSide = 96,
    brandEnabled = false,
    shadeEnabled = false,
    gstEnabled = false,
    gstPercentage = 0
  } = options;

  const doc = new jsPDF({ unit: "pt", format: "a4" });

  const drawPODocument = (rowsWithValues, isSupplierCopy = false) => {
    doc.setFont("helvetica", "normal");
    doc.setLineWidth(0.75);

    const page = {
      w: doc.internal.pageSize.getWidth(),
      h: doc.internal.pageSize.getHeight(),
      m: 28,
      gap: 8
    };

    const setSize = (s) => doc.setFontSize(s);
    const bold = () => doc.setFont(undefined, "bold");
    const normal = () => doc.setFont(undefined, "normal");
    const text = (t, x, y, opt = {}) => doc.text(String(t ?? ""), x, y, opt);
    const rtext = (t, x, y, opt = {}) => text(t, x, y, { align: "right", ...opt });
    const ctext = (t, x, y, opt = {}) => text(t, x, y, { align: "center", ...opt });
    const line = (x1, y1, x2, y2) => {
      doc.setDrawColor(0, 0, 0);
      doc.line(x1, y1, x2, y2);
    };
    const wrap = (str, w) => doc.splitTextToSize(String(str || ""), w);
    const money = (n) =>
      (Number.isFinite(+n) ? +n : 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 });
    const roundRect = (x, y, w, h, r = 7, style = "S") => {
      doc.setDrawColor(0, 0, 0);
      if (doc.roundedRect) {
        return doc.roundedRect(x, y, w, h, r, r, style);
      } else {
        return doc.rect(x, y, w, h, style);
      }
    };
    const drawRect = (x, y, w, h, style = "S") => {
      doc.setDrawColor(0, 0, 0);
      doc.rect(x, y, w, h, style);
    };

    const SIG_H = 74;
    const QR_TITLE_H = 16;
    const QR_SIDE = Math.min(qrSide || 70, 70);
    const BOTTOM_QR_H = QR_TITLE_H + 6 + QR_SIDE + 8;
    const FOOTER_HEIGHT = BOTTOM_QR_H + 8 + SIG_H + 6;
    const FOOTER_START_Y = page.h - page.m - FOOTER_HEIGHT;
    const CONTENT_MAX_Y = FOOTER_START_Y - 12;

    let y = page.m;

    const needSpaceForContent = (requiredHeight) => {
      if (y + requiredHeight > CONTENT_MAX_Y) {
        drawFooterOnPage();
        doc.addPage();
        doc.setDrawColor(0, 0, 0);
        roundRect(14, 14, page.w - 28, page.h - 28, 6, "S");
        y = page.m;
        drawPageHeader(isSupplierCopy);
        return true;
      }
      return false;
    };

    const isShadePo = Boolean(
      options.isShadePo ||
      payload?.meta?.poViewMode === 'shade_po' ||
      (shadeEnabled && (rowsWithValues || []).some(r => String(r?.shade || '').trim()))
    );
    const isLotPo = Boolean(
      !isShadePo && (
        options.isLotPo ||
        payload?.meta?.poViewMode === 'lot_po' ||
        payload?.meta?.poMode === 'lot'
      )
    );

    const drawPageHeader = (isSupplierCopyHeader = false) => {
      const innerW = page.w - 2 * page.m;
      const bannerH = 30;
      doc.setFillColor(15, 23, 42);
      doc.roundedRect(page.m, y - 10, innerW, bannerH, 5, 5, "F");

      doc.setTextColor(255, 255, 255);
      setSize(13);
      bold();
      const baseTitle = isShadePo
        ? "PURCHASE ORDER - SHADE PO"
        : isLotPo
          ? "PURCHASE ORDER - LOT PO"
          : "PURCHASE ORDER - OPEN PO";
      const headerText = isSupplierCopyHeader ? `${baseTitle} (SUPPLIER COPY)` : `${baseTitle} (ORIGINAL)`;
      text(headerText, page.w / 2, y + 9, { align: "center" });

      doc.setTextColor(0, 0, 0);
      normal();
      y += 28;
    };

    const drawFooterOnPage = () => {
      const innerW = page.w - 2 * page.m;
      const colW = (innerW - page.gap * 2) / 3;
      const x1 = page.m, x2 = x1 + colW + page.gap, x3 = x2 + colW + page.gap;

      const sigTop = page.h - page.m - SIG_H;
      const blockTop = sigTop - 8 - BOTTOM_QR_H;

      // 1. MATERIAL RECEIVED Scanner Box
      roundRect(x1, blockTop, colW, BOTTOM_QR_H, 6, "S");
      setSize(8.5);
      bold(); text("MATERIAL RECEIVED", x1 + 8, blockTop + 12); normal();
      line(x1 + 8, blockTop + 15, x1 + colW - 8, blockTop + 15);
      if (qrRecvImage) {
        const qx = x1 + 8 + (colW - 16 - QR_SIDE) / 2;
        const qy = blockTop + 16 + 5;
        try { doc.addImage(qrRecvImage, "PNG", qx, qy, QR_SIDE, QR_SIDE); } catch { }
      }

      // 2. STORE SCANNER Box
      roundRect(x2, blockTop, colW, BOTTOM_QR_H, 6, "S");
      setSize(8.5);
      bold(); text("STORE SCANNER", x2 + 8, blockTop + 12); normal();
      line(x2 + 8, blockTop + 15, x2 + colW - 8, blockTop + 15);
      const storeQR = qrStoreImage || qrRecvImage;
      if (storeQR) {
        const qx = x2 + 8 + (colW - 16 - QR_SIDE) / 2;
        const qy = blockTop + 16 + 5;
        try { doc.addImage(storeQR, "PNG", qx, qy, QR_SIDE, QR_SIDE); } catch { }
      }

      // 3. REMARKS Box
      roundRect(x3, blockTop, colW, BOTTOM_QR_H, 6, "S");
      setSize(8.5);
      bold(); ctext("REMARKS", x3 + colW / 2, blockTop + 12); normal();
      line(x3 + 8, blockTop + 15, x3 + colW - 8, blockTop + 15);

      if (payload.meta?.remarks && payload.meta.remarks.trim() !== "") {
        setSize(8);
        const remarksLines = doc.splitTextToSize(payload.meta.remarks, colW - 16);
        const totalTextHeight = remarksLines.length * 10;
        const boxCenterY = blockTop + BOTTOM_QR_H / 2;
        const textStartY = boxCenterY - totalTextHeight / 2 + 5;
        const minStartY = blockTop + 25;
        const actualStartY = Math.max(textStartY, minStartY);

        let ry = actualStartY;
        remarksLines.forEach(lineText => {
          if (ry < blockTop + BOTTOM_QR_H - 8) {
            ctext(lineText.trim(), x3 + colW / 2, ry);
            ry += 10;
          }
        });
      } else {
        setSize(8);
        const boxCenterY = blockTop + BOTTOM_QR_H / 2;
        ctext("No remarks provided", x3 + colW / 2, boxCenterY, { fontStyle: "italic", opacity: 0.5 });
      }

      const sigColWidth = (innerW - page.gap * 3) / 4;
      const xSig1 = page.m;
      const xSig2 = xSig1 + sigColWidth + page.gap;
      const xSig3 = xSig2 + sigColWidth + page.gap;
      const xSig4 = xSig3 + sigColWidth + page.gap;

      [xSig1, xSig2, xSig3, xSig4].forEach((x) => roundRect(x, sigTop, sigColWidth, SIG_H, 6, "S"));

      setSize(7.5);
      bold();
      text("REQUISITION RAISED BY", xSig1 + 7, sigTop + 12);
      text("PREPARED BY", xSig2 + 7, sigTop + 12);
      text("APPROVED BY", xSig3 + 7, sigTop + 12);
      text("SUPPLIER'S", xSig4 + 7, sigTop + 12);
      normal();

      const writeSig = (x, showRequisitionName, showPreparedName, showApprovedName) => {
        const baseY = sigTop + SIG_H - 22;
        setSize(7.5);
        text("Signature", x + 7, baseY - 8);
        line(x + 7, baseY - 6, x + sigColWidth - 7, baseY - 6);
        text("Name:", x + 7, baseY + 3);

        if (x === xSig1 && showRequisitionName && payload.meta?.requisitionRaisedBy) {
          text(payload.meta.requisitionRaisedBy, x + 33, baseY + 3);
        } else if (x === xSig2 && showPreparedName && payload.meta?.preparedBy) {
          text(payload.meta.preparedBy, x + 33, baseY + 3);
        } else if (x === xSig3 && showApprovedName && payload.meta?.approvedBy) {
          text(payload.meta.approvedBy, x + 33, baseY + 3);
        }
        text("Date:", x + 7, baseY + 14);
      };

      writeSig(xSig1, true, false, false);
      writeSig(xSig2, false, true, false);
      writeSig(xSig3, false, false, true);
      writeSig(xSig4, false, false, false);
    };

    doc.setDrawColor(0, 0, 0);
    roundRect(14, 14, page.w - 28, page.h - 28, 6, "S");
    drawPageHeader(isSupplierCopy);

    (function drawTopSection() {
      const innerW = page.w - 2 * page.m;
      const rPO = 0.44, rSup = 0.26, rGate = 0.30;
      const wAvail = innerW - page.gap * 2;
      const wPO = Math.floor(wAvail * rPO);
      const wSup = Math.floor(wAvail * rSup);
      const wGate = wAvail - wPO - wSup;

      const x1 = page.m;
      const x2 = x1 + wPO + page.gap;
      const x3 = x2 + wSup + page.gap;

      const metaPad = 8;
      const labelValueGap = 8;

      const mRows = [
        ["PO #", (payload.meta?.poNumber || "").replace(/\s+/g, "")],
        ...(payload.meta?.lotNo ? [["Lot #", String(payload.meta.lotNo)]] : []),
        ["Order Date/Time", [payload.meta?.orderDate, payload.meta?.orderTime].filter(Boolean).join(" ")],
        ...(payload.meta?.expectedDate ? [["Expected Date/Time", payload.meta.expectedDate]] : []),
        ...(payload.meta?.leadTimeHuman ? [["Lead Time", payload.meta.leadTimeHuman]] : []),
        ...(payload.meta?.supervisorName ? [["Supervisor Name", payload.meta.supervisorName]] : []),
        ...(payload.meta?.requisitionRaisedBy ? [["Requisition Raised By", payload.meta.requisitionRaisedBy]] : []),
        ...(payload.meta?.preparedBy ? [["Prepared By", payload.meta.preparedBy]] : []),
        ...(payload.meta?.approvedBy ? [["Approved By", payload.meta.approvedBy]] : []),
      ];

      setSize(8.5);
      let totalMetaHeight = 18 + 10;
      mRows.forEach(([label, value]) => {
        const labelWidth = doc.getTextWidth(`${label}:`);
        const valueX = metaPad + labelWidth + labelValueGap;
        const maxValueWidth = wPO - valueX - metaPad;
        const valueLines = doc.splitTextToSize(value || "", Math.max(40, maxValueWidth));
        totalMetaHeight += 12 + (Math.max(0, valueLines.length - 1) * 11);
      });
      const metaH = totalMetaHeight;

      const supPad = 8;
      const supBodyW = wSup - supPad * 2;
      const supLines = [
        payload.supplierName || "",
      ];
      const supH = 18 + supLines.filter(Boolean).length * 11 + 12;

      const gateH = QR_TITLE_H + 6 + QR_SIDE + 8;
      const blockH = Math.max(metaH, supH, gateH);

      if (needSpaceForContent(blockH)) return;

      doc.setFillColor(241, 245, 249);
      doc.rect(x1 + 1, y + 1, wPO - 2, 16, "F");
      roundRect(x1, y, wPO, blockH, 6, "S");
      setSize(9.5);
      bold(); text("PO DETAILS", x1 + 8, y + 12); normal();
      line(x1, y + 17, x1 + wPO, y + 17);

      setSize(8.5);
      let my = y + 27;
      mRows.forEach(([label, value]) => {
        const labelX = x1 + metaPad;
        const labelWidth = doc.getTextWidth(`${label}:`);
        const valueX = labelX + labelWidth + labelValueGap;
        const maxValueWidth = wPO - (valueX - x1) - metaPad;
        bold(); text(`${label}:`, labelX, my);
        normal();
        const valueLines = doc.splitTextToSize(value || "", Math.max(40, maxValueWidth));
        valueLines.forEach((line, idx) => {
          text(line, valueX, my + (idx * 11));
        });
        my += 12 + (Math.max(0, valueLines.length - 1) * 11);
      });

      doc.setFillColor(241, 245, 249);
      doc.rect(x2 + 1, y + 1, wSup - 2, 16, "F");
      roundRect(x2, y, wSup, blockH, 6, "S");
      setSize(9.5);
      bold(); text("SUPPLIER", x2 + 8, y + 12); normal();
      line(x2, y + 17, x2 + wSup, y + 17);
      setSize(8.5);
      let sy = y + 27;
      supLines.forEach((ln) => { if (ln) { text(ln, x2 + supPad, sy); sy += 11; } });

      doc.setFillColor(241, 245, 249);
      doc.rect(x3 + 1, y + 1, wGate - 2, 16, "F");
      roundRect(x3, y, wGate, blockH, 6, "S");
      setSize(9);
      bold(); text("GATE IN — SCAN (FORM)", x3 + 8, y + 12); normal();
      line(x3, y + 17, x3 + wGate, y + 17);
      if (qrGateImage) {
        const qx = x3 + 8 + (wGate - 16 - QR_SIDE) / 2;
        const qy = y + 17 + 6;
        try { doc.addImage(qrGateImage, "PNG", qx, qy, QR_SIDE, QR_SIDE); } catch { }
      }
      y += blockH + 10;
    })();

    (function drawTable() {
      const x0 = page.m, innerW = page.w - 2 * page.m;
      setSize(13); normal();

      const rows = (rowsWithValues || []).map((r, i) => {
        const qStr = (+r.qty || 0).toLocaleString();
        const rate = isSupplierCopy ? 0 : (+r.rate || 0);
        const amt = (+r.qty || 0) * rate;
        const rateStr = money(rate);
        const amtStr = money(amt);
        return { ...r, _i: i, _qtyStr: qStr, _rateStr: rateStr, _amtStr: amtStr, _rateValue: rate };
      });

      let totalSum = rows.reduce((sum, r) => sum + ((+r.qty || 0) * r._rateValue), 0);
      const gstAmount = gstEnabled && !isSupplierCopy ? (totalSum * gstPercentage) / 100 : 0;

      let cols;
      if (!isSupplierCopy && !isShadePo) {
        if (brandEnabled && shadeEnabled) {
          cols = [
            { key: "line", title: "#", pct: 0.035, align: "right" },
            { key: "photo", title: "PHOTO", pct: 0.065, align: "center" },
            { key: "department", title: "ST ID / ITEM", pct: 0.13 },
            { key: "description", title: "DESCRIPTION", pct: 0.13 },
            { key: "brand", title: "BRAND", pct: 0.09 },
            { key: "shade", title: "SHADE", pct: 0.08 },
            { key: "inStock", title: "STOCK", pct: 0.07, align: "right" },
            { key: "virtualAllotment", title: "ALLOT", pct: 0.07, align: "right" },
            { key: "balance", title: "BAL", pct: 0.07, align: "right" },
            { key: "uom", title: "UOM", pct: 0.055, align: "center" },
            { key: "qty", title: "ORDER QTY", pct: 0.085, align: "right" },
            { key: "rate", title: "RATE", pct: 0.06, align: "right" },
            { key: "amount", title: "AMOUNT", pct: 0.06, align: "right" },
          ];
        } else if (brandEnabled) {
          cols = [
            { key: "line", title: "#", pct: 0.035, align: "right" },
            { key: "photo", title: "PHOTO", pct: 0.065, align: "center" },
            { key: "department", title: "ST ID / ITEM", pct: 0.135 },
            { key: "description", title: "DESCRIPTION", pct: 0.17 },
            { key: "brand", title: "BRAND", pct: 0.105 },
            { key: "inStock", title: "IN STOCK", pct: 0.075, align: "right" },
            { key: "virtualAllotment", title: "V. ALLOT", pct: 0.075, align: "right" },
            { key: "balance", title: "BALANCE", pct: 0.075, align: "right" },
            { key: "uom", title: "UOM", pct: 0.055, align: "center" },
            { key: "qty", title: "ORDER QTY", pct: 0.085, align: "right" },
            { key: "rate", title: "RATE", pct: 0.06, align: "right" },
            { key: "amount", title: "AMOUNT", pct: 0.065, align: "right" },
          ];
        } else if (shadeEnabled) {
          cols = [
            { key: "line", title: "#", pct: 0.035, align: "right" },
            { key: "photo", title: "PHOTO", pct: 0.065, align: "center" },
            { key: "department", title: "ST ID / ITEM", pct: 0.135 },
            { key: "description", title: "DESCRIPTION", pct: 0.17 },
            { key: "shade", title: "SHADE", pct: 0.105 },
            { key: "inStock", title: "IN STOCK", pct: 0.075, align: "right" },
            { key: "virtualAllotment", title: "V. ALLOT", pct: 0.075, align: "right" },
            { key: "balance", title: "BALANCE", pct: 0.075, align: "right" },
            { key: "uom", title: "UOM", pct: 0.055, align: "center" },
            { key: "qty", title: "ORDER QTY", pct: 0.085, align: "right" },
            { key: "rate", title: "RATE", pct: 0.06, align: "right" },
            { key: "amount", title: "AMOUNT", pct: 0.065, align: "right" },
          ];
        } else {
          cols = [
            { key: "line", title: "#", pct: 0.04, align: "right" },
            { key: "photo", title: "PHOTO", pct: 0.07, align: "center" },
            { key: "department", title: "ST ID / ITEM", pct: 0.14 },
            { key: "description", title: "DESCRIPTION", pct: 0.225 },
            { key: "inStock", title: "IN STOCK", pct: 0.08, align: "right" },
            { key: "virtualAllotment", title: "V. ALLOT", pct: 0.08, align: "right" },
            { key: "balance", title: "BALANCE", pct: 0.08, align: "right" },
            { key: "uom", title: "UOM", pct: 0.055, align: "center" },
            { key: "qty", title: "ORDER QTY", pct: 0.09, align: "right" },
            { key: "rate", title: "RATE", pct: 0.065, align: "right" },
            { key: "amount", title: "AMOUNT", pct: 0.075, align: "right" },
          ];
        }
      } else if (brandEnabled && shadeEnabled) {
        cols = [
          { key: "line", title: "#", pct: 0.05, align: "right" },
          { key: "department", title: "ITEM NAME", pct: 0.13 },
          { key: "description", title: "DESCRIPTION", pct: 0.24 },
          { key: "brand", title: "BRAND", pct: 0.12 },
          { key: "shade", title: "SHADE", pct: 0.12 },
          { key: "uom", title: "UOM", pct: 0.07, align: "center" },
          { key: "qty", title: "ORDER QTY", pct: 0.09, align: "right" },
          { key: "rate", title: "RATE", pct: 0.09, align: "right" },
          { key: "amount", title: "AMOUNT", pct: 0.09, align: "right" },
        ];
      } else if (brandEnabled) {
        cols = [
          { key: "line", title: "#", pct: 0.05, align: "right" },
          { key: "department", title: "ITEM NAME", pct: 0.14 },
          { key: "description", title: "DESCRIPTION", pct: 0.31 },
          { key: "brand", title: "BRAND", pct: 0.15 },
          { key: "uom", title: "UOM", pct: 0.08, align: "center" },
          { key: "qty", title: "ORDER QTY", pct: 0.09, align: "right" },
          { key: "rate", title: "RATE", pct: 0.09, align: "right" },
          { key: "amount", title: "AMOUNT", pct: 0.09, align: "right" },
        ];
      } else if (shadeEnabled) {
        cols = [
          { key: "line", title: "#", pct: 0.05, align: "right" },
          { key: "department", title: "ITEM NAME", pct: 0.15 },
          { key: "description", title: "DESCRIPTION", pct: 0.30 },
          { key: "shade", title: "SHADE", pct: 0.15 },
          { key: "uom", title: "UOM", pct: 0.08, align: "center" },
          { key: "qty", title: "ORDER QTY", pct: 0.09, align: "right" },
          { key: "rate", title: "RATE", pct: 0.09, align: "right" },
          { key: "amount", title: "AMOUNT", pct: 0.09, align: "right" },
        ];
      } else {
        cols = [
          { key: "line", title: "#", pct: 0.05, align: "right" },
          { key: "department", title: "ITEM NAME", pct: 0.15 },
          { key: "description", title: "DESCRIPTION", pct: 0.45 },
          { key: "uom", title: "UOM", pct: 0.08, align: "center" },
          { key: "qty", title: "ORDER QTY", pct: 0.09, align: "right" },
          { key: "rate", title: "RATE", pct: 0.09, align: "right" },
          { key: "amount", title: "AMOUNT", pct: 0.09, align: "right" },
        ];
      }

      let totalAssigned = 0;
      cols.forEach(col => {
        col.w = Math.floor(innerW * col.pct);
        totalAssigned += col.w;
      });

      const descColIndex = cols.findIndex(col => col.key === "description");
      if (descColIndex >= 0) {
        const remainder = innerW - totalAssigned;
        cols[descColIndex].w += remainder;
      }

      const xs = [x0];
      let cumulativeX = x0;
      for (let i = 0; i < cols.length; i++) {
        cumulativeX += cols[i].w;
        xs.push(cumulativeX);
      }

      const headerH = 22, baseH = 18;

      const drawTableHeader = () => {
        if (needSpaceForContent(headerH)) { }
        doc.setFillColor(15, 23, 42);
        doc.rect(x0, y, innerW, headerH, "F");
        doc.setDrawColor(15, 23, 42);
        drawRect(x0, y, innerW, headerH);
        doc.setTextColor(255, 255, 255);
        setSize(isSupplierCopy ? 8 : 7); bold();
        cols.forEach((c, i) => {
          const cx = c.align === "right" ? xs[i + 1] - 4 :
            c.align === "center" ? (xs[i] + xs[i + 1]) / 2 :
              xs[i] + 4;
          const opt = c.align === "right" ? { align: "right" } :
            c.align === "center" ? { align: "center" } :
              {};
          text(c.title, cx, y + 14, opt);
          if (i > 0) {
            doc.setDrawColor(51, 65, 85);
            line(xs[i], y, xs[i], y + headerH);
          }
        });
        doc.setTextColor(0, 0, 0);
        doc.setDrawColor(0, 0, 0);
        normal();
        y += headerH;
      };

      const drawTableRow = (r, idx) => {
        setSize(isSupplierCopy ? 8.5 : 7.8); normal();
        const deptColIndex = cols.findIndex(col => col.key === "department");
        const descColIndex = cols.findIndex(col => col.key === "description");
        const brandColIndex = brandEnabled ? cols.findIndex(col => col.key === "brand") : -1;
        const shadeColIndex = shadeEnabled ? cols.findIndex(col => col.key === "shade") : -1;
        const deptWidth = deptColIndex >= 0 ? cols[deptColIndex].w - 8 : 40;
        const descWidth = descColIndex >= 0 ? cols[descColIndex].w - 8 : 0;
        const brandWidth = brandColIndex >= 0 ? cols[brandColIndex].w - 8 : 0;
        const shadeWidth = shadeColIndex >= 0 ? cols[shadeColIndex].w - 8 : 0;

        const deptText = r.department || "";
        const deptLines = doc.splitTextToSize(deptText, Math.max(20, deptWidth));
        const stCodeStr = !isSupplierCopy && r.itemCode ? String(r.itemCode).trim().toUpperCase() : "";
        const deptTotalLines = (stCodeStr ? 1 : 0) + Math.max(1, deptLines.length);

        const descLines = doc.splitTextToSize(r.description || "", Math.max(20, descWidth));
        const brandLines = brandEnabled ? doc.splitTextToSize(r.brand || "", Math.max(20, brandWidth)) : [];
        const shadeLines = shadeEnabled ? doc.splitTextToSize(r.shade || "", Math.max(20, shadeWidth)) : [];
        const hasPhotoCol = cols.some(c => c.key === "photo");
        const minRowH = hasPhotoCol ? 26 : baseH;
        const rowH = Math.max(minRowH, deptTotalLines * 9.5 + 6, descLines.length * 10 + 7, brandLines.length * 10 + 7, shadeLines.length * 10 + 7);

        if (needSpaceForContent(rowH)) {
          drawTableHeader();
        }

        if (idx % 2 === 1) {
          doc.setFillColor(248, 250, 252);
          doc.rect(x0, y, innerW, rowH, "F");
        }
        doc.setDrawColor(0, 0, 0);
        drawRect(x0, y, innerW, rowH);
        for (let i = 1; i < xs.length - 1; i++) {
          doc.setDrawColor(0, 0, 0);
          line(xs[i], y, xs[i], y + rowH);
        }
        const yy = y + 12;

        let colIndex = 0;
        rtext(r.line ?? idx + 1, xs[colIndex + 1] - 4, yy);
        colIndex++;

        if (hasPhotoCol) {
          const cellW = xs[colIndex + 1] - xs[colIndex];
          if (r._pdfPhotoDataUrl) {
            try {
              const imgSide = Math.min(20, cellW - 6, rowH - 4);
              const imgX = xs[colIndex] + (cellW - imgSide) / 2;
              const imgY = y + (rowH - imgSide) / 2;
              const imgFmt = r._pdfPhotoDataUrl.startsWith('data:image/png') ? 'PNG' : 'JPEG';
              doc.addImage(r._pdfPhotoDataUrl, imgFmt, imgX, imgY, imgSide, imgSide);
            } catch (_) {
              text("—", xs[colIndex] + cellW / 2, yy, { align: "center" });
            }
          } else {
            doc.setTextColor(148, 163, 184);
            text("—", xs[colIndex] + cellW / 2, yy, { align: "center" });
            doc.setTextColor(0, 0, 0);
          }
          colIndex++;
        }

        if (stCodeStr) {
          doc.setTextColor(30, 58, 138);
          bold();
          text(stCodeStr, xs[colIndex] + 4, yy);
          doc.setTextColor(0, 0, 0);
          normal();
          deptLines.forEach((ln, j) => text(ln, xs[colIndex] + 4, yy + (j + 1) * 9.5));
        } else {
          deptLines.forEach((ln, j) => text(ln, xs[colIndex] + 4, yy + j * 9.5));
        }
        colIndex++;

        descLines.forEach((ln, j) => text(ln, xs[colIndex] + 4, yy + j * 10));
        colIndex++;

        if (brandEnabled) {
          if (brandLines.length > 0) {
            brandLines.forEach((ln, j) => text(ln, xs[colIndex] + 4, yy + j * 10));
          } else {
            text(r.brand || "", xs[colIndex] + 4, yy);
          }
          colIndex++;
        }

        if (shadeEnabled) {
          if (shadeLines.length > 0) {
            shadeLines.forEach((ln, j) => text(ln, xs[colIndex] + 4, yy + j * 10));
          } else {
            text(r.shade || "", xs[colIndex] + 4, yy);
          }
          colIndex++;
        }

        if (!isSupplierCopy && !isShadePo) {
          const inStk = Number(r.inStock) || 0;
          const vAllot = Number(r.virtualAllotment) || 0;
          const bal = Number(r.balance ?? (inStk - vAllot)) || 0;
          doc.setTextColor(21, 128, 61);
          rtext(inStk.toLocaleString(), xs[colIndex + 1] - 4, yy);
          colIndex++;
          doc.setTextColor(29, 78, 216);
          rtext(vAllot.toLocaleString(), xs[colIndex + 1] - 4, yy);
          colIndex++;
          if (bal < 0) doc.setTextColor(185, 28, 28);
          else doc.setTextColor(21, 128, 61);
          bold();
          rtext(bal > 0 ? `+${bal.toLocaleString()}` : bal.toLocaleString(), xs[colIndex + 1] - 4, yy);
          normal();
          doc.setTextColor(0, 0, 0);
          colIndex++;
        }

        text(r.uom || "", (xs[colIndex] + xs[colIndex + 1]) / 2, yy, { align: "center" });
        colIndex++;
        rtext(r._qtyStr, xs[colIndex + 1] - 4, yy);
        colIndex++;
        rtext(r._rateStr, xs[colIndex + 1] - 4, yy);
        colIndex++;
        rtext(r._amtStr, xs[colIndex + 1] - 4, yy);

        y += rowH;
        return (+r.qty || 0) * r._rateValue;
      };

      drawTableHeader();
      totalSum = 0;
      rows.forEach((r, i) => {
        totalSum += drawTableRow(r, i);
      });

      const finalGstAmount = gstEnabled && !isSupplierCopy ? (totalSum * gstPercentage) / 100 : 0;
      const finalGrandTotal = totalSum + finalGstAmount;
      const rateColIndex = cols.findIndex(col => col.key === "rate");
      const totalQty = rows.reduce((sum, r) => sum + (+r.qty || 0), 0);

      const subtotalH = 20;
      if (needSpaceForContent(subtotalH + (gstEnabled && !isSupplierCopy ? 20 : 0) + 24)) {
        drawTableHeader();
      }

      doc.setFillColor(241, 245, 249);
      doc.rect(x0, y, innerW, subtotalH, "F");
      doc.setDrawColor(0, 0, 0);
      drawRect(x0, y, innerW, subtotalH);
      const qtyColIndex = cols.findIndex(col => col.key === "qty");
      const inStockColIndex = cols.findIndex(col => col.key === "inStock");
      const vAllotColIndex = cols.findIndex(col => col.key === "virtualAllotment");
      const balColIndex = cols.findIndex(col => col.key === "balance");
      const firstSummaryCol = inStockColIndex >= 0 ? inStockColIndex : qtyColIndex;
      for (let i = Math.max(1, firstSummaryCol); i < xs.length - 1; i++) {
        doc.setDrawColor(0, 0, 0);
        line(xs[i], y, xs[i], y + subtotalH);
      }
      setSize(9); bold();
      text((!isSupplierCopy && inStockColIndex >= 0) ? "BALANCE SHEET & TOTAL QTY" : "TOTAL QTY", x0 + 6, y + 13);
      if (!isSupplierCopy && inStockColIndex >= 0) {
        const sumStk = rows.reduce((s, r) => s + (Number(r.inStock) || 0), 0);
        const sumAllot = rows.reduce((s, r) => s + (Number(r.virtualAllotment) || 0), 0);
        const sumBal = Math.round((sumStk - sumAllot) * 100) / 100;
        if (inStockColIndex >= 0) rtext(sumStk.toLocaleString(), xs[inStockColIndex + 1] - 5, y + 13);
        if (vAllotColIndex >= 0) rtext(sumAllot.toLocaleString(), xs[vAllotColIndex + 1] - 5, y + 13);
        if (balColIndex >= 0) rtext(sumBal > 0 ? `+${sumBal.toLocaleString()}` : sumBal.toLocaleString(), xs[balColIndex + 1] - 5, y + 13);
      }
      if (qtyColIndex >= 0) {
        rtext(totalQty.toLocaleString(), xs[qtyColIndex + 1] - 5, y + 13);
      }
      normal();
      y += subtotalH;

      doc.setFillColor(248, 250, 252);
      doc.rect(x0, y, innerW, subtotalH, "F");
      doc.setDrawColor(0, 0, 0);
      drawRect(x0, y, innerW, subtotalH);
      if (rateColIndex >= 0) {
        doc.setDrawColor(0, 0, 0);
        line(xs[rateColIndex], y, xs[rateColIndex], y + subtotalH);
      }
      setSize(9); bold();
      text("SUBTOTAL", x0 + 6, y + 13);
      rtext(money(totalSum), xs[xs.length - 1] - 5, y + 13);
      normal();
      y += subtotalH;

      if (gstEnabled && !isSupplierCopy) {
        doc.setDrawColor(0, 0, 0);
        drawRect(x0, y, innerW, subtotalH);
        if (rateColIndex >= 0) {
          doc.setDrawColor(0, 0, 0);
          line(xs[rateColIndex], y, xs[rateColIndex], y + subtotalH);
        }
        setSize(9); bold();
        text(`GST ${gstPercentage}%`, x0 + 6, y + 13);
        rtext(money(finalGstAmount), xs[xs.length - 1] - 5, y + 13);
        normal();
        y += subtotalH;
      }

      const totalH = 24;
      doc.setDrawColor(0, 0, 0);
      drawRect(x0, y, innerW, totalH);
      if (rateColIndex >= 0) {
        doc.setDrawColor(0, 0, 0);
        line(xs[rateColIndex], y, xs[rateColIndex], y + totalH);
      }
      setSize(10.5); bold();
      const totalLabel = (gstEnabled && !isSupplierCopy) ? "GRAND TOTAL" : "TOTAL";
      text(totalLabel, x0 + 6, y + 16);
      rtext(money(finalGrandTotal), xs[xs.length - 1] - 5, y + 16);
      normal();
      y += totalH;
    })();

    drawFooterOnPage();
  };

  const originalRows = payload.rows.map(r => ({ ...r, rate: r.rate }));
  const supplierRows = payload.rows.map(r => ({ ...r, rate: 0 }));

  drawPODocument(originalRows, false);
  doc.addPage();
  drawPODocument(supplierRows, true);

  return doc;
}

export function downloadPdfBlob(doc, fileName) {
  const blob = doc.output("blob");
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = fileName || "PO.pdf";
  document.body.appendChild(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 0);
}

export async function buildStandardPoPdfDoc(po) {
  let poRows = [];
  if (Array.isArray(po.items)) {
    poRows = po.items;
  } else {
    try {
      poRows = JSON.parse(po.items || "[]");
    } catch (err) {
      console.error("Failed to parse po items:", err);
    }
  }

  let snapshotRows = [];
  if (Array.isArray(po.balance_sheet_json)) {
    snapshotRows = po.balance_sheet_json;
  } else if (typeof po.balance_sheet_json === 'string' && po.balance_sheet_json.trim()) {
    try {
      snapshotRows = JSON.parse(po.balance_sheet_json);
    } catch (_) { }
  }

  const fallbackDate = new Date().toISOString().split("T")[0];
  const orderDatePart = po.date ? (po.date.includes(" ") ? po.date.split(" ")[0] : po.date) : fallbackDate;
  const orderTimePart = po.date && po.date.includes(" ") ? po.date.split(" ")[1] : "";

  const rawPoNum = String(po.poNumber || '').trim().toUpperCase();
  const inferredShadePo = Boolean(po.poViewMode === 'shade_po' || rawPoNum.startsWith('SHADE-PO/') || poRows.some((r) => String(r.shade || '').trim()));
  const inferredLotPo = Boolean(!inferredShadePo && (po.poViewMode === 'lot_po' || rawPoNum.startsWith('LOT-PO/') || po.poMode === 'lot' || (po.lotNo && String(po.lotNo).trim())));

  const payload = {
    meta: {
      poNumber: po.poNumber,
      lotNo: po.lotNo || null,
      designName: po.designName || null,
      poMode: po.poMode || (inferredLotPo ? 'lot' : 'open'),
      poViewMode: po.poViewMode || (inferredShadePo ? 'shade_po' : (inferredLotPo ? 'lot_po' : 'create')),
      orderDate: orderDatePart,
      orderTime: orderTimePart,
      expectedDate: po.deliveryDate || null,
      expectedTime: null,
      supervisorName: (po.supervisorName || po.supervisor || po.Supervisor || "").trim() || null,
      requisitionRaisedBy: (po.requisitionRaisedBy || "").trim(),
      preparedBy: (po.preparedBy || "").trim(),
      approvedBy: (po.approvedBy || "").trim(),
      remarks: po.remarks || "",
      createdAt: po.date || new Date().toISOString(),
      brandEnabled: poRows.some((r) => r.brand) || !!po.brand,
      shadeEnabled: poRows.some((r) => r.shade || (r.description && r.description !== r.name)),
      gstEnabled: Number(po.tax) > 0,
      gstPercentage: po.taxRate || 18,
    },
    supplierName: po.vendorName || "",
    rows: poRows.map((r, i) => {
      const snap = snapshotRows.find(s => Number(s?.line) === Number(r.line || i + 1)) || snapshotRows[i] || null;
      const isMySQLFormat = r.name !== undefined;
      const qtyVal = parseFloat(isMySQLFormat ? (r.qty ?? r.quantity) : (r.qty || r.quantity)) || 0;
      const rateVal = parseFloat(isMySQLFormat ? (r.price ?? r.rate) : (r.rate || r.price)) || 0;
      const inStockVal = Number(r.inStock ?? snap?.inStock ?? 0) || 0;
      const virtualAllotVal = Number(r.virtualAllotment ?? snap?.virtualAllotment ?? 0) || 0;
      const balanceVal = r.balance !== undefined ? Number(r.balance) : (snap?.balance !== undefined ? Number(snap.balance) : Math.round((inStockVal - virtualAllotVal) * 100) / 100);
      return {
        line: r.line || i + 1,
        department: r.department || r.dept || snap?.bomItemName || "Trims",
        openCategory: r.openCategory || r.category || snap?.category || "",
        itemCode: String(r.itemCode || r.stCode || r.stId || snap?.itemCode || snap?.stId || "").trim().toUpperCase(),
        photoUrl: r.photoUrl || r.imageUrl || r.photo || snap?.photoUrl || "",
        lotNo: r.lotNo || snap?.lotNo || "",
        description: isMySQLFormat ? r.name : (r.description || r.item || ""),
        brand: r.brand || snap?.brand || "",
        shade: r.shade || snap?.shade || (isMySQLFormat && r.description && r.description !== r.name ? r.description : ""),
        inStock: inStockVal,
        virtualAllotment: virtualAllotVal,
        balance: balanceVal,
        uom: isMySQLFormat ? (r.unit || r.uom || snap?.uom || "PCS") : (r.uom || r.unit || snap?.uom || "PCS"),
        qty: qtyVal,
        rate: rateVal,
        amount: qtyVal * rateVal,
      };
    }),
    totals: {
      sub: po.subtotal || 0,
      gstAmount: po.tax || 0,
      grandTotal: po.total || 0,
    },
  };

  // Fallback: if any row is missing photoUrl or itemCode, look up from /api/item-codes
  if (payload.rows.some(r => !r.photoUrl || !r.itemCode)) {
    try {
      const icRes = await fetch(`${getBackendUrl()}/api/item-codes`);
      const icJson = await icRes.json();
      const icList = Array.isArray(icJson) ? icJson : (icJson?.data || []);
      if (icList.length > 0) {
        payload.rows = payload.rows.map(r => {
          const codeKey = String(r.itemCode || '').trim().toUpperCase();
          const descKey = String(r.description || '').trim().toLowerCase();
          const matched = icList.find(ic =>
            (codeKey && String(ic.item_code || '').trim().toUpperCase() === codeKey) ||
            (descKey && String(ic.item_name || '').trim().toLowerCase() === descKey)
          );
          if (!matched) return r;
          return {
            ...r,
            itemCode: r.itemCode || String(matched.item_code || '').trim().toUpperCase(),
            photoUrl: r.photoUrl || matched.photo_url || matched.image_url || matched.photoUrl || ''
          };
        });
      }
    } catch (_) { }
  }

  const systemBaseUrl = await resolveLocalSystemUrl();
  const { gateUrl, recvUrl, storeUrl } = buildPoQrUrls({
    base: systemBaseUrl || WEB_APP_BASE,
    poNo: po.poNumber,
    orderDate: payload.meta.orderDate,
    expectedDate: payload.meta.expectedDate,
    supervisorName: (po.supervisorName || po.supervisor || po.Supervisor || "").trim() || po.preparedBy || po.approvedBy,
  });

  const [gateQR, recvQR, storeQR, preloadedRows] = await Promise.all([
    toDataURL_QR(gateUrl, 320),
    toDataURL_QR(recvUrl, 320),
    toDataURL_QR(storeUrl, 320),
    preloadPdfRowPhotos(payload.rows),
  ]);
  payload.rows = preloadedRows;

  const doc = generatePurchaseOrderPDF({
    payload,
    options: {
      qrGateImage: gateQR,
      qrRecvImage: recvQR,
      qrStoreImage: storeQR,
      qrSide: 96,
      brandEnabled: payload.meta.brandEnabled,
      shadeEnabled: payload.meta.shadeEnabled,
      gstEnabled: payload.meta.gstEnabled,
      gstPercentage: payload.meta.gstPercentage,
    },
  });

  return { doc, fileName: `${po.poNumber || "PO"}.pdf` };
}

async function postPOToSheet(webAppUrl, payload, { maxRetries = 3 } = {}) {
  if (!webAppUrl || !webAppUrl.includes("/exec")) return { ok: true, offline: true };
  const body = "data=" + encodeURIComponent(JSON.stringify(payload));
  let attempt = 0, delay = 400;
  while (true) {
    attempt++;
    try {
      const res = await fetch(webAppUrl, {
        method: "POST",
        headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8" },
        mode: "cors",
        body,
      });
      const json = await res.json().catch(() => null);

      if (res.status === 429 && attempt <= maxRetries) {
        await new Promise((r) => setTimeout(r, delay));
        delay *= 2;
        continue;
      }
      if (!res.ok) return { ok: false, status: res.status, json };
      if (!json?.ok) return { ok: false, status: json?.code || res.status, json };
      return { ok: true, json };
    } catch (err) {
      if (attempt <= maxRetries) {
        await new Promise((r) => setTimeout(r, delay));
        delay *= 2;
        continue;
      }
      return { ok: false, error: String(err) };
    }
  }
}

/** =========================
 * SmartDropdown Component (Portal-based)
 * ========================= */
function SmartDropdown({
  value,
  onChange,
  options = [],
  placeholder = "Select or type...",
  onSaveToLocalStorage,
  localStorageKey,
  required = false,
  inputStyle = {}
}) {
  const [isOpen, setIsOpen] = useState(false);
  const [inputValue, setInputValue] = useState(value || "");
  const [filteredOptions, setFilteredOptions] = useState(options);
  const [highlightedIndex, setHighlightedIndex] = useState(-1);
  const [coords, setCoords] = useState({ top: 0, left: 0, width: 220, isAbove: false });

  const containerRef = useRef(null);
  const inputRef = useRef(null);
  const portalRef = useRef(null);
  const listRef = useRef(null);

  useEffect(() => {
    setInputValue(value || "");
  }, [value]);

  useEffect(() => {
    if (!inputValue || inputValue.trim() === "") {
      setFilteredOptions(options);
    } else {
      const q = inputValue.toLowerCase().trim();
      const filtered = options.filter(opt =>
        String(opt).toLowerCase().includes(q)
      );
      setFilteredOptions(filtered);
    }
  }, [inputValue, options]);

  const updateCoords = useCallback(() => {
    if (inputRef.current) {
      const rect = inputRef.current.getBoundingClientRect();
      const spaceBelow = window.innerHeight - rect.bottom;
      const spaceAbove = rect.top;
      // Flip up if space below < 210px and space above is greater
      const isAbove = spaceBelow < 210 && spaceAbove > spaceBelow;

      const width = Math.max(rect.width, 240);
      let left = rect.left;
      if (left + width > window.innerWidth - 12) {
        left = Math.max(8, window.innerWidth - width - 12);
      }

      setCoords({
        top: isAbove ? rect.top - 4 : rect.bottom + 4,
        left,
        width,
        isAbove
      });
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      updateCoords();
      const handleReposition = () => updateCoords();
      window.addEventListener('resize', handleReposition);
      window.addEventListener('scroll', handleReposition, true);
      return () => {
        window.removeEventListener('resize', handleReposition);
        window.removeEventListener('scroll', handleReposition, true);
      };
    }
  }, [isOpen, updateCoords]);

  useEffect(() => {
    if (!isOpen) return;
    const handleClickOutside = (event) => {
      if (
        containerRef.current && !containerRef.current.contains(event.target) &&
        portalRef.current && !portalRef.current.contains(event.target)
      ) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, [isOpen]);

  useEffect(() => {
    setHighlightedIndex(-1);
  }, [filteredOptions, isOpen]);

  useEffect(() => {
    if (highlightedIndex >= 0 && listRef.current) {
      const el = listRef.current.children[highlightedIndex];
      if (el) el.scrollIntoView({ block: 'nearest' });
    }
  }, [highlightedIndex]);

  const handleInputChange = (e) => {
    const newValue = e.target.value;
    setInputValue(newValue);
    onChange(newValue);
    setIsOpen(true);
    updateCoords();
  };

  const handleSelectOption = (option) => {
    setInputValue(option);
    onChange(option);
    setIsOpen(false);
    if (onSaveToLocalStorage && localStorageKey) {
      saveNameToLocalStorage(localStorageKey, option);
      onSaveToLocalStorage();
    }
  };

  const handleBlur = () => {
    setTimeout(() => {
      if (inputValue && inputValue.trim() && onSaveToLocalStorage && localStorageKey) {
        saveNameToLocalStorage(localStorageKey, inputValue);
        onSaveToLocalStorage();
      }
    }, 200);
  };

  const handleKeyDown = (e) => {
    if (!isOpen) {
      if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
        e.preventDefault();
        setIsOpen(true);
        updateCoords();
        return;
      }
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (filteredOptions.length > 0) {
        setHighlightedIndex(prev => (prev + 1 >= filteredOptions.length ? 0 : prev + 1));
      }
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (filteredOptions.length > 0) {
        setHighlightedIndex(prev => (prev <= 0 ? filteredOptions.length - 1 : prev - 1));
      }
    } else if (e.key === 'Enter') {
      if (isOpen && highlightedIndex >= 0 && highlightedIndex < filteredOptions.length) {
        e.preventDefault();
        handleSelectOption(filteredOptions[highlightedIndex]);
      }
    } else if (e.key === 'Escape') {
      setIsOpen(false);
    }
  };

  return (
    <div className="smart-dropdown" ref={containerRef} style={{ position: 'relative', width: '100%' }}>
      <input
        ref={inputRef}
        type="text"
        className={`form-input ${required && !value ? 'required-field' : ''}`}
        value={inputValue}
        onChange={handleInputChange}
        onFocus={() => {
          setIsOpen(true);
          updateCoords();
        }}
        onBlur={handleBlur}
        onKeyDown={handleKeyDown}
        placeholder={placeholder}
        autoComplete="off"
        required={required}
        style={{ width: '100%', boxSizing: 'border-box', ...inputStyle }}
      />
      {isOpen && (filteredOptions.length > 0 || (inputValue && inputValue.trim())) && createPortal(
        <div
          ref={portalRef}
          className="smart-dropdown-portal-menu"
          style={{
            position: 'fixed',
            ...(coords.isAbove
              ? { bottom: `${window.innerHeight - coords.top}px` }
              : { top: `${coords.top}px` }),
            left: `${coords.left}px`,
            width: `${coords.width}px`,
            backgroundColor: 'var(--bg-primary, #ffffff)',
            border: '1.5px solid var(--border-color, #cbd5e1)',
            borderRadius: '8px',
            boxShadow: '0 12px 32px rgba(15, 23, 42, 0.18), 0 4px 12px rgba(15, 23, 42, 0.08)',
            zIndex: 9999999,
            maxHeight: '220px',
            overflowY: 'auto',
            padding: '5px',
            boxSizing: 'border-box',
            fontFamily: 'inherit'
          }}
          onMouseDown={(e) => e.preventDefault()} // Prevents blur before click
        >
          <div ref={listRef} style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
            {filteredOptions.length > 0 ? (
              filteredOptions.map((option, index) => {
                const isSelected = String(option).toLowerCase().trim() === String(inputValue).toLowerCase().trim();
                const isHighlighted = index === highlightedIndex;
                return (
                  <div
                    key={index}
                    className="dropdown-option"
                    onClick={() => handleSelectOption(option)}
                    onMouseEnter={() => setHighlightedIndex(index)}
                    style={{
                      padding: '7px 11px',
                      cursor: 'pointer',
                      borderRadius: '6px',
                      fontSize: '12.5px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: '8px',
                      backgroundColor: isHighlighted
                        ? 'rgba(2, 132, 199, 0.12)'
                        : isSelected
                          ? 'rgba(2, 132, 199, 0.06)'
                          : 'transparent',
                      color: isHighlighted || isSelected ? '#0284c7' : 'var(--text-main, #0f172a)',
                      fontWeight: isSelected ? '600' : '400',
                      transition: 'background-color 0.15s ease'
                    }}
                  >
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {option}
                    </span>
                    {isSelected && <Check size={14} style={{ color: '#0284c7', flexShrink: 0 }} />}
                  </div>
                );
              })
            ) : (
              <div
                style={{
                  padding: '8px 12px',
                  fontSize: '12px',
                  color: 'var(--text-muted, #94a3b8)',
                  fontStyle: 'italic',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '6px'
                }}
              >
                <span>Press Enter to use "<b>{inputValue}</b>"</span>
              </div>
            )}
          </div>
        </div>,
        document.body
      )}
    </div>
  );
}

function SearchableDesignSelect({ designs, value, onChange, placeholder = "-- Choose Approved Lot --" }) {
  const [isOpen, setIsOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const containerRef = useRef(null);

  useEffect(() => {
    function handleClickOutside(event) {
      if (containerRef.current && !containerRef.current.contains(event.target)) {
        setIsOpen(false);
        setSearchQuery('');
      }
    }
    document.addEventListener("mousedown", handleClickOutside);
    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  const selectedDesign = designs.find(d => String(d.id) === String(value));

  const filteredDesigns = designs.filter(d => {
    const q = searchQuery.toLowerCase();
    const idMatch = String(d.id).toLowerCase().includes(q);
    const nameMatch = String(d.name || '').toLowerCase().includes(q);
    const catMatch = String(d.category || '').toLowerCase().includes(q);
    return idMatch || nameMatch || catMatch;
  });

  return (
    <div ref={containerRef} style={{ position: 'relative', width: '100%', zIndex: isOpen ? 9999 : 1 }}>
      <div
        onClick={() => {
          setIsOpen(!isOpen);
          if (isOpen) {
            setSearchQuery('');
          }
        }}
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          cursor: 'pointer',
          width: '100%',
          padding: '10px 14px',
          borderRadius: '10px',
          border: '1.5px solid var(--border-color, #e2e8f0)',
          background: 'var(--bg-primary, #f8fafc)',
          color: selectedDesign ? 'var(--text-main, #0f172a)' : 'var(--text-muted, #64748b)',
          fontSize: '0.9rem',
          fontWeight: '500',
          transition: 'all 0.2s ease',
          outline: 'none',
          boxShadow: isOpen ? '0 0 0 3px rgba(99, 102, 241, 0.12)' : 'none',
          borderColor: isOpen ? '#6366f1' : 'var(--border-color, #e2e8f0)',
          height: '40px'
        }}
      >
        <span style={{
          whiteSpace: 'nowrap',
          overflow: 'hidden',
          textOverflow: 'ellipsis',
          paddingRight: '8px'
        }}>
          {selectedDesign ? `Lot ${selectedDesign.id} - ${selectedDesign.name} (${selectedDesign.category})` : placeholder}
        </span>
        <ChevronDown size={16} style={{
          color: 'var(--text-muted)',
          transform: isOpen ? 'rotate(180deg)' : 'none',
          transition: 'transform 0.2s ease',
          flexShrink: 0
        }} />
      </div>

      {isOpen && (
        <div className="po-dropdown-card" style={{
          position: 'absolute',
          top: 'calc(100% + 6px)',
          left: 0,
          right: 0,
          border: '1.5px solid var(--border-color-dark, #94a3b8)',
          borderRadius: '12px',
          boxShadow: '0 10px 30px rgba(0, 0, 0, 0.15), 0 4px 12px rgba(0, 0, 0, 0.08)',
          zIndex: 9999,
          padding: '8px',
          display: 'flex',
          flexDirection: 'column',
          gap: '6px',
          maxHeight: '260px'
        }}>
          <input
            type="text"
            placeholder="Type to search design or lot no..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              padding: '8px 10px',
              borderRadius: '6px',
              border: '1.5px solid var(--border-color, #cbd5e1)',
              fontSize: '0.85rem',
              outline: 'none',
              background: 'var(--bg-primary, #f8fafc)',
              color: 'var(--text-main, #0f172a)'
            }}
            autoFocus
          />
          <div style={{ display: 'flex', flexDirection: 'column', gap: '2px', overflowY: 'auto', flex: 1 }}>
            <div
              onClick={() => {
                onChange('');
                setIsOpen(false);
                setSearchQuery('');
              }}
              style={{
                padding: '8px 10px',
                borderRadius: '6px',
                cursor: 'pointer',
                fontSize: '0.85rem',
                color: 'var(--text-muted, #64748b)',
                transition: 'background 0.15s'
              }}
              onMouseEnter={(e) => e.target.style.background = 'var(--bg-primary, #f8fafc)'}
              onMouseLeave={(e) => e.target.style.background = 'transparent'}
            >
              {placeholder}
            </div>
            {filteredDesigns.map(d => (
              <div
                key={d.id}
                onClick={() => {
                  onChange(d.id);
                  setIsOpen(false);
                  setSearchQuery('');
                }}
                style={{
                  padding: '8px 10px',
                  borderRadius: '6px',
                  cursor: 'pointer',
                  fontSize: '0.85rem',
                  fontWeight: String(value) === String(d.id) ? '700' : 'normal',
                  background: String(value) === String(d.id) ? 'var(--accent-light, rgba(99, 102, 241, 0.08))' : 'transparent',
                  color: String(value) === String(d.id) ? 'var(--accent-color, #6366f1)' : 'var(--text-main, #0f172a)',
                  transition: 'background 0.15s'
                }}
                onMouseEnter={(e) => {
                  if (String(value) !== String(d.id)) {
                    e.target.style.background = 'var(--bg-primary, #f8fafc)';
                  }
                }}
                onMouseLeave={(e) => {
                  if (String(value) !== String(d.id)) {
                    e.target.style.background = 'transparent';
                  }
                }}
              >
                Lot {d.id} - {d.name} ({d.category})
              </div>
            ))}
            {filteredDesigns.length === 0 && (
              <div style={{ padding: '8px 10px', fontSize: '0.85rem', color: 'var(--text-muted)', textAlign: 'center' }}>
                No designs found
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

/** =========================
 * Main Component
 * ========================= */
export default function GeneratePOView({
  designs,
  vendors = [],
  pos = [],
  onAddPO,
  onAddVendor,
  currencySymbol = 'R',
  prefilledPoData = null,
  setPrefilledPoData = () => { },
  materials = [],
  issueLogs = [],
  initialPoViewMode = 'create',
  currentUser = null,
  allowAgainstLotPo = false,
  approvalRequests = []
}) {
  const approvedDesigns = designs.filter(d => d.status === 'Approved');
  const navigate = useNavigate();

  // Open PO: Sync Item Code Generator categories & item_codes from localStorage + backend
  const [openPoItemCodeCats, setOpenPoItemCodeCats] = useState(() => {
    const saved = getLocalStorageItem('item_code_categories_v2', []);
    return Array.isArray(saved) ? saved : [];
  });
  const [openPoDbItemCodes, setOpenPoDbItemCodes] = useState(() => {
    const saved = getLocalStorageItem('po_saved_item_codes', []);
    return Array.isArray(saved) ? saved : [];
  });

  const [openPoLiveMaterials, setOpenPoLiveMaterials] = useState([]);
  const effectiveMaterials = useMemo(
    () => (openPoLiveMaterials.length > 0 ? openPoLiveMaterials : (Array.isArray(materials) ? materials : [])),
    [openPoLiveMaterials, materials]
  );

  useEffect(() => {
    const syncCats = () => {
      const saved = getLocalStorageItem('item_code_categories_v2', []);
      if (Array.isArray(saved)) setOpenPoItemCodeCats(saved);
      const savedCodes = getLocalStorageItem('po_saved_item_codes', []);
      if (Array.isArray(savedCodes) && savedCodes.length > 0) {
        setOpenPoDbItemCodes(prev => (prev.length === 0 ? savedCodes : prev));
      }
    };
    const fetchItemCodesAndMaterials = async () => {
      const base = getBackendUrl();
      try {
        const res = await fetch(`${base}/api/item-codes`);
        if (res.ok) {
          const json = await res.json();
          const list = Array.isArray(json?.data) ? json.data : (Array.isArray(json?.itemCodes) ? json.itemCodes : []);
          if (list.length > 0) setOpenPoDbItemCodes(list);
        }
      } catch (_) { }
      try {
        const mRes = await fetch(`${base}/api/materials`);
        if (mRes.ok) {
          const mJson = await mRes.json();
          const mList = Array.isArray(mJson) ? mJson : (Array.isArray(mJson?.data) ? mJson.data : (Array.isArray(mJson?.materials) ? mJson.materials : []));
          if (mList.length > 0) setOpenPoLiveMaterials(mList);
        }
      } catch (_) { }
    };
    syncCats();
    fetchItemCodesAndMaterials();
    const onFocus = () => {
      syncCats();
      fetchItemCodesAndMaterials();
    };
    window.addEventListener('focus', onFocus);
    window.addEventListener('storage', syncCats);
    return () => {
      window.removeEventListener('focus', onFocus);
      window.removeEventListener('storage', syncCats);
    };
  }, []);

  // Open PO: Categories, Items by Category, In-Stock & Virtual Allotment Balance Sheet Lookup
  const openPoCategories = useMemo(() => {
    const set = new Set();
    (openPoItemCodeCats || []).forEach(c => {
      const cat = String(c || '').trim().toUpperCase();
      if (cat) set.add(cat);
    });
    (openPoDbItemCodes || []).forEach(ic => {
      const cat = String(ic?.category || '').trim().toUpperCase();
      if (cat) set.add(cat);
    });
    (effectiveMaterials || []).forEach(m => {
      const cat = String(m?.category || '').trim().toUpperCase();
      if (cat) set.add(cat);
    });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [openPoItemCodeCats, openPoDbItemCodes, effectiveMaterials]);

  const [openPoLiveIssueLogs, setOpenPoLiveIssueLogs] = useState([]);
  const [openPoElasticIssues, setOpenPoElasticIssues] = useState([]);
  const [openPoExtraIssues, setOpenPoExtraIssues] = useState([]);
  const [openPoBoneIssues, setOpenPoBoneIssues] = useState([]);
  const [openPoZipDoriIssues, setOpenPoZipDoriIssues] = useState([]);
  const [openPoRowLoading, setOpenPoRowLoading] = useState({});

  const refreshOpenPoIssueLogs = useCallback(async () => {
    const base = getBackendUrl();
    try {
      const [issRes, elRes, exRes, bnRes, zdRes, matRes] = await Promise.allSettled([
        fetch(`${base}/api/issue-logs`).then(r => r.json()),
        fetch(`${base}/api/elastic-issues`).then(r => r.json()),
        fetch(`${base}/api/extra-material-issues`).then(r => r.json()),
        fetch(`${base}/api/bone-issues`).then(r => r.json()),
        fetch(`${base}/api/zip-dori-issues`).then(r => r.json()),
        fetch(`${base}/api/materials`).then(r => r.json())
      ]);
      if (issRes.status === 'fulfilled' && Array.isArray(issRes.value)) {
        setOpenPoLiveIssueLogs(issRes.value);
      }
      if (elRes.status === 'fulfilled' && Array.isArray(elRes.value)) {
        setOpenPoElasticIssues(elRes.value);
      }
      if (exRes.status === 'fulfilled' && Array.isArray(exRes.value)) {
        setOpenPoExtraIssues(exRes.value);
      }
      if (bnRes.status === 'fulfilled' && Array.isArray(bnRes.value)) {
        setOpenPoBoneIssues(bnRes.value);
      }
      if (zdRes.status === 'fulfilled' && Array.isArray(zdRes.value)) {
        setOpenPoZipDoriIssues(zdRes.value);
      }
      if (matRes.status === 'fulfilled') {
        const mVal = matRes.value;
        const mList = Array.isArray(mVal) ? mVal : (Array.isArray(mVal?.data) ? mVal.data : (Array.isArray(mVal?.materials) ? mVal.materials : []));
        if (mList.length > 0) setOpenPoLiveMaterials(mList);
      }
    } catch (_) { }
  }, []);

  const syncOpenPoAllotmentForRow = useCallback((idx) => {
    setOpenPoRowLoading(prev => ({ ...prev, [idx]: true }));
    Promise.all([
      refreshOpenPoIssueLogs(),
      new Promise(resolve => setTimeout(resolve, 400))
    ]).finally(() => {
      setOpenPoRowLoading(prev => {
        const next = { ...prev };
        delete next[idx];
        return next;
      });
    });
  }, [refreshOpenPoIssueLogs]);

  useEffect(() => {
    refreshOpenPoIssueLogs();
  }, [refreshOpenPoIssueLogs]);

  const openPoIssuedLotMaterialKeys = useMemo(() => {
    const issuedKeys = new Set();
    const normLot = (v) => String(v || '').trim().replace(/^(lot\s*#?|#)/i, '').trim().toLowerCase();
    const normToken = (v) => String(v || '').trim().replace(/\s+/g, ' ').toLowerCase();

    const addIssuedPair = (lotVal, ...tokens) => {
      const lotKey = normLot(lotVal);
      if (!lotKey) return;
      tokens.forEach(tok => {
        const clean = normToken(tok);
        if (clean) issuedKeys.add(`${lotKey}||${clean}`);
      });
    };

    const mergedIssueLogs = openPoLiveIssueLogs.length > 0 ? openPoLiveIssueLogs : (Array.isArray(issueLogs) ? issueLogs : []);
    mergedIssueLogs.forEach(log => {
      if (!log || log.isReturn) return;
      let mats = log.materials;
      if (typeof mats === 'string') {
        try { mats = JSON.parse(mats); } catch (_) { mats = []; }
      }
      if (!Array.isArray(mats)) return;
      mats.forEach(m => {
        if (!m) return;
        addIssuedPair(
          log.lotId || log.lot_no || log.lotNo,
          m.materialId || m.id,
          m.itemCode || m.stCode || m.materialCode,
          m.name || m.materialName || m.bomItemName,
          m.category || m.bomCategory || m.componentName || m.department
        );
      });
    });

    (Array.isArray(openPoElasticIssues) ? openPoElasticIssues : []).forEach(el => {
      if (!el) return;
      addIssuedPair(
        el.lotNo || el.lotId,
        el.materialId || el.selectedElasticMaterialId,
        el.itemCode || el.materialCode,
        el.elasticMaterialName || el.tapeMaterialName || el.boneMaterialName || el.otherMaterialName || el.materialName,
        el.category || el.bomCategory
      );
    });

    (Array.isArray(openPoExtraIssues) ? openPoExtraIssues : []).forEach(ex => {
      if (!ex) return;
      addIssuedPair(
        ex.lot_no || ex.lotNo || ex.lotId || ex.lot_id,
        ex.material_id || ex.materialId,
        ex.item_code || ex.itemCode,
        ex.material_name || ex.materialName,
        ex.category
      );
    });

    (Array.isArray(openPoBoneIssues) ? openPoBoneIssues : []).forEach(bn => {
      if (!bn) return;
      addIssuedPair(
        bn.lotNo || bn.lot_no || bn.lotId,
        bn.materialId || bn.material_id,
        bn.itemCode || bn.item_code,
        bn.materialName || bn.material_name || 'Bone'
      );
    });

    (Array.isArray(openPoZipDoriIssues) ? openPoZipDoriIssues : []).forEach(zd => {
      if (!zd) return;
      addIssuedPair(
        zd.lotNo || zd.lot_no || zd.lotId,
        zd.materialId || zd.material_id,
        zd.itemCode || zd.item_code,
        zd.materialName || zd.material_name || zd.itemName || zd.category
      );
    });

    return issuedKeys;
  }, [issueLogs, openPoLiveIssueLogs, openPoElasticIssues, openPoExtraIssues, openPoBoneIssues, openPoZipDoriIssues]);

  const { openPoVirtualAllotmentByMatId, openPoVirtualAllotmentLotsByMatId } = useMemo(() => {
    const map = {};
    const lotsMap = {};
    const matLookupById = new Map((effectiveMaterials || []).map(m => [String(m.id), m]));
    const normLot = (v) => String(v || '').trim().replace(/^(lot\s*#?|#)/i, '').trim().toLowerCase();
    const normToken = (v) => String(v || '').trim().replace(/\s+/g, ' ').toLowerCase();

    (approvedDesigns || []).forEach(design => {
      let bom = design.bom;
      if (typeof bom === 'string') {
        try { bom = JSON.parse(bom); } catch (_) { bom = []; }
      }
      if (!Array.isArray(bom)) return;
      const lotQty = Number(design.quantity) || 100;
      const designLotKeys = [normLot(design.id), normLot(design.lotNo2)].filter(Boolean);

      bom.forEach(item => {
        if (String(item.status || '').toLowerCase() !== 'yes') return;
        if (!item.materialId) return;
        const matId = String(item.materialId);
        const matchedMat = matLookupById.get(matId);
        const candidateMatTokens = [
          matId,
          matchedMat?.itemCode,
          matchedMat?.stCode,
          matchedMat?.name,
          matchedMat?.category,
          item.description,
          item.name,
          item.category
        ].map(normToken).filter(Boolean);

        const isAlreadyIssued = designLotKeys.some(lk =>
          candidateMatTokens.some(mt => openPoIssuedLotMaterialKeys.has(`${lk}||${mt}`))
        );
        if (isAlreadyIssued) return;

        const perPiece = parseFloat(item.detail) || 1;
        const req = Math.round(lotQty * perPiece);
        map[matId] = (map[matId] || 0) + req;
        if (!lotsMap[matId]) lotsMap[matId] = [];
        lotsMap[matId].push({
          lotNo: design.id || design.lotNo2 || '—',
          lotNo2: design.lotNo2 || '',
          designName: design.name || design.style || '—',
          lotQty,
          perPiece,
          req
        });
      });
    });
    return { openPoVirtualAllotmentByMatId: map, openPoVirtualAllotmentLotsByMatId: lotsMap };
  }, [approvedDesigns, effectiveMaterials, openPoIssuedLotMaterialKeys]);

  const [openPoZoomPhoto, setOpenPoZoomPhoto] = useState(null);
  const [openPoVirtualLotsModal, setOpenPoVirtualLotsModal] = useState(null);
  const [openPoItemSearchModal, setOpenPoItemSearchModal] = useState(null); // { rowIdx, category }
  const [openPoItemSearchQuery, setOpenPoItemSearchQuery] = useState('');
  const [openPoItemSearchAllCats, setOpenPoItemSearchAllCats] = useState(false);

  const handleOpenPoStCodeLookup = useCallback((rawCode) => {
    const clean = String(rawCode || '').trim().toUpperCase();
    if (!clean) return null;
    let found = (openPoDbItemCodes || []).find(
      ic => String(ic?.item_code || '').trim().toUpperCase() === clean
    );
    if (!found && /^\d+$/.test(clean)) {
      const padded = `ST${clean.padStart(5, '0')}`;
      found = (openPoDbItemCodes || []).find(
        ic => String(ic?.item_code || '').trim().toUpperCase() === padded
      );
    }
    return found || null;
  }, [openPoDbItemCodes]);

  const getOpenPoItemsForCategory = useCallback((cat) => {
    const catLower = String(cat || '').trim().toLowerCase();
    const list = [];
    const seenKeys = new Set();
    const seenNames = new Set();

    (openPoDbItemCodes || []).forEach(ic => {
      if (!catLower || String(ic?.category || '').trim().toLowerCase() === catLower) {
        const code = String(ic?.item_code || '').trim().toUpperCase();
        const name = String(ic?.item_name || '').trim();
        if (!name && !code) return;
        const key = code ? `ic:${code}` : `icname:${name.toLowerCase()}`;
        if (seenKeys.has(key)) return;
        seenKeys.add(key);
        if (name) seenNames.add(name.toLowerCase());
        const brand = String(ic?.brand || '').trim();
        const mtCodeUpper = String(ic?.mt_code || '').trim().toUpperCase();
        const nameLower = name.toLowerCase();
        let photo = String(ic?.photo_url || ic?.photoUrl || ic?.imageUrl || ic?.image_url || ic?.photo || ic?.image || '').trim();
        if (!photo) {
          const matMatch =
            (code && (effectiveMaterials || []).find(m => String(m?.itemCode || m?.item_code || '').trim().toUpperCase() === code && (m?.imageUrl || m?.image_url || m?.photo_url || m?.photoUrl || m?.photo))) ||
            (mtCodeUpper && (effectiveMaterials || []).find(m => String(m?.id || '').trim().toUpperCase() === mtCodeUpper && (m?.imageUrl || m?.image_url || m?.photo_url || m?.photoUrl || m?.photo))) ||
            (!code && !mtCodeUpper && nameLower && (effectiveMaterials || []).find(m =>
              String(m?.name || '').trim().toLowerCase() === nameLower &&
              (!catLower || String(m?.category || '').trim().toLowerCase() === catLower) &&
              (m?.imageUrl || m?.image_url || m?.photo_url || m?.photoUrl || m?.photo)
            ));
          if (matMatch) {
            photo = String(matMatch.imageUrl || matMatch.image_url || matMatch.photo_url || matMatch.photoUrl || matMatch.photo || '').trim();
          }
        }
        list.push({
          key,
          itemCode: code,
          name,
          brand,
          uom: String(ic?.uom || 'PCS').trim().toUpperCase(),
          rate: Number(ic?.rate) || 0,
          photoUrl: getCleanImageUrl(photo),
          label: code ? `${code} — ${name}${brand ? ` (${brand})` : ''}` : `${name}${brand ? ` (${brand})` : ''}`
        });
      }
    });

    (effectiveMaterials || []).forEach(m => {
      if (!catLower || String(m?.category || '').trim().toLowerCase() === catLower) {
        const name = String(m?.name || '').trim();
        const code = String(m?.itemCode || m?.item_code || '').trim().toUpperCase();
        if (!name) return;
        if (code && seenKeys.has(`ic:${code}`)) return;
        if (seenNames.has(name.toLowerCase())) return;
        seenNames.add(name.toLowerCase());
        const brand = String(m?.brand || '').trim();
        const photo = String(m?.imageUrl || m?.image_url || m?.photo_url || m?.photoUrl || m?.photo || '').trim();
        list.push({
          key: `mat:${name}`,
          itemCode: code,
          name,
          brand,
          uom: String(m?.unit || 'PCS').trim().toUpperCase(),
          rate: Number(m?.cost) || 0,
          photoUrl: getCleanImageUrl(photo),
          label: code ? `${code} — ${name}${brand ? ` (${brand})` : ''}` : name
        });
      }
    });

    return list.sort((a, b) => a.label.localeCompare(b.label));
  }, [effectiveMaterials, openPoDbItemCodes]);

  const getOpenPoItemStats = useCallback((cat, itemName, brand, itemCode = '') => {
    const catLower = String(cat || '').trim().toLowerCase();
    const nameLower = String(itemName || '').trim().toLowerCase();
    const brandLower = String(brand || '').trim().toLowerCase();
    const codeUpper = String(itemCode || '').trim().toUpperCase();

    const exactIc = codeUpper
      ? (openPoDbItemCodes || []).find(ic => String(ic?.item_code || '').trim().toUpperCase() === codeUpper)
      : null;

    const effectiveNameLower = nameLower || String(exactIc?.item_name || '').trim().toLowerCase();
    if (!effectiveNameLower && !exactIc) {
      return { inStock: 0, virtualAllotment: 0, netBalance: 0, defaultBrand: '', defaultUom: 'PCS', defaultRate: 0, brandOptions: [], itemCode: '', photoUrl: '' };
    }

    const mtCodeUpper = String(exactIc?.mt_code || '').trim().toUpperCase();
    const codeExactMats = (codeUpper || mtCodeUpper)
      ? (effectiveMaterials || []).filter(m => {
        const mCode = String(m?.itemCode || m?.item_code || '').trim().toUpperCase();
        const mIdUpper = String(m?.id || '').trim().toUpperCase();
        return (codeUpper && mCode === codeUpper) || (mtCodeUpper && mIdUpper === mtCodeUpper);
      })
      : [];
    const nameMatches = codeExactMats.length > 0
      ? codeExactMats
      : (effectiveMaterials || []).filter(m => {
        const sameCat = !catLower || String(m?.category || '').trim().toLowerCase() === catLower;
        const sameName = effectiveNameLower && String(m?.name || '').trim().toLowerCase() === effectiveNameLower;
        return sameCat && sameName;
      });

    const icMatches = exactIc
      ? [exactIc]
      : (openPoDbItemCodes || []).filter(ic => {
        const sameCat = !catLower || String(ic?.category || '').trim().toLowerCase() === catLower;
        const sameName = effectiveNameLower && String(ic?.item_name || '').trim().toLowerCase() === effectiveNameLower;
        return sameCat && sameName;
      });

    const icFallbackByName = icMatches.length > 0
      ? icMatches
      : (effectiveNameLower
        ? (openPoDbItemCodes || []).filter(ic => String(ic?.item_name || '').trim().toLowerCase() === effectiveNameLower)
        : []);

    const brandOptions = Array.from(new Set([
      ...nameMatches.map(m => String(m?.brand || '').trim()),
      ...icFallbackByName.map(ic => String(ic?.brand || '').trim())
    ].filter(Boolean)));

    const exactMatches = brandLower
      ? nameMatches.filter(m => String(m?.brand || '').trim().toLowerCase() === brandLower)
      : nameMatches;
    const targetList = exactMatches.length > 0 ? exactMatches : nameMatches;

    const icExactMatches = brandLower
      ? icFallbackByName.filter(ic => String(ic?.brand || '').trim().toLowerCase() === brandLower)
      : icFallbackByName;
    const icTargetList = icExactMatches.length > 0 ? icExactMatches : icFallbackByName;

    let inStock = 0;
    let virtualAllotment = 0;
    const virtualLots = [];
    targetList.forEach(m => {
      inStock += Number(m?.stock) || 0;
      const mId = String(m?.id);
      virtualAllotment += Number(openPoVirtualAllotmentByMatId[mId] || 0);
      const lotsForMat = openPoVirtualAllotmentLotsByMatId[mId];
      if (Array.isArray(lotsForMat)) {
        virtualLots.push(...lotsForMat);
      }
    });
    const first = targetList[0] || nameMatches[0] || {};
    const firstIc = icTargetList[0] || icFallbackByName[0] || {};
    if (inStock === 0 && targetList.length === 0 && Number(firstIc.material_stock) > 0) {
      inStock = Number(firstIc.material_stock) || 0;
    }
    const photoFromIc = icTargetList.map(ic => ic?.photo_url || ic?.photoUrl || ic?.imageUrl || ic?.image_url || ic?.photo || ic?.image).find(Boolean)
      || icFallbackByName.map(ic => ic?.photo_url || ic?.photoUrl || ic?.imageUrl || ic?.image_url || ic?.photo || ic?.image).find(Boolean)
      || '';
    const photoFromMat = targetList.map(m => m?.imageUrl || m?.image_url || m?.photo_url || m?.photoUrl || m?.photo).find(Boolean)
      || nameMatches.map(m => m?.imageUrl || m?.image_url || m?.photo_url || m?.photoUrl || m?.photo).find(Boolean)
      || '';
    const resolvedPhoto = getCleanImageUrl(String(photoFromIc || photoFromMat || '').trim());
    return {
      inStock: Math.round(inStock * 100) / 100,
      virtualAllotment: Math.round(virtualAllotment * 100) / 100,
      netBalance: Math.round((inStock - virtualAllotment) * 100) / 100,
      virtualLots,
      defaultBrand: String(firstIc.brand || first.brand || '').trim(),
      defaultUom: String(firstIc.uom || first.unit || 'PCS').trim().toUpperCase(),
      defaultRate: Number(firstIc.rate) || Number(first.cost) || 0,
      brandOptions,
      itemCode: String(firstIc.item_code || first.itemCode || first.item_code || codeUpper || '').trim().toUpperCase(),
      photoUrl: resolvedPhoto
    };
  }, [effectiveMaterials, openPoDbItemCodes, openPoVirtualAllotmentByMatId, openPoVirtualAllotmentLotsByMatId]);

  const [poViewMode, setPoViewMode] = useState(initialPoViewMode);

  useEffect(() => {
    if (initialPoViewMode) {
      setPoViewMode(initialPoViewMode);
    }
  }, [initialPoViewMode]);
  const [poSearchQuery, setPoSearchQuery] = useState('');
  const [poStatusFilter, setPoStatusFilter] = useState('all');
  const [poMaterialFilter, setPoMaterialFilter] = useState('all');
  const [poDateSort, setPoDateSort] = useState('newest'); // 'newest' | 'oldest'
  const [poDateFilter, setPoDateFilter] = useState('all'); // 'all' | 'today' | 'yesterday' | 'last7' | 'thisMonth' | 'custom'
  const [poCustomStartDate, setPoCustomStartDate] = useState('');
  const [poCustomEndDate, setPoCustomEndDate] = useState('');
  const [poHistoryPage, setPoHistoryPage] = useState(0);
  const [poHistoryRpp, setPoHistoryRpp] = useState(10);
  const [historyLogs, setHistoryLogs] = useState([]);
  const [livePOs, setLivePOs] = useState(Array.isArray(pos) ? pos : []);
  const [loadingLivePOs, setLoadingLivePOs] = useState(false);
  const [pendingReceivingSearch, setPendingReceivingSearch] = useState('');
  const [pendingAlertModal, setPendingAlertModal] = useState(null);

  const pendingReceivingPOs = useMemo(() => {
    const targetList = livePOs.length > 0 ? livePOs : (pos || []);
    return targetList.filter(po => {
      if (!po) return false;
      const st = String(po.status || '').trim().toLowerCase();
      if (['completed', 'received done', 'cancelled', 'rejected'].includes(st)) return false;
      const ordered = Number(po.totalOrdered || 0);
      const received = Number(po.totalReceived || 0);
      if (received <= 0) return true;
      if (ordered > 0 && received < ordered) return true;
      return false;
    });
  }, [livePOs, pos]);

  const findPendingReceivingMatches = useCallback(({ itemCode = '', materialName = '', lotNo = '' }) => {
    const codeKey = String(itemCode || '').trim().toUpperCase();
    const nameKey = String(materialName || '').trim().toLowerCase();
    const lotKey = String(lotNo || '').trim().replace(/^(lot\s*#?|#)/i, '').trim().toLowerCase();
    if (!codeKey && !nameKey && !lotKey) return [];

    return pendingReceivingPOs.filter(po => {
      let items = [];
      try { items = typeof po.items === 'string' ? JSON.parse(po.items) : (po.items || []); } catch (_) { }
      const poLot = String(po.lotNo || '').trim().replace(/^(lot\s*#?|#)/i, '').trim().toLowerCase();
      const lotMatchInPo = lotKey && (
        poLot === lotKey ||
        (Array.isArray(items) && items.some(it => String(it?.lotNo || '').trim().replace(/^(lot\s*#?|#)/i, '').trim().toLowerCase() === lotKey))
      );
      const matMatchInPo = (codeKey || nameKey) && Array.isArray(items) && items.some(it => {
        const itCode = String(it?.itemCode || it?.stCode || it?.stId || '').trim().toUpperCase();
        const itName = String(it?.mappedItemName || it?.name || it?.description || '').trim().toLowerCase();
        return (codeKey && itCode === codeKey) || (nameKey && (itName === nameKey || itName.includes(nameKey)));
      });
      return lotMatchInPo || matMatchInPo;
    });
  }, [pendingReceivingPOs]);
  const [backendMaterialsList, setBackendMaterialsList] = useState([]);
  const [extraVendors, setExtraVendors] = useState([]);

  // Parse PO date or timestamp into epoch ms
  const parsePoDate = useCallback((po) => {
    if (!po) return 0;
    const raw = String(po.date || po.createdAt || po.saved_at || '').trim();
    if (raw) {
      if (raw.includes('/')) {
        const parts = raw.split(' ');
        const dmy = parts[0].split('/');
        if (dmy.length === 3) {
          const day = parseInt(dmy[0], 10);
          const month = parseInt(dmy[1], 10) - 1;
          const year = parseInt(dmy[2], 10);
          let hour = 0, min = 0;
          if (parts[1]) {
            const timeParts = parts[1].split(':');
            hour = parseInt(timeParts[0], 10) || 0;
            min = parseInt(timeParts[1], 10) || 0;
          }
          const d = new Date(year, month, day, hour, min);
          if (!isNaN(d.getTime())) return d.getTime();
        }
      }
      const isoTs = new Date(raw).getTime();
      if (!isNaN(isoTs) && isoTs > 0) return isoTs;
    }
    return poSortValue(po.poNumber || po.id);
  }, []);

  const allVendors = useMemo(() => {
    const list = Array.isArray(vendors) ? [...vendors] : [];
    extraVendors.forEach(ev => {
      if (!list.some(v => String(v.id) === String(ev.id) || (v.name || '').toLowerCase() === (ev.name || '').toLowerCase())) {
        list.push(ev);
      }
    });
    return list;
  }, [vendors, extraVendors]);

  // Reset pagination when filter criteria change
  useEffect(() => {
    setPoHistoryPage(0);
  }, [poSearchQuery, poStatusFilter, poMaterialFilter, poDateSort, poDateFilter, poCustomStartDate, poCustomEndDate]);

  // Compute filtered & sorted PO history records
  const filteredHistoryPOs = useMemo(() => {
    const targetList = livePOs.length > 0 ? livePOs : (pos || []);
    const now = new Date();
    const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate()).getTime();
    const todayEnd = todayStart + 86400000 - 1;

    const filtered = targetList.filter(po => {
      const q = poSearchQuery.toLowerCase().trim();
      const s = (po.status || 'Sent to Vendor').toLowerCase();

      let matchesStatus = true;
      if (poStatusFilter === 'pending approval') {
        matchesStatus = s.includes('pending approval') || (s.includes('pending') && s.includes('app'));
      } else if (poStatusFilter === 'completed') {
        matchesStatus = s === 'completed' || s === 'received done';
      } else if (poStatusFilter === 'partially received') {
        matchesStatus = s.includes('partially') || s.includes('partial');
      } else if (poStatusFilter === 'sent to vendor') {
        matchesStatus = s.includes('sent') || s.includes('vendor') || s.includes('draft') || s.includes('active') || s.includes('issued');
      }

      let matchesMaterial = true;
      if (poMaterialFilter !== 'all') {
        const filterMatLower = poMaterialFilter.toLowerCase();
        let found = false;
        if (po.items) {
          try {
            const itms = typeof po.items === 'string' ? JSON.parse(po.items) : po.items;
            if (Array.isArray(itms)) {
              found = itms.some(i => (i.name || i.description || i.item || '').toLowerCase() === filterMatLower);
            }
          } catch (_) { }
        }
        matchesMaterial = found;
      }

      let matchesDate = true;
      if (poDateFilter !== 'all') {
        const poTs = parsePoDate(po);
        if (poTs > 1000000000) {
          if (poDateFilter === 'today') {
            matchesDate = poTs >= todayStart && poTs <= todayEnd;
          } else if (poDateFilter === 'yesterday') {
            const yesterdayStart = todayStart - 86400000;
            const yesterdayEnd = todayStart - 1;
            matchesDate = poTs >= yesterdayStart && poTs <= yesterdayEnd;
          } else if (poDateFilter === 'last7') {
            const last7Start = todayStart - (6 * 86400000);
            matchesDate = poTs >= last7Start && poTs <= todayEnd;
          } else if (poDateFilter === 'thisMonth') {
            const mStart = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
            const mEnd = new Date(now.getFullYear(), now.getMonth() + 1, 0, 23, 59, 59, 999).getTime();
            matchesDate = poTs >= mStart && poTs <= mEnd;
          } else if (poDateFilter === 'custom') {
            if (poCustomStartDate) {
              const cs = new Date(poCustomStartDate + 'T00:00:00').getTime();
              if (!isNaN(cs) && poTs < cs) matchesDate = false;
            }
            if (poCustomEndDate) {
              const ce = new Date(poCustomEndDate + 'T23:59:59').getTime();
              if (!isNaN(ce) && poTs > ce) matchesDate = false;
            }
          }
        }
      }

      let matchesSearch = true;
      if (q) {
        const cleanQ = q.replace(/^po-?/i, '').trim();
        const poNum = String(po.poNumber || '').toLowerCase();
        const cleanPoNum = poNum.replace(/^po-?/i, '').trim();
        const vName = String(po.vendorName || '').toLowerCase();
        const dName = String(po.designName || '').toLowerCase();
        const dCat = String(po.designCategory || '').toLowerCase();
        const scanNames = `${po.gate_scanned || ''} ${po.material_scanned || ''} ${po.store_scanned || ''}`.toLowerCase();

        let itemNames = '';
        if (po.items) {
          try {
            const itms = typeof po.items === 'string' ? JSON.parse(po.items) : po.items;
            itemNames = Array.isArray(itms) ? itms.map(i => (i.name || i.description || i.item || '')).join(' ').toLowerCase() : '';
          } catch (_) { }
        }

        matchesSearch =
          poNum.includes(q) ||
          (cleanQ && cleanPoNum.includes(cleanQ)) ||
          vName.includes(q) ||
          dName.includes(q) ||
          dCat.includes(q) ||
          scanNames.includes(q) ||
          itemNames.includes(q);
      }

      return matchesStatus && matchesMaterial && matchesDate && matchesSearch;
    });

    // Sort Newest First or Oldest First
    return filtered.sort((a, b) => {
      const tsA = parsePoDate(a);
      const tsB = parsePoDate(b);
      const numA = poSortValue(a.poNumber || a.id);
      const numB = poSortValue(b.poNumber || b.id);

      if (poDateSort === 'oldest') {
        if (tsA !== tsB && tsA > 0 && tsB > 0) return tsA - tsB;
        return numA - numB;
      } else {
        // 'newest' (default)
        if (tsA !== tsB && tsA > 0 && tsB > 0) return tsB - tsA;
        return numB - numA;
      }
    });
  }, [livePOs, pos, poSearchQuery, poStatusFilter, poMaterialFilter, poDateFilter, poDateSort, poCustomStartDate, poCustomEndDate, parsePoDate]);

  // Compute paginated slice of PO records
  const paginatedHistoryPOs = useMemo(() => {
    const start = poHistoryPage * poHistoryRpp;
    return filteredHistoryPOs.slice(start, start + poHistoryRpp);
  }, [filteredHistoryPOs, poHistoryPage, poHistoryRpp]);

  const fetchLivePOs = async () => {
    try {
      setLoadingLivePOs(true);
      const [posRes, matRes] = await Promise.all([
        fetch(`${getBackendUrl()}/api/pos`),
        fetch(`${getBackendUrl()}/api/pos/materials`).catch(() => null)
      ]);
      if (posRes.ok) {
        const data = await posRes.json();
        if (Array.isArray(data)) {
          setLivePOs(data);
        }
      }
      if (matRes && matRes.ok) {
        const mData = await matRes.json();
        if (mData.success && Array.isArray(mData.materials)) {
          setBackendMaterialsList(mData.materials);
        }
      }
    } catch (err) {
      console.error('Failed to fetch live POs:', err);
    } finally {
      setLoadingLivePOs(false);
    }
  };

  useEffect(() => {
    fetchLivePOs();
  }, [poViewMode]);

  useEffect(() => {
    if (Array.isArray(pos) && pos.length > 0 && livePOs.length === 0) {
      setLivePOs(pos);
    }
  }, [pos]);

  const handleLoadPOFromHistory = async (poNumberStr) => {
    setSearchPoNumber(poNumberStr);
    setPoViewMode('create');
    setIsLoadingPO(true);
    setLoadError("");
    try {
      const backendUrl = getBackendUrl();
      const res = await fetch(`${backendUrl}/api/pos/${encodeURIComponent(poNumberStr.trim())}`);
      if (res.ok) {
        const po = await res.json();
        if (po) {
          const targetPo = po.poNumber || poNumberStr.trim();
          handleRegeneratePoNumber();

          const vName = po.vendorName || "";
          setSupplierName(vName);
          const matchedVendor = allVendors.find(v => (v.name || '').toLowerCase() === vName.toLowerCase() || String(v.id) === String(vName));
          if (matchedVendor) {
            setSelectedVendorId(String(matchedVendor.id));
            setIsManualVendor(false);
          } else if (vName) {
            setSelectedVendorId('__manual__');
            setIsManualVendor(true);
          } else {
            setSelectedVendorId('');
            setIsManualVendor(false);
          }

          if (po.date) {
            const parts = po.date.split(' ');
            setOrderDate(parts[0]);
            if (parts[1]) setOrderTime(parts[1].slice(0, 5));
          }
          if (po.deliveryDate) {
            const dparts = po.deliveryDate.split(' ');
            setExpectedDate(dparts[0]);
            if (dparts[1]) setExpectedTime(dparts[1].slice(0, 5));
          }

          if (po.remarks) setRemarks(po.remarks);
          if (po.requisitionRaisedBy) setRequisitionRaisedBy(po.requisitionRaisedBy);
          if (po.preparedBy) setPreparedBy(po.preparedBy);
          if (po.approvedBy) setApprovedBy(po.approvedBy);
          if (po.supervisorName || po.supervisor || po.Supervisor) {
            setSupervisorName(po.supervisorName || po.supervisor || po.Supervisor);
          }

          if (po.tax !== undefined && po.tax !== null) {
            setGstEnabled(parseFloat(po.tax) > 0);
            if (po.taxRate) setGstPercentage(parseFloat(po.taxRate));
          }

          if (po.items) {
            let poRows = [];
            if (Array.isArray(po.items)) {
              poRows = po.items;
            } else {
              try {
                poRows = JSON.parse(po.items || '[]');
              } catch (_) { }
            }
            if (poRows.length > 0) {
              setRows(poRows.map(item => {
                const isMySQL = item.name !== undefined;
                const desc = isMySQL ? (item.name || "") : (item.description || item.item || "");

                let dept = "";
                if (desc) {
                  const matched = sheetRows.find(r => r.item && r.item.toLowerCase().trim() === desc.toLowerCase().trim());
                  if (matched) dept = matched.dept || "";
                }
                if (!dept) dept = item.department || item.dept || "Trims";

                return {
                  department: dept,
                  description: desc,
                  brand: item.brand || "",
                  shade: item.shade || (isMySQL && item.description && item.name !== item.description ? item.description : "") || "",
                  uom: isMySQL ? (item.unit || "PCS") : (item.uom || item.unit || "PCS"),
                  qty: parseFloat(isMySQL ? item.qty : (item.qty || item.quantity)) || 0,
                  rate: parseFloat(isMySQL ? item.price : (item.rate || item.price)) || 0
                };
              }));
              if (poRows.some(r => r.brand)) {
                setBrandEnabled(true);
                setLocalStorageItem(LOCAL_STORAGE_KEYS.BRAND_ENABLED, true);
              }
            }
          }
          setLocalStorageItem(LOCAL_STORAGE_KEYS.LAST_PO_NUMBER, targetPo);
          alert(`Successfully loaded PO ${targetPo} into active editor.`);
        }
      }
    } catch (err) {
      alert("Failed to load PO: " + err.message);
    } finally {
      setIsLoadingPO(false);
    }
  };

  const handleDownloadPOFromHistory = async (po) => {
    if (!po) return;
    try {
      const { doc, fileName } = await buildStandardPoPdfDoc(po);
      downloadPdfBlob(doc, fileName || `${po.poNumber || 'PO'}.pdf`);
    } catch (err) {
      console.error('Failed to download PO PDF:', err);
      alert('Failed to generate PO PDF: ' + (err?.message || err));
    }
  };

  const handleExportPOReportPDF = () => {
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
      const title = "PURCHASE ORDER MASTER REPORT";
      const dateStr = new Date().toLocaleDateString('en-GB') + " " + new Date().toLocaleTimeString();

      doc.setFont("Helvetica", "bold");
      doc.setFontSize(16);
      doc.setTextColor(15, 23, 42);
      doc.text(title, 40, 40);

      doc.setFontSize(9);
      doc.setFont("Helvetica", "normal");
      doc.setTextColor(100, 116, 139);
      doc.text(`Generated On: ${dateStr}  |  Total Filtered POs: ${filteredHistoryPOs.length}`, 40, 56);

      const tableHeaders = [
        ["PO #", "Date Issued", "Vendor / Supplier", "Design Lot", "Items Summary & Dept", "Total Value", "Status", "Scanning Details", "Signatures & Audit"]
      ];

      const tableData = filteredHistoryPOs.map(po => {
        let itemSummaryStr = "";
        if (po.items) {
          try {
            const itms = typeof po.items === 'string' ? JSON.parse(po.items) : po.items;
            if (Array.isArray(itms)) {
              itemSummaryStr = itms.map(i => {
                const d = i.department || i.dept || 'Trims';
                const name = i.name || i.description || i.item || 'Item';
                const q = i.qty || i.quantity || 0;
                const u = i.unit || i.uom || 'PCS';
                return `[${d}] ${name} (${q} ${u})`;
              }).join("\n");
            }
          } catch (_) { }
        }
        if (!itemSummaryStr && po.designName) {
          itemSummaryStr = po.designName;
        }

        const statusTxt = po.status === 'Pending Approval'
          ? 'Pending Approval'
          : (po.status === 'Completed' || po.status === 'Received Done'
            ? 'Completed'
            : (po.status === 'Partially Received' ? 'Partially Received' : (po.status || 'Sent to Vendor')));

        const sup = po.supervisorName || po.supervisor || po.Supervisor || '';
        const auditStr = `${sup ? `Sup: ${sup}\n` : ''}Raised: ${po.requisitionRaisedBy || '—'}\nPrep: ${po.preparedBy || '—'}\nApp: ${po.approvedBy || '—'}`;
        const scanStr = `Gate: ${po.gate_scanned || 'Pending'}\nMaterial: ${po.material_scanned || 'Pending'}\nStore: ${po.store_scanned || 'Pending'}`;

        return [
          po.poNumber || '—',
          po.date || '—',
          po.vendorName || '—',
          po.designName && po.designName !== 'Custom PO' ? po.designName : 'General',
          itemSummaryStr || 'N/A',
          `Rs. ${fmtMoney(po.total)}`,
          statusTxt,
          scanStr,
          auditStr
        ];
      });

      autoTable(doc, {
        startY: 70,
        head: tableHeaders,
        body: tableData,
        theme: 'grid',
        styles: {
          fontSize: 8.5,
          cellPadding: 6,
          lineColor: [0, 0, 0],
          lineWidth: 0.25,
          textColor: [15, 23, 42],
          valign: 'middle'
        },
        headStyles: {
          fillColor: [30, 41, 59],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          halign: 'center',
          lineColor: [0, 0, 0],
          lineWidth: 0.25
        },
        columnStyles: {
          0: { fontStyle: 'bold', cellWidth: 62 },
          1: { cellWidth: 60 },
          2: { fontStyle: 'bold', cellWidth: 78 },
          3: { cellWidth: 58 },
          4: { cellWidth: 145 },
          5: { halign: 'right', fontStyle: 'bold', cellWidth: 76 },
          6: { halign: 'center', fontStyle: 'bold', cellWidth: 72 },
          7: { cellWidth: 101 },
          8: { cellWidth: 105 }
        },
        didDrawPage: (data) => {
          const str = `Page ${doc.internal.getNumberOfPages()}`;
          doc.setFontSize(8);
          doc.setTextColor(100, 116, 139);
          doc.text(str, data.settings.margin.left, doc.internal.pageSize.height - 20);
        }
      });

      doc.save(`PO_Master_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch (err) {
      console.error("Failed to generate PO report PDF:", err);
      alert("Could not generate PDF: " + err.message);
    }
  };

  const handleExportPOReportCSV = () => {
    try {
      const headers = [
        "PO Number", "Date Issued", "Expected Date", "Vendor / Supplier", "Design Lot",
        "Department", "Item Description", "UOM", "Qty", "Rate (INR)", "Line Amount (INR)",
        "PO Total Amount (INR)", "Status", "Gate Scanned", "Gate Scanned At", "Material Scanned", "Material Scanned At", "Store Scanned", "Store Scanned At",
        "Supervisor Name", "Requisitioned By", "Prepared By", "Approved By", "Remarks"
      ];

      const rowsData = [];
      filteredHistoryPOs.forEach(po => {
        let items = [];
        if (po.items) {
          try {
            items = typeof po.items === 'string' ? JSON.parse(po.items) : po.items;
          } catch (_) { }
        }

        const statusTxt = po.status === 'Pending Approval'
          ? 'Pending Approval'
          : (po.status === 'Completed' || po.status === 'Received Done'
            ? 'Completed'
            : (po.status === 'Partially Received' ? 'Partially Received' : (po.status || 'Sent to Vendor')));

        const sup = po.supervisorName || po.supervisor || po.Supervisor || '';

        if (Array.isArray(items) && items.length > 0) {
          items.forEach(i => {
            const dept = i.department || i.dept || 'Trims';
            const desc = i.name || i.description || i.item || '';
            const uom = i.unit || i.uom || 'PCS';
            const qty = parseFloat(i.qty || i.quantity) || 0;
            const rate = parseFloat(i.price || i.rate) || 0;
            const amt = qty * rate;

            rowsData.push([
              po.poNumber || '',
              po.date || '',
              po.deliveryDate || '',
              po.vendorName || '',
              po.designName || '',
              dept,
              desc,
              uom,
              qty,
              rate,
              amt,
              po.total || 0,
              statusTxt,
              po.gate_scanned || '',
              po.gate_scanned_at || '',
              po.material_scanned || '',
              po.material_scanned_at || '',
              po.store_scanned || '',
              po.store_scanned_at || '',
              sup,
              po.requisitionRaisedBy || '',
              po.preparedBy || '',
              po.approvedBy || '',
              po.remarks || ''
            ]);
          });
        } else {
          rowsData.push([
            po.poNumber || '',
            po.date || '',
            po.deliveryDate || '',
            po.vendorName || '',
            po.designName || '',
            'General',
            po.designName || 'N/A',
            'LOT',
            1,
            po.total || 0,
            po.total || 0,
            po.total || 0,
            statusTxt,
            po.gate_scanned || '',
            po.gate_scanned_at || '',
            po.material_scanned || '',
            po.material_scanned_at || '',
            po.store_scanned || '',
            po.store_scanned_at || '',
            sup,
            po.requisitionRaisedBy || '',
            po.preparedBy || '',
            po.approvedBy || '',
            po.remarks || ''
          ]);
        }
      });

      const csvContent = [
        headers.map(h => `"${h}"`).join(","),
        ...rowsData.map(r => r.map(val => `"${String(val).replace(/"/g, '""')}"`).join(","))
      ].join("\n");

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `PO_Master_Report_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Failed to export PO report CSV:", err);
      alert("Could not export CSV: " + err.message);
    }
  };

  // ── Item Code Generator & Registry State ───────────────────────────
  const [dbItemCodes, setDbItemCodes] = useState(() =>
    getLocalStorageItem('po_saved_item_codes', [])
  );
  const [loadingItemCodes, setLoadingItemCodes] = useState(false);
  const [icItemName, setIcItemName] = useState('');
  const [icBrand, setIcBrand] = useState('');
  const [icStyle, setIcStyle] = useState('');
  const [icCategory, setIcCategory] = useState('Trims');
  const [icUom, setIcUom] = useState('PCS');
  const [icRate, setIcRate] = useState('');
  const [icSearchQuery, setIcSearchQuery] = useState('');
  const [icCategoryFilter, setIcCategoryFilter] = useState('all');
  const [createdItemCodePopup, setCreatedItemCodePopup] = useState(null);
  const [copyFeedback, setCopyFeedback] = useState(false);

  const fetchItemCodes = useCallback(async () => {
    try {
      setLoadingItemCodes(true);
      const res = await fetch(`${getBackendUrl()}/api/item-codes`);
      if (res.ok) {
        const data = await res.json();
        if (data.success && Array.isArray(data.itemCodes)) {
          setDbItemCodes(data.itemCodes);
          setLocalStorageItem('po_saved_item_codes', data.itemCodes);
          return;
        }
      }
    } catch (err) {
      console.warn("Failed to fetch item codes from DB:", err);
    } finally {
      setLoadingItemCodes(false);
    }
  }, []);

  useEffect(() => {
    const timer = setTimeout(() => {
      fetchItemCodes();
    }, 0);
    return () => clearTimeout(timer);
  }, [fetchItemCodes]);

  const generateUniqueItemCode = (category, brand, style) => {
    const catCode = (category || 'TRM').slice(0, 3).toUpperCase();
    const brandCode = (brand || 'GEN').replace(/[^a-zA-Z0-9]/g, '').slice(0, 3).toUpperCase() || 'GEN';
    const styleCode = (style || 'GEN').replace(/[^a-zA-Z0-9]/g, '').slice(0, 4).toUpperCase() || 'GEN';

    const prefix = `${catCode}-${brandCode}-${styleCode}`;
    const matching = dbItemCodes.filter(ic => (ic.item_code || '').startsWith(prefix));
    const nextSeq = String(matching.length + 1).padStart(4, '0');
    return `${prefix}-${nextSeq}`;
  };

  const handleCreateItemCode = async (e) => {
    if (e) e.preventDefault();
    if (!icItemName.trim()) {
      alert("Please enter Item Name.");
      return;
    }

    const generatedCode = generateUniqueItemCode(icCategory, icBrand, icStyle);
    const newRecord = {
      item_code: generatedCode,
      item_name: icItemName.trim(),
      brand: icBrand.trim() || 'General',
      style: icStyle.trim() || 'N/A',
      category: icCategory || 'Trims',
      uom: icUom || 'PCS',
      rate: parseFloat(icRate) || 0,
      created_at: new Date().toISOString()
    };

    try {
      const res = await fetch(`${getBackendUrl()}/api/item-codes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newRecord)
      });
      if (res.ok) {
        const data = await res.json();
        if (data.success && data.itemCode) {
          newRecord.id = data.itemCode.id;
        }
      }
    } catch (err) {
      console.warn("Server store warning:", err);
    }

    const updatedList = [newRecord, ...dbItemCodes.filter(c => c.item_code !== generatedCode)];
    setDbItemCodes(updatedList);
    setLocalStorageItem('po_saved_item_codes', updatedList);

    const qrData = await toDataURL_QR(generatedCode, 240);

    setCreatedItemCodePopup({
      ...newRecord,
      qrDataUrl: qrData
    });

    setIcItemName('');
    setIcBrand('');
    setIcStyle('');
    setIcRate('');
  };

  const handleDeleteItemCode = async (id, itemCode) => {
    if (!window.confirm(`Are you sure you want to delete item code ${itemCode}?`)) return;
    try {
      await fetch(`${getBackendUrl()}/api/item-codes/${id}`, { method: 'DELETE' });
    } catch (_) { }
    const updated = dbItemCodes.filter(c => c.id !== id && c.item_code !== itemCode);
    setDbItemCodes(updated);
    setLocalStorageItem('po_saved_item_codes', updated);
  };

  const handleUseItemCodeInPO = (itemRecord) => {
    setRows(prev => [
      ...prev.filter(r => r.description || r.department),
      {
        department: itemRecord.category || 'Trims',
        description: `[${itemRecord.item_code}] ${itemRecord.item_name}${itemRecord.brand ? ` (${itemRecord.brand})` : ''}`,
        shade: '',
        uom: itemRecord.uom || 'PCS',
        qty: 100,
        rate: itemRecord.rate || 0
      }
    ]);
    setPoViewMode('create');
    alert(`Added item [${itemRecord.item_code}] to active PO line editor!`);
  };

  const filteredItemCodes = useMemo(() => {
    return dbItemCodes.filter(item => {
      const q = icSearchQuery.toLowerCase().trim();
      const matchesCat = icCategoryFilter === 'all' || (item.category || '').toLowerCase() === icCategoryFilter.toLowerCase();
      let matchesQ = true;
      if (q) {
        const code = (item.item_code || '').toLowerCase();
        const name = (item.item_name || '').toLowerCase();
        const brand = (item.brand || '').toLowerCase();
        const style = (item.style || '').toLowerCase();
        const cat = (item.category || '').toLowerCase();
        matchesQ = code.includes(q) || name.includes(q) || brand.includes(q) || style.includes(q) || cat.includes(q);
      }
      return matchesCat && matchesQ;
    });
  }, [dbItemCodes, icSearchQuery, icCategoryFilter]);

  const handleExportItemCodeReportPDF = () => {
    try {
      const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
      const title = "SYSTEM ITEM CODES MASTER REPORT";
      const dateStr = new Date().toLocaleDateString('en-GB') + " " + new Date().toLocaleTimeString();

      doc.setFont("Helvetica", "bold");
      doc.setFontSize(16);
      doc.setTextColor(15, 23, 42);
      doc.text(title, 40, 40);

      doc.setFontSize(9);
      doc.setFont("Helvetica", "normal");
      doc.setTextColor(100, 116, 139);
      doc.text(`Generated On: ${dateStr}  |  Total Items: ${filteredItemCodes.length}`, 40, 56);

      const tableHeaders = [
        ["#", "Item Code", "Item Name", "Brand", "Style No.", "Category / Dept", "UOM", "Rate (₹)", "Created Date"]
      ];

      const tableData = filteredItemCodes.map((ic, idx) => [
        idx + 1,
        ic.item_code || '—',
        ic.item_name || '—',
        ic.brand || 'General',
        ic.style || 'N/A',
        ic.category || 'Trims',
        ic.uom || 'PCS',
        `₹${fmtMoney(ic.rate || 0)}`,
        ic.created_at ? new Date(ic.created_at).toLocaleDateString('en-GB') : '—'
      ]);

      autoTable(doc, {
        startY: 70,
        head: tableHeaders,
        body: tableData,
        theme: 'grid',
        styles: {
          fontSize: 8.5,
          cellPadding: 6,
          lineColor: [0, 0, 0],
          lineWidth: 0.25,
          textColor: [15, 23, 42],
          valign: 'middle'
        },
        headStyles: {
          fillColor: [30, 41, 59],
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          halign: 'center',
          lineColor: [0, 0, 0],
          lineWidth: 0.25
        },
        columnStyles: {
          0: { halign: 'center', cellWidth: 30 },
          1: { fontStyle: 'bold', cellWidth: 110 },
          2: { fontStyle: 'bold', cellWidth: 160 },
          3: { cellWidth: 90 },
          4: { cellWidth: 80 },
          5: { cellWidth: 90 },
          6: { halign: 'center', cellWidth: 45 },
          7: { halign: 'right', cellWidth: 65 },
          8: { halign: 'center', cellWidth: 70 }
        },
        didDrawPage: (data) => {
          const str = `Page ${doc.internal.getNumberOfPages()}`;
          doc.setFontSize(8);
          doc.setTextColor(100, 116, 139);
          doc.text(str, data.settings.margin.left, doc.internal.pageSize.height - 20);
        }
      });

      doc.save(`Item_Codes_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch (err) {
      console.error("Failed to export item codes PDF:", err);
      alert("Could not generate PDF: " + err.message);
    }
  };

  const handleExportItemCodeReportCSV = () => {
    try {
      const headers = ["Item Code", "Item Name", "Brand", "Style No", "Category / Dept", "UOM", "Rate (INR)", "Created Date"];
      const rowsData = filteredItemCodes.map(ic => [
        ic.item_code || '',
        ic.item_name || '',
        ic.brand || '',
        ic.style || '',
        ic.category || '',
        ic.uom || '',
        ic.rate || 0,
        ic.created_at || ''
      ]);

      const csvContent = [
        headers.map(h => `"${h}"`).join(","),
        ...rowsData.map(r => r.map(val => `"${String(val).replace(/"/g, '""')}"`).join(","))
      ].join("\n");

      const blob = new Blob([csvContent], { type: "text/csv;charset=utf-8;" });
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.setAttribute("href", url);
      link.setAttribute("download", `Item_Codes_Report_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err) {
      console.error("Failed to export item codes CSV:", err);
      alert("Could not export CSV: " + err.message);
    }
  };

  useEffect(() => {
    fetch(`${getBackendUrl()}/api/design-history`)
      .then(res => {
        if (res.ok) return res.json();
        return [];
      })
      .then(data => setHistoryLogs(data))
      .catch(err => console.error(err));
  }, []);

  const getDesignHistoryLogs = () => {
    if (!selectedDesignId) return [];
    const logs = [];
    const designObj = approvedDesigns.find(d => String(d.id) === String(selectedDesignId));

    // Find logs matching current lot ID
    historyLogs.forEach(h => {
      if (String(h.lotId).toLowerCase() === String(selectedDesignId).toLowerCase()) {
        logs.push(h);
      }
    });

    return logs;
  };

  const [poNumber, setPoNumber] = useState(() => {
    return generateNextPoNumber(Array.isArray(pos) ? pos.map(p => p.poNumber) : [], null, initialPoViewMode);
  });
  const [orderDate, setOrderDate] = useState(todayISO());
  const [orderTime, setOrderTime] = useState(nowTime());
  const [expectedDate, setExpectedDate] = useState("");
  const [expectedTime, setExpectedTime] = useState("");
  const [supervisorName, setSupervisorName] = useState("");
  const [lotSupervisorStatus, setLotSupervisorStatus] = useState(""); // "", "loading", "found", "not_found"
  const [lotResolvedSupervisor, setLotResolvedSupervisor] = useState("");
  const skipNextAutoSupervisorRef = useRef(false);
  const [dbSupervisors, setDbSupervisors] = useState([]);
  const [supplierName, setSupplierName] = useState("");
  // const [supplierAddress, setSupplierAddress] = useState("");
  // const [supplierEmail, setSupplierEmail] = useState("");
  // const [supplierPhone, setSupplierPhone] = useState("");
  const [openPoRows, setOpenPoRows] = useState([blankRow()]);
  const [lotPoRows, setLotPoRows] = useState([blankRow()]);
  const [otherPoRows, setOtherPoRows] = useState([blankRow()]);
  const rows = poViewMode === 'create'
    ? openPoRows
    : (poViewMode === 'lot_po' ? lotPoRows : otherPoRows);
  const setRows = useCallback((updater) => {
    const targetSetter = poViewMode === 'create'
      ? setOpenPoRows
      : (poViewMode === 'lot_po' ? setLotPoRows : setOtherPoRows);
    targetSetter(updater);
  }, [poViewMode]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [showSupervisorDialog, setShowSupervisorDialog] = useState(false);

  const [requisitionRaisedBy, setRequisitionRaisedBy] = useState("");
  const [preparedBy, setPreparedBy] = useState("");
  const [approvedBy, setApprovedBy] = useState("");
  const [remarks, setRemarks] = useState("");

  const [savedRequisitionNames, setSavedRequisitionNames] = useState(() =>
    getLocalStorageItem(LOCAL_STORAGE_KEYS.REQUISITION_NAMES, DEFAULT_REQUISITION_NAMES)
  );
  const [savedPreparedNames, setSavedPreparedNames] = useState(() =>
    getLocalStorageItem(LOCAL_STORAGE_KEYS.PREPARED_NAMES, DEFAULT_PREPARED_NAMES)
  );
  const [savedApprovedNames, setSavedApprovedNames] = useState(() =>
    getLocalStorageItem(LOCAL_STORAGE_KEYS.APPROVED_NAMES, DEFAULT_APPROVED_NAMES)
  );

  const [editingPoSignatures, setEditingPoSignatures] = useState(null);
  const [editSigRaised, setEditSigRaised] = useState("");
  const [editSigPrep, setEditSigPrep] = useState("");
  const [editSigApp, setEditSigApp] = useState("");
  const [editSigSup, setEditSigSup] = useState("");
  const [isSavingSignatures, setIsSavingSignatures] = useState(false);

  const [editingPoScans, setEditingPoScans] = useState(null);
  const [editScanGate, setEditScanGate] = useState("");
  const [editScanMaterial, setEditScanMaterial] = useState("");
  const [editScanStore, setEditScanStore] = useState("");
  const [isSavingScans, setIsSavingScans] = useState(false);

  const [searchPoNumber, setSearchPoNumber] = useState("");
  const [isLoadingPO, setIsLoadingPO] = useState(false);
  const [availablePONumbers, setAvailablePONumbers] = useState([]);
  const [showLoadDialog, setShowLoadDialog] = useState(false);
  const [loadError, setLoadError] = useState("");

  const [brandEnabled, setBrandEnabled] = useState(() =>
    getLocalStorageItem(LOCAL_STORAGE_KEYS.BRAND_ENABLED, false)
  );
  const [shadeEnabled, setShadeEnabled] = useState(() =>
    getLocalStorageItem(LOCAL_STORAGE_KEYS.SHADE_ENABLED, false)
  );
  const [lotNoEnabled, setLotNoEnabled] = useState(false);
  const [savedBrands, setSavedBrands] = useState(() =>
    getLocalStorageItem(LOCAL_STORAGE_KEYS.BRANDS, [])
  );
  const [savedDescriptions, setSavedDescriptions] = useState(() =>
    getLocalStorageItem(LOCAL_STORAGE_KEYS.DESCRIPTIONS, [])
  );
  const [savedShades, setSavedShades] = useState(() =>
    getLocalStorageItem(LOCAL_STORAGE_KEYS.SHADES, [])
  );

  // Real-time Autocomplete state savers
  const saveBrandWithDebounce = (brand) => {
    if (!brand || !brand.trim()) return;
    window.saveBrandTimeout = window.saveBrandTimeout || null;
    if (window.saveBrandTimeout) clearTimeout(window.saveBrandTimeout);
    window.saveBrandTimeout = setTimeout(() => {
      const trimmedValue = brand.trim();
      if (trimmedValue.length < 2) return;
      const savedItems = getLocalStorageItem(LOCAL_STORAGE_KEYS.BRANDS, []);
      if (!savedItems.includes(trimmedValue)) {
        const updatedItems = [trimmedValue, ...savedItems.filter(item => item !== trimmedValue)];
        setLocalStorageItem(LOCAL_STORAGE_KEYS.BRANDS, updatedItems.slice(0, 50));
        setSavedBrands(updatedItems.slice(0, 50)); // Live React sync
      }
    }, 800);
  };

  const allBrandOptions = useMemo(() => {
    const set = new Set();
    (designs || []).forEach(d => { if (d.brand) set.add(d.brand.trim()); });
    (materials || []).forEach(m => { if (m.brand) set.add(m.brand.trim()); });
    (dbItemCodes || []).forEach(c => { if (c.brand) set.add(c.brand.trim()); });
    savedBrands.forEach(b => { if (b) set.add(b.trim()); });
    return Array.from(set).filter(Boolean).sort((a, b) => a.localeCompare(b));
  }, [designs, materials, dbItemCodes, savedBrands]);

  useEffect(() => {
    fetch(`${getBackendUrl()}/api/supervisors`)
      .then(r => r.json())
      .then(d => {
        if (d && d.success && Array.isArray(d.supervisors)) {
          setDbSupervisors(d.supervisors);
        }
      })
      .catch(() => { });
  }, []);

  const supervisorSuggestions = useMemo(() => {
    const list = new Set(['ROHIT / MONU', 'MOHIT SIR', 'MANISH', 'FLOOR SUPERVISOR', 'STORE INCHARGE']);
    dbSupervisors.forEach(s => { if (s && s.trim()) list.add(s.trim()); });
    if (Array.isArray(pos)) {
      pos.forEach(p => {
        const s = (p.supervisorName || p.supervisor || p.Supervisor || '').trim();
        if (s) list.add(s);
      });
    }
    if (Array.isArray(designs)) {
      designs.forEach(d => {
        const s = (d.supervisor || d.Supervisor || '').trim();
        if (s) list.add(s);
      });
    }
    return Array.from(list);
  }, [dbSupervisors, pos, designs]);

  // Real-time Autocomplete state savers
  const saveDescriptionWithDebounce = (description) => {
    if (!description || !description.trim()) return;
    window.saveDescriptionTimeout = window.saveDescriptionTimeout || null;
    if (window.saveDescriptionTimeout) clearTimeout(window.saveDescriptionTimeout);
    window.saveDescriptionTimeout = setTimeout(() => {
      const trimmedValue = description.trim();
      if (trimmedValue.length < 2) return;
      const savedItems = getLocalStorageItem(LOCAL_STORAGE_KEYS.DESCRIPTIONS, []);
      if (!savedItems.includes(trimmedValue)) {
        const updatedItems = [trimmedValue, ...savedItems.filter(item => item !== trimmedValue)];
        setLocalStorageItem(LOCAL_STORAGE_KEYS.DESCRIPTIONS, updatedItems.slice(0, 50));
        setSavedDescriptions(updatedItems.slice(0, 50)); // Live React sync
      }
    }, 800);
  };

  const saveShadeWithDebounce = (shade) => {
    if (!shade || !shade.trim()) return;
    window.saveShadeTimeout = window.saveShadeTimeout || null;
    if (window.saveShadeTimeout) clearTimeout(window.saveShadeTimeout);
    window.saveShadeTimeout = setTimeout(() => {
      const trimmedValue = shade.trim();
      if (trimmedValue.length < 2) return;
      const savedItems = getLocalStorageItem(LOCAL_STORAGE_KEYS.SHADES, []);
      if (!savedItems.includes(trimmedValue)) {
        const updatedItems = [trimmedValue, ...savedItems.filter(item => item !== trimmedValue)];
        setLocalStorageItem(LOCAL_STORAGE_KEYS.SHADES, updatedItems.slice(0, 50));
        setSavedShades(updatedItems.slice(0, 50)); // Live React sync
      }
    }, 800);
  };

  const [gstEnabled, setGstEnabled] = useState(() =>
    getLocalStorageItem(LOCAL_STORAGE_KEYS.GST_ENABLED, false)
  );
  const [gstPercentage, setGstPercentage] = useState(() =>
    getLocalStorageItem(LOCAL_STORAGE_KEYS.GST_PERCENTAGE, 18)
  );
  const [showGstDialog, setShowGstDialog] = useState(false);

  const [customDepartments, setCustomDepartments] = useState(() =>
    getLocalStorageItem(LOCAL_STORAGE_KEYS.DEPARTMENTS, DEFAULT_DEPARTMENTS)
  );
  const [showAddDeptDialog, setShowAddDeptDialog] = useState(false);
  const [newDeptInput, setNewDeptInput] = useState("");
  const [targetRowForDept, setTargetRowForDept] = useState(null);

  const [sheetRows, setSheetRows] = useState([]);
  const [loadingSheet, setLoadingSheet] = useState(false);
  const [sheetError, setSheetError] = useState("");

  const [selectedDesignId, setSelectedDesignId] = useState('');
  const [selectedVendorId, setSelectedVendorId] = useState('');
  const [isManualVendor, setIsManualVendor] = useState(false);
  const [saveManualVendorToDb, setSaveManualVendorToDb] = useState(false);
  const [isSavingVendor, setIsSavingVendor] = useState(false);
  const [poMode, setPoMode] = useState(() => (allowAgainstLotPo ? 'lot' : 'normal')); // 'lot' | 'normal'
  useEffect(() => {
    if (!allowAgainstLotPo && poMode === 'lot' && poViewMode !== 'lot_po' && poViewMode !== 'shade_po') {
      setPoMode('normal');
      setSelectedDesignId('');
      setLotNoEnabled(false);
    }
  }, [allowAgainstLotPo, poMode, poViewMode]);
  const [isLotDropdown, setIsLotDropdown] = useState(false);
  const [lotCuttingPieces, setLotCuttingPieces] = useState(null);
  const [lotCuttingQtyMap, setLotCuttingQtyMap] = useState({});
  const [showLotBomTable, setShowLotBomTable] = useState(false);
  const [isLotDetailsExpanded, setIsLotDetailsExpanded] = useState(true);

  // Combined (Lot No + Material Name) PO Eligibility Check state
  const [showPoEligiblePanel, setShowPoEligiblePanel] = useState(false);
  const [lotCheckInput, setLotCheckInput] = useState('');
  const [materialCheckInput, setMaterialCheckInput] = useState('');
  const [lotEligibility, setLotEligibility] = useState(null);
  const [checkingLotElig, setCheckingLotElig] = useState(false);
  const [eligCheckRows, setEligCheckRows] = useState([
    { id: 1, lotNo: '', materialName: '', result: null, checking: false }
  ]);
  const [approvalPersonName, setApprovalPersonName] = useState(() => currentUser?.name || '');
  const [approvalDepartment, setApprovalDepartment] = useState('Design');
  const [approvalReason, setApprovalReason] = useState('');
  const [submittingLotApproval, setSubmittingLotApproval] = useState(false);
  const [lotApprovalMsg, setLotApprovalMsg] = useState('');

  const normalizeLotToken = useCallback((v) =>
    String(v || '').trim().replace(/^(lot\s*#?|#)/i, '').trim().toLowerCase(), []);

  const normalizeMatToken = useCallback((v) =>
    String(v || '').trim().replace(/\s+/g, ' ').toLowerCase(), []);

  // Build local lookup map of all existing (non-cancelled) POs keyed by normalized lot -> material entries
  const poLotMaterialEntries = useMemo(() => {
    const designNameToLot = new Map();
    (Array.isArray(designs) ? designs : []).forEach(d => {
      const dId = normalizeLotToken(d?.id);
      const dName = normalizeMatToken(d?.name);
      if (dName && dId) designNameToLot.set(dName, dId);
      const dLot2 = normalizeLotToken(d?.lotNo2);
      if (dName && dLot2 && !designNameToLot.has(dName)) designNameToLot.set(dName, dLot2);
    });

    const poolMap = new Map();
    [...(Array.isArray(pos) ? pos : []), ...(Array.isArray(livePOs) ? livePOs : [])].forEach(p => {
      const pNum = String(p?.poNumber || '').trim();
      if (!pNum) return;
      if (String(p?.status || '').trim().toLowerCase() === 'cancelled') return;
      poolMap.set(pNum.toLowerCase(), p);
    });

    const entries = [];
    poolMap.forEach(p => {
      const pNum = String(p?.poNumber || '').trim();
      const headerLots = new Set();
      String(p?.lotNo || '').split(',').map(normalizeLotToken).filter(Boolean).forEach(t => headerLots.add(t));
      const rawDesign = String(p?.designName || '').trim();
      if (/^(lot\s*#?|#)/i.test(rawDesign) || /^\d+[a-z0-9-]*$/i.test(rawDesign)) {
        rawDesign.split(',').map(normalizeLotToken).filter(Boolean).forEach(t => headerLots.add(t));
      }
      const mapped = designNameToLot.get(normalizeMatToken(rawDesign));
      if (mapped) headerLots.add(mapped);

      let items = [];
      try {
        items = p?.items ? (typeof p.items === 'string' ? JSON.parse(p.items) : p.items) : [];
      } catch (_) {
        items = [];
      }
      (Array.isArray(items) ? items : []).forEach(itm => {
        const rawDesc = String(itm?.name || itm?.description || itm?.item || '').trim();
        const normDesc = normalizeMatToken(rawDesc);
        const rawItemCat = String(itm?.department || itm?.dept || '').trim();
        const normItemCat = normalizeMatToken(rawItemCat);
        const rawShade = String(itm?.shade || itm?.color || '').trim();
        const normShade = rawShade.toLowerCase().replace(/\s+/g, ' ');
        if (!normDesc && !normItemCat) return;
        const itemLots = String(itm?.lotNo || itm?.lotNumber || '').split(',').map(normalizeLotToken).filter(Boolean);
        const effLots = itemLots.length > 0 ? itemLots : Array.from(headerLots);
        effLots.forEach(lotKey => {
          if (!lotKey) return;
          entries.push({
            lotKey,
            normMat: normDesc,
            normItemCat,
            normShade,
            materialName: rawDesc || rawItemCat,
            itemCategory: rawItemCat,
            poNumber: pNum,
            vendorName: p?.vendorName || '',
            date: p?.date || '',
            status: p?.status || ''
          });
        });
      });
    });
    return entries;
  }, [livePOs, pos, designs, normalizeLotToken, normalizeMatToken]);

  const poLotApprovalLookup = useMemo(() => {
    const approvedKeys = new Set();
    const pendingKeys = new Set();
    (Array.isArray(approvalRequests) ? approvalRequests : []).forEach(req => {
      if (!req || req.type !== 'po_lot_approval') return;
      const status = String(req.status || '').toLowerCase();
      if (status !== 'approved' && status !== 'pending') return;
      const lotNorm = normalizeLotToken(req.lotId || '');
      const matNorm = normalizeMatToken(req.materialName || '');
      if (!lotNorm || !matNorm) return;
      const key = `${lotNorm}||${matNorm}`;
      if (status === 'approved') approvedKeys.add(key);
      else pendingKeys.add(key);
    });
    const hasApprovedOverride = (lotStr, matStr) => {
      const l = normalizeLotToken(lotStr);
      const m = normalizeMatToken(matStr);
      return Boolean(l && m && approvedKeys.has(`${l}||${m}`));
    };
    const hasPendingApproval = (lotStr, matStr) => {
      const l = normalizeLotToken(lotStr);
      const m = normalizeMatToken(matStr);
      return Boolean(l && m && pendingKeys.has(`${l}||${m}`));
    };
    return { approvedKeys, pendingKeys, hasApprovedOverride, hasPendingApproval };
  }, [approvalRequests, normalizeLotToken, normalizeMatToken]);

  const checkSingleLotEligibility = useCallback(async (lotToCheck, materialToCheck = '') => {
    const clean = String(lotToCheck || '').trim().replace(/^(lot\s*#?|#)/i, '').trim();
    const cleanMat = String(materialToCheck || '').trim().replace(/\s+/g, ' ');
    if (!clean) return null;

    const targetLotLower = clean.toLowerCase();
    const targetMatLower = cleanMat.toLowerCase();
    const currentPoNorm = String(poNumber || '').trim().toLowerCase();

    const localLotEntries = poLotMaterialEntries.filter(e =>
      e.lotKey === targetLotLower && (!currentPoNorm || e.poNumber.toLowerCase() !== currentPoNorm)
    );
    const localLotMatList = [];
    const seenLocalMat = new Set();
    localLotEntries.forEach(e => {
      const k = `${e.poNumber.toLowerCase()}||${e.normItemCat}||${e.normMat}`;
      if (seenLocalMat.has(k)) return;
      seenLocalMat.add(k);
      localLotMatList.push({
        poNumber: e.poNumber,
        materialName: e.itemCategory && e.materialName && e.itemCategory.toLowerCase() !== e.materialName.toLowerCase()
          ? `${e.itemCategory} (${e.materialName})`
          : (e.materialName || e.itemCategory),
        itemCategory: e.itemCategory || '',
        vendorName: e.vendorName,
        date: e.date,
        status: e.status
      });
    });

    const localMatMatches = targetMatLower
      ? localLotEntries.filter(e =>
        (e.normMat && e.normMat === targetMatLower) ||
        (e.normItemCat && e.normItemCat === targetMatLower)
      )
      : [];
    const localMatchedPoNums = Array.from(new Set(localMatMatches.map(e => e.poNumber)));

    try {
      const qs = new URLSearchParams({
        lotNo: clean,
        materialName: cleanMat,
        excludePoNumber: poNumber || ''
      });
      const res = await fetch(`${getBackendUrl()}/api/pos/lot-eligibility?${qs.toString()}`);
      const data = await res.json().catch(() => null);
      if (res.ok && data) {
        const mergedLotMaterials = [...(Array.isArray(data.lotCreatedMaterials) ? data.lotCreatedMaterials : [])];
        const seenMerged = new Set(mergedLotMaterials.map(m => `${String(m.poNumber).toLowerCase()}||${normalizeMatToken(m.materialName)}`));
        localLotMatList.forEach(m => {
          const k = `${String(m.poNumber).toLowerCase()}||${normalizeMatToken(m.materialName)}`;
          if (!seenMerged.has(k)) {
            seenMerged.add(k);
            mergedLotMaterials.push(m);
          }
        });

        const mergedMatchNums = targetMatLower
          ? Array.from(new Set([...(data.existingPoNumbers || []), ...localMatchedPoNums]))
          : Array.from(new Set([...(data.lotExistingPoNumbers || data.existingPoNumbers || []), ...localLotEntries.map(e => e.poNumber)]));

        const isApprovedOverride = Boolean(
          data.approvedOverride ||
          data.approvalStatus === 'approved' ||
          poLotApprovalLookup.hasApprovedOverride(clean, cleanMat)
        );
        const isPendingApproval = !isApprovedOverride && Boolean(
          data.approvalStatus === 'pending' ||
          poLotApprovalLookup.hasPendingApproval(clean, cleanMat)
        );
        const alreadyCreated = Boolean(targetMatLower) && !isApprovedOverride && (Boolean(data.alreadyCreated) || mergedMatchNums.length > 0);
        return {
          ...data,
          lotNo: clean,
          materialName: cleanMat,
          alreadyCreated,
          approvedOverride: Boolean(isApprovedOverride && mergedMatchNums.length > 0),
          approvalStatus: isApprovedOverride ? 'approved' : (isPendingApproval ? 'pending' : (data.approvalStatus || null)),
          existingPoNumbers: mergedMatchNums,
          existingPoCount: mergedMatchNums.length,
          lotCreatedMaterials: mergedLotMaterials,
          isAllowed: !alreadyCreated,
          needsApproval: alreadyCreated
        };
      }
    } catch (_) { }

    const localLotPoNums = Array.from(new Set(localLotEntries.map(e => e.poNumber)));
    const isLocalApprovedOverride = poLotApprovalLookup.hasApprovedOverride(clean, cleanMat);
    const isLocalPending = !isLocalApprovedOverride && poLotApprovalLookup.hasPendingApproval(clean, cleanMat);
    const alreadyCreated = Boolean(targetMatLower) && !isLocalApprovedOverride && localMatchedPoNums.length > 0;
    return {
      lotNo: clean,
      materialName: cleanMat,
      alreadyCreated,
      approvedOverride: Boolean(isLocalApprovedOverride && localMatchedPoNums.length > 0),
      approvalStatus: isLocalApprovedOverride ? 'approved' : (isLocalPending ? 'pending' : null),
      existingPoCount: targetMatLower ? localMatchedPoNums.length : localLotPoNums.length,
      existingPoNumbers: targetMatLower ? localMatchedPoNums : localLotPoNums,
      lotCreatedMaterials: localLotMatList,
      matchingEntries: localMatMatches,
      isAllowed: !alreadyCreated,
      needsApproval: alreadyCreated
    };
  }, [poLotMaterialEntries, poNumber, normalizeMatToken]);

  const checkLotEligibility = useCallback(async (lotToCheck, materialToCheck = '') => {
    const clean = String(lotToCheck || '').trim().replace(/^(lot\s*#?|#)/i, '').trim();
    if (!clean) {
      setLotEligibility(null);
      return null;
    }
    setCheckingLotElig(true);
    try {
      const result = await checkSingleLotEligibility(lotToCheck, materialToCheck);
      setLotEligibility(result);
      return result;
    } finally {
      setCheckingLotElig(false);
    }
  }, [checkSingleLotEligibility]);

  const openEligModal = useCallback((initialLot = '', initialMat = '', autoCheck = false) => {
    const cleanLot = String(initialLot || '').trim();
    const cleanMat = String(initialMat || '').trim();
    setLotCheckInput(cleanLot);
    if (cleanMat) setMaterialCheckInput(cleanMat);
    setEligCheckRows(prev => {
      if (prev.length > 1 || (prev.length === 1 && prev[0].lotNo.trim() && !cleanLot)) {
        return prev;
      }
      return [{
        id: prev[0]?.id || 1,
        lotNo: cleanLot || prev[0]?.lotNo || '',
        materialName: cleanMat || prev[0]?.materialName || '',
        result: null,
        checking: false
      }];
    });
    setShowPoEligiblePanel(true);
    if (autoCheck && cleanLot) {
      setTimeout(async () => {
        setCheckingLotElig(true);
        const res = await checkSingleLotEligibility(cleanLot, cleanMat);
        setCheckingLotElig(false);
        setLotEligibility(res);
        setEligCheckRows(prev => prev.map((r, idx) => idx === 0 ? { ...r, lotNo: cleanLot, materialName: cleanMat, result: res, checking: false } : r));
      }, 0);
    }
  }, [checkSingleLotEligibility]);

  const addEligCheckRow = useCallback(() => {
    setEligCheckRows(prev => [
      ...prev,
      { id: Date.now() + Math.random(), lotNo: '', materialName: '', result: null, checking: false }
    ]);
  }, []);

  const removeEligCheckRow = useCallback((rowId) => {
    setEligCheckRows(prev =>
      prev.length > 1
        ? prev.filter(r => r.id !== rowId)
        : [{ id: 1, lotNo: '', materialName: '', result: null, checking: false }]
    );
  }, []);

  const updateEligCheckRow = useCallback((rowId, patch) => {
    setEligCheckRows(prev => prev.map(r => {
      if (r.id !== rowId) return r;
      const changedInput = patch.lotNo !== undefined || patch.materialName !== undefined;
      return { ...r, ...patch, ...(changedInput ? { result: null } : {}) };
    }));
  }, []);

  const handleCheckAllEligRows = useCallback(async () => {
    const activeRows = eligCheckRows.filter(r => String(r.lotNo || '').trim());
    if (activeRows.length === 0) {
      return alert('Please enter at least one Lot No to check eligibility.');
    }
    setCheckingLotElig(true);
    setEligCheckRows(prev => prev.map(r => String(r.lotNo || '').trim() ? { ...r, checking: true } : r));
    try {
      const resultsById = new Map();
      await Promise.all(
        activeRows.map(async (r) => {
          const res = await checkSingleLotEligibility(r.lotNo, r.materialName);
          resultsById.set(r.id, res);
        })
      );
      setEligCheckRows(prev => prev.map(r => (
        resultsById.has(r.id) ? { ...r, checking: false, result: resultsById.get(r.id) } : { ...r, checking: false }
      )));
      const firstResult = resultsById.get(activeRows[0].id) || null;
      if (firstResult) {
        setLotCheckInput(firstResult.lotNo);
        setMaterialCheckInput(firstResult.materialName || '');
        setLotEligibility(firstResult);
      }
      const checkedLots = activeRows.map(r => String(r.lotNo || '').trim()).filter(Boolean);
      const pendingHits = [];
      checkedLots.forEach(lNo => {
        findPendingReceivingMatches({ lotNo: lNo }).forEach(p => {
          if (!pendingHits.some(x => x.poNumber === p.poNumber)) pendingHits.push(p);
        });
      });
      if (pendingHits.length > 0) {
        setPendingAlertModal({
          title: `Pending Order Receiving Found for Lot #${checkedLots.join(', ')}`,
          subtitle: 'This Lot already has Purchase Order(s) awaiting material receiving:',
          matches: pendingHits
        });
      }
    } finally {
      setCheckingLotElig(false);
    }
  }, [eligCheckRows, checkSingleLotEligibility]);

  const handleSubmitLotApproval = async () => {
    const cleanLot = String(lotCheckInput || selectedDesignId || '').trim().replace(/^(lot\s*#?|#)/i, '').trim();
    if (!cleanLot) return alert('Please select or enter a Lot No first.');
    if (!approvalPersonName.trim()) return alert('Please enter Approval Person Name.');
    if (!approvalDepartment.trim()) return alert('Please select or enter Department.');
    if (!approvalReason.trim()) return alert('Please enter Reason for creating another PO on the same lot.');

    setSubmittingLotApproval(true);
    setLotApprovalMsg('');
    try {
      const reqPayload = {
        id: `POLOT-${Date.now()}`,
        type: 'po_lot_approval',
        status: 'pending',
        requesterName: approvalPersonName.trim(),
        requesterRole: approvalDepartment.trim(),
        personName: approvalPersonName.trim(),
        lotId: cleanLot,
        materialId: `LOT-${cleanLot}`,
        materialName: `Same-Lot PO Approval (Lot #${cleanLot})`,
        reason: approvalReason.trim(),
        date: new Date().toLocaleDateString('en-GB')
      };
      const res = await fetch(`${getBackendUrl()}/api/approval-requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(reqPayload)
      });
      if (!res.ok) throw new Error('Failed to submit approval request');
      setApprovalReason('');
      setLotApprovalMsg('Approval request sent to Approval Queue! Once approved, you can create 1 more PO for this lot.');
      await checkLotEligibility(cleanLot);
    } catch (err) {
      alert(err.message || 'Error submitting approval request');
    } finally {
      setSubmittingLotApproval(false);
    }
  };

  // ─── Lot PO Pre-Check & Auto-Fetch Gatekeeper Page State ─────────────────
  const [gateSupplierName, setGateSupplierName] = useState('');
  const [gateSelectedVendorId, setGateSelectedVendorId] = useState('');
  const [gateIsManualSupplier, setGateIsManualSupplier] = useState(false);
  const [gateLotPickMode, setGateLotPickMode] = useState('manual'); // 'manual' | 'pick'
  const [gateLotInput, setGateLotInput] = useState('');
  const [gateLotSelectedPick, setGateLotSelectedPick] = useState('');
  const [gateItemNameInput, setGateItemNameInput] = useState('');
  const [gateLots, setGateLots] = useState([]); // [{ id, lotNo, itemName, design, eligibility, checking }]

  // Fetch & cache Cutting Qty per Lot No for all lots in rows / gateLots (Lot-wise PO)
  useEffect(() => {
    const lotCandidates = new Set();
    (Array.isArray(rows) ? rows : []).forEach(r => {
      const clean = String(r?.lotNo || '').trim().replace(/^(lot\s*#?|#)/i, '').trim();
      if (clean) lotCandidates.add(clean);
    });
    (Array.isArray(gateLots) ? gateLots : []).forEach(gl => {
      const clean = String(gl?.lotNo || '').trim().replace(/^(lot\s*#?|#)/i, '').trim();
      if (clean) lotCandidates.add(clean);
    });
    const missing = Array.from(lotCandidates).filter(l => !(l in lotCuttingQtyMap));
    if (missing.length === 0) return;

    let cancelled = false;
    missing.forEach(async (lotId) => {
      try {
        const res = await fetch(`${getBackendUrl()}/api/cutting/${encodeURIComponent(lotId)}`).catch(() => null);
        const data = res && res.ok ? await res.json().catch(() => null) : null;
        if (cancelled) return;
        const headerQty = Number(data?.header?.cuttingQty ?? data?.header?.cutting_qty ?? data?.header?.totalQty) || 0;
        const rowsQty = Array.isArray(data?.rows)
          ? data.rows.reduce((sum, row) => sum + (Number(row.totalPcs) || 0), 0)
          : 0;
        const designObj = findDesignForLotNo(lotId);
        const fallbackQty = Number(designObj?.quantity) || 0;
        const finalQty = headerQty > 0 ? headerQty : (rowsQty > 0 ? rowsQty : (fallbackQty > 0 ? fallbackQty : null));
        setLotCuttingQtyMap(prev => ({ ...prev, [lotId]: finalQty }));
      } catch (_) {
        if (!cancelled) {
          setLotCuttingQtyMap(prev => ({ ...prev, [lotId]: null }));
        }
      }
    });
    return () => { cancelled = true; };
  }, [rows, gateLots, lotCuttingQtyMap]);

  const findDesignForLotNo = (lotStr) => {
    const clean = String(lotStr || '').trim().toLowerCase();
    const cleanNum = clean.replace(/^(lot\s*#?|#)/i, '').trim();
    return (
      designs.find(d => String(d.id).trim().toLowerCase() === cleanNum) ||
      designs.find(d => String(d.id).trim().toLowerCase() === clean) ||
      designs.find(d => String(d.lotNo2 || '').trim().toLowerCase() === cleanNum) ||
      null
    );
  };

  const handleLoadAllBomForLot = async (rawLotVal) => {
    const rawLotSource = rawLotVal !== undefined ? rawLotVal : (gateLotPickMode === 'pick' ? gateLotSelectedPick : gateLotInput);
    const cleanLot = String(rawLotSource || '').trim().replace(/^(lot\s*#?|#)/i, '').trim();
    if (!cleanLot) return alert('Please select or enter a Lot No.');
    const matched = findDesignForLotNo(cleanLot);
    let bomList = matched?.bom;
    if (typeof bomList === 'string') {
      try { bomList = JSON.parse(bomList); } catch (_) { bomList = []; }
    }
    if (!matched || !Array.isArray(bomList) || bomList.length === 0) {
      return alert(`❌ Cannot generate PO for Lot #${cleanLot}!\n\nBOM is not created for this lot. Please create the BOM for Lot #${cleanLot} first.`);
    }
    const bomYesItems = Array.from(new Set(
      bomList
        .filter(b => String(b?.status || '').trim().toLowerCase() === 'yes')
        .map(b => String(b?.name || b?.accessoryName || b?.componentName || b?.description || '').trim())
        .filter(Boolean)
    ));
    if (bomYesItems.length === 0) {
      return alert(`No "Yes" BOM items found for Lot #${cleanLot}.`);
    }
    const resolvedLot = matched?.id ? String(matched.id) : cleanLot;
    const newEntries = [];
    bomYesItems.forEach((itemName, i) => {
      const entryKey = `${resolvedLot.toLowerCase()}||${itemName.toLowerCase()}`;
      if (!gateLots.some(l => l.key === entryKey)) {
        newEntries.push({
          id: `${entryKey}-${Date.now()}-${i}`,
          key: entryKey,
          lotNo: resolvedLot,
          itemName,
          design: matched,
          eligibility: null,
          checking: true
        });
      }
    });
    if (newEntries.length === 0) {
      return alert(`All BOM "Yes" items for Lot #${resolvedLot} are already in the list.`);
    }
    setGateLots(prev => [...prev, ...newEntries]);
    await Promise.all(newEntries.map(async (entry) => {
      const elig = await checkSingleLotEligibility(resolvedLot, entry.itemName);
      setGateLots(prev => prev.map(item =>
        item.id === entry.id ? { ...item, eligibility: elig, checking: false } : item
      ));
    }));
  };

  const handleAddGateLot = async (rawLotVal, rawItemVal) => {
    const rawLotSource = rawLotVal !== undefined ? rawLotVal : (gateLotPickMode === 'pick' ? gateLotSelectedPick : gateLotInput);
    const cleanLot = String(rawLotSource || '').trim().replace(/^(lot\s*#?|#)/i, '').trim();
    const cleanItem = String(rawItemVal !== undefined ? rawItemVal : gateItemNameInput || '').trim().replace(/\s+/g, ' ');
    if (!cleanLot) return alert('Please select or enter a Lot No.');
    if (!cleanItem) {
      return handleLoadAllBomForLot(cleanLot);
    }
    const matched = findDesignForLotNo(cleanLot);
    let bomList = matched?.bom;
    if (typeof bomList === 'string') {
      try { bomList = JSON.parse(bomList); } catch (_) { bomList = []; }
    }
    if (!matched || !Array.isArray(bomList) || bomList.length === 0) {
      return alert(`❌ Cannot generate PO for Lot #${cleanLot}!\n\nBOM is not created for this lot. Please create the BOM for Lot #${cleanLot} first.`);
    }
    const bomYesItems = Array.from(new Set(
      bomList
        .filter(b => String(b?.status || '').trim().toLowerCase() === 'yes')
        .map(b => String(b?.name || b?.accessoryName || b?.componentName || b?.description || '').trim())
        .filter(Boolean)
    ));
    const matchedBomItem = bomYesItems.find(d => d.toLowerCase() === cleanItem.toLowerCase());
    if (!matchedBomItem) {
      return alert(`Please choose a valid BOM "Yes" Item Name for Lot #${cleanLot}.`);
    }
    const finalItemName = matchedBomItem;
    const resolvedLot = matched?.id ? String(matched.id) : cleanLot;
    const entryKey = `${resolvedLot.toLowerCase()}||${finalItemName.toLowerCase()}`;

    if (gateLots.some(l => l.key === entryKey)) {
      alert(`Lot #${resolvedLot} + "${finalItemName}" is already in the list above.`);
      return;
    }

    const rowId = `${entryKey}-${Date.now()}`;
    setGateLots(prev => [
      ...prev,
      {
        id: rowId,
        key: entryKey,
        lotNo: resolvedLot,
        itemName: finalItemName,
        design: matched,
        eligibility: null,
        checking: true
      }
    ]);
    if (gateLotPickMode === 'manual') setGateLotInput('');
    else setGateLotSelectedPick('');
    setGateItemNameInput('');

    const elig = await checkSingleLotEligibility(resolvedLot, finalItemName);
    setGateLots(prev => prev.map(item =>
      item.id === rowId
        ? { ...item, eligibility: elig, checking: false }
        : item
    ));
    if (elig && !elig.isAllowed) {
      alert(`⚠ Not Allowed — Already Created!\n\nLot #${resolvedLot} + "${cleanItem}" already has a PO (${(elig.existingPoNumbers || []).join(', ')}).\nFirst time is allowed, second time for the same Lot No & Item Name is NOT allowed.`);
    }
  };

  const handleRecheckGateLot = async (rowId, silent = false) => {
    const target = gateLots.find(item => item.id === rowId);
    if (!target) return;
    setGateLots(prev => prev.map(item => item.id === rowId ? { ...item, checking: true } : item));
    const elig = await checkSingleLotEligibility(target.lotNo, target.itemName);
    setGateLots(prev => prev.map(item => item.id === rowId ? { ...item, eligibility: elig, checking: false } : item));
    if (!silent && elig && !elig.isAllowed) {
      if (elig.approvalStatus === 'pending') {
        alert(`⏳ Approval Pending for Lot #${target.lotNo} + "${target.itemName}". Please wait for Admin approval in Approval Queue, then click Re-Check.`);
      } else {
        alert(`⚠ Not Allowed — Already Created!\n\nLot #${target.lotNo} + "${target.itemName}" already has a PO (${(elig.existingPoNumbers || []).join(', ')}).\n\nClick "Get Approved" to request approval.`);
      }
    }
  };

  const [approvalTargetGateId, setApprovalTargetGateId] = useState(null);
  const [gateApprovalUserName, setGateApprovalUserName] = useState('');
  const [gateApprovalDept, setGateApprovalDept] = useState('');
  const [gateApprovalReason, setGateApprovalReason] = useState('');
  const [submittingGateApproval, setSubmittingGateApproval] = useState(false);

  const openGateApprovalForm = (gl) => {
    setApprovalTargetGateId(gl.id);
    setGateApprovalUserName(currentUser?.name || currentUser?.username || '');
    setGateApprovalDept(gl.itemName || '');
    setGateApprovalReason('');
  };

  const handleSubmitGateLotApproval = async (gl) => {
    const cleanUser = gateApprovalUserName.trim();
    const cleanDept = gateApprovalDept.trim();
    const cleanReason = gateApprovalReason.trim();
    if (!cleanUser) return alert('Please enter User Name.');
    if (!cleanDept) return alert('Please select or enter Department.');
    if (!cleanReason) return alert('Please enter Reason.');

    setSubmittingGateApproval(true);
    try {
      const existingPos = (gl.eligibility?.existingPoNumbers || []).join(', ');
      const payload = {
        id: `AR-POLOT-${Date.now()}-${Math.floor(Math.random() * 1000)}`,
        type: 'po_lot_approval',
        requesterName: cleanUser,
        requesterRole: cleanDept,
        personName: cleanUser,
        date: new Date().toLocaleDateString('en-GB'),
        lotId: gl.lotNo,
        materialId: cleanDept,
        materialName: gl.itemName,
        reason: `[Dept: ${cleanDept}] ${cleanReason}${existingPos ? ` (Existing PO: ${existingPos})` : ''}`,
        items: [{
          lotNo: gl.lotNo,
          itemName: gl.itemName,
          department: cleanDept,
          existingPoNumbers: gl.eligibility?.existingPoNumbers || []
        }]
      };
      const res = await fetch(`${getBackendUrl()}/api/approval-requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to submit approval request');
      }
      setApprovalTargetGateId(null);
      setGateApprovalUserName('');
      setGateApprovalDept('');
      setGateApprovalReason('');
      await handleRecheckGateLot(gl.id, true);
      alert(`✓ Approval request submitted for Lot #${gl.lotNo} + "${gl.itemName}".\nOnce approved in Approval Queue, click "Re-Check" to proceed.`);
    } catch (err) {
      alert(`Failed to submit approval request: ${err.message}`);
    } finally {
      setSubmittingGateApproval(false);
    }
  };

  const eligibleGateLots = gateLots.filter(l => !l.checking && l.eligibility && l.eligibility.isAllowed);
  const blockedGateLots = gateLots.filter(l => !l.checking && l.eligibility && !l.eligibility.isAllowed);
  const allGateLotsEligible = gateLots.length > 0 && blockedGateLots.length === 0 && gateLots.every(l => !l.checking);
  const canProceedFromLotGate = eligibleGateLots.length > 0 && !gateLots.some(l => l.checking);
  const [gateItemManualMode, setGateItemManualMode] = useState(false);
  const [expandedGateExisting, setExpandedGateExisting] = useState({});

  const [lotGateListMsg, setLotGateListMsg] = useState('');
  const [lotPoStep, setLotPoStep] = useState(1); // 1 = Add Lots & Check Eligibility, 2 = PO Items List, 3 = Signatures & Save
  const [shadePoStep, setShadePoStep] = useState(1); // 1 = Select Lot & Cutting Shades/BOM, 2 = PO Document
  const [shadeResetKey, setShadeResetKey] = useState(0);
  const [pdfPreviewUrl, setPdfPreviewUrl] = useState('');
  const [pdfPreviewMeta, setPdfPreviewMeta] = useState(null);
  const [viewPoModalRecord, setViewPoModalRecord] = useState(null);

  const closePdfPreview = useCallback(() => {
    setPdfPreviewUrl(prev => {
      if (prev) {
        try { URL.revokeObjectURL(prev); } catch (_) { /* ignore */ }
      }
      return '';
    });
    setPdfPreviewMeta(null);
  }, []);

  useEffect(() => {
    if (!pdfPreviewUrl) return;
    const handleEsc = (e) => {
      if (e.key === 'Escape') closePdfPreview();
    };
    window.addEventListener('keydown', handleEsc);
    return () => window.removeEventListener('keydown', handleEsc);
  }, [pdfPreviewUrl, closePdfPreview]);

  const handleProceedFromLotGate = () => {
    if (!canProceedFromLotGate) return;

    // 1. Auto-fill ONLY eligible (Lot No + Item Name) entries into live PO Document
    const lotsToAdd = eligibleGateLots;
    setPoMode('lot');
    setLotNoEnabled(true);
    if (!selectedDesignId && lotsToAdd[0]?.lotNo) {
      setSelectedDesignId(lotsToAdd[0].lotNo);
    }
    const supFound = lotsToAdd.map(l => l.design?.supervisor || l.design?.Supervisor || l.design?.submittedBy).find(Boolean);
    if (supFound && !supervisorName) setSupervisorName(supFound);

    const combinedRows = lotsToAdd.map(gl => {
      const d = gl.design;
      const itemNorm = gl.itemName.trim().toLowerCase();
      const matchedDept = departments.find(dep => dep.toLowerCase() === itemNorm);
      let rawBom = d?.bom;
      if (typeof rawBom === 'string') {
        try { rawBom = JSON.parse(rawBom); } catch (_) { rawBom = []; }
      }
      const bomList = Array.isArray(rawBom)
        ? rawBom.filter(item => String(item.status).toLowerCase() === 'yes')
        : [];
      const matchingBom = bomList.find(b =>
        String(b.category || '').trim().toLowerCase() === itemNorm ||
        String(b.name || '').trim().toLowerCase() === itemNorm ||
        String(b.accessoryName || '').trim().toLowerCase() === itemNorm
      );

      // Check if BOM line already has a mapped material
      const targetMatIdUpper = String(matchingBom?.materialId || '').trim().toUpperCase();
      const mappedMat = targetMatIdUpper
        ? (effectiveMaterials || []).find(m =>
          String(m.id || '').trim().toUpperCase() === targetMatIdUpper ||
          String(m.itemCode || m.stCode || '').trim().toUpperCase() === targetMatIdUpper
        )
        : null;
      const mappedCodeUpper = String(mappedMat?.itemCode || mappedMat?.stCode || '').trim().toUpperCase();
      const mappedMatIdUpper = String(mappedMat?.id || matchingBom?.materialId || '').trim().toUpperCase();
      const mappedMatCatLower = String(mappedMat?.category || '').trim().toLowerCase();
      const mappedMatNameLower = String(mappedMat?.name || '').trim().toLowerCase();
      const mappedIc = (mappedMat || matchingBom?.materialId)
        ? (
          (mappedCodeUpper && (openPoDbItemCodes || []).find(ic => String(ic?.item_code || '').trim().toUpperCase() === mappedCodeUpper)) ||
          (mappedMatIdUpper && (openPoDbItemCodes || []).find(ic =>
            String(ic?.mt_code || '').trim().toUpperCase() === mappedMatIdUpper ||
            String(ic?.item_code || '').trim().toUpperCase() === mappedMatIdUpper
          )) ||
          (mappedMatNameLower && (openPoDbItemCodes || []).find(ic =>
            String(ic?.item_name || '').trim().toLowerCase() === mappedMatNameLower &&
            (!mappedMatCatLower || String(ic?.category || '').trim().toLowerCase() === mappedMatCatLower)
          )) ||
          null
        )
        : null;

      const guessedCat = openPoCategories.find(c => {
        const cLow = c.toLowerCase();
        return cLow === itemNorm || itemNorm.includes(cLow) || cLow.includes(itemNorm);
      }) || '';

      const rawMappedCat = String(mappedIc?.category || mappedMat?.category || '').trim().toUpperCase();
      const catCompatible = !guessedCat || !rawMappedCat ||
        rawMappedCat === guessedCat ||
        rawMappedCat.includes(guessedCat) ||
        guessedCat.includes(rawMappedCat);
      const isBomMapped = Boolean((mappedMat || mappedIc) && catCompatible);

      const cleanLot = String(gl.lotNo || '').trim().replace(/^(lot\s*#?|#)/i, '').trim();
      const baseLotQty = lotCuttingQtyMap[cleanLot] || Number(d?.quantity) || 100;
      const perPc = parseFloat(matchingBom?.detail) || 1;
      const calcQty = Math.round(baseLotQty * perPc);

      if (isBomMapped) {
        const mappedCat = String(guessedCat || rawMappedCat || '').trim().toUpperCase();
        const mappedPhoto = String(mappedIc?.photo_url || mappedIc?.photoUrl || mappedMat?.imageUrl || mappedMat?.image_url || mappedMat?.photo_url || '').trim();
        return {
          department: matchedDept || gl.itemName,
          openCategory: mappedCat,
          itemCode: String(mappedIc?.item_code || mappedMat?.itemCode || mappedMat?.stCode || '').trim().toUpperCase(),
          description: String(mappedIc?.item_name || mappedMat?.name || '').trim(),
          photoUrl: getCleanImageUrl(mappedPhoto),
          lotNo: gl.lotNo,
          brand: String(mappedIc?.brand || mappedMat?.brand || d?.brand || '').trim(),
          shade: '',
          uom: String(mappedIc?.uom || mappedMat?.unit || 'PCS').trim().toUpperCase(),
          qty: calcQty,
          rate: Number(mappedIc?.rate) || Number(mappedMat?.cost) || 0
        };
      }

      return {
        department: matchedDept || gl.itemName,
        openCategory: guessedCat,
        itemCode: '',
        description: '',
        photoUrl: '',
        lotNo: gl.lotNo,
        brand: d?.brand || '',
        shade: '',
        uom: 'PCS',
        qty: calcQty,
        rate: 0
      };
    });

    setRows(prev => {
      const existingNonEmpty = (Array.isArray(prev) ? prev : []).filter(r =>
        String(r.lotNo || '').trim() || String(r.department || '').trim() || String(r.description || '').trim()
      );
      const existingKeys = new Set(
        existingNonEmpty.map(r =>
          `${String(r.lotNo || '').trim().toLowerCase()}||${String(r.department || '').trim().toLowerCase()}`
        )
      );
      const newUnique = combinedRows.filter(r => {
        const k = `${String(r.lotNo || '').trim().toLowerCase()}||${String(r.department || '').trim().toLowerCase()}`;
        if (existingKeys.has(k)) return false;
        existingKeys.add(k);
        return true;
      });
      const merged = [...existingNonEmpty, ...newUnique];
      return merged.length > 0 ? merged : [blankRow()];
    });

    // 2. Reset Step 1 Added-Lots form & go to Step 2 (All List Page)
    setGateLots([]);
    setGateLotInput('');
    setGateLotSelectedPick('');
    setGateItemNameInput('');
    setLotGateListMsg('');
    setLotPoStep(2);
  };

  // Auto-hydrate Lot PO rows from BOM materialId once effectiveMaterials / openPoDbItemCodes finish loading
  useEffect(() => {
    if (poViewMode !== 'lot_po') return;
    if ((effectiveMaterials || []).length === 0 && (openPoDbItemCodes || []).length === 0) return;
    setRows(prev => {
      if (!Array.isArray(prev) || prev.length === 0) return prev;
      let changed = false;
      const next = prev.map(r => {
        if (!r || !r.lotNo || !r.department || r.description || r.itemCode) return r;
        const d = findDesignForLotNo(r.lotNo);
        if (!d) return r;
        let rawBom = d.bom;
        if (typeof rawBom === 'string') {
          try { rawBom = JSON.parse(rawBom); } catch (_) { rawBom = []; }
        }
        if (!Array.isArray(rawBom)) return r;
        const itemNorm = String(r.department || '').trim().toLowerCase();
        const matchingBom = rawBom.find(b =>
          String(b?.status || '').trim().toLowerCase() === 'yes' && (
            String(b?.category || '').trim().toLowerCase() === itemNorm ||
            String(b?.name || '').trim().toLowerCase() === itemNorm ||
            String(b?.accessoryName || '').trim().toLowerCase() === itemNorm
          )
        );
        const targetMatIdUpper = String(matchingBom?.materialId || '').trim().toUpperCase();
        if (!targetMatIdUpper) return r;
        const mappedMat = (effectiveMaterials || []).find(m =>
          String(m.id || '').trim().toUpperCase() === targetMatIdUpper ||
          String(m.itemCode || m.stCode || '').trim().toUpperCase() === targetMatIdUpper
        );
        const mappedCodeUpper = String(mappedMat?.itemCode || mappedMat?.stCode || '').trim().toUpperCase();
        const mappedMatCatLower = String(mappedMat?.category || '').trim().toLowerCase();
        const mappedMatNameLower = String(mappedMat?.name || '').trim().toLowerCase();
        const mappedIc =
          (mappedCodeUpper && (openPoDbItemCodes || []).find(ic => String(ic?.item_code || '').trim().toUpperCase() === mappedCodeUpper)) ||
          (openPoDbItemCodes || []).find(ic =>
            String(ic?.mt_code || '').trim().toUpperCase() === targetMatIdUpper ||
            String(ic?.item_code || '').trim().toUpperCase() === targetMatIdUpper
          ) ||
          (mappedMatNameLower && (openPoDbItemCodes || []).find(ic =>
            String(ic?.item_name || '').trim().toLowerCase() === mappedMatNameLower &&
            (!mappedMatCatLower || String(ic?.category || '').trim().toLowerCase() === mappedMatCatLower)
          )) ||
          null;
        if (!mappedMat && !mappedIc) return r;
        changed = true;
        const mappedCat = String(mappedIc?.category || mappedMat?.category || r.openCategory || '').trim().toUpperCase();
        const mappedPhoto = String(mappedIc?.photo_url || mappedIc?.photoUrl || mappedMat?.imageUrl || mappedMat?.image_url || mappedMat?.photo_url || '').trim();
        return {
          ...r,
          openCategory: mappedCat,
          itemCode: String(mappedIc?.item_code || mappedMat?.itemCode || mappedMat?.stCode || '').trim().toUpperCase(),
          description: String(mappedIc?.item_name || mappedMat?.name || '').trim(),
          photoUrl: getCleanImageUrl(mappedPhoto),
          brand: String(mappedIc?.brand || mappedMat?.brand || r.brand || '').trim(),
          uom: String(mappedIc?.uom || mappedMat?.unit || r.uom || 'PCS').trim().toUpperCase(),
          rate: Number(mappedIc?.rate) || Number(mappedMat?.cost) || r.rate || 0
        };
      });
      return changed ? next : prev;
    });
  }, [poViewMode, effectiveMaterials, openPoDbItemCodes, findDesignForLotNo]);

  const renderLotPoStep1Gatekeeper = () => {
    const typedLotNorm = normalizeLotToken(gateLotInput);
    const liveLotExistingItems = [];
    if (typedLotNorm) {
      const seenLive = new Set();
      poLotMaterialEntries
        .filter(e => e.lotKey === typedLotNorm)
        .forEach(e => {
          const disp = e.itemCategory && e.materialName && e.itemCategory.toLowerCase() !== e.materialName.toLowerCase()
            ? `${e.itemCategory} (${e.materialName})`
            : (e.materialName || e.itemCategory);
          const key = `${e.poNumber.toLowerCase()}||${disp.toLowerCase()}`;
          if (seenLive.has(key)) return;
          seenLive.add(key);
          liveLotExistingItems.push({
            poNumber: e.poNumber,
            label: disp,
            rawPick: e.itemCategory || e.materialName
          });
        });
    }

    return (
      <div className="panel" style={{ width: '100%', boxSizing: 'border-box', padding: '24px', borderRadius: '16px', border: '1.5px solid #93c5fd', background: 'linear-gradient(180deg, #f8fbff 0%, #ffffff 100%)', boxShadow: '0 8px 24px rgba(30, 58, 138, 0.08)' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '18px', paddingBottom: '12px', borderBottom: '1.5px solid #dbeafe' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span style={{ padding: '4px 12px', borderRadius: '8px', background: 'linear-gradient(135deg, #1e3a8a 0%, #172554 100%)', color: '#ffffff', fontSize: '12px', fontWeight: '800' }}>
              STEP 1 / 3 • LOT PO
            </span>
            <span style={{ fontSize: '16px', fontWeight: '800', color: '#0f172a' }}>
              Check Eligibility (Lot No + Item Name)
            </span>
          </div>
          {rows.some(r => String(r.description || '').trim()) && (
            <button
              type="button"
              onClick={() => setLotPoStep(2)}
              style={{ padding: '7px 16px', borderRadius: '8px', border: '1.5px solid #93c5fd', background: '#ffffff', color: '#172554', fontSize: '12.5px', fontWeight: '800', cursor: 'pointer' }}
            >
              View Current PO List ({rows.length}) →
            </button>
          )}
        </div>

        <datalist id="step1-lot-no-list">
          {approvedDesigns.map(d => (
            <option key={d.id} value={String(d.id)}>
              Lot #{d.id}{d.name ? ` — ${d.name}` : ''}
            </option>
          ))}
        </datalist>
        <datalist id="step1-item-names-list">
          {eligMaterialOptions.map(name => (
            <option key={name} value={name} />
          ))}
        </datalist>

        <div style={{ marginBottom: '18px', background: '#ffffff', padding: '16px', borderRadius: '12px', border: '1.5px solid #dbeafe', boxShadow: '0 2px 8px rgba(15, 23, 42, 0.03)' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
            <label className="FormLabel" style={{ margin: 0, fontWeight: '800', fontSize: '12.5px', color: '#0f172a' }}>
              Enter Lot No &amp; Search Item Name *
            </label>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              {gateItemNameInput && (
                <button
                  type="button"
                  onClick={() => setGateItemNameInput('')}
                  style={{ background: 'none', border: 'none', color: '#64748b', fontSize: '11.5px', fontWeight: '700', cursor: 'pointer', padding: '2px 6px' }}
                >
                  ✕ Clear Item
                </button>
              )}
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'minmax(170px, 0.9fr) minmax(240px, 1.3fr) auto', gap: '10px', alignItems: 'center' }}>
            <input
              type="text"
              className="form-input"
              autoComplete="off"
              placeholder="Enter Lot No * (e.g. 62115)"
              value={gateLotInput}
              onChange={e => setGateLotInput(e.target.value)}
              onKeyDown={e => { if (e.key === 'Enter') { e.preventDefault(); handleAddGateLot(); } }}
              style={{ height: '42px', background: '#ffffff', borderColor: '#bfdbfe' }}
            />
            <SmartDropdown
              value={gateItemNameInput}
              onChange={(val) => setGateItemNameInput(val)}
              options={(() => {
                const typedDesign = gateLotInput.trim() ? findDesignForLotNo(gateLotInput) : null;
                let bomList = typedDesign?.bom;
                if (typeof bomList === 'string') {
                  try { bomList = JSON.parse(bomList); } catch (_) { bomList = []; }
                }
                if (Array.isArray(bomList) && bomList.length > 0) {
                  const yesItems = bomList
                    .filter(b => String(b?.status || '').trim().toLowerCase() === 'yes')
                    .map(b => String(b?.name || b?.accessoryName || b?.componentName || b?.description || '').trim())
                    .filter(Boolean);
                  return Array.from(new Set(yesItems)).sort((a, b) => a.localeCompare(b));
                }
                return [];
              })()}
              placeholder={gateLotInput.trim() ? '🔍 Search & Select BOM "Yes" Item Name *...' : 'Enter Lot No first to see BOM Yes items...'}
              inputStyle={{ height: '42px', background: '#ffffff', borderColor: '#bfdbfe', fontWeight: '600' }}
            />
            <button
              type="button"
              onClick={() => handleAddGateLot()}
              style={{ height: '42px', padding: '0 18px', borderRadius: '8px', border: 'none', background: '#1e3a8a', color: '#ffffff', fontWeight: '700', fontSize: '12.5px', cursor: 'pointer', whiteSpace: 'nowrap', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              🔍 Search &amp; Check
            </button>
          </div>

          {typedLotNorm && (() => {
            const typedDesign = findDesignForLotNo(gateLotInput);
            const hasBom = Boolean(typedDesign && Array.isArray(typedDesign.bom) && typedDesign.bom.length > 0);
            if (!hasBom) {
              return (
                <div style={{ marginTop: '10px', padding: '9px 12px', borderRadius: '8px', background: '#fef2f2', border: '1px solid #fecaca', fontSize: '12px', color: '#b91c1c', fontWeight: '800' }}>
                  ❌ BOM is not created for Lot #{gateLotInput.trim().replace(/^(lot\s*#?|#)/i, '')} — PO cannot be generated for this lot.
                </div>
              );
            }
            return (
              <div style={{ marginTop: '10px', padding: '8px 12px', borderRadius: '8px', background: liveLotExistingItems.length > 0 ? '#fff7ed' : '#f0fdf4', border: liveLotExistingItems.length > 0 ? '1px solid #fed7aa' : '1px solid #bbf7d0', fontSize: '12px' }}>
                {liveLotExistingItems.length > 0 ? (
                  <div>
                    <div style={{ fontWeight: '800', color: '#9a3412', marginBottom: '6px' }}>
                      Already Created Items for Lot #{gateLotInput.trim().replace(/^(lot\s*#?|#)/i, '')} ({liveLotExistingItems.length}):
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                      {liveLotExistingItems.map((it, iIdx) => (
                        <span
                          key={iIdx}
                          onClick={() => setGateItemNameInput(it.rawPick)}
                          style={{ cursor: 'pointer', padding: '3px 9px', borderRadius: '6px', background: '#ffffff', border: '1px solid #fdba74', color: '#7c2d12', fontWeight: '700', fontSize: '11.5px' }}
                          title="Click to select this item name"
                        >
                          {it.label} <strong>({it.poNumber})</strong>
                        </span>
                      ))}
                    </div>
                  </div>
                ) : (
                  <span style={{ fontWeight: '700', color: '#15803d' }}>
                    ✓ BOM created ({typedDesign.bom.length} items) • No existing PO items created yet for Lot #{gateLotInput.trim().replace(/^(lot\s*#?|#)/i, '')}.
                  </span>
                )}
              </div>
            );
          })()}
        </div>

        {/* Added Lots & Items Verification — Single Unified Container */}
        <div style={{
          marginBottom: '18px',
          border: '1.5px solid #bfdbfe',
          borderRadius: '14px',
          overflow: 'hidden',
          background: '#ffffff',
          boxShadow: '0 4px 14px rgba(15, 23, 42, 0.05)'
        }}>
          {/* Unified Container Header */}
          <div style={{
            padding: '11px 16px',
            background: 'linear-gradient(135deg, #0f172a 0%, #172554 55%, #1e3a8a 100%)',
            color: '#ffffff',
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: '8px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <span style={{ fontSize: '13px', fontWeight: '800', letterSpacing: '0.02em' }}>
                📦 Checked Materials ({gateLots.length})
              </span>
              {gateLots.length > 0 && (
                <>
                  <span style={{ padding: '2px 9px', borderRadius: '999px', background: '#dcfce7', color: '#166534', fontSize: '11px', fontWeight: '800' }}>
                    ✓ {eligibleGateLots.length} Eligible
                  </span>
                  {blockedGateLots.length > 0 && (
                    <span style={{ padding: '2px 9px', borderRadius: '999px', background: '#fee2e2', color: '#b91c1c', fontSize: '11px', fontWeight: '800' }}>
                      ✗ {blockedGateLots.length} Blocked (Skipped)
                    </span>
                  )}
                </>
              )}
            </div>
            {blockedGateLots.length > 0 && (
              <button
                type="button"
                onClick={() => setGateLots(prev => prev.filter(l => l.checking || (l.eligibility && l.eligibility.isAllowed)))}
                style={{
                  padding: '4px 10px',
                  borderRadius: '6px',
                  border: '1px solid rgba(255,255,255,0.28)',
                  background: 'rgba(255,255,255,0.12)',
                  color: '#ffffff',
                  fontSize: '11px',
                  fontWeight: '700',
                  cursor: 'pointer'
                }}
              >
                ✕ Clear Blocked ({blockedGateLots.length})
              </button>
            )}
          </div>

          {gateLots.length === 0 ? (
            <div style={{ padding: '32px 20px', textAlign: 'center', color: '#64748b', fontSize: '13px', background: '#ffffff' }}>
              Enter <strong>Lot No</strong> and select/add <strong>Item Name</strong> above to check eligibility (1st time allowed, 2nd time blocked), then click <strong>+ Add Eligible Material(s) to PO List</strong>.
            </div>
          ) : (
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                <thead>
                  <tr style={{
                    background: '#eff6ff',
                    borderBottom: '1.5px solid #bfdbfe',
                    color: '#1e3a8a',
                    textAlign: 'left',
                    fontSize: '11px',
                    fontWeight: '800',
                    textTransform: 'uppercase',
                    letterSpacing: '0.05em'
                  }}>
                    <th style={{ padding: '10px 12px', textAlign: 'center', width: '44px' }}>#</th>
                    <th style={{ padding: '10px 12px', whiteSpace: 'nowrap' }}>Lot No</th>
                    <th style={{ padding: '10px 12px' }}>Item Name</th>
                    <th style={{ padding: '10px 12px' }}>Design / Style</th>
                    <th style={{ padding: '10px 12px' }}>Eligibility Status</th>
                    <th style={{ padding: '10px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {gateLots.map((gl, glIdx) => {
                    const elig = gl.eligibility;
                    const isOk = !gl.checking && elig && elig.isAllowed;
                    const isBlocked = !gl.checking && elig && !elig.isAllowed;
                    const rowBg = isOk ? '#f8fffb' : isBlocked ? '#fff8f8' : (glIdx % 2 === 0 ? '#ffffff' : '#f8fafc');
                    const hasExistingList = !gl.checking && elig && Array.isArray(elig.lotCreatedMaterials) && elig.lotCreatedMaterials.length > 0;
                    const showExisting = hasExistingList && Boolean(expandedGateExisting[gl.id]);
                    return (
                      <React.Fragment key={gl.id}>
                        <tr style={{
                          background: rowBg,
                          borderBottom: (isBlocked && approvalTargetGateId === gl.id) || showExisting
                            ? 'none'
                            : (glIdx < gateLots.length - 1 ? '1px solid #e2e8f0' : 'none')
                        }}>
                          <td style={{ padding: '11px 12px', textAlign: 'center', fontWeight: '800', color: '#1e3a8a' }}>
                            {glIdx + 1}
                          </td>
                          <td style={{ padding: '11px 12px', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: '4px' }}>
                              <span style={{ padding: '3px 10px', borderRadius: '7px', background: '#1e3a8a', color: '#ffffff', fontWeight: '800', fontSize: '11.5px', fontFamily: 'monospace' }}>
                                Lot #{gl.lotNo}
                              </span>
                              {lotCuttingQtyMap[String(gl.lotNo || '').trim()] > 0 && (
                                <span style={{ fontSize: '10.5px', fontWeight: '700', color: '#0369a1', background: '#e0f2fe', padding: '1px 7px', borderRadius: '5px', border: '1px solid #bae6fd' }}>
                                  Cut Qty: {Number(lotCuttingQtyMap[String(gl.lotNo || '').trim()]).toLocaleString()} pcs
                                </span>
                              )}
                            </div>
                          </td>
                          <td style={{ padding: '11px 12px' }}>
                            <span style={{ padding: '3px 10px', borderRadius: '7px', background: '#eff6ff', color: '#1e3a8a', border: '1px solid #bfdbfe', fontWeight: '800', fontSize: '11.5px' }}>
                              {gl.itemName}
                            </span>
                          </td>
                          <td style={{ padding: '11px 12px', fontWeight: '700', color: '#0f172a' }}>
                            {gl.design?.name || gl.design?.style || '—'}
                          </td>
                          <td style={{ padding: '11px 12px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                              {gl.checking && (
                                <span style={{ padding: '3px 10px', borderRadius: '999px', background: '#eff6ff', color: '#1e3a8a', border: '1px solid #bfdbfe', fontSize: '11px', fontWeight: '800' }}>
                                  ⏳ Checking...
                                </span>
                              )}
                              {isOk && (
                                <span style={{ padding: '3px 10px', borderRadius: '999px', background: '#dcfce7', color: '#166534', border: '1px solid #86efac', fontSize: '11px', fontWeight: '800' }}>
                                  {elig?.approvedOverride
                                    ? `✓ Approved Override (Prev: ${(elig.existingPoNumbers || []).join(', ')})`
                                    : '✓ Eligible (Allowed)'}
                                </span>
                              )}
                              {isBlocked && (
                                <span style={{ padding: '3px 10px', borderRadius: '999px', background: '#fee2e2', color: '#b91c1c', border: '1px solid #fca5a5', fontSize: '11px', fontWeight: '800' }}>
                                  ✗ Blocked — Already Created ({(elig.existingPoNumbers || []).join(', ')})
                                </span>
                              )}
                              {isBlocked && elig?.approvalStatus === 'pending' && (
                                <span style={{ padding: '3px 9px', borderRadius: '999px', background: '#fef3c7', color: '#92400e', border: '1px solid #fcd34d', fontSize: '11px', fontWeight: '800' }}>
                                  ⏳ Approval Pending
                                </span>
                              )}
                            </div>
                          </td>
                          <td style={{ padding: '11px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'inline-flex', gap: '6px', alignItems: 'center' }}>
                              {hasExistingList && (
                                <button
                                  type="button"
                                  title={showExisting ? 'Hide existing items on this lot' : 'Show existing items on this lot'}
                                  onClick={() => setExpandedGateExisting(prev => ({ ...prev, [gl.id]: !prev[gl.id] }))}
                                  style={{
                                    padding: '4px 10px',
                                    borderRadius: '6px',
                                    border: showExisting ? '1px solid #1e3a8a' : '1px solid #bfdbfe',
                                    background: showExisting ? '#1e3a8a' : '#eff6ff',
                                    color: showExisting ? '#ffffff' : '#1e3a8a',
                                    fontSize: '11px',
                                    fontWeight: '700',
                                    cursor: 'pointer'
                                  }}
                                >
                                  👁️ Existing ({elig.lotCreatedMaterials.length})
                                </button>
                              )}
                              {isBlocked && elig?.approvalStatus !== 'pending' && (
                                <button
                                  type="button"
                                  onClick={() => approvalTargetGateId === gl.id ? setApprovalTargetGateId(null) : openGateApprovalForm(gl)}
                                  style={{ padding: '4px 10px', borderRadius: '6px', border: '1px solid #f59e0b', background: '#fffbeb', color: '#b45309', fontSize: '11px', fontWeight: '800', cursor: 'pointer' }}
                                >
                                  {approvalTargetGateId === gl.id ? 'Close Form' : 'Get Approved'}
                                </button>
                              )}
                              <button type="button" onClick={() => handleRecheckGateLot(gl.id)} style={{ padding: '4px 10px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#1e3a8a', fontSize: '11px', fontWeight: '700', cursor: 'pointer' }}>Re-Check</button>
                              <button type="button" onClick={() => setGateLots(prev => prev.filter(x => x.id !== gl.id))} style={{ padding: '4px 10px', borderRadius: '6px', border: '1px solid #fecaca', background: '#ffffff', color: '#b91c1c', fontSize: '11px', fontWeight: '700', cursor: 'pointer' }}>Remove</button>
                            </div>
                          </td>
                        </tr>

                        {isBlocked && approvalTargetGateId === gl.id && (
                          <tr style={{ background: rowBg, borderBottom: glIdx < gateLots.length - 1 ? '1px solid #e2e8f0' : 'none' }}>
                            <td colSpan={6} style={{ padding: '0 16px 12px 16px' }}>
                              <div style={{ padding: '12px', borderRadius: '8px', background: '#fffbeb', border: '1.5px solid #fcd34d' }}>
                                <div style={{ fontSize: '12px', fontWeight: '800', color: '#92400e', marginBottom: '8px' }}>
                                  Request Approval for Lot #{gl.lotNo} — {gl.itemName}
                                </div>
                                <datalist id="po-approval-depts-list">
                                  {departments.map(dep => (
                                    <option key={dep} value={dep} />
                                  ))}
                                </datalist>
                                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '8px', marginBottom: '8px' }}>
                                  <div>
                                    <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#78350f', marginBottom: '3px' }}>
                                      User Name *
                                    </label>
                                    <input
                                      type="text"
                                      className="form-input"
                                      placeholder="Enter User Name..."
                                      value={gateApprovalUserName}
                                      onChange={e => setGateApprovalUserName(e.target.value)}
                                      style={{ height: '34px', fontSize: '12px', padding: '4px 8px', background: '#fff' }}
                                    />
                                  </div>
                                  <div>
                                    <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#78350f', marginBottom: '3px' }}>
                                      Department *
                                    </label>
                                    <input
                                      type="text"
                                      className="form-input"
                                      list="po-approval-depts-list"
                                      placeholder="Select or enter Department..."
                                      value={gateApprovalDept}
                                      onChange={e => setGateApprovalDept(e.target.value)}
                                      style={{ height: '34px', fontSize: '12px', padding: '4px 8px', background: '#fff' }}
                                    />
                                  </div>
                                  <div style={{ gridColumn: '1 / -1' }}>
                                    <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#78350f', marginBottom: '3px' }}>
                                      Reason *
                                    </label>
                                    <input
                                      type="text"
                                      className="form-input"
                                      placeholder="Enter reason for ordering this item again..."
                                      value={gateApprovalReason}
                                      onChange={e => setGateApprovalReason(e.target.value)}
                                      style={{ height: '34px', fontSize: '12px', padding: '4px 8px', background: '#fff' }}
                                    />
                                  </div>
                                </div>
                                <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                                  <button
                                    type="button"
                                    onClick={() => setApprovalTargetGateId(null)}
                                    style={{ padding: '6px 12px', borderRadius: '6px', border: '1px solid #cbd5e1', background: '#fff', fontSize: '11.5px', fontWeight: '700', cursor: 'pointer' }}
                                  >
                                    Cancel
                                  </button>
                                  <button
                                    type="button"
                                    disabled={submittingGateApproval}
                                    onClick={() => handleSubmitGateLotApproval(gl)}
                                    style={{ padding: '6px 14px', borderRadius: '6px', border: 'none', background: '#d97706', color: '#fff', fontSize: '11.5px', fontWeight: '800', cursor: submittingGateApproval ? 'wait' : 'pointer' }}
                                  >
                                    {submittingGateApproval ? 'Submitting...' : 'Submit Approval Request'}
                                  </button>
                                </div>
                              </div>
                            </td>
                          </tr>
                        )}

                        {showExisting && (
                          <tr style={{ background: rowBg, borderBottom: glIdx < gateLots.length - 1 ? '1px solid #e2e8f0' : 'none' }}>
                            <td colSpan={6} style={{ padding: '0 16px 10px 56px' }}>
                              <div style={{ paddingTop: '6px', borderTop: '1px dashed rgba(148, 163, 184, 0.4)', display: 'flex', flexWrap: 'wrap', gap: '5px', alignItems: 'center', fontSize: '11px', color: '#334155' }}>
                                <span style={{ fontWeight: '800', color: '#1e3a8a' }}>Existing Items on Lot #{gl.lotNo}:</span>
                                {elig.lotCreatedMaterials.map((m, mIdx) => (
                                  <span key={mIdx} style={{ background: '#ffffff', border: '1px solid #cbd5e1', borderRadius: '5px', padding: '2px 7px', fontWeight: '600' }}>
                                    {m.materialName} <strong style={{ color: '#1e3a8a' }}>({m.poNumber})</strong>
                                  </span>
                                ))}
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

        <button
          type="button"
          onClick={handleProceedFromLotGate}
          disabled={!canProceedFromLotGate}
          style={{
            width: '100%',
            padding: '12px 18px',
            borderRadius: '10px',
            border: 'none',
            background: canProceedFromLotGate ? 'linear-gradient(135deg, #0f172a 0%, #172554 55%, #1e3a8a 100%)' : '#cbd5e1',
            color: '#ffffff',
            fontSize: '13.5px',
            fontWeight: '800',
            cursor: canProceedFromLotGate ? 'pointer' : 'not-allowed',
            boxShadow: canProceedFromLotGate ? '0 4px 12px rgba(30, 58, 138, 0.25)' : 'none'
          }}
        >
          {`+ Add ${eligibleGateLots.length} Eligible Material${eligibleGateLots.length === 1 ? '' : 's'} to PO List →`}
          {blockedGateLots.length > 0 ? ` (${blockedGateLots.length} blocked will be skipped)` : ''}
        </button>
      </div>
    );
  };

  // Smart resolution of design from ID, Style, LotNo2, or Name
  const matchedDesign = useMemo(() => {
    if (!selectedDesignId) return null;
    const clean = String(selectedDesignId).trim().toLowerCase();
    const cleanNum = clean.replace(/^(lot\s*#?|#)/i, '').trim();
    return (
      designs.find(d => String(d.id).trim().toLowerCase() === clean) ||
      (cleanNum ? designs.find(d => String(d.id).trim().toLowerCase() === cleanNum) : null) ||
      designs.find(d => String(d.name || '').trim().toLowerCase() === clean) ||
      designs.find(d => String(d.style || '').trim().toLowerCase() === clean) ||
      designs.find(d => String(d.lotNo2 || '').trim().toLowerCase() === clean) ||
      null
    );
  }, [designs, selectedDesignId]);

  const [serverRowDupes, setServerRowDupes] = useState({});
  const lastRowDupAlertRef = useRef('');
  const rowDupTimerRef = useRef(null);

  // Live duplicate check for all rows in the current PO draft: checks (Lot No + Item Name) and (Lot No + Description)
  // Declared after `matchedDesign` so it never hits TDZ during component initialization.
  const duplicatePoRowMatches = useMemo(() => {
    const currentPoNorm = String(poNumber || '').trim().toLowerCase();
    const designLotNorm = normalizeLotToken(matchedDesign?.id || selectedDesignId);
    const byRowIdx = new Map();
    const uniqueDupes = [];
    const seenUnique = new Set();

    (Array.isArray(rows) ? rows : []).forEach((r, idx) => {
      const descRaw = String(r?.description || '').trim();
      const descNorm = normalizeMatToken(descRaw);
      const itemNameRaw = String(r?.department || '').trim();
      const itemNameNorm = normalizeMatToken(itemNameRaw);
      const rowShadeRaw = String(r?.shade || '').trim();
      const rowShadeNorm = rowShadeRaw.toLowerCase().replace(/\s+/g, ' ');
      const rowLotRaw = String(r?.lotNo || '').trim() || String(matchedDesign?.id || selectedDesignId || '').trim();
      const rowLotNorm = normalizeLotToken(rowLotRaw) || designLotNorm;
      if (!rowLotNorm || (!descNorm && !itemNameNorm)) return;
      if (
        (itemNameNorm && poLotApprovalLookup.hasApprovedOverride(rowLotNorm, itemNameRaw)) ||
        (descNorm && poLotApprovalLookup.hasApprovedOverride(rowLotNorm, descRaw))
      ) {
        return;
      }

      const localMatches = poLotMaterialEntries.filter(e =>
        e.lotKey === rowLotNorm &&
        (!currentPoNorm || e.poNumber.toLowerCase() !== currentPoNorm) &&
        String(e.normShade || '') === rowShadeNorm &&
        (
          (itemNameNorm && e.normItemCat && e.normItemCat === itemNameNorm) ||
          (descNorm && e.normMat && e.normMat === descNorm)
        )
      );
      const serverEntry = serverRowDupes[idx];
      const serverMatchNums = (
        serverEntry &&
        normalizeLotToken(serverEntry.lotNo) === rowLotNorm &&
        String(serverEntry.shade || '').trim().toLowerCase().replace(/\s+/g, ' ') === rowShadeNorm &&
        (normalizeMatToken(serverEntry.itemName) === itemNameNorm || normalizeMatToken(serverEntry.description) === descNorm)
      ) ? (serverEntry.existingPoNumbers || []) : [];

      const existingPoNumbers = Array.from(new Set([
        ...localMatches.map(m => m.poNumber),
        ...serverMatchNums
      ]));

      if (existingPoNumbers.length > 0) {
        const baseLabel = itemNameRaw && descRaw
          ? `${itemNameRaw} (${descRaw})`
          : (itemNameRaw || descRaw);
        const displayLabel = rowShadeRaw ? `${baseLabel} [${rowShadeRaw}]` : baseLabel;
        const info = {
          rowIndex: idx,
          lotNo: rowLotRaw.replace(/^(lot\s*#?|#)/i, '').trim() || rowLotNorm,
          materialName: displayLabel,
          existingPoNumbers
        };
        byRowIdx.set(idx, info);
        const key = `${rowLotNorm}||${itemNameNorm}||${descNorm}||${rowShadeNorm}`;
        if (!seenUnique.has(key)) {
          seenUnique.add(key);
          uniqueDupes.push(info);
        }
      }
    });

    return { byRowIdx, list: uniqueDupes };
  }, [rows, selectedDesignId, matchedDesign, poNumber, poLotMaterialEntries, serverRowDupes, normalizeLotToken, normalizeMatToken, poLotApprovalLookup]);

  const checkRowDuplicateAndAlert = useCallback(async (rowIdx, candidateRow) => {
    const rawLot = String(candidateRow?.lotNo || matchedDesign?.id || selectedDesignId || '').trim();
    const cleanLot = rawLot.replace(/^(lot\s*#?|#)/i, '').trim();
    const lotNorm = normalizeLotToken(cleanLot);
    const itemNameRaw = String(candidateRow?.department || '').trim();
    const itemNameNorm = normalizeMatToken(itemNameRaw);
    const descRaw = String(candidateRow?.description || '').trim();
    const descNorm = normalizeMatToken(descRaw);
    const shadeRaw = String(candidateRow?.shade || '').trim();
    const shadeNorm = shadeRaw.toLowerCase().replace(/\s+/g, ' ');
    const currentPoNorm = String(poNumber || '').trim().toLowerCase();

    if (
      !lotNorm ||
      (!itemNameNorm && !descNorm) ||
      (itemNameNorm && poLotApprovalLookup.hasApprovedOverride(lotNorm, itemNameRaw)) ||
      (descNorm && poLotApprovalLookup.hasApprovedOverride(lotNorm, descRaw))
    ) {
      setServerRowDupes(prev => {
        if (!prev[rowIdx]) return prev;
        const next = { ...prev };
        delete next[rowIdx];
        return next;
      });
      return;
    }

    const localMatches = poLotMaterialEntries.filter(e =>
      e.lotKey === lotNorm &&
      (!currentPoNorm || e.poNumber.toLowerCase() !== currentPoNorm) &&
      String(e.normShade || '') === shadeNorm &&
      (
        (itemNameNorm && e.normItemCat && e.normItemCat === itemNameNorm) ||
        (descNorm && e.normMat && e.normMat === descNorm)
      )
    );
    let foundPoNumbers = Array.from(new Set(localMatches.map(m => m.poNumber)));

    try {
      const checkRes = await fetch(`${getBackendUrl()}/api/pos/check-items-eligibility`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          poNumber,
          lotNo: cleanLot,
          designName: matchedDesign ? matchedDesign.name : `Lot #${cleanLot}`,
          items: [{
            department: itemNameRaw,
            name: descRaw,
            description: descRaw,
            shade: shadeRaw,
            lotNo: cleanLot
          }]
        })
      });
      const checkData = await checkRes.json().catch(() => null);
      if (checkRes.ok && checkData && checkData.isAllowed === false && Array.isArray(checkData.duplicates)) {
        const srvPos = checkData.duplicates.flatMap(d => d.existingPoNumbers || []);
        foundPoNumbers = Array.from(new Set([...foundPoNumbers, ...srvPos]));
      }
    } catch (_) { }

    if (foundPoNumbers.length > 0) {
      setServerRowDupes(prev => ({
        ...prev,
        [rowIdx]: {
          lotNo: cleanLot,
          itemName: itemNameRaw,
          description: descRaw,
          shade: shadeRaw,
          existingPoNumbers: foundPoNumbers
        }
      }));
      const label = shadeRaw ? `${itemNameRaw || descRaw} [${shadeRaw}]` : (itemNameRaw || descRaw);
      const alertKey = `${rowIdx}||${lotNorm}||${normalizeMatToken(label)}||${shadeNorm}||${foundPoNumbers.join(',')}`;
      if (lastRowDupAlertRef.current !== alertKey) {
        lastRowDupAlertRef.current = alertKey;
        alert(`⚠ Already Created!\n\nLot #${cleanLot} + "${label}" already has PO: ${foundPoNumbers.join(', ')}`);
      }
    } else {
      setServerRowDupes(prev => {
        if (!prev[rowIdx]) return prev;
        const next = { ...prev };
        delete next[rowIdx];
        return next;
      });
    }
  }, [matchedDesign, selectedDesignId, poNumber, poLotMaterialEntries, normalizeLotToken, normalizeMatToken]);

  const scheduleRowDupCheck = useCallback((rowIdx, candidateRow, immediate = false) => {
    if (rowDupTimerRef.current) clearTimeout(rowDupTimerRef.current);
    if (immediate) {
      checkRowDuplicateAndAlert(rowIdx, candidateRow);
    } else {
      rowDupTimerRef.current = setTimeout(() => {
        checkRowDuplicateAndAlert(rowIdx, candidateRow);
      }, 450);
    }
  }, [checkRowDuplicateAndAlert]);

  useEffect(() => {
    const rawTarget = matchedDesign?.id || selectedDesignId || '';
    const clean = String(rawTarget).trim().replace(/^(lot\s*#?|#)/i, '').trim();
    if (!clean) {
      setLotEligibility(null);
      return;
    }
    setLotCheckInput(clean);
    setLotApprovalMsg('');
    const t = setTimeout(() => {
      checkLotEligibility(clean);
    }, 250);
    return () => clearTimeout(t);
  }, [poMode, selectedDesignId, matchedDesign, checkLotEligibility]);

  // Fetch cutting pieces & auto-fill supervisor whenever lot changes
  useEffect(() => {
    if (!selectedDesignId) {
      setLotCuttingPieces(null);
      setLotSupervisorStatus("");
      setLotResolvedSupervisor("");
      setSupervisorName(prev => (prev === "Not Found" ? "" : prev));
      return;
    }
    const clean = String(selectedDesignId).trim();
    const cleanNum = clean.replace(/^(lot\s*#?|#)/i, '').trim();
    const targetLotId = matchedDesign?.id || cleanNum || clean;
    if (!targetLotId) return;

    const skipSupervisorFill = skipNextAutoSupervisorRef.current;
    skipNextAutoSupervisorRef.current = false;

    const normalizeSup = (val) => {
      const s = String(val || "").trim();
      if (!s || s === "-" || s.toLowerCase() === "n/a" || s.toLowerCase() === "not found" || s.toLowerCase() === "null") {
        return "";
      }
      return s;
    };

    let cancelled = false;
    if (!skipSupervisorFill) {
      setLotSupervisorStatus("loading");
    }

    const timer = setTimeout(async () => {
      try {
        const cuttingRes = await fetch(`${getBackendUrl()}/api/cutting/${encodeURIComponent(targetLotId)}`).catch(() => null);
        const cuttingData = cuttingRes && cuttingRes.ok ? await cuttingRes.json().catch(() => null) : null;

        if (cancelled) return;

        if (cuttingData && cuttingData.rows && cuttingData.rows.length > 0) {
          const headerQty = Number(cuttingData?.header?.cuttingQty ?? cuttingData?.header?.cutting_qty ?? cuttingData?.header?.totalQty) || 0;
          const rowsTotal = cuttingData.rows.reduce((sum, row) => sum + (Number(row.totalPcs) || 0), 0);
          const resolvedQty = headerQty > 0 ? headerQty : rowsTotal;
          setLotCuttingPieces(resolvedQty > 0 ? resolvedQty : null);
        } else {
          const headerQty = Number(cuttingData?.header?.cuttingQty ?? cuttingData?.header?.cutting_qty ?? cuttingData?.header?.totalQty) || 0;
          setLotCuttingPieces(headerQty > 0 ? headerQty : null);
        }

        if (skipSupervisorFill) return;

        let resolvedSupervisor = normalizeSup(
          matchedDesign?.supervisor ||
          matchedDesign?.Supervisor ||
          matchedDesign?.submittedBy ||
          cuttingData?.supervisor ||
          cuttingData?.header?.Supervisor ||
          cuttingData?.submittedBy
        );

        if (!resolvedSupervisor) {
          const controller = new AbortController();
          const abortTimer = setTimeout(() => controller.abort(), 5000);
          try {
            const lotRes = await fetch(`${getBackendUrl()}/api/lot/${encodeURIComponent(targetLotId)}`, {
              signal: controller.signal
            }).catch(() => null);
            const lotData = lotRes && lotRes.ok ? await lotRes.json().catch(() => null) : null;
            if (!cancelled && lotData) {
              resolvedSupervisor = normalizeSup(
                lotData.supervisor ||
                lotData.Supervisor ||
                lotData.submittedBy
              );
            }
          } finally {
            clearTimeout(abortTimer);
          }
        }

        if (cancelled) return;

        if (resolvedSupervisor) {
          setLotResolvedSupervisor(resolvedSupervisor);
          setSupervisorName(resolvedSupervisor);
          setLotSupervisorStatus("found");
        } else {
          setLotResolvedSupervisor("");
          setSupervisorName("Not Found");
          setLotSupervisorStatus("not_found");
        }
      } catch (_) {
        if (!cancelled) {
          setLotCuttingPieces(null);
          if (!skipSupervisorFill) {
            setLotResolvedSupervisor("");
            setSupervisorName("Not Found");
            setLotSupervisorStatus("not_found");
          }
        }
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [selectedDesignId, matchedDesign]);

  const handlePoModeChange = (mode) => {
    setPoMode(mode);
    if (mode === 'normal') {
      setSelectedDesignId('');
      setLotNoEnabled(false);
      setRows([blankRow()]);
      setIsLotDropdown(false);
      setLotCuttingPieces(null);
      setLotSupervisorStatus("");
      setLotResolvedSupervisor("");
      setSupervisorName(prev => (prev === "Not Found" ? "" : prev));
    }
  };

  // Left editor active steps tab state
  const [leftActiveTab, setLeftActiveTab] = useState('specs');


  // Load PO numbers and sheet config
  // Immediately fetch authoritative next unique PO number on mount (and when orderDate year changes)
  useEffect(() => {
    const yr = extractPoYear(orderDate);
    fetch(`${getBackendUrl()}/api/pos/next-number?year=${yr}`)
      .then(r => r.json())
      .then(data => {
        if (data.success && isValidYearPoFormat(data.nextPoNumber, yr)) {
          setPoNumber(prev => {
            const m = String(prev || '').trim().match(/^PO\/(\d{4})\/(\d+)$/i);
            if (!prev || (m && parseInt(m[1], 10) !== yr)) {
              return data.nextPoNumber;
            }
            return prev;
          });
        }
      })
      .catch(() => {
        setPoNumber(prev => {
          const m = String(prev || '').trim().match(/^PO\/(\d{4})\/(\d+)$/i);
          if (m && parseInt(m[1], 10) !== yr) {
            return generateNextPoNumber(availablePONumbers, yr);
          }
          return prev;
        });
      });
  }, [orderDate]);

  useEffect(() => {
    loadAvailablePONumbers();
  }, [pos]);

  async function loadAvailablePONumbers(newlyAddedPoNo = null) {
    try {
      const yr = extractPoYear(orderDate);
      // 1. Fetch server's authoritative next PO number
      let serverNextPo = null;
      try {
        const sRes = await fetch(`${getBackendUrl()}/api/pos/next-number?year=${yr}`);
        const sData = await sRes.json();
        if (sData.success && isValidYearPoFormat(sData.nextPoNumber, yr)) {
          serverNextPo = sData.nextPoNumber;
        }
      } catch (_) { }

      // 2. Fetch only already generated POs from database
      let dbPoNumbers = [];
      try {
        const pRes = await fetch(`${getBackendUrl()}/api/pos`);
        if (pRes.ok) {
          const pData = await pRes.json();
          if (Array.isArray(pData)) {
            dbPoNumbers = pData
              .map(p => (p.poNumber || '').trim())
              .filter(Boolean);
          }
        }
      } catch (_) { }

      // Map local MySQL POs if passed via props
      const localPoNumbers = Array.isArray(pos) ? pos.map(p => (p.poNumber || '').trim()) : [];

      // Combine ONLY already generated PO numbers
      const combined = Array.from(new Set([...dbPoNumbers, ...localPoNumbers].filter(Boolean)));
      if (newlyAddedPoNo && !combined.includes(newlyAddedPoNo.trim())) {
        combined.push(newlyAddedPoNo.trim());
      }

      // Sort properly descending by year & number
      combined.sort((a, b) => poSortValue(b) - poSortValue(a));

      setAvailablePONumbers(combined);
      if (!prefilledPoData) {
        const localNext = generateNextPoNumber(combined, orderDate, poViewMode);
        setPoNumber(poViewMode === 'create' ? (serverNextPo || localNext) : localNext);
      }
    } catch (e) {
      console.warn("Could not load PO numbers list:", e);
    }
  }

  // Keep PO Number isolated per mode (Open PO = PO/..., Lot PO = LOT-PO/..., Shade PO = SHADE-PO/...)
  useEffect(() => {
    if (prefilledPoData) return;
    if (poViewMode === 'create' || poViewMode === 'lot_po' || poViewMode === 'shade_po') {
      const combined = Array.from(new Set([
        ...(Array.isArray(availablePONumbers) ? availablePONumbers : []),
        ...(Array.isArray(pos) ? pos.map(p => (p.poNumber || '').trim()) : [])
      ].filter(Boolean)));
      setPoNumber(generateNextPoNumber(combined, orderDate, poViewMode));
    }
  }, [poViewMode]);

  // Pre-fill PO handler
  useEffect(() => {
    if (prefilledPoData) {
      const data = prefilledPoData;
      setPrefilledPoData(null);
      if (data.supervisorName || data.supervisor || data.Supervisor) {
        skipNextAutoSupervisorRef.current = true;
        setSupervisorName(data.supervisorName || data.supervisor || data.Supervisor);
      }
      setTimeout(() => {
        setSelectedDesignId(data.lotId || '');
        setRows([
          {
            department: "Trims",
            description: data.itemName || "",
            shade: "",
            uom: data.unit || 'PCS',
            qty: data.qty || 0,
            rate: 0
          }
        ]);
      }, 0);
    }
  }, [prefilledPoData, setPrefilledPoData]);

  const handleRegeneratePoNumber = async () => {
    const yr = extractPoYear(orderDate);
    try {
      const res = await fetch(`${getBackendUrl()}/api/pos/next-number?year=${yr}`);
      const data = await res.json();
      if (data.success && isValidYearPoFormat(data.nextPoNumber, yr)) {
        setPoNumber(data.nextPoNumber);
        return;
      }
    } catch (_) { }
    setPoNumber(generateNextPoNumber(availablePONumbers, yr));
  };

  const makeUniquePoNumber = () => {
    handleRegeneratePoNumber();
  };

  // Approved Design autofill mapping
  const handleDesignChange = (designId) => {
    setSelectedDesignId(designId);
    if (!designId) {
      if (poMode === 'lot') setRows([blankRow()]);
      return;
    }
    const design = designs.find(d => String(d.id) === String(designId));
    if (design && (design.supervisor || design.Supervisor || design.submittedBy)) {
      setSupervisorName(design.supervisor || design.Supervisor || design.submittedBy);
    }
    if (poMode === 'lot') {
      if (design && design.bom) {
        const mapped = design.bom
          .filter(item => String(item.status).toLowerCase() === 'yes')
          .map(item => ({
            department: item.category || 'Trims',
            description: item.name + (item.detail ? ` (${item.detail})` : ''),
            brand: design.brand || '',
            shade: '',
            uom: 'PCS',
            qty: 100,
            rate: 0
          }));
        setRows(mapped.length > 0 ? mapped : [blankRow()]);
      }
    }
  };

  // Vendor profiles autofill mapping
  const handleVendorChange = (vendorId) => {
    if (vendorId === '__manual__') {
      setIsManualVendor(true);
      setSelectedVendorId('__manual__');
      setSupplierName("");
      return;
    }
    setIsManualVendor(false);
    setSelectedVendorId(vendorId);
    if (!vendorId) {
      setSupplierName("");
      return;
    }
    const vendor = allVendors.find(v => String(v.id) === String(vendorId) || String(v.name) === String(vendorId));
    if (vendor && vendor.name) {
      setSupplierName(vendor.name);
    } else {
      setSupplierName(vendorId);
    }
  };

  const handleSaveVendorNow = async () => {
    const trimmed = (supplierName || '').trim();
    if (!trimmed) {
      alert('Please enter a vendor name first.');
      return;
    }
    const alreadyExists = allVendors.find(v => (v.name || '').toLowerCase() === trimmed.toLowerCase());
    if (alreadyExists) {
      alert(`Vendor "${alreadyExists.name}" is already in your saved vendor profiles!`);
      setSelectedVendorId(String(alreadyExists.id));
      setIsManualVendor(false);
      return;
    }
    setIsSavingVendor(true);
    const newVendor = {
      id: `V${Date.now().toString().slice(-4)}`,
      name: trimmed,
      email: 'vendor@mohit.com',
      address: 'Factory / Store Location',
      materialsJoined: 'General Accessories'
    };

    try {
      if (typeof onAddVendor === 'function') {
        await onAddVendor(newVendor);
      } else {
        const res = await fetch(`${getBackendUrl()}/api/vendors`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(newVendor)
        });
        if (!res.ok) throw new Error('Server returned ' + res.status);
      }
      setExtraVendors(prev => [...prev, newVendor]);
      setSelectedVendorId(String(newVendor.id));
      setIsManualVendor(false);
      setSaveManualVendorToDb(false);
      alert(`Vendor "${trimmed}" successfully saved to vendor database!`);
    } catch (err) {
      console.error('Save vendor error:', err);
      setExtraVendors(prev => [...prev, newVendor]);
      setSelectedVendorId(String(newVendor.id));
      setIsManualVendor(false);
      alert(`Vendor "${trimmed}" added to session vendor list.`);
    } finally {
      setIsSavingVendor(false);
    }
  };

  // Load custom Sheet row options
  useEffect(() => {
    let mounted = true;
    (async () => {
      try {
        setLoadingSheet(true);
        const data = await fetchSheetRows(SHEET_ID, RANGE_A1, API_KEY);
        if (mounted) setSheetRows(data);
      } catch (err) {
        if (mounted) setSheetError(err?.message || "Failed to load sheet items.");
      } finally {
        if (mounted) setLoadingSheet(false);
      }
    })();
    return () => { mounted = false; };
  }, []);

  useEffect(() => {
    setLocalStorageItem(LOCAL_STORAGE_KEYS.BRAND_ENABLED, brandEnabled);
  }, [brandEnabled]);

  useEffect(() => {
    setLocalStorageItem(LOCAL_STORAGE_KEYS.SHADE_ENABLED, shadeEnabled);
  }, [shadeEnabled]);

  useEffect(() => {
    setLocalStorageItem(LOCAL_STORAGE_KEYS.GST_ENABLED, gstEnabled);
    setLocalStorageItem(LOCAL_STORAGE_KEYS.GST_PERCENTAGE, gstPercentage);
  }, [gstEnabled, gstPercentage]);

  const departments = useMemo(() => {
    const set = new Set([
      ...DEFAULT_DEPARTMENTS,
      ...(customDepartments || []),
      ...sheetRows.map((r) => r.dept).filter(Boolean)
    ]);
    rows.forEach(r => { if (r.department) set.add(r.department); });
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [sheetRows, customDepartments, rows]);

  const eligMaterialOptions = useMemo(() => {
    const set = new Set();
    (Array.isArray(departments) ? departments : []).forEach(d => { if (d) set.add(String(d).trim()); });
    (Array.isArray(materials) ? materials : []).forEach(m => { if (m?.name) set.add(String(m.name).trim()); });
    (Array.isArray(sheetRows) ? sheetRows : []).forEach(r => { if (r?.item) set.add(String(r.item).trim()); });
    (Array.isArray(designs) ? designs : []).forEach(d => {
      (Array.isArray(d?.bom) ? d.bom : []).forEach(b => { if (b?.name) set.add(String(b.name).trim()); });
    });
    (Array.isArray(savedDescriptions) ? savedDescriptions : []).forEach(s => { if (s) set.add(String(s).trim()); });
    poLotMaterialEntries.forEach(e => {
      if (e?.materialName) set.add(String(e.materialName).trim());
      if (e?.itemCategory) set.add(String(e.itemCategory).trim());
    });
    return Array.from(set).filter(Boolean).sort((a, b) => a.localeCompare(b));
  }, [departments, materials, sheetRows, designs, savedDescriptions, poLotMaterialEntries]);

  const handleSaveNewDepartment = (deptNameOverride = null) => {
    const rawVal = deptNameOverride || newDeptInput;
    if (!rawVal || !rawVal.trim()) return;
    const cleaned = rawVal.trim();
    const formatted = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);

    if (!customDepartments.some(d => d.toLowerCase() === formatted.toLowerCase())) {
      const updated = [...customDepartments, formatted];
      setCustomDepartments(updated);
      setLocalStorageItem(LOCAL_STORAGE_KEYS.DEPARTMENTS, updated);
    }

    if (targetRowForDept !== null && targetRowForDept !== undefined && targetRowForDept >= 0) {
      updateRow(targetRowForDept, { department: formatted });
      setShowAddDeptDialog(false);
    } else if (poViewMode === 'lot_po' && lotPoStep === 1) {
      setGateItemNameInput(formatted);
    }

    setNewDeptInput("");
    setTargetRowForDept(null);
  };

  const handleDeleteDepartment = (deptToDelete) => {
    const updated = customDepartments.filter(d => d !== deptToDelete);
    setCustomDepartments(updated);
    setLocalStorageItem(LOCAL_STORAGE_KEYS.DEPARTMENTS, updated);
  };

  const itemsByDept = useMemo(() => {
    const map = new Map();
    sheetRows.forEach(({ dept, item }) => {
      if (!dept || !item) return;
      if (!map.has(dept)) map.set(dept, new Set());
      map.get(dept).add(item);
    });
    const obj = {};
    for (const [k, v] of map.entries()) obj[k] = Array.from(v).sort((a, b) => a.localeCompare(b));
    return obj;
  }, [sheetRows]);

  const totals = useMemo(() => {
    let sub = 0;
    rows.forEach((r) => (sub += (+r.qty || 0) * (+r.rate || 0)));
    const gstAmount = gstEnabled ? (sub * gstPercentage) / 100 : 0;
    const grandTotal = sub + gstAmount;
    return { sub, gstAmount, grandTotal };
  }, [rows, gstEnabled, gstPercentage]);

  const orderDT = toDate(orderDate, orderTime);
  const expectedDT = toDate(expectedDate, expectedTime);
  const leadMs = orderDT && expectedDT ? expectedDT - orderDT : null;
  const leadHuman = humanDuration(leadMs);

  const updateRow = (idx, patch) => {
    setRows(prev => {
      const next = [...prev];
      next[idx] = { ...next[idx], ...patch };
      return next;
    });
    if (patch && (patch.itemCode || patch.description || patch.lotNo)) {
      const matches = findPendingReceivingMatches({
        itemCode: patch.itemCode || '',
        materialName: patch.description || '',
        lotNo: patch.lotNo || ''
      });
      if (matches.length > 0) {
        const label = patch.itemCode
          ? `${patch.itemCode}${patch.description ? ` (${patch.description})` : ''}`
          : (patch.description || `Lot #${patch.lotNo}`);
        setPendingAlertModal({
          title: `Pending Order Receiving for ${label}`,
          subtitle: 'An open Purchase Order already exists for this material/lot and has not been fully received yet:',
          matches
        });
      }
    }
  };

  const addRow = () => setRows(prev => [...prev, blankRow()]);

  const removeRow = (idx) =>
    setRows(prev => (prev.length === 1 ? [blankRow()] : prev.filter((_, i) => i !== idx)));

  const validate = () => {
    const errs = [];
    if (!poNumber.trim()) errs.push("PO Number is required.");
    if (!supplierName.trim()) errs.push("Supplier Name is required.");
    if (!orderDate) errs.push("Order Date is required.");

    let hasValidLine = false;
    for (let i = 0; i < rows.length; i++) {
      const r = rows[i];
      if (r.department && r.description && r.uom && (+r.qty || 0) > 0) {
        hasValidLine = true;
      }
    }
    if (!hasValidLine) errs.push("At least one complete line item (Department, Description, UOM, and Qty > 0) is required.");
    if (orderDT && expectedDT && expectedDT < orderDT)
      errs.push("Expected Material Date/Time cannot be before Order Date/Time.");

    return errs;
  };

  const cleanSupervisorValue = (val) => {
    const trimmed = String(val || '').trim();
    return !trimmed || trimmed.toLowerCase() === 'not found' ? '' : trimmed;
  };

  const makePayload = () => ({
    meta: {
      poNumber,
      lotNo: selectedDesignId || null,
      designId: selectedDesignId || null,
      designName: matchedDesign ? matchedDesign.name : (selectedDesignId ? `Lot #${selectedDesignId}` : null),
      poMode,
      poViewMode,
      orderDate: orderDate || null,
      orderTime: orderTime || null,
      expectedDate: expectedDate || null,
      expectedTime: expectedTime || null,
      supervisorName: cleanSupervisorValue(supervisorName) || null,
      orderDateTimeISO: orderDT ? orderDT.toISOString() : null,
      expectedDateTimeISO: expectedDT ? expectedDT.toISOString() : null,
      leadTimeMs: leadMs,
      leadTimeHuman: leadHuman || null,
      requisitionRaisedBy: requisitionRaisedBy || null,
      preparedBy: preparedBy || null,
      approvedBy: approvedBy || null,
      remarks: remarks || "",
      createdAt: new Date().toISOString(),
      brandEnabled,
      shadeEnabled,
      gstEnabled,
      gstPercentage: gstEnabled ? gstPercentage : 0,
    },
    supplierName,
    // supplierAddress,
    // supplierEmail,
    // supplierPhone,
    rows: rows.map((r, i) => {
      const st = getOpenPoItemStats(r.openCategory || r.department, r.description, r.brand, r.itemCode);
      const stCode = String(r.itemCode || st.itemCode || '').trim().toUpperCase();
      return {
        line: i + 1,
        department: r.department,
        openCategory: String(r.openCategory || r.department || '').trim().toUpperCase(),
        itemCode: stCode,
        mappedItemName: r.description || '',
        photoUrl: r.photoUrl || st.photoUrl || '',
        description: r.lotNo ? `${r.description} [Lot #${String(r.lotNo).trim()}]` : r.description,
        lotNo: (r.lotNo || "").trim(),
        brand: r.brand || "",
        shade: r.shade || "",
        inStock: st.inStock,
        virtualAllotment: st.virtualAllotment,
        balance: st.netBalance,
        virtualLots: st.virtualLots || [],
        uom: r.uom,
        qty: +r.qty || 0,
        rate: +r.rate || 0,
        amount: (+r.qty || 0) * (+r.rate || 0),
      };
    }),
    totals,
  });

  const resetForm = async () => {
    const resetDate = todayISO();
    const yr = extractPoYear(resetDate);
    try {
      const res = await fetch(`${getBackendUrl()}/api/pos/next-number?year=${yr}`);
      const data = await res.json();
      if (data.success && isValidYearPoFormat(data.nextPoNumber, yr)) {
        setPoNumber(data.nextPoNumber);
      } else {
        setPoNumber(generateNextPoNumber(availablePONumbers, yr));
      }
    } catch (_) {
      setPoNumber(generateNextPoNumber(availablePONumbers, yr));
    }
    setOrderDate(resetDate);
    setOrderTime(nowTime());
    setExpectedDate("");
    setExpectedTime("");
    setSupplierName("");
    setSelectedVendorId("");
    setIsManualVendor(false);
    setSaveManualVendorToDb(false);
    setRows([blankRow()]);
    setSelectedDesignId("");
    setIsLotDropdown(false);
    setLotCuttingPieces(null);
    setShowLotBomTable(false);
    setPoMode(allowAgainstLotPo ? "lot" : "normal");
    setSupervisorName("");
    setLotSupervisorStatus("");
    setLotResolvedSupervisor("");
    setRequisitionRaisedBy("");
    setPreparedBy("");
    setApprovedBy("");
    setRemarks("");
  };

  // Saved names refreshers
  const refreshSavedNames = () => {
    setSavedRequisitionNames(getLocalStorageItem(LOCAL_STORAGE_KEYS.REQUISITION_NAMES, DEFAULT_REQUISITION_NAMES));
    setSavedPreparedNames(getLocalStorageItem(LOCAL_STORAGE_KEYS.PREPARED_NAMES, DEFAULT_PREPARED_NAMES));
    setSavedApprovedNames(getLocalStorageItem(LOCAL_STORAGE_KEYS.APPROVED_NAMES, DEFAULT_APPROVED_NAMES));
  };

  function handleOpenSignatureModal(po) {
    if (!po) return;
    setEditingPoSignatures(po);
    setEditSigSup(po.supervisorName || po.supervisor || po.Supervisor || "");
    setEditSigRaised(po.requisitionRaisedBy || "");
    setEditSigPrep(po.preparedBy || "");
    setEditSigApp(po.approvedBy || "");
  }

  async function handleSaveSignatures() {
    if (!editingPoSignatures) return;
    setIsSavingSignatures(true);
    const targetId = editingPoSignatures.id || editingPoSignatures.poNumber;
    try {
      const res = await fetch(`${getBackendUrl()}/api/pos/${encodeURIComponent(targetId)}/signatures`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          supervisorName: editSigSup.trim(),
          requisitionRaisedBy: editSigRaised.trim(),
          preparedBy: editSigPrep.trim(),
          approvedBy: editSigApp.trim()
        })
      });
      if (res.ok) {
        editingPoSignatures.supervisorName = editSigSup.trim();
        editingPoSignatures.supervisor = editSigSup.trim();
        editingPoSignatures.requisitionRaisedBy = editSigRaised.trim();
        editingPoSignatures.preparedBy = editSigPrep.trim();
        editingPoSignatures.approvedBy = editSigApp.trim();

        setLivePOs(prev => prev.map(p => {
          if (p.id === editingPoSignatures.id || p.poNumber === editingPoSignatures.poNumber) {
            return {
              ...p,
              supervisorName: editSigSup.trim(),
              supervisor: editSigSup.trim(),
              requisitionRaisedBy: editSigRaised.trim(),
              preparedBy: editSigPrep.trim(),
              approvedBy: editSigApp.trim()
            };
          }
          return p;
        }));

        setEditingPoSignatures(null);
      } else {
        alert("Failed to update signatures in database.");
      }
    } catch (err) {
      console.error("Failed to update signatures:", err);
      alert("Error saving signatures: " + err.message);
    } finally {
      setIsSavingSignatures(false);
    }
  }

  function handleOpenScanModal(po) {
    if (!po) return;
    setEditingPoScans(po);
    setEditScanGate(po.gate_scanned || "");
    setEditScanMaterial(po.material_scanned || "");
    setEditScanStore(po.store_scanned || "");
  }

  async function handleSaveScans() {
    if (!editingPoScans) return;
    setIsSavingScans(true);
    const targetId = editingPoScans.id || editingPoScans.poNumber;
    try {
      const res = await fetch(`${getBackendUrl()}/api/pos/${encodeURIComponent(targetId)}/scans`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          gate_scanned: editScanGate.trim(),
          material_scanned: editScanMaterial.trim(),
          store_scanned: editScanStore.trim()
        })
      });
      const data = await res.json().catch(() => ({}));
      if (res.ok && data.success) {
        const updatedPo = data.po || {};
        setLivePOs(prev => prev.map(p => {
          if (p.id === editingPoScans.id || p.poNumber === editingPoScans.poNumber) {
            return {
              ...p,
              gate_scanned: updatedPo.gate_scanned ?? editScanGate.trim(),
              gate_scanned_at: updatedPo.gate_scanned_at ?? p.gate_scanned_at ?? '',
              material_scanned: updatedPo.material_scanned ?? editScanMaterial.trim(),
              material_scanned_at: updatedPo.material_scanned_at ?? p.material_scanned_at ?? '',
              store_scanned: updatedPo.store_scanned ?? editScanStore.trim(),
              store_scanned_at: updatedPo.store_scanned_at ?? p.store_scanned_at ?? ''
            };
          }
          return p;
        }));
        setEditingPoScans(null);
        fetchLivePOs();
      } else {
        alert(data.error || "Failed to update scanning details in database.");
      }
    } catch (err) {
      console.error("Failed to update scanning details:", err);
      alert("Error saving scanning details: " + err.message);
    } finally {
      setIsSavingScans(false);
    }
  }

  // Google Sheets & Database load handler
  const handleLoadPO = async () => {
    if (!searchPoNumber.trim()) return setLoadError("Please enter a PO number");
    setIsLoadingPO(true);
    setLoadError("");
    const targetPoNum = searchPoNumber.trim();
    try {
      // 1. Try local database first
      let loadedFromLocal = false;
      try {
        const backendUrl = getBackendUrl();
        const res = await fetch(`${backendUrl}/api/pos/${encodeURIComponent(targetPoNum)}`);
        if (res.ok) {
          const po = await res.json();
          if (po) {
            handleRegeneratePoNumber();
            const vName = po.vendorName || "";
            setSupplierName(vName);
            const matchedVendor = allVendors.find(v => (v.name || '').toLowerCase() === vName.toLowerCase() || String(v.id) === String(vName));
            if (matchedVendor) {
              setSelectedVendorId(String(matchedVendor.id));
              setIsManualVendor(false);
            } else if (vName) {
              setSelectedVendorId('__manual__');
              setIsManualVendor(true);
            } else {
              setSelectedVendorId('');
              setIsManualVendor(false);
            }

            if (po.date) {
              const parts = po.date.split(' ');
              setOrderDate(parts[0]);
              if (parts[1]) setOrderTime(parts[1].slice(0, 5));
            }
            if (po.deliveryDate) {
              const dparts = po.deliveryDate.split(' ');
              setExpectedDate(dparts[0]);
              if (dparts[1]) setExpectedTime(dparts[1].slice(0, 5));
            }

            if (po.remarks) setRemarks(po.remarks);
            if (po.requisitionRaisedBy) setRequisitionRaisedBy(po.requisitionRaisedBy);
            if (po.preparedBy) setPreparedBy(po.preparedBy);
            if (po.approvedBy) setApprovedBy(po.approvedBy);
            if (po.supervisorName || po.supervisor || po.Supervisor) {
              setSupervisorName(po.supervisorName || po.supervisor || po.Supervisor);
            }

            if (po.tax !== undefined && po.tax !== null) {
              setGstEnabled(parseFloat(po.tax) > 0);
              if (po.taxRate) setGstPercentage(parseFloat(po.taxRate));
            }

            let poRows = [];
            if (Array.isArray(po.items)) {
              poRows = po.items;
            } else if (typeof po.items === 'string') {
              try { poRows = JSON.parse(po.items); } catch (_) { poRows = []; }
            }

            if (poRows.length > 0) {
              setRows(poRows.map((item, idx) => {
                const isMySQL = item.name !== undefined;
                const desc = isMySQL ? (item.name || "") : (item.description || item.item || "");

                // Find matching department from sheetRows by looking up description
                let dept = "";
                if (desc) {
                  const matched = sheetRows.find(r => r.item && r.item.toLowerCase().trim() === desc.toLowerCase().trim());
                  if (matched) {
                    dept = matched.dept || "";
                  }
                }
                if (!dept) {
                  dept = item.department || item.dept || "Trims";
                }

                return {
                  line: item.line || (idx + 1),
                  department: dept,
                  description: desc,
                  brand: item.brand || "",
                  shade: item.shade || (isMySQL && item.description && item.name !== item.description ? item.description : "") || "",
                  uom: isMySQL ? (item.unit || "PCS") : (item.uom || item.unit || "PCS"),
                  qty: parseFloat(isMySQL ? item.qty : (item.qty || item.quantity)) || 0,
                  rate: parseFloat(isMySQL ? item.price : (item.rate || item.price)) || 0
                };
              }));
              if (poRows.some(r => r.brand)) {
                setBrandEnabled(true);
                setLocalStorageItem(LOCAL_STORAGE_KEYS.BRAND_ENABLED, true);
              }
            }

            loadedFromLocal = true;
            setLocalStorageItem(LOCAL_STORAGE_KEYS.LAST_PO_NUMBER, targetPoNum);
            alert(`Successfully loaded PO ${targetPoNum} into active editor.`);
            setShowLoadDialog(false);
          }
        }
      } catch (localErr) {
        console.warn("Failed to load PO from local database:", localErr);
      }

      // 2. Fallback to Google Sheets if local DB fetch didn't load it
      if (!loadedFromLocal) {
        const poData = await fetchPODataByNumber(targetPoNum, SHEET_ID, API_KEY);
        if (poData && poData.length > 0) {
          handleRegeneratePoNumber();
          const loadedRows = poData.map((item, idx) => ({
            line: idx + 1,
            department: item.department || "Trims",
            description: item.description || "",
            shade: "",
            uom: item.uom || "PCS",
            qty: item.qty || 0,
            rate: item.rate || 0
          }));
          setRows(loadedRows);
          setLocalStorageItem(LOCAL_STORAGE_KEYS.LAST_PO_NUMBER, targetPoNum);
          alert(`Successfully loaded PO ${targetPoNum} from sheets.`);
          setShowLoadDialog(false);
        } else {
          setLoadError(`PO ${targetPoNum} not found in database or Google Sheets.`);
        }
      }
    } catch (err) {
      setLoadError("Failed to load PO: " + err.message);
    } finally {
      setIsLoadingPO(false);
    }
  };

  // Submit and issue handler (Local MySQL save + Sheets sync + PDF download)
  const handleConfirmSubmit = async () => {
    const errs = validate();
    if (errs.length) return alert("Please check inputs:\n\n" + errs.join("\n"));

    if (!requisitionRaisedBy.trim()) return alert("Requisition Raised By is required.");
    if (!preparedBy.trim()) return alert("Prepared By is required.");
    if (!approvedBy.trim()) return alert("Authorized By is required.");

    if (duplicatePoRowMatches.list.length > 0) {
      const summary = duplicatePoRowMatches.list
        .map(d => `• Lot #${d.lotNo} + "${d.materialName}" (${d.existingPoNumbers.join(', ')})`)
        .join('\n');
      return alert(`Already Created!\n\nA PO already exists for the same Lot No & Material Name:\n${summary}`);
    }

    setIsSubmitting(true);
    setShowSupervisorDialog(false);

    try {
      const payload = makePayload();
      const existingPoSet = new Set([
        ...(Array.isArray(availablePONumbers) ? availablePONumbers : []),
        ...(Array.isArray(pos) ? pos.map(p => p.poNumber) : [])
      ].map(s => String(s || '').trim().toUpperCase()).filter(Boolean));
      if (existingPoSet.has(String(payload.meta.poNumber || '').trim().toUpperCase())) {
        const safeNext = generateNextPoNumber(Array.from(existingPoSet), orderDate, poViewMode);
        payload.meta.poNumber = safeNext;
        setPoNumber(safeNext);
      }

      // Save locally to MySQL Database via Parent App Handler
      const mappedItemsForMySQL = payload.rows.map(r => ({
        line: r.line,
        department: r.department || 'Trims',
        category: r.openCategory || r.department || 'TRIMS',
        itemCode: r.itemCode || '',
        stCode: r.itemCode || '',
        photoUrl: r.photoUrl || '',
        bomItemName: r.department || '',
        mappedItemName: r.mappedItemName || r.description || '',
        name: r.description,
        description: r.description,
        lotNo: r.lotNo || '',
        brand: r.brand || '',
        shade: r.shade || '',
        inStock: Number(r.inStock) || 0,
        virtualAllotment: Number(r.virtualAllotment) || 0,
        balance: Number(r.balance) || 0,
        virtualLots: Array.isArray(r.virtualLots) ? r.virtualLots : [],
        qty: r.qty,
        rate: r.rate,
        price: r.rate,
        unit: r.uom,
        uom: r.uom,
        amount: (r.qty || 0) * (r.rate || 0)
      }));
      const balanceSheetSnapshot = mappedItemsForMySQL.map(it => ({
        line: it.line,
        lotNo: it.lotNo,
        stId: it.itemCode,
        itemCode: it.itemCode,
        photoUrl: it.photoUrl || '',
        category: it.category,
        bomItemName: it.bomItemName,
        mappedItemName: it.mappedItemName,
        brand: it.brand,
        shade: it.shade,
        inStock: it.inStock,
        virtualAllotment: it.virtualAllotment,
        balance: it.balance,
        virtualLots: it.virtualLots,
        qty: it.qty,
        uom: it.uom,
        rate: it.rate,
        amount: it.amount
      }));
      const inStockTotal = balanceSheetSnapshot.reduce((s, r) => s + (Number(r.inStock) || 0), 0);
      const virtualAllotmentTotal = balanceSheetSnapshot.reduce((s, r) => s + (Number(r.virtualAllotment) || 0), 0);
      const balanceTotal = Math.round((inStockTotal - virtualAllotmentTotal) * 100) / 100;
      const rowLotNos = Array.from(new Set(payload.rows.map(r => String(r.lotNo || '').trim()).filter(Boolean)));
      const effectiveLotNo = selectedDesignId || (rowLotNos.length > 0 ? rowLotNos.join(', ') : '');

      // Verify on backend against latest MySQL POs before committing
      try {
        const checkRes = await fetch(`${getBackendUrl()}/api/pos/check-items-eligibility`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            poNumber: payload.meta.poNumber,
            lotNo: effectiveLotNo,
            designName: matchedDesign ? matchedDesign.name : (selectedDesignId ? `Lot #${selectedDesignId}` : 'Custom PO'),
            items: mappedItemsForMySQL
          })
        });
        const checkData = await checkRes.json().catch(() => null);
        if (checkRes.ok && checkData && checkData.isAllowed === false && Array.isArray(checkData.duplicates) && checkData.duplicates.length > 0) {
          const summary = checkData.duplicates
            .map(d => `• Lot #${d.lotNo} + "${d.materialName}" (${d.existingPoNumbers.join(', ')})`)
            .join('\n');
          alert(`Already Created!\n\nA PO already exists for the same Lot No & Material Name:\n${summary}`);
          setIsSubmitting(false);
          return;
        }
      } catch (_) { }

      const formattedOrderDate = orderDate
        ? (orderDate.includes('-') ? orderDate.split('-').reverse().join('/') : orderDate) + (orderTime ? ` ${orderTime.slice(0, 5)}` : '')
        : (new Date().toLocaleDateString('en-GB') + ' ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }));

      const formattedDeliveryDate = expectedDate
        ? (expectedDate.includes('-') ? expectedDate.split('-').reverse().join('/') : expectedDate)
        : '';

      const mySqlPo = {
        id: `PO${Math.floor(1000 + Math.random() * 9000)}`,
        poNumber: payload.meta.poNumber,
        vendorName: payload.supplierName,
        // vendorEmail: payload.supplierEmail,
        // vendorAddress: payload.supplierAddress,
        designName: matchedDesign ? matchedDesign.name : (selectedDesignId ? `Lot #${selectedDesignId}` : 'Custom PO'),
        designCategory: matchedDesign ? (matchedDesign.category || 'General') : (effectiveLotNo ? 'Lot Order' : 'N/A'),
        lotNo: effectiveLotNo,
        lot_nos: rowLotNos.join(', ') || effectiveLotNo,
        in_stock_total: inStockTotal,
        virtual_allotment_total: virtualAllotmentTotal,
        balance_total: balanceTotal,
        balance_sheet_json: balanceSheetSnapshot,
        items: mappedItemsForMySQL,
        subtotal: totals.sub,
        taxRate: gstPercentage,
        tax: totals.gstAmount,
        total: totals.grandTotal,
        date: formattedOrderDate,
        deliveryDate: formattedDeliveryDate,
        status: 'Sent to Vendor',
        supervisorName: cleanSupervisorValue(supervisorName) || cleanSupervisorValue(payload.meta?.supervisorName),
        supervisor: cleanSupervisorValue(supervisorName) || cleanSupervisorValue(payload.meta?.supervisorName),
        requisitionRaisedBy: (requisitionRaisedBy || payload.meta?.requisitionRaisedBy || '').trim(),
        preparedBy: (preparedBy || payload.meta?.preparedBy || '').trim(),
        approvedBy: (approvedBy || payload.meta?.approvedBy || '').trim(),
        remarks: (remarks || payload.meta?.remarks || '').trim()
      };

      // Call parent MySQL database sync callback
      await onAddPO(mySqlPo);
      setLivePOs(prev => {
        const filtered = prev.filter(p => p.poNumber !== mySqlPo.poNumber && p.id !== mySqlPo.id);
        return [mySqlPo, ...filtered];
      });
      if (selectedDesignId && String(selectedDesignId).trim()) {
        checkLotEligibility(selectedDesignId);
      }

      // Auto-save manual vendor if requested
      if (isManualVendor && saveManualVendorToDb && payload.supplierName?.trim()) {
        const vTrim = payload.supplierName.trim();
        const exists = allVendors.some(v => (v.name || '').toLowerCase() === vTrim.toLowerCase());
        if (!exists) {
          const newV = {
            id: `V${Date.now().toString().slice(-4)}`,
            name: vTrim,
            email: 'vendor@mohit.com',
            address: 'Factory / Store Location',
            materialsJoined: 'General Accessories'
          };
          if (typeof onAddVendor === 'function') {
            onAddVendor(newV);
          } else {
            fetch(`${getBackendUrl()}/api/vendors`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify(newV)
            }).catch(() => { });
          }
          setExtraVendors(prev => [...prev, newV]);
        }
      }

      // Sheets Sync
      try {
        await postPOToSheet(WEB_APP_BASE, payload);
      } catch (sheetsErr) {
        console.warn("Failed Sheets backup sync:", sheetsErr);
      }

      // Generate local scanner QR code URLs using local server address
      const systemBaseUrl = await resolveLocalSystemUrl();
      const { gateUrl, recvUrl, storeUrl } = buildPoQrUrls({
        base: systemBaseUrl || WEB_APP_BASE,
        poNo: payload.meta.poNumber,
        orderDate: payload.meta.orderDate,
        expectedDate: payload.meta.expectedDate,
        supervisorName: cleanSupervisorValue(supervisorName) || preparedBy || approvedBy,
      });

      const [gateQR, recvQR, storeQR, preloadedRows] = await Promise.all([
        toDataURL_QR(gateUrl, 320),
        toDataURL_QR(recvUrl, 320),
        toDataURL_QR(storeUrl, 320),
        preloadPdfRowPhotos(payload.rows),
      ]);
      payload.rows = preloadedRows;

      const doc = generatePurchaseOrderPDF({
        payload,
        options: {
          qrGateImage: gateQR,
          qrRecvImage: recvQR,
          qrStoreImage: storeQR,
          qrSide: 96,
          brandEnabled,
          shadeEnabled,
          gstEnabled,
          gstPercentage: gstEnabled ? gstPercentage : 0
        },
      });

      downloadPdfBlob(doc, `${payload.meta.poNumber}.pdf`);
      alert(`PO ${payload.meta.poNumber} has been successfully issued & stored in local MySQL database!`);
      resetForm();
      setLotPoStep(1);
      setShadePoStep(1);
      setShadeResetKey(k => k + 1);
      setGateLots([]);
      setGateLotInput('');
      setGateSupplierName('');
      setGateSelectedVendorId('');
      loadAvailablePONumbers(payload.meta.poNumber);
    } catch (e) {
      alert("Submission error: " + e.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDownloadPdfPreview = async () => {
    const payload = makePayload();

    const systemBaseUrl = await resolveLocalSystemUrl().catch(() => '');
    const { gateUrl, recvUrl, storeUrl } = buildPoQrUrls({
      base: systemBaseUrl || WEB_APP_BASE,
      poNo: payload.meta?.poNumber || poNumber,
      orderDate: payload.meta?.orderDate || orderDate,
      expectedDate: payload.meta?.expectedDate || expectedDate,
      supervisorName: cleanSupervisorValue(supervisorName) || preparedBy || approvedBy,
    });

    const [gateQR, recvQR, storeQR] = await Promise.all([
      toDataURL_QR(gateUrl, 240).catch(() => null),
      toDataURL_QR(recvUrl, 240).catch(() => null),
      toDataURL_QR(storeUrl, 240).catch(() => null),
    ]);

    setPdfPreviewUrl('html-bill-preview');
    setPdfPreviewMeta({
      poNumber: payload.meta?.poNumber || poNumber,
      supplierName: payload.supplierName || supplierName || '—',
      itemCount: (payload.rows || []).length,
      grandTotal: fmtMoney(totals.grandTotal),
      payload,
      totals,
      qrImages: { gateQR, recvQR, storeQR }
    });
  };

  return (
    <div className="page-container" style={{ padding: '0 0 40px 0' }}>
      <style>{`
        .po-split-layout {
          display: grid;
          grid-template-columns: minmax(0, 1fr);
          gap: 28px;
          align-items: start;
          width: 100%;
          max-width: 100%;
        }
        .po-right-pane {
          min-width: 0;
          width: 100%;
          max-width: 100%;
        }
        .open-po-identity-grid {
          display: grid;
          grid-template-columns: 145px 170px minmax(220px, 1.5fr) minmax(150px, 1fr);
          gap: 12px;
          flex: 1;
          min-width: 0;
        }
        .open-po-metrics-grid {
          display: grid;
          grid-template-columns: repeat(6, minmax(0, 1fr));
          gap: 12px;
          align-items: stretch;
        }
        .open-po-summary-grid {
          display: grid;
          grid-template-columns: repeat(5, minmax(0, 1fr));
          gap: 12px;
        }
        @keyframes openPoSpin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        @media (max-width: 1120px) {
          .open-po-identity-grid {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
          .open-po-metrics-grid {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }
          .open-po-summary-grid {
            grid-template-columns: repeat(3, minmax(0, 1fr));
          }
        }
        @media (max-width: 640px) {
          .open-po-identity-grid,
          .open-po-metrics-grid,
          .open-po-summary-grid {
            grid-template-columns: 1fr;
          }
        }
        .po-dropdown-card {
          background: #ffffff !important;
        }
        body.dark-theme .po-dropdown-card {
          background: #131924 !important;
        }
        .po-grid-2 {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 12px;
        }
        .po-grid-3 {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 12px;
        }
        .lot-step1-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 18px;
        }
        .lot-step3-grid {
          display: grid;
          grid-template-columns: 1.35fr 1fr;
          gap: 20px;
          align-items: stretch;
        }
        .lot-sig-fields-grid {
          display: grid;
          grid-template-columns: repeat(2, minmax(0, 1fr));
          gap: 16px;
        }
        .lot-summary-strip {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 12px;
        }
        @media (max-width: 960px) {
          .lot-step1-grid,
          .lot-step3-grid,
          .lot-sig-fields-grid {
            grid-template-columns: 1fr;
          }
          .lot-summary-strip {
            grid-template-columns: repeat(2, minmax(0, 1fr));
          }
        }
        .step-tabs {
          display: flex;
          background: var(--bg-primary, #f8fafc);
          padding: 6px;
          border-radius: 14px;
          margin-bottom: 24px;
          gap: 6px;
          border: 1px solid var(--border-color, #e2e8f0);
        }
        .step-tab {
          flex: 1;
          display: flex;
          align-items: center;
          justify-content: center;
          gap: 8px;
          text-align: center;
          padding: 10px 14px;
          font-size: 12px;
          font-weight: 700;
          color: var(--text-muted, #64748b);
          cursor: pointer;
          border-radius: 10px;
          border: none;
          background: transparent;
          transition: all 0.25s cubic-bezier(0.4, 0, 0.2, 1);
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }
        .step-tab:hover {
          color: var(--text-main, #0f172a);
          background: rgba(99, 102, 241, 0.05);
        }
        .step-tab.active {
          color: #ffffff;
          background: var(--accent-color, #6366f1);
          box-shadow: 0 4px 12px rgba(99, 102, 241, 0.2);
        }
        .preset-row {
          display: flex;
          gap: 8px;
          margin-top: 8px;
        }
        .preset-pill {
          padding: 6px 12px;
          border-radius: 20px;
          border: 1px solid var(--border-color);
          background: var(--bg-primary);
          color: var(--text-muted);
          font-size: 11px;
          font-weight: 700;
          cursor: pointer;
          transition: all 0.2s;
        }
        .preset-pill:hover {
          color: var(--text-main);
          border-color: var(--text-main);
        }
        .preset-pill.active {
          background: var(--accent-color);
          color: #fff;
          border-color: var(--accent-color);
        }
        .required-field {
          border-color: var(--danger) !important;
        }
        .FormLabel {
          font-size: 10px;
          font-weight: 800;
          color: var(--text-muted);
          margin-bottom: 6px;
          display: block;
          text-transform: uppercase;
          letter-spacing: 0.08em;
        }
        .po-input-group {
          display: flex;
          gap: 8px;
          width: 100%;
        }

        /* WYSIWYG Paper Document Preview styling */
        .po-document-paper {
          background: #ffffff;
          border: 1px solid var(--border-color, #e2e8f0);
          border-radius: 20px;
          box-shadow: 0 20px 40px -10px rgba(15, 23, 42, 0.08), 0 8px 16px -8px rgba(15, 23, 42, 0.04);
          padding: 28px;
          min-height: 700px;
          min-width: 0;
          width: 100%;
          max-width: 100%;
          box-sizing: border-box;
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          position: relative;
          transition: all 0.3s ease;
        }
        .paper-header {
          display: flex;
          justify-content: space-between;
          align-items: center;
          border-bottom: 2px solid var(--text-main, #0f172a);
          padding-bottom: 14px;
          margin-bottom: 20px;
        }
        .paper-company-title {
          font-size: 20px;
          font-weight: 800;
          color: var(--text-main, #0f172a);
          letter-spacing: 0.02em;
        }
        .paper-po-badge {
          background: var(--accent-light, rgba(99, 102, 241, 0.08));
          color: var(--accent-color, #6366f1);
          font-size: 13px;
          font-weight: 800;
          padding: 4px 12px;
          border-radius: 20px;
          border: 1.5px solid var(--accent-color, #6366f1);
        }
        .paper-metadata-block {
          display: grid;
          grid-template-columns: 1fr 1fr;
          gap: 20px;
          font-size: 13px;
          margin-bottom: 24px;
          line-height: 1.6;
          background: var(--bg-primary, #f8fafc);
          padding: 16px;
          border-radius: 12px;
          border: 1px solid var(--border-color, #e2e8f0);
        }
        .paper-meta-col strong {
          color: var(--text-muted, #64748b);
          font-weight: 700;
          margin-right: 6px;
        }
        
        /* Inline input details in table list */
        .po-document-paper .custom-table-container {
          width: 100%;
          overflow-x: auto;
          overflow-y: visible;
          padding-top: 6px;
          padding-bottom: 8px;
          margin-bottom: 12px;
        }
        .po-document-paper .custom-table {
          width: 100%;
          border-collapse: separate;
          border-spacing: 0;
          margin-top: 2px;
        }
        .po-document-paper .custom-table thead th {
          padding: 10px 8px;
          font-size: 11px;
          font-weight: 800;
          color: var(--text-muted, #64748b);
          border-top: 1px solid var(--border-color, #e2e8f0);
          border-bottom: 2px solid var(--border-color, #e2e8f0);
          background: var(--bg-primary, #f8fafc);
          vertical-align: middle;
          line-height: 1.5;
          white-space: nowrap;
          text-transform: uppercase;
          letter-spacing: 0.04em;
        }
        .po-document-paper .custom-table thead th:first-child {
          border-left: 1px solid var(--border-color, #e2e8f0);
          border-top-left-radius: 8px;
          border-bottom-left-radius: 8px;
        }
        .po-document-paper .custom-table thead th:last-child {
          border-right: 1px solid var(--border-color, #e2e8f0);
          border-top-right-radius: 8px;
          border-bottom-right-radius: 8px;
        }
        .po-document-paper .custom-table tbody td {
          padding: 8px;
          vertical-align: middle;
        }
        .custom-table select,
        .custom-table input {
          width: 100%;
          height: 32px;
          border: 1px solid var(--border-color, #e2e8f0);
          border-radius: 6px;
          background: var(--bg-primary, #f8fafc);
          color: var(--text-main, #0f172a);
          padding: 4px 8px;
          font-size: 12px;
          transition: all 0.2s;
          box-sizing: border-box;
        }
        .custom-table select:focus,
        .custom-table input:focus {
          border-color: var(--accent-color, #6366f1);
          outline: none;
          box-shadow: 0 0 0 2px var(--accent-light, rgba(99, 102, 241, 0.08));
        }
        .custom-table .smart-dropdown input {
          height: 32px;
          padding: 4px 8px;
          font-size: 12px;
          border-radius: 6px;
        }
        .smart-dropdown input {
          padding: 10px 14px;
          border-radius: 8px;
          border: 1px solid var(--border-color, #e2e8f0);
          background: var(--bg-primary, #f8fafc);
          color: var(--text-main, #0f172a);
          font-size: 14px;
          transition: all 0.2s;
        }
        .smart-dropdown input:focus {
          border-color: var(--accent-color, #6366f1);
          outline: none;
          box-shadow: 0 0 0 3px var(--accent-light, rgba(99, 102, 241, 0.08));
        }
        .paper-signatures {
          display: grid;
          grid-template-columns: repeat(3, 1fr);
          gap: 20px;
          border-top: 1px solid var(--border-color, #e2e8f0);
          padding-top: 24px;
          margin-top: 36px;
          font-size: 11px;
          color: var(--text-muted, #64748b);
        }
        .sig-box {
          border: 1px solid var(--border-color, #e2e8f0);
          padding: 14px;
          border-radius: 12px;
          background: var(--bg-primary, #f8fafc);
          text-align: center;
          box-shadow: inset 0 1px 3px rgba(0,0,0,0.01);
        }
        .sig-line {
          height: 1px;
          border-bottom: 1px dashed var(--text-muted, #94a3b8);
          margin: 18px 0 8px 0;
          opacity: 0.7;
        }
      `}</style>

      <div className="Header" style={{ marginBottom: '24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '16px' }}>
        <div>
          <h2 className="Title" style={{ display: 'flex', alignItems: 'center', gap: '10px', fontSize: '24px', fontWeight: '800' }}>
            <FileText size={28} style={{ color: 'var(--accent-color)' }} />
            Generate Purchase Order (PO)
          </h2>

        </div>

        {/* Pill switcher for Create PO vs Track History */}
        <div style={{ display: 'flex', gap: '8px', background: 'var(--bg-secondary)', padding: '4px', borderRadius: '10px', border: '1px solid var(--border-color)', height: 'fit-content' }}>
          <button
            type="button"
            className={`btn ${poViewMode === 'create' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setPoViewMode('create')}
            style={{
              padding: '8px 20px', borderRadius: '8px', fontSize: '13px', fontWeight: 'bold', height: 'auto', minHeight: 'unset',
              color: poViewMode === 'create' ? '#fff' : 'var(--text-main)',
              display: 'flex', alignItems: 'center', gap: '6px'
            }}
          >
            <PlusCircle size={16} /> Open PO
          </button>
          <button
            type="button"
            className={`btn ${poViewMode === 'lot_po' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setPoViewMode('lot_po')}
            style={{
              padding: '8px 20px', borderRadius: '8px', fontSize: '13px', fontWeight: 'bold', height: 'auto', minHeight: 'unset',
              background: poViewMode === 'lot_po' ? 'linear-gradient(135deg, #1e3a8a 0%, #172554 100%)' : 'transparent',
              color: poViewMode === 'lot_po' ? '#fff' : '#172554',
              border: poViewMode === 'lot_po' ? 'none' : '1px solid #bfdbfe',
              display: 'flex', alignItems: 'center', gap: '6px'
            }}
          >
            <CheckCircle size={16} /> Lot PO
          </button>
          <button
            type="button"
            className={`btn ${poViewMode === 'shade_po' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => {
              setPoViewMode('shade_po');
              setShadePoStep(1);
            }}
            style={{
              padding: '8px 20px', borderRadius: '8px', fontSize: '13px', fontWeight: 'bold', height: 'auto', minHeight: 'unset',
              background: poViewMode === 'shade_po' ? 'linear-gradient(135deg, #1e3a8a 0%, #172554 100%)' : 'transparent',
              color: poViewMode === 'shade_po' ? '#fff' : '#172554',
              border: poViewMode === 'shade_po' ? 'none' : '1px solid #bfdbfe',
              display: 'flex', alignItems: 'center', gap: '6px'
            }}
          >
            🎨 Shade PO
          </button>
          <button
            type="button"
            className={`btn ${poViewMode === 'history' || poViewMode === 'report' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => setPoViewMode('history')}
            style={{
              padding: '8px 20px', borderRadius: '8px', fontSize: '13px', fontWeight: 'bold', height: 'auto', minHeight: 'unset',
              background: (poViewMode === 'history' || poViewMode === 'report') ? 'linear-gradient(135deg, #1e3a8a 0%, #172554 100%)' : 'transparent',
              color: (poViewMode === 'history' || poViewMode === 'report') ? '#fff' : '#172554',
              border: (poViewMode === 'history' || poViewMode === 'report') ? 'none' : '1px solid #bfdbfe',
              display: 'flex', alignItems: 'center', gap: '6px'
            }}
          >
            <History size={16} /> 📊 PO Transactions
          </button>
          <button
            type="button"
            className={`btn ${poViewMode === 'pending_receiving' ? 'btn-primary' : 'btn-ghost'}`}
            onClick={() => {
              setPoViewMode('pending_receiving');
              fetchLivePOs();
            }}
            style={{
              padding: '8px 18px', borderRadius: '8px', fontSize: '13px', fontWeight: 'bold', height: 'auto', minHeight: 'unset',
              background: poViewMode === 'pending_receiving' ? 'linear-gradient(135deg, #b45309 0%, #d97706 100%)' : '#fffbeb',
              color: poViewMode === 'pending_receiving' ? '#fff' : '#b45309',
              border: poViewMode === 'pending_receiving' ? 'none' : '1.5px solid #fcd34d',
              display: 'flex', alignItems: 'center', gap: '6px'
            }}
            title="POs created where Material Add entry has not been received yet"
          >
            <Clock size={15} /> Pending Receiving ({pendingReceivingPOs.length})
          </button>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => navigate('/re-download?tab=po')}
            style={{
              padding: '8px 20px', borderRadius: '8px', fontSize: '13px', fontWeight: 'bold', height: 'auto', minHeight: 'unset',
              color: 'var(--text-main)',
              display: 'flex', alignItems: 'center', gap: '6px',
              border: '1.5px solid var(--border-color)',
              background: 'rgba(99, 102, 241, 0.04)'
            }}
          >
            <Download size={16} style={{ color: 'var(--accent-color, #6366f1)' }} /> 📥 Re-Download Old PO
          </button>
        </div>
      </div>

      {(poViewMode === 'create' || (poViewMode === 'lot_po' && lotPoStep === 2) || (poViewMode === 'shade_po' && shadePoStep === 2)) ? (
        <div className="po-split-layout">

          {/* STEP 2 TOP BAR WHEN IN SHADE PO */}
          {poViewMode === 'shade_po' && shadePoStep === 2 && (
            <div style={{ padding: '12px 18px', borderRadius: '14px', border: '1.5px solid #93c5fd', background: 'linear-gradient(135deg, #f8fbff 0%, #ffffff 100%)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => setShadePoStep(1)}
                  style={{ padding: '7px 14px', borderRadius: '8px', border: '1.5px solid #93c5fd', background: '#ffffff', color: '#172554', fontSize: '12.5px', fontWeight: '800', cursor: 'pointer' }}
                >
                  ← Back to Shades
                </button>
                <span style={{ padding: '3px 9px', borderRadius: '6px', background: '#1e3a8a', color: '#ffffff', fontSize: '11px', fontWeight: '800' }}>
                  SHADE PO • STEP 2 / 2
                </span>
                <span style={{ fontSize: '14px', fontWeight: '800', color: '#0f172a' }}>
                  Review Shade-Wise PO Items ({rows.length} Item{rows.length > 1 ? 's' : ''})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setShowSupervisorDialog(true)}
                style={{ padding: '9px 20px', borderRadius: '9px', border: 'none', background: 'linear-gradient(135deg, #1e3a8a 0%, #172554 100%)', color: '#ffffff', fontSize: '13px', fontWeight: '800', cursor: 'pointer', boxShadow: '0 4px 12px rgba(30, 58, 138, 0.25)' }}
              >
                ✓ Confirm & Save PO
              </button>
            </div>
          )}

          {/* STEP 2 TOP BAR WHEN IN LOT PO */}
          {poViewMode === 'lot_po' && lotPoStep === 2 && (
            <div style={{ padding: '12px 18px', borderRadius: '14px', border: '1.5px solid #93c5fd', background: 'linear-gradient(135deg, #f8fbff 0%, #ffffff 100%)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  onClick={() => setLotPoStep(1)}
                  style={{ padding: '7px 14px', borderRadius: '8px', border: '1.5px solid #93c5fd', background: '#ffffff', color: '#172554', fontSize: '12.5px', fontWeight: '800', cursor: 'pointer' }}
                >
                  ← Back
                </button>
                <span style={{ padding: '3px 9px', borderRadius: '6px', background: '#1e3a8a', color: '#ffffff', fontSize: '11px', fontWeight: '800' }}>
                  STEP 2 / 3
                </span>
                <span style={{ fontSize: '14px', fontWeight: '800', color: '#0f172a' }}>
                  Review & Edit PO Items List ({rows.length} Item{rows.length > 1 ? 's' : ''})
                </span>
              </div>
              <button
                type="button"
                onClick={() => setLotPoStep(3)}
                style={{ padding: '9px 20px', borderRadius: '9px', border: 'none', background: 'linear-gradient(135deg, #1e3a8a 0%, #172554 100%)', color: '#ffffff', fontSize: '13px', fontWeight: '800', cursor: 'pointer', boxShadow: '0 4px 12px rgba(30, 58, 138, 0.25)' }}
              >
                Confirm & Next: Signatures →
              </button>
            </div>
          )}

          {/* LEFT SIDE: Tabbed editor blocks (only in Create PO mode) */}
          {poViewMode === 'create' && (
            <div className="po-left-pane" style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
              <div className="panel" style={{ padding: '24px', borderRadius: '16px', border: '1px solid var(--border-color)', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.02), 0 8px 10px -6px rgba(0,0,0,0.02)' }}>
                <div className="step-tabs">
                  <div
                    className={`step-tab ${leftActiveTab === 'specs' ? 'active' : ''}`}
                    onClick={() => setLeftActiveTab('specs')}
                  >
                    <Briefcase size={14} /> Specs & Ref
                  </div>
                  <div
                    className={`step-tab ${leftActiveTab === 'supplier' ? 'active' : ''}`}
                    onClick={() => setLeftActiveTab('supplier')}
                  >
                    <Truck size={14} /> Supplier Profile
                  </div>
                  <div
                    className={`step-tab ${leftActiveTab === 'verifications' ? 'active' : ''}`}
                    onClick={() => setLeftActiveTab('verifications')}
                  >
                    <UserCheck size={14} /> Signatures & Notes
                  </div>
                </div>

                {/* TAB 1: Specs & Ref */}
                {leftActiveTab === 'specs' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    <div style={{ marginBottom: '4px' }}>
                      <label className="FormLabel" style={{ display: 'block', marginBottom: '8px' }}>Purchase Order Mode</label>
                      <div style={{ display: 'flex', gap: '8px', background: 'var(--bg-secondary)', padding: '4px', borderRadius: '10px', width: 'fit-content', flexWrap: 'wrap' }}>
                        {allowAgainstLotPo && (
                          <button
                            type="button"
                            className={`btn ${poMode === 'lot' ? 'btn-primary' : 'btn-ghost'}`}
                            onClick={() => handlePoModeChange('lot')}
                            style={{ padding: '6px 16px', borderRadius: '8px', fontSize: '12px', fontWeight: 'bold', height: 'auto', minHeight: 'unset', color: poMode === 'lot' ? '#fff' : 'var(--text-color)' }}
                          >
                            Against Lot
                          </button>
                        )}
                        <button
                          type="button"
                          className={`btn ${poMode === 'normal' ? 'btn-primary' : 'btn-ghost'}`}
                          onClick={() => handlePoModeChange('normal')}
                          style={{ padding: '6px 16px', borderRadius: '8px', fontSize: '12px', fontWeight: 'bold', height: 'auto', minHeight: 'unset', color: poMode === 'normal' ? '#fff' : 'var(--text-color)' }}
                        >
                          Normal PO
                        </button>
                        <button
                          type="button"
                          className={`btn ${showPoEligiblePanel ? 'btn-primary' : 'btn-ghost'}`}
                          onClick={() => {
                            if (showPoEligiblePanel) {
                              setShowPoEligiblePanel(false);
                            } else {
                              openEligModal(selectedDesignId || '', materialCheckInput || rows[0]?.description || '');
                            }
                          }}
                          style={{
                            padding: '6px 16px',
                            borderRadius: '8px',
                            fontSize: '12px',
                            fontWeight: 'bold',
                            height: 'auto',
                            minHeight: 'unset',
                            background: showPoEligiblePanel
                              ? '#004b87'
                              : (duplicatePoRowMatches.list.length > 0 ? '#fef2f2' : '#eef2ff'),
                            color: showPoEligiblePanel
                              ? '#ffffff'
                              : (duplicatePoRowMatches.list.length > 0 ? '#b91c1c' : '#1e40af'),
                            border: duplicatePoRowMatches.list.length > 0 ? '1px solid #fca5a5' : '1px solid #c7d2fe'
                          }}
                        >
                          PO Eligible{duplicatePoRowMatches.list.length > 0 ? ' • Already Created' : ''}
                        </button>
                      </div>
                    </div>

                    {showPoEligiblePanel && (() => {
                      const checkedNonEmpty = eligCheckRows.filter(r => String(r.lotNo || '').trim() && r.result && !r.checking);
                      const eligibleCheckedRows = checkedNonEmpty.filter(r => !r.result.alreadyCreated);
                      const blockedCheckedRows = checkedNonEmpty.filter(r => r.result.alreadyCreated);

                      const handleApplyEligibleRowsToPo = () => {
                        if (eligibleCheckedRows.length === 0) return;
                        const firstRow = eligibleCheckedRows[0];
                        const firstLot = firstRow.result?.lotNo || firstRow.lotNo.trim();
                        const firstMat = firstRow.result?.materialName || firstRow.materialName.trim();

                        setLotEligibility(firstRow.result);
                        setLotCheckInput(firstLot);
                        setMaterialCheckInput(firstMat);
                        setLotNoEnabled(true);

                        if (eligibleCheckedRows.length === 1) {
                          if (poMode === 'lot') {
                            handleDesignChange(firstLot);
                            if (firstMat) {
                              setRows([{
                                department: '',
                                description: firstMat,
                                lotNo: firstLot,
                                brand: '',
                                shade: '',
                                uom: 'PCS',
                                qty: 100,
                                rate: 0
                              }]);
                            }
                          } else {
                            setSelectedDesignId(firstLot);
                            if (firstMat) {
                              setRows(prev => {
                                if (prev.length === 1 && !String(prev[0]?.description || '').trim()) {
                                  return [{ ...prev[0], description: firstMat, lotNo: firstLot, uom: prev[0]?.uom || 'PCS', qty: prev[0]?.qty || 100 }];
                                }
                                return prev.map(r => ({ ...r, lotNo: r.lotNo || firstLot }));
                              });
                            } else {
                              setRows(prev => prev.map(r => ({ ...r, lotNo: r.lotNo || firstLot })));
                            }
                          }
                        } else {
                          setSelectedDesignId(firstLot);
                          const mappedMultiRows = eligibleCheckedRows.map(r => {
                            const rLot = r.result?.lotNo || r.lotNo.trim();
                            const rMat = r.result?.materialName || r.materialName.trim();
                            const dMatch = designs.find(d => String(d.id).trim().toLowerCase() === rLot.toLowerCase());
                            const sheetMatch = sheetRows.find(sr => String(sr.item || '').trim().toLowerCase() === rMat.toLowerCase());
                            return {
                              department: sheetMatch?.dept || '',
                              description: rMat || (dMatch?.name ? dMatch.name : ''),
                              lotNo: rLot,
                              brand: dMatch?.brand || '',
                              shade: '',
                              uom: 'PCS',
                              qty: 100,
                              rate: 0
                            };
                          });
                          setRows(mappedMultiRows);
                        }
                        setShowPoEligiblePanel(false);
                      };

                      return (
                        <div
                          className="modal-overlay"
                          style={{ zIndex: 99999 }}
                          onClick={() => setShowPoEligiblePanel(false)}
                        >
                          <div
                            className="modal-content animate-scale"
                            onClick={(e) => e.stopPropagation()}
                            style={{ maxWidth: '720px', width: '95%', maxHeight: '88vh', overflowY: 'auto', borderRadius: '16px', padding: '20px 22px', background: '#ffffff', boxShadow: '0 20px 45px rgba(15, 23, 42, 0.25)' }}
                          >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                              <div>
                                <label className="FormLabel" style={{ margin: 0, fontWeight: '800', fontSize: '15px', color: '#0f172a' }}>
                                  PO Eligibility Check (Lot No + Material Name)
                                </label>
                                <div style={{ fontSize: '11.5px', color: '#64748b', marginTop: '2px' }}>
                                  Check one or click <strong>+ Add More</strong> to verify multiple Lot No &amp; Item/Material pairs together.
                                </div>
                              </div>
                              <button
                                type="button"
                                onClick={() => setShowPoEligiblePanel(false)}
                                style={{ background: '#f1f5f9', border: '1px solid #cbd5e1', borderRadius: '6px', padding: '4px 10px', color: '#334155', fontSize: '11.5px', fontWeight: '700', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '4px' }}
                                title="Close Eligibility Check"
                              >
                                ✕ Close
                              </button>
                            </div>

                            <datalist id="po-elig-lots-list">
                              {(Array.isArray(designs) ? designs : []).map(d => (
                                <option key={d.id} value={String(d.id)}>{d.name ? `${d.id} — ${d.name}` : d.id}</option>
                              ))}
                            </datalist>
                            <datalist id="po-elig-materials-list">
                              {eligMaterialOptions.map(name => (
                                <option key={name} value={name} />
                              ))}
                            </datalist>

                            <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                              {eligCheckRows.map((row, rIdx) => {
                                const res = row.result;
                                return (
                                  <div
                                    key={row.id}
                                    style={{
                                      padding: '10px 12px',
                                      borderRadius: '10px',
                                      border: res?.alreadyCreated ? '1px solid #fca5a5' : res ? '1px solid #86efac' : '1px solid #e2e8f0',
                                      background: res?.alreadyCreated ? '#fef2f2' : res ? '#f0fdf4' : '#f8fafc'
                                    }}
                                  >
                                    <div style={{ display: 'grid', gridTemplateColumns: eligCheckRows.length > 1 ? 'auto minmax(120px, 0.85fr) minmax(170px, 1.35fr) auto' : 'minmax(120px, 0.85fr) minmax(170px, 1.35fr)', gap: '8px', alignItems: 'end' }}>
                                      {eligCheckRows.length > 1 && (
                                        <span style={{ height: '40px', display: 'inline-flex', alignItems: 'center', fontSize: '11.5px', fontWeight: '800', color: '#475569', padding: '0 4px' }}>
                                          #{rIdx + 1}
                                        </span>
                                      )}
                                      <div>
                                        <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>Lot No *</label>
                                        <input
                                          type="text"
                                          className="form-input"
                                          list="po-elig-lots-list"
                                          placeholder="e.g. 62115"
                                          value={row.lotNo}
                                          onChange={(e) => {
                                            const val = e.target.value;
                                            updateEligCheckRow(row.id, { lotNo: val });
                                            if (rIdx === 0) setLotCheckInput(val);
                                          }}
                                          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleCheckAllEligRows(); } }}
                                          autoFocus={showPoEligiblePanel && rIdx === eligCheckRows.length - 1}
                                          style={{ width: '100%', height: '40px', borderRadius: '8px', background: '#ffffff', boxSizing: 'border-box' }}
                                        />
                                      </div>
                                      <div>
                                        <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: '#334155', marginBottom: '4px' }}>Material / Item Name</label>
                                        <input
                                          type="text"
                                          className="form-input"
                                          list="po-elig-materials-list"
                                          placeholder="e.g. Label"
                                          value={row.materialName}
                                          onChange={(e) => {
                                            const val = e.target.value;
                                            updateEligCheckRow(row.id, { materialName: val });
                                            if (rIdx === 0) setMaterialCheckInput(val);
                                          }}
                                          onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleCheckAllEligRows(); } }}
                                          style={{ width: '100%', height: '40px', borderRadius: '8px', background: '#ffffff', boxSizing: 'border-box' }}
                                        />
                                      </div>
                                      {eligCheckRows.length > 1 && (
                                        <button
                                          type="button"
                                          onClick={() => removeEligCheckRow(row.id)}
                                          title="Remove row"
                                          style={{ height: '40px', padding: '0 10px', borderRadius: '8px', border: '1px solid #fecaca', background: '#ffffff', color: '#dc2626', fontWeight: '800', cursor: 'pointer' }}
                                        >
                                          ✕
                                        </button>
                                      )}
                                    </div>

                                    {row.checking && (
                                      <div style={{ marginTop: '6px', fontSize: '11.5px', fontWeight: '700', color: '#1d4ed8' }}>
                                        Checking Lot #{row.lotNo}...
                                      </div>
                                    )}

                                    {!row.checking && res && res.lotNo && (
                                      <div style={{ marginTop: '8px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                                        {res.materialName ? (
                                          res.alreadyCreated ? (
                                            <div style={{ fontSize: '12px', color: '#991b1b', fontWeight: '800' }}>
                                              ⚠ Already Created — Lot #{res.lotNo} + "{res.materialName}" ({res.existingPoNumbers.join(', ')})
                                              {Array.isArray(res.matchingEntries) && res.matchingEntries.length > 0 && (
                                                <div style={{ marginTop: '4px', display: 'flex', flexWrap: 'wrap', gap: '6px', fontSize: '11px', fontWeight: '600', color: '#7f1d1d' }}>
                                                  {res.matchingEntries.map((entry, eIdx) => (
                                                    <span key={eIdx} style={{ background: '#ffffff', border: '1px solid #fecaca', borderRadius: '6px', padding: '2px 7px' }}>
                                                      <strong>{entry.poNumber}</strong>{entry.vendorName ? ` • ${entry.vendorName}` : ''}{entry.date ? ` • ${entry.date}` : ''}
                                                    </span>
                                                  ))}
                                                </div>
                                              )}
                                            </div>
                                          ) : (
                                            <div style={{ fontSize: '12px', color: '#166534', fontWeight: '800' }}>
                                              ✓ Eligible — Lot #{res.lotNo} + "{res.materialName}" can be created.
                                            </div>
                                          )
                                        ) : (
                                          <div style={{ fontSize: '12px', color: '#166534', fontWeight: '800' }}>
                                            {Array.isArray(res.lotCreatedMaterials) && res.lotCreatedMaterials.length > 0
                                              ? `✓ Lot #{res.lotNo}: ${res.lotCreatedMaterials.length} item order(s) already created. Enter Material Name to check a specific item.`
                                              : `✓ Eligible — No PO created yet for Lot #${res.lotNo}.`}
                                          </div>
                                        )}

                                        {Array.isArray(res.lotCreatedMaterials) && res.lotCreatedMaterials.length > 0 && (
                                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', alignItems: 'center', fontSize: '11px', color: '#334155' }}>
                                            <span style={{ fontWeight: '700' }}>Existing on Lot #{res.lotNo}:</span>
                                            {res.lotCreatedMaterials.map((item, idx) => (
                                              <span
                                                key={idx}
                                                onClick={() => {
                                                  updateEligCheckRow(row.id, { materialName: item.materialName });
                                                  checkSingleLotEligibility(res.lotNo, item.materialName).then(singleRes => {
                                                    updateEligCheckRow(row.id, { result: singleRes });
                                                  });
                                                }}
                                                style={{ cursor: 'pointer', padding: '2px 7px', borderRadius: '5px', background: '#ffffff', border: '1px solid #cbd5e1', fontWeight: '600' }}
                                                title="Click to check this item"
                                              >
                                                {item.materialName} <strong style={{ color: '#004b87' }}>({item.poNumber})</strong>
                                              </span>
                                            ))}
                                          </div>
                                        )}
                                      </div>
                                    )}
                                  </div>
                                );
                              })}
                            </div>

                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginTop: '12px' }}>
                              <button
                                type="button"
                                onClick={addEligCheckRow}
                                style={{
                                  height: '38px',
                                  padding: '0 14px',
                                  borderRadius: '8px',
                                  border: '1.5px dashed #3b82f6',
                                  background: '#eff6ff',
                                  color: '#1d4ed8',
                                  fontWeight: '800',
                                  fontSize: '12.5px',
                                  cursor: 'pointer'
                                }}
                              >
                                + Add More
                              </button>

                              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                                <button
                                  type="button"
                                  onClick={handleCheckAllEligRows}
                                  disabled={checkingLotElig}
                                  style={{ height: '38px', padding: '0 16px', borderRadius: '8px', border: 'none', background: '#004b87', color: '#ffffff', fontWeight: '700', fontSize: '12.5px', cursor: 'pointer', whiteSpace: 'nowrap' }}
                                >
                                  {checkingLotElig
                                    ? 'Checking...'
                                    : eligCheckRows.length > 1
                                      ? `Check Eligibility (${eligCheckRows.filter(r => r.lotNo.trim()).length})`
                                      : 'Check Eligibility'}
                                </button>

                                {eligibleCheckedRows.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={handleApplyEligibleRowsToPo}
                                    style={{ height: '38px', padding: '0 16px', borderRadius: '8px', border: 'none', background: '#16a34a', color: '#ffffff', fontSize: '12.5px', fontWeight: '800', cursor: 'pointer', whiteSpace: 'nowrap' }}
                                  >
                                    {eligibleCheckedRows.length === 1
                                      ? `✓ Use Lot #${eligibleCheckedRows[0].result?.lotNo || eligibleCheckedRows[0].lotNo} & Create PO`
                                      : `✓ Use ${eligibleCheckedRows.length} Eligible Items & Create PO`}
                                  </button>
                                )}
                              </div>
                            </div>

                            {checkedNonEmpty.length > 1 && (
                              <div style={{ marginTop: '10px', padding: '8px 12px', borderRadius: '8px', background: blockedCheckedRows.length > 0 ? '#fff7ed' : '#ecfdf5', border: blockedCheckedRows.length > 0 ? '1px solid #fdba74' : '1px solid #86efac', fontSize: '12px', fontWeight: '700', color: blockedCheckedRows.length > 0 ? '#9a3412' : '#166534' }}>
                                Summary: {eligibleCheckedRows.length} Eligible • {blockedCheckedRows.length} Already Created
                                {blockedCheckedRows.length > 0 ? ' (Only eligible items will be added to PO)' : ''}
                              </div>
                            )}
                          </div>
                        </div>
                      );
                    })()}

                    <div className={poMode === 'lot' ? 'po-grid-2' : ''}>
                      {poMode === 'lot' && (
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                            <label className="FormLabel" style={{ margin: 0 }}>Approved Design (Lot)</label>
                            <button
                              type="button"
                              onClick={() => openEligModal(selectedDesignId || '', materialCheckInput || rows[0]?.description || '')}
                              style={{ background: '#eef2ff', border: '1px solid #c7d2fe', borderRadius: '6px', color: '#1e40af', fontSize: '11px', fontWeight: '700', cursor: 'pointer', padding: '2px 8px' }}
                            >
                              🔍 Check Eligibility
                            </button>
                          </div>
                          <SearchableDesignSelect
                            designs={approvedDesigns}
                            value={selectedDesignId}
                            onChange={handleDesignChange}
                            placeholder="-- Choose Approved Lot --"
                          />
                        </div>
                      )}

                      <div>
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px' }}>
                          <label className="FormLabel" style={{ margin: 0 }}>Vendor Profile</label>
                          <button
                            type="button"
                            onClick={() => {
                              if (isManualVendor) {
                                setIsManualVendor(false);
                                setSelectedVendorId('');
                                setSupplierName('');
                              } else {
                                setIsManualVendor(true);
                                setSelectedVendorId('__manual__');
                              }
                            }}
                            style={{
                              background: 'none',
                              border: 'none',
                              color: isManualVendor ? 'var(--text-muted, #64748b)' : 'var(--primary-color, #2563eb)',
                              fontSize: '11px',
                              fontWeight: '700',
                              cursor: 'pointer',
                              padding: '2px 4px',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px'
                            }}
                            title={isManualVendor ? "Switch to vendor list" : "Enter vendor name manually"}
                          >
                            {isManualVendor ? '📋 Pick from Saved' : '✍️ Enter Manually'}
                          </button>
                        </div>

                        {isManualVendor ? (
                          <div style={{ background: 'var(--bg-secondary, #f8fafc)', border: '1.5px dashed var(--primary-color, #2563eb)', borderRadius: '8px', padding: '10px' }}>
                            <div style={{ display: 'flex', gap: '6px' }}>
                              <input
                                type="text"
                                className="form-input"
                                placeholder="Type vendor / supplier name manually..."
                                value={supplierName}
                                onChange={e => setSupplierName(e.target.value)}
                                style={{
                                  flex: 1,
                                  height: '38px',
                                  borderRadius: '8px',
                                  border: '1px solid var(--border-color)',
                                  fontWeight: '700',
                                  color: 'var(--text-main, #0f172a)',
                                  background: 'var(--bg-primary, #ffffff)'
                                }}
                                autoFocus
                                required
                              />
                              <button
                                type="button"
                                className="btn btn-secondary"
                                onClick={() => {
                                  setIsManualVendor(false);
                                  setSelectedVendorId('');
                                  setSupplierName('');
                                }}
                                title="Switch back to vendor dropdown list"
                                style={{ height: '38px', padding: '0 10px', fontSize: '11px', borderRadius: '8px', whiteSpace: 'nowrap' }}
                              >
                                List
                              </button>
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '6px', flexWrap: 'wrap', gap: '6px', fontSize: '11px' }}>
                              <label style={{ color: 'var(--text-muted, #64748b)', display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer', userSelect: 'none' }}>
                                <input
                                  type="checkbox"
                                  checked={saveManualVendorToDb}
                                  onChange={e => setSaveManualVendorToDb(e.target.checked)}
                                  style={{ cursor: 'pointer' }}
                                />
                                <span>Save to database for future POs</span>
                              </label>
                              {supplierName.trim() && (
                                <button
                                  type="button"
                                  onClick={handleSaveVendorNow}
                                  disabled={isSavingVendor}
                                  style={{
                                    background: '#eff6ff',
                                    border: '1px solid #bfdbfe',
                                    color: '#1d4ed8',
                                    padding: '2px 8px',
                                    borderRadius: '6px',
                                    fontWeight: '700',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    fontSize: '11px'
                                  }}
                                >
                                  {isSavingVendor ? 'Saving...' : '💾 Save Vendor'}
                                </button>
                              )}
                            </div>
                          </div>
                        ) : (
                          <select
                            className="FilterSelect"
                            value={selectedVendorId}
                            onChange={e => handleVendorChange(e.target.value)}
                            style={{ width: '100%', height: '40px', borderRadius: '8px', border: '1px solid var(--border-color)' }}
                          >
                            <option value="">-- Choose Vendor --</option>
                            <option value="__manual__">✍️ Enter Vendor Name Manually...</option>
                            {allVendors.map(v => (
                              <option key={v.id} value={String(v.id)}>{v.name}</option>
                            ))}
                          </select>
                        )}
                      </div>
                    </div>

                    {/* INLINE DUPLICATE (LOT NO + MATERIAL NAME) BANNER */}
                    {duplicatePoRowMatches.list.length > 0 && (
                      <div style={{ padding: '10px 14px', borderRadius: '10px', background: '#fef2f2', border: '1.5px solid #fca5a5', color: '#991b1b', fontSize: '12px', marginTop: '4px', marginBottom: '6px' }}>
                        <div style={{ fontWeight: '800', marginBottom: '4px' }}>
                          ⚠ Already Created — Duplicate Lot No + Material Name detected:
                        </div>
                        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                          {duplicatePoRowMatches.list.map((dup, i) => (
                            <span key={i} style={{ background: '#ffffff', border: '1px solid #fecaca', borderRadius: '6px', padding: '3px 8px', fontWeight: '700' }}>
                              Lot #{dup.lotNo} + "{dup.materialName}" → {dup.existingPoNumbers.join(', ')}
                            </span>
                          ))}
                        </div>
                      </div>
                    )}

                    {/* FULL LOT SPECIFICATIONS & DETAILS CARD */}
                    {selectedDesignId && (
                      <div style={{
                        background: 'linear-gradient(180deg, var(--bg-primary, #ffffff) 0%, var(--bg-secondary, #f8fafc) 100%)',
                        border: '1.5px solid #6366f1',
                        borderRadius: '12px',
                        padding: '14px 16px',
                        boxShadow: '0 4px 16px rgba(99, 102, 241, 0.08)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '12px',
                        marginTop: '4px',
                        marginBottom: '10px'
                      }}>
                        {/* Card Header */}
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: '8px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <span style={{
                              background: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
                              color: '#ffffff',
                              fontWeight: '800',
                              fontSize: '12px',
                              padding: '4px 10px',
                              borderRadius: '6px',
                              letterSpacing: '0.04em',
                              textTransform: 'uppercase'
                            }}>
                              LOT #{matchedDesign?.id || selectedDesignId}
                            </span>
                            <div>
                              <span style={{ fontSize: '14px', fontWeight: '800', color: 'var(--text-main, #0f172a)' }}>
                                {matchedDesign ? matchedDesign.name : `Lot #${selectedDesignId}`}
                              </span>
                              {matchedDesign?.style && (
                                <span style={{ fontSize: '12px', color: 'var(--text-muted, #64748b)', marginLeft: '8px', fontFamily: 'monospace', fontWeight: '700' }}>
                                  Style: {matchedDesign.style}
                                </span>
                              )}
                            </div>
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            {matchedDesign?.status && (
                              <span style={{
                                fontSize: '11px',
                                fontWeight: '700',
                                padding: '2px 8px',
                                borderRadius: '12px',
                                background: matchedDesign.status === 'Approved' ? '#dcfce7' : '#fef3c7',
                                color: matchedDesign.status === 'Approved' ? '#15803d' : '#b45309'
                              }}>
                                ● {matchedDesign.status}
                              </span>
                            )}
                            {poMode === 'normal' && matchedDesign?.bom && matchedDesign.bom.length > 0 && (
                              <button
                                type="button"
                                onClick={() => {
                                  const mapped = matchedDesign.bom
                                    .filter(item => String(item.status).toLowerCase() === 'yes')
                                    .map(item => ({
                                      department: item.category || 'Trims',
                                      description: item.name + (item.detail ? ` (${item.detail})` : ''),
                                      shade: '',
                                      uom: 'PCS',
                                      qty: 100,
                                      rate: 0
                                    }));
                                  if (mapped.length > 0) {
                                    setRows(mapped);
                                    alert(`Loaded ${mapped.length} BOM component(s) from Lot #${matchedDesign.id} into PO items table!`);
                                  }
                                }}
                                style={{
                                  background: '#eff6ff',
                                  border: '1px solid #bfdbfe',
                                  color: '#2563eb',
                                  fontSize: '11px',
                                  fontWeight: '700',
                                  padding: '4px 10px',
                                  borderRadius: '6px',
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px'
                                }}
                                title="Import all BOM items from this Lot into the PO table below"
                              >
                                📥 Load BOM into PO
                              </button>
                            )}
                            <button
                              type="button"
                              onClick={() => setIsLotDetailsExpanded(prev => !prev)}
                              style={{
                                background: 'transparent',
                                border: 'none',
                                color: '#6366f1',
                                fontSize: '12px',
                                fontWeight: '700',
                                cursor: 'pointer',
                                padding: '2px 6px'
                              }}
                            >
                              {isLotDetailsExpanded ? 'Hide Details ▲' : 'Show Details ▼'}
                            </button>
                          </div>
                        </div>

                        {/* Expanded Details Body */}
                        {isLotDetailsExpanded && (
                          <>
                            {/* Key Specs Grid */}
                            <div style={{
                              display: 'grid',
                              gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))',
                              gap: '8px',
                              background: 'var(--bg-primary, #ffffff)',
                              padding: '10px',
                              borderRadius: '8px',
                              border: '1px solid var(--border-color, #e2e8f0)'
                            }}>
                              <div>
                                <div style={{ fontSize: '10px', fontWeight: '700', color: 'var(--text-muted, #64748b)', textTransform: 'uppercase' }}>Brand</div>
                                <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--accent-color, #4f46e5)' }}>{matchedDesign?.brand || 'N/A'}</div>
                              </div>
                              <div>
                                <div style={{ fontSize: '10px', fontWeight: '700', color: 'var(--text-muted, #64748b)', textTransform: 'uppercase' }}>Style Code</div>
                                <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-main, #0f172a)', fontFamily: 'monospace' }}>{matchedDesign?.style || 'N/A'}</div>
                              </div>
                              <div>
                                <div style={{ fontSize: '10px', fontWeight: '700', color: 'var(--text-muted, #64748b)', textTransform: 'uppercase' }}>Category</div>
                                <div style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-main, #0f172a)' }}>{matchedDesign?.category || 'N/A'}</div>
                              </div>
                              <div>
                                <div style={{ fontSize: '10px', fontWeight: '700', color: 'var(--text-muted, #64748b)', textTransform: 'uppercase' }}>Primary Fabric</div>
                                <div style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-main, #0f172a)' }}>{matchedDesign?.fabricType || 'N/A'}</div>
                              </div>
                              <div>
                                <div style={{ fontSize: '10px', fontWeight: '700', color: 'var(--text-muted, #64748b)', textTransform: 'uppercase' }}>Section</div>
                                <div style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-main, #0f172a)' }}>{matchedDesign?.section || 'N/A'}</div>
                              </div>
                              <div>
                                <div style={{ fontSize: '10px', fontWeight: '700', color: 'var(--text-muted, #64748b)', textTransform: 'uppercase' }}>Season</div>
                                <div style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-main, #0f172a)' }}>{matchedDesign?.season || 'N/A'}</div>
                              </div>
                              <div>
                                <div style={{ fontSize: '10px', fontWeight: '700', color: 'var(--text-muted, #64748b)', textTransform: 'uppercase' }}>Target Sizes</div>
                                <div style={{ fontSize: '12px', fontWeight: '600', color: 'var(--text-main, #0f172a)' }}>{matchedDesign?.targetSizes || 'N/A'}</div>
                              </div>
                              <div>
                                <div style={{ fontSize: '10px', fontWeight: '700', color: 'var(--text-muted, #64748b)', textTransform: 'uppercase' }}>Cutting / Order Qty</div>
                                <div style={{ fontSize: '12px', fontWeight: '700', color: '#059669' }}>
                                  {lotCuttingPieces ? `${lotCuttingPieces.toLocaleString()} Pcs (Cut)` : (matchedDesign?.quantity ? `${matchedDesign.quantity.toLocaleString()} Pcs` : 'N/A')}
                                </div>
                              </div>
                              <div>
                                <div style={{ fontSize: '10px', fontWeight: '700', color: 'var(--text-muted, #64748b)', textTransform: 'uppercase' }}>Unit BOM Cost</div>
                                <div style={{ fontSize: '12px', fontWeight: '700', color: 'var(--text-main, #0f172a)' }}>
                                  {matchedDesign?.totalCost ? `${currencySymbol}${Number(matchedDesign.totalCost).toLocaleString(undefined, { minimumFractionDigits: 2 })}` : 'N/A'}
                                </div>
                              </div>
                              <div>
                                <div style={{ fontSize: '10px', fontWeight: '700', color: 'var(--text-muted, #64748b)', textTransform: 'uppercase' }}>BOM Components</div>
                                <div style={{ fontSize: '12px', fontWeight: '700', color: '#6366f1' }}>
                                  {matchedDesign?.bom ? `${matchedDesign.bom.filter(b => String(b.status).toLowerCase() === 'yes').length} Items Mapped` : '0 Items'}
                                </div>
                              </div>
                            </div>

                            {/* Trims & Secondary Specs (if present) */}
                            {matchedDesign && (matchedDesign.collar || matchedDesign.bottomType || matchedDesign.zip || matchedDesign.sticker || matchedDesign.tapeLace || matchedDesign.bone || matchedDesign.fullBaju || (matchedDesign.lotNo2 && matchedDesign.lotNo2 !== 'N/A')) && (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', fontSize: '11px', alignItems: 'center' }}>
                                <span style={{ fontWeight: '700', color: 'var(--text-muted, #64748b)', fontSize: '10px', textTransform: 'uppercase' }}>Trims / Specs:</span>
                                {matchedDesign.lotNo2 && matchedDesign.lotNo2 !== 'N/A' && (
                                  <span style={{ padding: '2px 8px', borderRadius: '4px', background: 'var(--bg-primary, #f1f5f9)', border: '1px solid var(--border-color, #e2e8f0)', color: 'var(--text-main)' }}>
                                    Lot 2: <strong>{matchedDesign.lotNo2}</strong>
                                  </span>
                                )}
                                {matchedDesign.collar && (
                                  <span style={{ padding: '2px 8px', borderRadius: '4px', background: 'var(--bg-primary, #f1f5f9)', border: '1px solid var(--border-color, #e2e8f0)', color: 'var(--text-main)' }}>
                                    Collar: <strong>{matchedDesign.collar}</strong>
                                  </span>
                                )}
                                {matchedDesign.bottomType && (
                                  <span style={{ padding: '2px 8px', borderRadius: '4px', background: 'var(--bg-primary, #f1f5f9)', border: '1px solid var(--border-color, #e2e8f0)', color: 'var(--text-main)' }}>
                                    Bottom: <strong>{matchedDesign.bottomType}</strong>
                                  </span>
                                )}
                                {matchedDesign.zip && (
                                  <span style={{ padding: '2px 8px', borderRadius: '4px', background: 'var(--bg-primary, #f1f5f9)', border: '1px solid var(--border-color, #e2e8f0)', color: 'var(--text-main)' }}>
                                    Zip: <strong>{matchedDesign.zip}</strong>
                                  </span>
                                )}
                                {matchedDesign.sticker && (
                                  <span style={{ padding: '2px 8px', borderRadius: '4px', background: 'var(--bg-primary, #f1f5f9)', border: '1px solid var(--border-color, #e2e8f0)', color: 'var(--text-main)' }}>
                                    Sticker: <strong>{matchedDesign.sticker}</strong>
                                  </span>
                                )}
                                {matchedDesign.tapeLace && (
                                  <span style={{ padding: '2px 8px', borderRadius: '4px', background: 'var(--bg-primary, #f1f5f9)', border: '1px solid var(--border-color, #e2e8f0)', color: 'var(--text-main)' }}>
                                    Tape/Lace: <strong>{matchedDesign.tapeLace}</strong>
                                  </span>
                                )}
                                {matchedDesign.bone && (
                                  <span style={{ padding: '2px 8px', borderRadius: '4px', background: 'var(--bg-primary, #f1f5f9)', border: '1px solid var(--border-color, #e2e8f0)', color: 'var(--text-main)' }}>
                                    Bone: <strong>{matchedDesign.bone}</strong>
                                  </span>
                                )}
                                {matchedDesign.fullBaju && (
                                  <span style={{ padding: '2px 8px', borderRadius: '4px', background: 'var(--bg-primary, #f1f5f9)', border: '1px solid var(--border-color, #e2e8f0)', color: 'var(--text-main)' }}>
                                    Full Baju: <strong>{matchedDesign.fullBaju}</strong>
                                  </span>
                                )}
                              </div>
                            )}

                            {/* BOM Items quick toggle */}
                            {matchedDesign?.bom && matchedDesign.bom.length > 0 && (
                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '6px' }}>
                                  <button
                                    type="button"
                                    onClick={() => setShowLotBomTable(prev => !prev)}
                                    style={{
                                      background: 'none',
                                      border: 'none',
                                      color: '#4f46e5',
                                      fontSize: '11px',
                                      fontWeight: '700',
                                      cursor: 'pointer',
                                      padding: 0,
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '4px'
                                    }}
                                  >
                                    {showLotBomTable ? '▼ Hide Mapped BOM Components List' : `▶ View All Mapped BOM Components (${matchedDesign.bom.length})`}
                                  </button>
                                </div>

                                {showLotBomTable && (
                                  <div style={{
                                    maxHeight: '180px',
                                    overflowY: 'auto',
                                    border: '1px solid var(--border-color, #e2e8f0)',
                                    borderRadius: '6px',
                                    background: 'var(--bg-primary, #ffffff)'
                                  }}>
                                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '11px' }}>
                                      <thead>
                                        <tr style={{ background: 'var(--bg-secondary, #f8fafc)', borderBottom: '1px solid var(--border-color, #e2e8f0)', textAlign: 'left' }}>
                                          <th style={{ padding: '6px 8px' }}>Category</th>
                                          <th style={{ padding: '6px 8px' }}>Component Name</th>
                                          <th style={{ padding: '6px 8px' }}>Detail / Shade</th>
                                          <th style={{ padding: '6px 8px' }}>Status</th>
                                          <th style={{ padding: '6px 8px', textAlign: 'right' }}>Consumption</th>
                                        </tr>
                                      </thead>
                                      <tbody>
                                        {matchedDesign.bom.map((b, bIdx) => (
                                          <tr key={bIdx} style={{ borderBottom: '1px solid var(--border-color, #f1f5f9)' }}>
                                            <td style={{ padding: '5px 8px', fontWeight: '600', color: 'var(--text-muted)' }}>{b.category || 'Trims'}</td>
                                            <td style={{ padding: '5px 8px', fontWeight: '700', color: 'var(--text-main)' }}>{b.name}</td>
                                            <td style={{ padding: '5px 8px', color: 'var(--text-muted)' }}>{b.detail || '-'}</td>
                                            <td style={{ padding: '5px 8px' }}>
                                              <span style={{
                                                padding: '1px 6px',
                                                borderRadius: '4px',
                                                fontSize: '10px',
                                                fontWeight: '700',
                                                background: String(b.status).toLowerCase() === 'yes' ? '#dcfce7' : '#f1f5f9',
                                                color: String(b.status).toLowerCase() === 'yes' ? '#15803d' : '#64748b'
                                              }}>
                                                {String(b.status).toLowerCase() === 'yes' ? 'Required' : 'No'}
                                              </span>
                                            </td>
                                            <td style={{ padding: '5px 8px', textAlign: 'right', fontWeight: '600' }}>
                                              {b.consumption ? `${b.consumption} ${b.uom || 'PCS'}` : '-'}
                                            </td>
                                          </tr>
                                        ))}
                                      </tbody>
                                    </table>
                                  </div>
                                )}
                              </div>
                            )}
                          </>
                        )}
                      </div>
                    )}

                    <div>
                      <label className="FormLabel">PO Reference Number *</label>
                      <div className="po-input-group">
                        <input
                          type="text"
                          className="form-input"
                          value={poNumber}
                          onChange={e => setPoNumber(e.target.value)}
                          style={{ flex: 1, borderRadius: '8px', fontWeight: '800', color: '#0f172a' }}
                          required
                        />
                        <button
                          type="button"
                          className="btn btn-secondary"
                          onClick={handleRegeneratePoNumber}
                          style={{ padding: '0 12px', height: '40px', borderRadius: '8px' }}
                          title="Generate Fresh Unique Reference"
                        >
                          <RefreshCw size={16} />
                        </button>
                      </div>
                    </div>

                    <div className="po-grid-2">
                      <div>
                        <label className="FormLabel">Order Date *</label>
                        <input type="date" className="form-input" value={orderDate} onChange={e => setOrderDate(e.target.value)} style={{ borderRadius: '8px' }} required />
                      </div>
                      <div>
                        <label className="FormLabel">Order Time *</label>
                        <input type="time" className="form-input" value={orderTime} onChange={e => setOrderTime(e.target.value)} style={{ borderRadius: '8px' }} required />
                      </div>
                    </div>

                    <div className="po-grid-2">
                      <div>
                        <label className="FormLabel">Expected Date</label>
                        <input type="date" className="form-input" value={expectedDate} onChange={e => setExpectedDate(e.target.value)} style={{ borderRadius: '8px' }} />
                      </div>
                      <div>
                        <label className="FormLabel">Expected Time</label>
                        <input type="time" className="form-input" value={expectedTime} onChange={e => setExpectedTime(e.target.value)} style={{ borderRadius: '8px' }} />
                      </div>
                    </div>

                    <div>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '4px', gap: '8px', flexWrap: 'wrap' }}>
                        <label className="FormLabel" style={{ margin: 0 }}>
                          Supervisor Name
                        </label>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          {selectedDesignId && lotSupervisorStatus === 'loading' && (
                            <span style={{ fontSize: '11px', fontWeight: '700', color: '#64748b' }}>
                              Checking Lot Supervisor...
                            </span>
                          )}
                          {selectedDesignId && lotSupervisorStatus === 'found' && (
                            <span style={{ fontSize: '11px', fontWeight: '700', color: '#15803d', background: '#dcfce7', padding: '1px 7px', borderRadius: '999px' }}>
                              Auto-filled from Lot #{selectedDesignId}
                            </span>
                          )}
                          {selectedDesignId && lotSupervisorStatus === 'not_found' && supervisorName === 'Not Found' && (
                            <span style={{ fontSize: '11px', fontWeight: '700', color: '#b91c1c', background: '#fee2e2', padding: '1px 7px', borderRadius: '999px' }}>
                              Not Found for Lot #{selectedDesignId}
                            </span>
                          )}
                          {selectedDesignId && (matchedDesign?.supervisor || matchedDesign?.Supervisor || lotResolvedSupervisor) && (
                            <button
                              type="button"
                              onClick={() => {
                                const lotSup = matchedDesign?.supervisor || matchedDesign?.Supervisor || lotResolvedSupervisor;
                                if (lotSup) {
                                  setSupervisorName(lotSup);
                                  setLotSupervisorStatus("found");
                                }
                              }}
                              style={{
                                background: 'none',
                                border: 'none',
                                color: 'var(--primary-color, #2563eb)',
                                fontSize: '11px',
                                fontWeight: '700',
                                cursor: 'pointer',
                                padding: '2px 4px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px'
                              }}
                              title="Auto-fill supervisor name recorded in cutting lot"
                            >
                              Use Lot Supervisor ({matchedDesign?.supervisor || matchedDesign?.Supervisor || lotResolvedSupervisor})
                            </button>
                          )}
                        </div>
                      </div>
                      <div style={{ position: 'relative' }}>
                        <input
                          type="text"
                          className="form-input"
                          list="po-supervisor-suggestions"
                          placeholder="Enter Supervisor Name (e.g. ROHIT / MONU, MOHIT SIR)..."
                          value={supervisorName}
                          onFocus={() => {
                            if (supervisorName === 'Not Found') {
                              setSupervisorName('');
                            }
                          }}
                          onBlur={() => {
                            if (!supervisorName.trim() && selectedDesignId && lotSupervisorStatus === 'not_found') {
                              setSupervisorName('Not Found');
                            }
                          }}
                          onChange={e => {
                            setSupervisorName(e.target.value);
                            if (lotSupervisorStatus === 'found' && e.target.value.trim() !== lotResolvedSupervisor) {
                              setLotSupervisorStatus('');
                            }
                          }}
                          style={{
                            borderRadius: '8px',
                            fontWeight: supervisorName === 'Not Found' ? '700' : '600',
                            color: supervisorName === 'Not Found' ? '#dc2626' : '#0f172a',
                            background: supervisorName === 'Not Found' ? '#fef2f2' : undefined,
                            borderColor: supervisorName === 'Not Found' ? '#fca5a5' : undefined
                          }}
                        />
                        <datalist id="po-supervisor-suggestions">
                          {supervisorSuggestions.map((s, idx) => (
                            <option key={idx} value={s} />
                          ))}
                        </datalist>
                      </div>
                    </div>

                    {leadHuman && (
                      <div style={{ fontSize: '12px', background: 'var(--accent-light)', padding: '6px 12px', borderRadius: '8px', color: 'var(--accent-color)', fontWeight: '600', alignSelf: 'start' }}>
                        Expected Lead Time: {leadHuman}
                      </div>
                    )}
                    {selectedDesignId && (
                      <div style={{ marginTop: '10px', borderTop: '1.5px solid var(--border-color, #e2e8f0)', paddingTop: '14px' }}>
                        <span style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-muted, #64748b)', textTransform: 'uppercase', display: 'block', marginBottom: '8px', letterSpacing: '0.04em' }}>
                          📋 Design Lot Activity Log & Repeat History
                        </span>
                        {getDesignHistoryLogs().length === 0 ? (
                          <span style={{ fontSize: '12px', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                            No history logs found for this lot.
                          </span>
                        ) : (
                          <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', maxHeight: '160px', overflowY: 'auto', paddingRight: '4px' }}>
                            {getDesignHistoryLogs().map((log, lIdx) => (
                              <div key={lIdx} style={{ fontSize: '11px', padding: '6px 8px', borderRadius: '6px', background: 'var(--bg-secondary, #f8fafc)', display: 'flex', flexDirection: 'column', gap: '2px', border: '1px solid var(--border-color, #e2e8f0)' }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                                  <span style={{ fontWeight: '800', color: 'var(--accent-color, #6366f1)', textTransform: 'uppercase', fontSize: '9px' }}>
                                    {log.action} {String(log.lotId) !== String(selectedDesignId) ? `(Lot #${log.lotId})` : ''}
                                  </span>
                                  <span style={{ color: 'var(--text-muted)', fontSize: '9px' }}>{log.timestamp}</span>
                                </div>
                                <span style={{ color: 'var(--text-main)', fontWeight: '600' }}>{log.details}</span>
                                <span style={{ color: 'var(--text-muted)', fontSize: '9px' }}>Operator: {log.actorName}</span>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* TAB 2: Supplier Profile */}
                {leftActiveTab === 'supplier' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    <div>
                      <label className="FormLabel">Choose From Saved Vendor Profiles</label>
                      <select
                        className="FilterSelect"
                        value={isManualVendor ? '__manual__' : selectedVendorId}
                        onChange={e => {
                          if (e.target.value === '__manual__') {
                            setIsManualVendor(true);
                            setSelectedVendorId('__manual__');
                            setSupplierName('');
                          } else {
                            setIsManualVendor(false);
                            handleVendorChange(e.target.value);
                          }
                        }}
                        style={{ width: '100%', height: '40px', borderRadius: '8px', border: '1px solid var(--border-color)', marginBottom: '8px' }}
                      >
                        <option value="">-- Choose Saved Vendor --</option>
                        <option value="__manual__">✍️ Enter Vendor Name Manually...</option>
                        {allVendors.map(v => (
                          <option key={v.id} value={String(v.id)}>{v.name}</option>
                        ))}
                      </select>
                    </div>
                    <div>
                      <label className="FormLabel">Supplier / Vendor Name *</label>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="Enter Supplier Name"
                        value={supplierName}
                        onChange={e => {
                          const val = e.target.value;
                          setSupplierName(val);
                          const matched = allVendors.find(v => (v.name || '').toLowerCase() === val.trim().toLowerCase());
                          if (matched) {
                            setSelectedVendorId(String(matched.id));
                            setIsManualVendor(false);
                          } else {
                            setSelectedVendorId('__manual__');
                            setIsManualVendor(true);
                          }
                        }}
                        style={{ borderRadius: '8px' }}
                        required
                      />
                      <span style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '4px', display: 'block' }}>
                        💡 This supplier name connects directly to the Live Paper Preview and Generated PDF PO Header.
                      </span>
                    </div>
                  </div>
                )}

                {/* TAB 3: Verifications & Remarks */}
                {leftActiveTab === 'verifications' && (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                    <div>
                      <label className="FormLabel">Requisition Raised By *</label>
                      <SmartDropdown
                        value={requisitionRaisedBy}
                        onChange={setRequisitionRaisedBy}
                        options={savedRequisitionNames}
                        placeholder="Search or type raiser name..."
                        localStorageKey={LOCAL_STORAGE_KEYS.REQUISITION_NAMES}
                        onSaveToLocalStorage={refreshSavedNames}
                        required
                      />
                    </div>
                    <div>
                      <label className="FormLabel">Prepared By *</label>
                      <SmartDropdown
                        value={preparedBy}
                        onChange={setPreparedBy}
                        options={savedPreparedNames}
                        placeholder="Search or type preparer name..."
                        localStorageKey={LOCAL_STORAGE_KEYS.PREPARED_NAMES}
                        onSaveToLocalStorage={refreshSavedNames}
                        required
                      />
                    </div>
                    <div>
                      <label className="FormLabel">Authorized By (Approved By) *</label>
                      <SmartDropdown
                        value={approvedBy}
                        onChange={setApprovedBy}
                        options={savedApprovedNames}
                        placeholder="Search or type authorizer name..."
                        localStorageKey={LOCAL_STORAGE_KEYS.APPROVED_NAMES}
                        onSaveToLocalStorage={refreshSavedNames}
                        required
                      />
                    </div>
                    <div>
                      <label className="FormLabel">Supervisor Name (Floor Incharge)</label>
                      <input
                        type="text"
                        className="form-input"
                        list="po-supervisor-suggestions"
                        placeholder="Search or type supervisor name (e.g. ROHIT / MONU)..."
                        value={supervisorName}
                        onFocus={() => {
                          if (supervisorName === 'Not Found') {
                            setSupervisorName('');
                          }
                        }}
                        onBlur={() => {
                          if (!supervisorName.trim() && selectedDesignId && lotSupervisorStatus === 'not_found') {
                            setSupervisorName('Not Found');
                          }
                        }}
                        onChange={e => {
                          setSupervisorName(e.target.value);
                          if (lotSupervisorStatus === 'found' && e.target.value.trim() !== lotResolvedSupervisor) {
                            setLotSupervisorStatus('');
                          }
                        }}
                        style={{
                          borderRadius: '8px',
                          fontWeight: supervisorName === 'Not Found' ? '700' : undefined,
                          color: supervisorName === 'Not Found' ? '#dc2626' : undefined,
                          background: supervisorName === 'Not Found' ? '#fef2f2' : undefined,
                          borderColor: supervisorName === 'Not Found' ? '#fca5a5' : undefined
                        }}
                      />
                    </div>
                    <div>
                      <label className="FormLabel">Remarks / Instructions</label>
                      <textarea
                        className="form-input"
                        placeholder="Type optional PO terms, remarks, notes here..."
                        value={remarks}
                        onChange={e => setRemarks(e.target.value)}
                        style={{ width: '100%', height: '70px', padding: '10px 14px', resize: 'vertical', borderRadius: '8px' }}
                      />
                    </div>
                  </div>
                )}

                <div style={{ display: 'flex', gap: '8px', marginTop: '20px', borderTop: '1px solid var(--border-color)', paddingTop: '16px' }}>
                  <button
                    className="btn btn-secondary"
                    onClick={() => {
                      loadAvailablePONumbers();
                      setShowLoadDialog(true);
                    }}
                    style={{ flex: 1, height: '40px', borderRadius: '8px' }}
                  >
                    <Search size={16} /> Load PO
                  </button>
                  <button
                    className="btn btn-danger"
                    onClick={resetForm}
                    style={{ height: '40px', padding: '0 16px', borderRadius: '8px' }}
                  >
                    Reset
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* RIGHT SIDE: Live paper invoice sheet */}
          <div className="po-right-pane">

            <div className="po-document-paper">

              <div>
                {/* Paper Header */}
                <div className="paper-header" style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  paddingBottom: '14px',
                  marginBottom: '16px',
                  borderBottom: '2.5px solid #1e3a8a'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <div style={{
                      width: '6px',
                      height: '38px',
                      borderRadius: '4px',
                      background: 'linear-gradient(180deg, #1e3a8a 0%, #3b82f6 100%)'
                    }} />
                    <div>
                      <h4 className="paper-company-title" style={{ margin: 0, fontSize: '20px', fontWeight: '900', letterSpacing: '0.03em', color: '#0f172a' }}>
                        STITCHPRO PVT. LTD.
                      </h4>
                      <span style={{ fontSize: '11px', fontWeight: '700', letterSpacing: '0.08em', textTransform: 'uppercase', color: '#64748b' }}>
                        Purchase Order Document
                      </span>
                    </div>
                  </div>
                  <div className="paper-po-badge" style={{
                    background: 'linear-gradient(135deg, #1e3a8a 0%, #172554 100%)',
                    color: '#ffffff',
                    padding: '7px 16px',
                    borderRadius: '999px',
                    fontSize: '13px',
                    fontWeight: '800',
                    letterSpacing: '0.04em',
                    boxShadow: '0 4px 12px rgba(30, 58, 138, 0.22)'
                  }}>
                    {poNumber}
                  </div>
                </div>

                {/* Paper Metadata Grid */}
                <div className="paper-metadata-block" style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))',
                  gap: '14px',
                  marginBottom: '16px'
                }}>
                  <div className="paper-meta-col" style={{
                    background: '#f8fafc',
                    border: '1px solid #cbd5e1',
                    borderRadius: '10px',
                    padding: '12px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '5px',
                    fontSize: '12.5px'
                  }}>
                    <div style={{ fontSize: '10px', fontWeight: '800', letterSpacing: '0.08em', textTransform: 'uppercase', color: '#1e3a8a', borderBottom: '1px solid #e2e8f0', paddingBottom: '5px', marginBottom: '2px' }}>
                      Order & Lot Details
                    </div>
                    <div><strong style={{ color: '#475569' }}>Order Date:</strong> <span style={{ color: '#0f172a', fontWeight: '600' }}>{orderDate} {orderTime}</span></div>
                    {expectedDate && <div><strong style={{ color: '#475569' }}>Expected:</strong> <span style={{ color: '#0f172a', fontWeight: '600' }}>{expectedDate} {expectedTime}</span></div>}
                    {leadHuman && <div><strong style={{ color: '#475569' }}>Lead Time:</strong> <span style={{ color: '#0f172a', fontWeight: '600' }}>{leadHuman}</span></div>}
                    {supervisorName && <div><strong style={{ color: '#475569' }}>Supervisor:</strong> <span style={{ color: '#0f172a', fontWeight: '700' }}>{supervisorName}</span></div>}
                    {(() => {
                      const uniqueLots = Array.from(new Set(
                        (rows || []).map(r => String(r?.lotNo || '').trim().replace(/^(lot\s*#?|#)/i, '').trim()).filter(Boolean)
                      ));
                      if (uniqueLots.length > 0 && (poViewMode === 'lot_po' || poViewMode === 'shade_po')) {
                        return (
                          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center', marginTop: '2px' }}>
                            <strong style={{ color: '#475569' }}>Lots &amp; Cutting Qty:</strong>
                            {uniqueLots.map(lotId => {
                              const cQty = lotCuttingQtyMap[lotId];
                              return (
                                <span key={lotId} style={{ background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1e3a8a', padding: '2px 8px', borderRadius: '6px', fontSize: '11.5px', fontWeight: '700' }}>
                                  Lot #{lotId}{cQty > 0 ? ` — ${Number(cQty).toLocaleString()} pcs` : ''}
                                </span>
                              );
                            })}
                          </div>
                        );
                      }
                      if (selectedDesignId) {
                        return (
                          <div>
                            <strong style={{ color: '#475569' }}>Lot No:</strong>{' '}
                            <span style={{ color: '#1e3a8a', fontWeight: '700' }}>
                              Lot #{matchedDesign?.id || selectedDesignId} {matchedDesign?.name ? `(${matchedDesign.name})` : ''}
                              {lotCuttingPieces > 0 ? ` — Cut Qty: ${lotCuttingPieces.toLocaleString()} pcs` : ''}
                            </span>
                          </div>
                        );
                      }
                      return null;
                    })()}
                  </div>
                  <div className="paper-meta-col" style={{
                    background: '#f8fafc',
                    border: '1px solid #cbd5e1',
                    borderRadius: '10px',
                    padding: '12px 14px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '5px',
                    fontSize: '12.5px'
                  }}>
                    <div style={{ fontSize: '10px', fontWeight: '800', letterSpacing: '0.08em', textTransform: 'uppercase', color: '#1e3a8a', borderBottom: '1px solid #e2e8f0', paddingBottom: '5px', marginBottom: '2px' }}>
                      Supplier Information
                    </div>
                    {poViewMode === 'shade_po' ? (
                      <>
                        <div className="print-hide" style={{ display: 'flex', flexDirection: 'column', gap: '6px', marginTop: '2px' }}>
                          <select
                            className="form-input"
                            value={allVendors.some(v => v.name === supplierName) ? supplierName : (supplierName ? '__manual__' : '')}
                            onChange={(e) => {
                              const val = e.target.value;
                              if (val === '__manual__') {
                                if (allVendors.some(v => v.name === supplierName)) setSupplierName('');
                              } else {
                                setSupplierName(val);
                              }
                            }}
                            style={{ padding: '6px 10px', fontSize: '12px', borderRadius: '7px', border: '1.5px solid #cbd5e1', fontWeight: '600' }}
                          >
                            <option value="">-- Select Supplier / Vendor --</option>
                            {allVendors.map(v => (
                              <option key={v.id || v.name} value={v.name}>{v.name}</option>
                            ))}
                            <option value="__manual__">✍️ Enter Supplier Manually...</option>
                          </select>
                          <input
                            type="text"
                            className="form-input"
                            placeholder="Or type supplier / vendor name..."
                            value={supplierName}
                            onChange={(e) => setSupplierName(e.target.value)}
                            style={{ padding: '6px 10px', fontSize: '12px', borderRadius: '7px', border: '1.5px solid #cbd5e1', fontWeight: '700' }}
                          />
                        </div>
                        <div className="print-only" style={{ display: 'none' }}>
                          <strong style={{ color: '#475569' }}>Supplier:</strong> <span style={{ color: '#0f172a', fontWeight: '700' }}>{supplierName || 'N/A'}</span>
                        </div>
                      </>
                    ) : (
                      <div><strong style={{ color: '#475569' }}>Supplier:</strong> <span style={{ color: '#0f172a', fontWeight: '700' }}>{supplierName || 'N/A'}</span></div>
                    )}
                  </div>
                </div>

                {/* Toggle controls paper options */}
                <div className="paper-toggles-bar print-hide" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', background: '#eff6ff', padding: '9px 14px', borderRadius: '10px', border: '1px solid #bfdbfe', flexWrap: 'wrap', gap: '10px' }}>
                  <span style={{ fontSize: '12px', fontWeight: '800', color: '#1e3a8a', textTransform: 'uppercase', letterSpacing: '0.04em' }}>PO Item Mapping</span>
                  <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
                    {(poViewMode === 'lot_po' || poViewMode === 'shade_po' || poMode !== 'normal') && (
                      <label style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11.5px', fontWeight: '700', cursor: 'pointer', color: '#0f172a', margin: 0, background: '#ffffff', padding: '4px 9px', borderRadius: '6px', border: '1px solid #cbd5e1' }}>
                        <input type="checkbox" checked={lotNoEnabled} onChange={e => {
                          const checked = e.target.checked;
                          setLotNoEnabled(checked);
                          if (checked && selectedDesignId) {
                            setRows(prev => prev.map(r => ({ ...r, lotNo: r.lotNo || String(matchedDesign?.id || selectedDesignId) })));
                          }
                        }} style={{ width: '14px', height: '14px', cursor: 'pointer', accentColor: '#1e3a8a' }} />
                        Lot No
                      </label>
                    )}
                    <label style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11.5px', fontWeight: '700', cursor: 'pointer', color: '#0f172a', margin: 0, background: '#ffffff', padding: '4px 9px', borderRadius: '6px', border: '1px solid #cbd5e1' }}>
                      <input type="checkbox" checked={brandEnabled} onChange={e => {
                        const checked = e.target.checked;
                        setBrandEnabled(checked);
                        setLocalStorageItem(LOCAL_STORAGE_KEYS.BRAND_ENABLED, checked);
                        if (checked && matchedDesign?.brand) {
                          setRows(prev => prev.map(r => ({ ...r, brand: r.brand || matchedDesign.brand })));
                        }
                      }} style={{ width: '14px', height: '14px', cursor: 'pointer', accentColor: '#1e3a8a' }} />
                      Brand
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11.5px', fontWeight: '700', cursor: 'pointer', color: '#0f172a', margin: 0, background: '#ffffff', padding: '4px 9px', borderRadius: '6px', border: '1px solid #cbd5e1' }}>
                      <input type="checkbox" checked={shadeEnabled} onChange={e => {
                        setShadeEnabled(e.target.checked);
                        setLocalStorageItem(LOCAL_STORAGE_KEYS.SHADE_ENABLED, e.target.checked);
                      }} style={{ width: '14px', height: '14px', cursor: 'pointer', accentColor: '#1e3a8a' }} />
                      Shade
                    </label>
                    <label style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11.5px', fontWeight: '700', cursor: 'pointer', color: '#0f172a', margin: 0, background: '#ffffff', padding: '4px 9px', borderRadius: '6px', border: '1px solid #cbd5e1' }}>
                      <input type="checkbox" checked={gstEnabled} onChange={e => {
                        setGstEnabled(e.target.checked);
                        setLocalStorageItem(LOCAL_STORAGE_KEYS.GST_ENABLED, e.target.checked);
                      }} style={{ width: '14px', height: '14px', cursor: 'pointer', accentColor: '#1e3a8a' }} />
                      Tax (GST)
                    </label>
                    {gstEnabled && (
                      <div style={{ display: 'flex', gap: '4px', alignItems: 'center' }}>
                        <div style={{ display: 'flex', gap: '3px' }}>
                          {[12, 18, 28].map(p => (
                            <button
                              key={p}
                              type="button"
                              className={`preset-pill ${gstPercentage === p ? 'active' : ''}`}
                              onClick={() => {
                                setGstPercentage(p);
                                setLocalStorageItem(LOCAL_STORAGE_KEYS.GST_PERCENTAGE, p);
                              }}
                              style={{
                                padding: '2px 9px', fontSize: '10.5px', borderRadius: '999px', height: '24px', border: gstPercentage === p ? '1px solid #1e3a8a' : '1px solid #cbd5e1', cursor: 'pointer',
                                background: gstPercentage === p ? '#1e3a8a' : '#ffffff',
                                color: gstPercentage === p ? '#ffffff' : '#475569',
                                fontWeight: '700', display: 'flex', alignItems: 'center', transition: 'all 0.15s'
                              }}
                            >
                              {p}%
                            </button>
                          ))}
                        </div>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '2px' }}>
                          <input
                            type="number"
                            value={![12, 18, 28].includes(gstPercentage) ? gstPercentage : ''}
                            onChange={(e) => {
                              const val = parseFloat(e.target.value);
                              const p = isNaN(val) ? 0 : val;
                              setGstPercentage(p);
                              setLocalStorageItem(LOCAL_STORAGE_KEYS.GST_PERCENTAGE, p);
                            }}
                            placeholder="Custom"
                            style={{
                              width: '68px',
                              height: '24px',
                              padding: '2px 6px',
                              fontSize: '11px',
                              borderRadius: '6px',
                              border: '1px solid #cbd5e1',
                              textAlign: 'center',
                              background: '#ffffff',
                              color: '#0f172a'
                            }}
                          />
                          <span style={{ fontSize: '10.5px', fontWeight: '700', color: '#475569' }}>%</span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>

                {/* Paper Items Table */}
                {(poViewMode === 'create' || poViewMode === 'lot_po') ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', width: '100%' }}>
                    <datalist id="open-po-st-codes-datalist">
                      {(openPoDbItemCodes || []).map(ic => (
                        <option key={ic.item_code} value={ic.item_code}>
                          {`${ic.item_code} — ${ic.item_name || ''}${ic.category ? ` [${String(ic.category).toUpperCase()}]` : ''}${ic.brand ? ` (${ic.brand})` : ''}`}
                        </option>
                      ))}
                    </datalist>

                    {rows.map((row, idx) => {
                      const rawCat = row.openCategory !== undefined ? row.openCategory : (row.description || row.itemCode ? (row.department || '') : '');
                      const selectedCat = String(rawCat || '').trim().toUpperCase();
                      const catItemOptions = getOpenPoItemsForCategory(selectedCat);
                      const stats = getOpenPoItemStats(selectedCat, row.description, row.brand, row.itemCode);
                      const rowPhoto = stats.photoUrl || row.photoUrl || '';
                      const rowStCode = row.itemCode || stats.itemCode || '';
                      const rowSelectKey = row.itemCode
                        ? `ic:${String(row.itemCode).trim().toUpperCase()}`
                        : (row.description ? (catItemOptions.find(o => o.name.toLowerCase() === String(row.description).trim().toLowerCase())?.key || `mat:${row.description}`) : '');
                      const hasSelectOpt = !rowSelectKey || catItemOptions.some(o => o.key === rowSelectKey);
                      const rowAmt = (+row.qty || 0) * (+row.rate || 0);

                      return (
                        <div
                          key={idx}
                          style={{
                            borderRadius: '14px',
                            border: '1.5px solid #cbd5e1',
                            background: '#ffffff',
                            boxShadow: '0 4px 16px rgba(15, 23, 42, 0.05)',
                            overflow: 'hidden'
                          }}
                        >
                          {/* Container A1: Navy Item Header Bar */}
                          <div style={{
                            display: 'flex',
                            flexWrap: 'wrap',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '10px',
                            padding: '9px 14px',
                            background: 'linear-gradient(135deg, #0f2557 0%, #1e3a8a 100%)',
                            color: '#ffffff'
                          }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                              <span style={{
                                background: 'rgba(255,255,255,0.18)',
                                color: '#ffffff',
                                fontWeight: '900',
                                fontSize: '11px',
                                padding: '3px 9px',
                                borderRadius: '999px',
                                border: '1px solid rgba(255,255,255,0.28)'
                              }}>
                                ITEM #{idx + 1}
                              </span>
                              {poViewMode === 'lot_po' && row.lotNo && (() => {
                                const cleanLot = String(row.lotNo).trim().replace(/^(lot\s*#?|#)/i, '').trim();
                                const cutQty = lotCuttingQtyMap[cleanLot] || 0;
                                return (
                                  <>
                                    <span style={{
                                      background: '#dbeafe',
                                      color: '#1e3a8a',
                                      fontWeight: '900',
                                      fontSize: '11.5px',
                                      padding: '3px 9px',
                                      borderRadius: '6px'
                                    }}>
                                      LOT #{cleanLot}
                                    </span>
                                    {cutQty > 0 && (
                                      <span style={{
                                        background: 'rgba(16, 185, 129, 0.22)',
                                        color: '#a7f3d0',
                                        fontWeight: '800',
                                        fontSize: '11px',
                                        padding: '3px 8px',
                                        borderRadius: '6px'
                                      }}>
                                        Cut Qty: {Number(cutQty).toLocaleString()} pcs
                                      </span>
                                    )}
                                  </>
                                );
                              })()}
                              {rowStCode && (
                                <span style={{
                                  background: '#ffffff',
                                  color: '#0f2557',
                                  fontFamily: 'monospace',
                                  fontWeight: '900',
                                  fontSize: '11.5px',
                                  padding: '3px 9px',
                                  borderRadius: '6px'
                                }}>
                                  {rowStCode}
                                </span>
                              )}
                              <span style={{ fontWeight: '700', fontSize: '12.5px', color: '#e2e8f0' }}>
                                {row.description ? row.description : (poViewMode === 'lot_po' ? `BOM: ${row.department || 'Item'} — Choose Item to Map` : 'Select ST Code or Category & Item')}
                              </span>
                              {poViewMode === 'lot_po' && (
                                <span style={{
                                  background: row.description ? '#dcfce7' : '#fef3c7',
                                  color: row.description ? '#15803d' : '#92400e',
                                  fontWeight: '800',
                                  fontSize: '10.5px',
                                  padding: '2px 8px',
                                  borderRadius: '6px'
                                }}>
                                  {row.description ? '✓ Mapped' : '⚠ Not Mapped — Choose Item'}
                                </span>
                              )}
                              {selectedCat && (
                                <span style={{
                                  background: 'rgba(59, 130, 246, 0.28)',
                                  color: '#bfdbfe',
                                  fontWeight: '700',
                                  fontSize: '10.5px',
                                  padding: '2px 8px',
                                  borderRadius: '6px',
                                  textTransform: 'uppercase'
                                }}>
                                  {selectedCat}
                                </span>
                              )}
                            </div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                              <div style={{
                                background: 'rgba(255,255,255,0.14)',
                                border: '1px solid rgba(255,255,255,0.25)',
                                padding: '4px 12px',
                                borderRadius: '8px',
                                fontSize: '12.5px',
                                fontWeight: '900',
                                color: '#ffffff'
                              }}>
                                Amount: ₹{fmtMoney(rowAmt)}
                              </div>
                              <button
                                type="button"
                                onClick={() => removeRow(idx)}
                                title="Remove Item Row"
                                style={{
                                  background: 'rgba(239, 68, 68, 0.18)',
                                  border: '1px solid rgba(252, 165, 165, 0.45)',
                                  color: '#fecaca',
                                  borderRadius: '7px',
                                  padding: '5px 8px',
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  fontSize: '11px',
                                  fontWeight: '700'
                                }}
                              >
                                <Trash2 size={13} />
                              </button>
                            </div>
                          </div>

                          {/* Card Body */}
                          <div style={{ padding: '14px', display: 'flex', flexDirection: 'column', gap: '12px' }}>
                            {/* Row 1: Photo + 4 Identity Containers */}
                            <div style={{ display: 'flex', gap: '14px', alignItems: 'center', flexWrap: 'wrap' }}>
                              <div style={{ flexShrink: 0 }}>
                                {rowPhoto ? (
                                  <button
                                    type="button"
                                    onClick={() => setOpenPoZoomPhoto({ url: rowPhoto, itemCode: rowStCode, name: row.description })}
                                    title="Click to zoom item photo"
                                    style={{
                                      padding: 0,
                                      border: '2px solid #93c5fd',
                                      borderRadius: '10px',
                                      overflow: 'hidden',
                                      width: '62px',
                                      height: '62px',
                                      cursor: 'pointer',
                                      background: '#fff',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      boxShadow: '0 2px 8px rgba(37, 99, 235, 0.12)'
                                    }}
                                  >
                                    <img src={rowPhoto} alt={row.description || rowStCode} style={{ width: '100%', height: '100%', objectFit: 'cover' }} />
                                  </button>
                                ) : (
                                  <div
                                    title={row.description ? 'No photo uploaded for this item' : 'Select item or ST code'}
                                    style={{
                                      width: '62px',
                                      height: '62px',
                                      borderRadius: '10px',
                                      border: '1.5px dashed #cbd5e1',
                                      background: '#f8fafc',
                                      color: '#94a3b8',
                                      fontSize: '10.5px',
                                      fontWeight: '700',
                                      display: 'flex',
                                      alignItems: 'center',
                                      justifyContent: 'center',
                                      textAlign: 'center'
                                    }}
                                  >
                                    No Img
                                  </div>
                                )}
                              </div>

                              <div className="open-po-identity-grid">
                                {/* ST CODE */}
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                  <label style={{ fontSize: '10.5px', fontWeight: '800', color: '#475569', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                                    ST Code
                                  </label>
                                  <input
                                    type="text"
                                    list="open-po-st-codes-datalist"
                                    value={row.itemCode || ''}
                                    onChange={e => {
                                      const val = e.target.value.toUpperCase();
                                      const exact = (openPoDbItemCodes || []).find(
                                        ic => String(ic?.item_code || '').trim().toUpperCase() === val.trim()
                                      );
                                      if (exact) {
                                        const catUpper = String(exact.category || '').trim().toUpperCase();
                                        if (poViewMode === 'lot_po' && selectedCat && catUpper && catUpper !== selectedCat) {
                                          alert(`⚠ Category Locked!\n\nThis row is locked to "${row.department || selectedCat}" (${selectedCat}). You cannot select "${exact.item_code}" (${catUpper}) here.`);
                                          return;
                                        }
                                        const icStats = getOpenPoItemStats(catUpper, exact.item_name, exact.brand, exact.item_code);
                                        updateRow(idx, {
                                          itemCode: exact.item_code,
                                          openCategory: poViewMode === 'lot_po' ? (selectedCat || catUpper) : catUpper,
                                          department: poViewMode === 'lot_po' ? (row.department || catUpper || 'TRIMS') : (catUpper || 'TRIMS'),
                                          description: exact.item_name || '',
                                          brand: exact.brand || icStats.defaultBrand || '',
                                          uom: exact.uom || icStats.defaultUom || 'PCS',
                                          rate: Number(exact.rate) || icStats.defaultRate || 0,
                                          photoUrl: exact.photo_url || icStats.photoUrl || ''
                                        });
                                        syncOpenPoAllotmentForRow(idx);
                                      } else {
                                        updateRow(idx, { itemCode: val });
                                      }
                                    }}
                                    onBlur={e => {
                                      const found = handleOpenPoStCodeLookup(e.target.value);
                                      if (found) {
                                        const catUpper = String(found.category || '').trim().toUpperCase();
                                        if (poViewMode === 'lot_po' && selectedCat && catUpper && catUpper !== selectedCat) {
                                          alert(`⚠ Category Locked!\n\nThis row is locked to "${row.department || selectedCat}" (${selectedCat}). You cannot select "${found.item_code}" (${catUpper}) here.`);
                                          updateRow(idx, { itemCode: row.itemCode && row.itemCode !== found.item_code ? row.itemCode : '' });
                                          return;
                                        }
                                        const icStats = getOpenPoItemStats(catUpper, found.item_name, found.brand, found.item_code);
                                        updateRow(idx, {
                                          itemCode: found.item_code,
                                          openCategory: poViewMode === 'lot_po' ? (selectedCat || catUpper) : catUpper,
                                          department: poViewMode === 'lot_po' ? (row.department || catUpper || 'TRIMS') : (catUpper || 'TRIMS'),
                                          description: found.item_name || '',
                                          brand: found.brand || icStats.defaultBrand || '',
                                          uom: found.uom || icStats.defaultUom || 'PCS',
                                          rate: Number(found.rate) || icStats.defaultRate || 0,
                                          photoUrl: found.photo_url || icStats.photoUrl || ''
                                        });
                                        syncOpenPoAllotmentForRow(idx);
                                      }
                                    }}
                                    placeholder="ST00001"
                                    style={{
                                      width: '100%',
                                      height: '38px',
                                      boxSizing: 'border-box',
                                      padding: '6px 10px',
                                      fontSize: '12.5px',
                                      fontWeight: '800',
                                      fontFamily: 'monospace',
                                      borderRadius: '8px',
                                      border: rowStCode ? '1.5px solid #2563eb' : '1px solid #cbd5e1',
                                      background: rowStCode ? '#eff6ff' : '#ffffff',
                                      color: '#1e3a8a',
                                      textTransform: 'uppercase'
                                    }}
                                  />
                                </div>

                                {/* CATEGORY (Locked to BOM Item / Category in Lot PO) */}
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                  <label style={{ fontSize: '10.5px', fontWeight: '800', color: '#475569', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                                    {poViewMode === 'lot_po' ? 'BOM Category (Locked)' : 'Category *'}
                                  </label>
                                  <select
                                    value={selectedCat}
                                    disabled={poViewMode === 'lot_po'}
                                    disabled={poViewMode === 'lot_po'}
                                    title={poViewMode === 'lot_po' ? 'Category is locked to the eligible BOM item from Step 1' : 'Select Category'}
                                    onChange={e => {
                                      if (poViewMode === 'lot_po') return;
                                      const newCat = e.target.value;
                                      updateRow(idx, {
                                        openCategory: newCat,
                                        department: newCat,
                                        itemCode: '',
                                        photoUrl: '',
                                        description: '',
                                        brand: '',
                                        uom: 'PCS',
                                        rate: 0
                                      });
                                    }}
                                    style={{
                                      width: '100%',
                                      height: '38px',
                                      padding: '6px 10px',
                                      fontSize: '12.5px',
                                      fontWeight: '700',
                                      borderRadius: '8px',
                                      border: '1px solid #cbd5e1',
                                      background: poViewMode === 'lot_po' ? '#f1f5f9' : '#ffffff',
                                      color: poViewMode === 'lot_po' ? '#334155' : '#0f172a',
                                      cursor: poViewMode === 'lot_po' ? 'not-allowed' : 'pointer'
                                    }}
                                  >
                                    <option value="">{poViewMode === 'lot_po' && row.department ? `BOM: ${row.department}` : '-- Category --'}</option>
                                    {selectedCat && !openPoCategories.includes(selectedCat) && (
                                      <option value={selectedCat}>{selectedCat}</option>
                                    )}
                                    {openPoCategories.map(c => (
                                      <option key={c} value={c}>{c}</option>
                                    ))}
                                  </select>
                                </div>

                                {/* ITEM NAME */}
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                                    <label style={{ fontSize: '10.5px', fontWeight: '800', color: '#475569', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                                      Item Name *
                                    </label>
                                    <button
                                      type="button"
                                      onClick={() => {
                                        setOpenPoItemSearchQuery('');
                                        setOpenPoItemSearchAllCats(!selectedCat);
                                        setOpenPoItemSearchModal({ rowIdx: idx, category: selectedCat });
                                      }}
                                      title="Fast search item by name, ST code, or brand"
                                      style={{
                                        border: '1px solid #93c5fd',
                                        background: '#eff6ff',
                                        color: '#1d4ed8',
                                        borderRadius: '6px',
                                        padding: '2px 8px',
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        fontSize: '10.5px',
                                        fontWeight: '800'
                                      }}
                                    >
                                      <Search size={11} />
                                      <span>{poViewMode === 'lot_po' && !row.description ? 'Choose & Map' : 'Search'}</span>
                                    </button>
                                  </div>
                                  <SearchablePoItemSelect
                                    value={rowSelectKey}
                                    options={catItemOptions}
                                    placeholder={poViewMode === 'lot_po'
                                      ? (selectedCat ? `⚠ Choose Item to Map (${row.department || selectedCat})...` : '⚠ Choose Category / Item to Map...')
                                      : (selectedCat ? '-- Select Item Name --' : '-- Select Category First --')}
                                    fallbackLabel={!hasSelectOpt && rowSelectKey
                                      ? `${rowStCode ? `${rowStCode} — ` : ''}${row.description || rowStCode}${row.brand ? ` (${row.brand})` : ''}`
                                      : ''}
                                    isWarning={poViewMode === 'lot_po' && !row.description}
                                    onChange={(chosenKey) => {
                                      const matchedOpt = catItemOptions.find(o => o.key === chosenKey);
                                      if (!matchedOpt) {
                                        updateRow(idx, { itemCode: '', photoUrl: '', description: '', brand: '', uom: 'PCS', rate: 0 });
                                        return;
                                      }
                                      const itemStats = getOpenPoItemStats(selectedCat, matchedOpt.name, matchedOpt.brand, matchedOpt.itemCode);
                                      updateRow(idx, {
                                        openCategory: selectedCat,
                                        department: poViewMode === 'lot_po' ? (row.department || selectedCat || 'TRIMS') : (selectedCat || 'TRIMS'),
                                        itemCode: matchedOpt.itemCode || itemStats.itemCode || '',
                                        photoUrl: matchedOpt.photoUrl || itemStats.photoUrl || '',
                                        description: matchedOpt.name,
                                        brand: matchedOpt.brand || itemStats.defaultBrand || '',
                                        uom: matchedOpt.uom || itemStats.defaultUom || 'PCS',
                                        rate: matchedOpt.rate || itemStats.defaultRate || 0
                                      });
                                      syncOpenPoAllotmentForRow(idx);
                                    }}
                                  />
                                </div>

                                {/* BRAND NAME */}
                                <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                  <label style={{ fontSize: '10.5px', fontWeight: '800', color: '#475569', letterSpacing: '0.04em', textTransform: 'uppercase' }}>
                                    Brand Name
                                  </label>
                                  <SmartDropdown
                                    value={row.brand}
                                    onChange={val => {
                                      updateRow(idx, { brand: val });
                                      saveBrandWithDebounce(val);
                                    }}
                                    options={Array.from(new Set([...stats.brandOptions, ...allBrandOptions]))}
                                    placeholder="Brand..."
                                    localStorageKey={LOCAL_STORAGE_KEYS.BRANDS}
                                    onSaveToLocalStorage={() => setSavedBrands(getLocalStorageItem(LOCAL_STORAGE_KEYS.BRANDS, []))}
                                  />
                                </div>
                              </div>
                            </div>

                            {/* Row 2: 6 Balance Sheet & Order Entry Containers */}
                            <div className="open-po-metrics-grid" style={{ position: 'relative', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '10px 12px' }}>
                              {openPoRowLoading[idx] && (
                                <div style={{
                                  position: 'absolute',
                                  inset: 0,
                                  zIndex: 10,
                                  background: 'rgba(255, 255, 255, 0.88)',
                                  backdropFilter: 'blur(2px)',
                                  borderRadius: '10px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  gap: '10px',
                                  color: '#0f2557',
                                  fontWeight: '800',
                                  fontSize: '12.5px'
                                }}>
                                  <RefreshCw size={16} style={{ animation: 'openPoSpin 0.8s linear infinite', color: '#1d4ed8' }} />
                                  <span>Fetching Live Stock &amp; Virtual Allotment...</span>
                                </div>
                              )}
                              {/* IN STOCK */}
                              <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '4px', background: '#ffffff', border: '1px solid #dcfce7', borderRadius: '8px', padding: '8px 10px' }}>
                                <span style={{ fontSize: '10px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase' }}>In Stock</span>
                                <span style={{ fontSize: '15px', fontWeight: '900', color: row.description ? '#15803d' : '#94a3b8' }}>
                                  {row.description ? stats.inStock.toLocaleString() : '—'}
                                </span>
                              </div>

                              {/* VIRTUAL ALLOT. */}
                              <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '4px', background: '#ffffff', border: '1px solid #dbeafe', borderRadius: '8px', padding: '8px 10px' }}>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
                                  <span style={{ fontSize: '10px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase' }}>Virtual Allot.</span>
                                  {row.description && Array.isArray(stats.virtualLots) && stats.virtualLots.length > 0 && (
                                    <button
                                      type="button"
                                      onClick={() => setOpenPoVirtualLotsModal({
                                        itemCode: rowStCode,
                                        itemName: row.description,
                                        total: stats.virtualAllotment,
                                        lots: stats.virtualLots
                                      })}
                                      title="View lots against this virtual allotment"
                                      style={{
                                        border: '1px solid #bfdbfe',
                                        background: '#eff6ff',
                                        color: '#1d4ed8',
                                        borderRadius: '5px',
                                        padding: '2px 5px',
                                        cursor: 'pointer',
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '3px',
                                        fontSize: '10px',
                                        fontWeight: '800'
                                      }}
                                    >
                                      <Eye size={12} />
                                    </button>
                                  )}
                                </div>
                                <span style={{ fontSize: '15px', fontWeight: '900', color: row.description ? '#1d4ed8' : '#94a3b8' }}>
                                  {row.description ? stats.virtualAllotment.toLocaleString() : '—'}
                                </span>
                              </div>

                              {/* BALANCE */}
                              <div style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '4px', background: '#ffffff', border: `1px solid ${stats.netBalance < 0 ? '#fecaca' : '#dcfce7'}`, borderRadius: '8px', padding: '8px 10px' }}>
                                <span style={{ fontSize: '10px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase' }}>Balance</span>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                                  <span style={{ fontSize: '15px', fontWeight: '900', color: !row.description ? '#94a3b8' : (stats.netBalance < 0 ? '#b91c1c' : '#15803d') }}>
                                    {!row.description ? '—' : (stats.netBalance > 0 ? `+${stats.netBalance.toLocaleString()}` : stats.netBalance.toLocaleString())}
                                  </span>
                                  {row.description && stats.netBalance < 0 && (
                                    <button
                                      type="button"
                                      onClick={() => updateRow(idx, { qty: Math.abs(stats.netBalance) })}
                                      style={{ border: 'none', background: '#eff6ff', color: '#1d4ed8', fontSize: '10px', fontWeight: '800', cursor: 'pointer', padding: '2px 6px', borderRadius: '5px', textDecoration: 'none' }}
                                    >
                                      Fill {Math.abs(stats.netBalance)}
                                    </button>
                                  )}
                                </div>
                              </div>

                              {/* ORDER PCS */}
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                <label style={{ fontSize: '10px', fontWeight: '800', color: '#1e3a8a', textTransform: 'uppercase' }}>Order Pcs *</label>
                                <input
                                  type="number"
                                  value={row.qty || ''}
                                  onChange={e => updateRow(idx, { qty: parseFloat(e.target.value) || 0 })}
                                  style={{ width: '100%', height: '36px', boxSizing: 'border-box', textAlign: 'right', padding: '6px 10px', fontSize: '13.5px', fontWeight: '900', borderRadius: '8px', border: '1.5px solid #2563eb', color: '#0f2557', background: '#ffffff' }}
                                  placeholder="0"
                                  min="0"
                                  required
                                />
                              </div>

                              {/* UOM */}
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                <label style={{ fontSize: '10px', fontWeight: '800', color: '#475569', textTransform: 'uppercase' }}>UOM *</label>
                                <select
                                  value={row.uom}
                                  onChange={e => updateRow(idx, { uom: e.target.value })}
                                  style={{ width: '100%', height: '36px', padding: '6px 8px', fontSize: '12.5px', fontWeight: '700', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff' }}
                                >
                                  <option value="">UOM</option>
                                  {UOM_OPTIONS.map(u => (
                                    <option key={u} value={u}>{u}</option>
                                  ))}
                                </select>
                              </div>

                              {/* RATE */}
                              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                                <label style={{ fontSize: '10px', fontWeight: '800', color: '#475569', textTransform: 'uppercase' }}>Rate (₹)</label>
                                <input
                                  type="number"
                                  value={row.rate || ''}
                                  onChange={e => updateRow(idx, { rate: parseFloat(e.target.value) || 0 })}
                                  style={{ width: '100%', height: '36px', boxSizing: 'border-box', textAlign: 'right', padding: '6px 10px', fontSize: '13px', fontWeight: '700', borderRadius: '8px', border: '1px solid #cbd5e1', background: '#ffffff' }}
                                  placeholder="0.00"
                                  min="0"
                                />
                              </div>
                            </div>
                          </div>
                        </div>
                      );
                    })}

                    {/* Balance Sheet Totals Summary Strip */}
                    {(() => {
                      let sumStock = 0;
                      let sumAllot = 0;
                      let sumOrder = 0;
                      let sumAmt = 0;
                      rows.forEach(r => {
                        const st = getOpenPoItemStats(r.openCategory || r.department, r.description, r.brand, r.itemCode);
                        sumStock += st.inStock;
                        sumAllot += st.virtualAllotment;
                        sumOrder += Number(r.qty) || 0;
                        sumAmt += (Number(r.qty) || 0) * (Number(r.rate) || 0);
                      });
                      const netBal = Math.round((sumStock - sumAllot) * 100) / 100;
                      return (
                        <div className="open-po-summary-grid" style={{
                          background: '#eff6ff',
                          border: '1.5px solid #1e3a8a',
                          borderRadius: '12px',
                          padding: '12px 16px'
                        }}>
                          <div>
                            <div style={{ fontSize: '10px', fontWeight: '800', color: '#475569', textTransform: 'uppercase' }}>Total Items</div>
                            <div style={{ fontSize: '15px', fontWeight: '900', color: '#0f2557' }}>{rows.length} {rows.length === 1 ? 'Row' : 'Rows'}</div>
                          </div>
                          <div>
                            <div style={{ fontSize: '10px', fontWeight: '800', color: '#475569', textTransform: 'uppercase' }}>Total In Stock</div>
                            <div style={{ fontSize: '15px', fontWeight: '900', color: '#15803d' }}>{sumStock.toLocaleString()}</div>
                          </div>
                          <div>
                            <div style={{ fontSize: '10px', fontWeight: '800', color: '#475569', textTransform: 'uppercase' }}>Total Virtual Allot.</div>
                            <div style={{ fontSize: '15px', fontWeight: '900', color: '#1d4ed8' }}>{sumAllot.toLocaleString()}</div>
                          </div>
                          <div>
                            <div style={{ fontSize: '10px', fontWeight: '800', color: '#475569', textTransform: 'uppercase' }}>Net Balance</div>
                            <div style={{ fontSize: '15px', fontWeight: '900', color: netBal < 0 ? '#b91c1c' : '#15803d' }}>
                              {netBal > 0 ? `+${netBal.toLocaleString()}` : netBal.toLocaleString()}
                            </div>
                          </div>
                          <div>
                            <div style={{ fontSize: '10px', fontWeight: '800', color: '#475569', textTransform: 'uppercase' }}>Order Qty / Amount</div>
                            <div style={{ fontSize: '15px', fontWeight: '900', color: '#0f2557' }}>
                              {sumOrder.toLocaleString()} pcs • ₹{fmtMoney(sumAmt)}
                            </div>
                          </div>
                        </div>
                      );
                    })()}

                    {openPoItemSearchModal && createPortal(
                      <div
                        onClick={() => setOpenPoItemSearchModal(null)}
                        style={{
                          position: 'fixed',
                          inset: 0,
                          background: 'rgba(15, 23, 42, 0.72)',
                          zIndex: 99999,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: '20px'
                        }}
                      >
                        <div
                          onClick={e => e.stopPropagation()}
                          style={{
                            background: '#ffffff',
                            borderRadius: '14px',
                            padding: '18px',
                            maxWidth: '640px',
                            width: '100%',
                            maxHeight: '85vh',
                            display: 'flex',
                            flexDirection: 'column',
                            gap: '12px',
                            boxShadow: '0 24px 60px rgba(0, 0, 0, 0.35)',
                            border: '1.5px solid #cbd5e1'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1.5px solid #e2e8f0', paddingBottom: '10px' }}>
                            <div>
                              <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#1d4ed8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                Fast Item Finder
                              </div>
                              <div style={{ fontSize: '15px', fontWeight: '900', color: '#0f172a' }}>
                                Search Item Name, ST Code or Brand
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setOpenPoItemSearchModal(null)}
                              style={{ background: '#f1f5f9', border: 'none', borderRadius: '8px', padding: '6px', cursor: 'pointer', color: '#334155' }}
                            >
                              <X size={16} />
                            </button>
                          </div>

                          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                            <div style={{ position: 'relative', flex: 1, minWidth: '220px' }}>
                              <Search size={15} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
                              <input
                                type="text"
                                autoFocus
                                value={openPoItemSearchQuery}
                                onChange={e => setOpenPoItemSearchQuery(e.target.value)}
                                placeholder="Type item name, ST00613, or brand..."
                                style={{
                                  width: '100%',
                                  height: '40px',
                                  boxSizing: 'border-box',
                                  padding: '8px 12px 8px 34px',
                                  fontSize: '13px',
                                  fontWeight: '700',
                                  borderRadius: '9px',
                                  border: '1.5px solid #2563eb',
                                  outline: 'none'
                                }}
                              />
                            </div>
                            {openPoItemSearchModal.category && poViewMode !== 'lot_po' && (
                              <button
                                type="button"
                                onClick={() => setOpenPoItemSearchAllCats(prev => !prev)}
                                style={{
                                  height: '40px',
                                  padding: '0 12px',
                                  borderRadius: '9px',
                                  border: '1px solid #cbd5e1',
                                  background: openPoItemSearchAllCats ? '#1e3a8a' : '#eff6ff',
                                  color: openPoItemSearchAllCats ? '#ffffff' : '#1e3a8a',
                                  fontSize: '12px',
                                  fontWeight: '800',
                                  cursor: 'pointer'
                                }}
                              >
                                {openPoItemSearchAllCats ? 'Showing: All Categories' : `Only: ${openPoItemSearchModal.category}`}
                              </button>
                            )}
                            {openPoItemSearchModal.category && poViewMode === 'lot_po' && (
                              <span style={{
                                height: '40px',
                                padding: '0 12px',
                                borderRadius: '9px',
                                border: '1px solid #93c5fd',
                                background: '#eff6ff',
                                color: '#1e3a8a',
                                fontSize: '12px',
                                fontWeight: '800',
                                display: 'inline-flex',
                                alignItems: 'center'
                              }}>
                                🔒 Locked: {openPoItemSearchModal.category}
                              </span>
                            )}
                          </div>

                          <div style={{ overflowY: 'auto', maxHeight: '420px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                            {(() => {
                              const pool = getOpenPoItemsForCategory(openPoItemSearchAllCats ? '' : openPoItemSearchModal.category);
                              const q = openPoItemSearchQuery.trim().toLowerCase();
                              const filtered = q
                                ? pool.filter(opt =>
                                  String(opt.name || '').toLowerCase().includes(q) ||
                                  String(opt.itemCode || '').toLowerCase().includes(q) ||
                                  String(opt.brand || '').toLowerCase().includes(q)
                                )
                                : pool;
                              const visible = filtered.slice(0, 60);
                              if (visible.length === 0) {
                                return (
                                  <div style={{ padding: '24px', textAlign: 'center', color: '#64748b', fontSize: '13px', fontWeight: '600' }}>
                                    No matching items found. Try switching to All Categories or check spelling.
                                  </div>
                                );
                              }
                              return visible.map(opt => {
                                const icRecord = opt.itemCode
                                  ? (openPoDbItemCodes || []).find(ic => String(ic?.item_code || '').trim().toUpperCase() === opt.itemCode)
                                  : null;
                                const optCat = String(icRecord?.category || openPoItemSearchModal.category || 'TRIMS').trim().toUpperCase();
                                return (
                                  <button
                                    key={opt.key}
                                    type="button"
                                    onClick={() => {
                                      const rIdx = openPoItemSearchModal.rowIdx;
                                      const itemStats = getOpenPoItemStats(optCat, opt.name, opt.brand, opt.itemCode);
                                      updateRow(rIdx, {
                                        openCategory: optCat,
                                        department: poViewMode === 'lot_po' ? (rows[rIdx]?.department || optCat || 'TRIMS') : (optCat || 'TRIMS'),
                                        itemCode: opt.itemCode || itemStats.itemCode || '',
                                        photoUrl: opt.photoUrl || itemStats.photoUrl || '',
                                        description: opt.name,
                                        brand: opt.brand || itemStats.defaultBrand || '',
                                        uom: opt.uom || itemStats.defaultUom || 'PCS',
                                        rate: opt.rate || itemStats.defaultRate || 0
                                      });
                                      syncOpenPoAllotmentForRow(rIdx);
                                      setOpenPoItemSearchModal(null);
                                    }}
                                    style={{
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '12px',
                                      padding: '8px 10px',
                                      borderRadius: '10px',
                                      border: '1px solid #e2e8f0',
                                      background: '#ffffff',
                                      cursor: 'pointer',
                                      textAlign: 'left',
                                      width: '100%'
                                    }}
                                  >
                                    {opt.photoUrl ? (
                                      <img
                                        src={opt.photoUrl}
                                        alt={opt.name}
                                        style={{ width: '48px', height: '48px', borderRadius: '8px', objectFit: 'cover', border: '1px solid #93c5fd', flexShrink: 0, background: '#fff' }}
                                      />
                                    ) : (
                                      <div style={{ width: '48px', height: '48px', borderRadius: '8px', border: '1px dashed #cbd5e1', background: '#f8fafc', color: '#94a3b8', fontSize: '9.5px', fontWeight: '700', display: 'flex', alignItems: 'center', justifyContent: 'center', flexShrink: 0 }}>
                                        No Img
                                      </div>
                                    )}
                                    <div style={{ flex: 1, minWidth: 0 }}>
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                        {opt.itemCode && (
                                          <span style={{ background: '#eff6ff', color: '#1e3a8a', border: '1px solid #93c5fd', fontFamily: 'monospace', fontWeight: '800', fontSize: '11px', padding: '1px 6px', borderRadius: '5px' }}>
                                            {opt.itemCode}
                                          </span>
                                        )}
                                        <span style={{ fontWeight: '800', fontSize: '13px', color: '#0f172a' }}>{opt.name}</span>
                                      </div>
                                      <div style={{ fontSize: '11.5px', color: '#64748b', marginTop: '2px' }}>
                                        {opt.brand ? `Brand: ${opt.brand} • ` : ''}{optCat} • {opt.uom}
                                      </div>
                                    </div>
                                    <span style={{ fontSize: '11px', fontWeight: '800', color: '#1d4ed8', background: '#eff6ff', padding: '4px 10px', borderRadius: '6px', flexShrink: 0 }}>
                                      Select
                                    </span>
                                  </button>
                                );
                              });
                            })()}
                          </div>
                        </div>
                      </div>,
                      document.body
                    )}
                    {openPoVirtualLotsModal && createPortal(
                      <div
                        onClick={() => setOpenPoVirtualLotsModal(null)}
                        style={{
                          position: 'fixed',
                          inset: 0,
                          background: 'rgba(15, 23, 42, 0.72)',
                          zIndex: 99999,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: '20px'
                        }}
                      >
                        <div
                          onClick={e => e.stopPropagation()}
                          style={{
                            background: '#ffffff',
                            borderRadius: '14px',
                            padding: '18px',
                            maxWidth: '580px',
                            width: '100%',
                            maxHeight: '85vh',
                            overflowY: 'auto',
                            boxShadow: '0 24px 60px rgba(0, 0, 0, 0.35)',
                            border: '1.5px solid #cbd5e1'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', paddingBottom: '10px', borderBottom: '1.5px solid #e2e8f0' }}>
                            <div>
                              <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#1d4ed8', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                                Virtual Allotment — Pending Lots
                              </div>
                              <div style={{ marginTop: '3px', display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                                {openPoVirtualLotsModal.itemCode && (
                                  <span style={{
                                    background: '#eff6ff',
                                    color: '#1e3a8a',
                                    border: '1px solid #93c5fd',
                                    fontFamily: 'monospace',
                                    fontWeight: '800',
                                    fontSize: '12px',
                                    padding: '2px 8px',
                                    borderRadius: '6px'
                                  }}>
                                    {openPoVirtualLotsModal.itemCode}
                                  </span>
                                )}
                                <span style={{ fontWeight: '900', fontSize: '15px', color: '#0f172a' }}>
                                  {openPoVirtualLotsModal.itemName}
                                </span>
                              </div>
                            </div>
                            <button
                              type="button"
                              onClick={() => setOpenPoVirtualLotsModal(null)}
                              style={{ background: '#f1f5f9', border: 'none', borderRadius: '8px', padding: '6px', cursor: 'pointer', color: '#334155' }}
                            >
                              <X size={16} />
                            </button>
                          </div>

                          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                            <thead>
                              <tr style={{ background: '#0f2557', color: '#ffffff' }}>
                                <th style={{ padding: '8px 10px', textAlign: 'left', fontWeight: '800' }}>LOT NO</th>
                                <th style={{ padding: '8px 10px', textAlign: 'left', fontWeight: '800' }}>DESIGN / STYLE</th>
                                <th style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '800' }}>LOT QTY</th>
                                <th style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '800' }}>PER PC</th>
                                <th style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '800' }}>REQUIRED</th>
                              </tr>
                            </thead>
                            <tbody>
                              {(openPoVirtualLotsModal.lots || []).map((l, i) => (
                                <tr key={i} style={{ borderBottom: '1px solid #e2e8f0', background: i % 2 === 0 ? '#ffffff' : '#f8fafc' }}>
                                  <td style={{ padding: '8px 10px', fontWeight: '800', color: '#1e3a8a' }}>
                                    Lot #{l.lotNo}
                                  </td>
                                  <td style={{ padding: '8px 10px', color: '#334155', fontWeight: '600' }}>{l.designName}</td>
                                  <td style={{ padding: '8px 10px', textAlign: 'right', color: '#475569' }}>{Number(l.lotQty).toLocaleString()}</td>
                                  <td style={{ padding: '8px 10px', textAlign: 'right', color: '#475569' }}>{l.perPiece}</td>
                                  <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '900', color: '#1d4ed8' }}>{Number(l.req).toLocaleString()}</td>
                                </tr>
                              ))}
                            </tbody>
                            <tfoot>
                              <tr style={{ background: '#eff6ff', borderTop: '2px solid #1e3a8a', fontWeight: '900', color: '#0f2557' }}>
                                <td colSpan={4} style={{ padding: '9px 10px', textAlign: 'right' }}>
                                  TOTAL VIRTUAL ALLOTMENT ({(openPoVirtualLotsModal.lots || []).length} LOTS):
                                </td>
                                <td style={{ padding: '9px 10px', textAlign: 'right', color: '#1d4ed8', fontSize: '14px' }}>
                                  {Number(openPoVirtualLotsModal.total || 0).toLocaleString()}
                                </td>
                              </tr>
                            </tfoot>
                          </table>
                        </div>
                      </div>,
                      document.body
                    )}
                    {openPoZoomPhoto && createPortal(
                      <div
                        onClick={() => setOpenPoZoomPhoto(null)}
                        style={{
                          position: 'fixed',
                          inset: 0,
                          background: 'rgba(15, 23, 42, 0.72)',
                          zIndex: 99999,
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          padding: '20px'
                        }}
                      >
                        <div
                          onClick={e => e.stopPropagation()}
                          style={{
                            background: '#ffffff',
                            borderRadius: '14px',
                            padding: '16px',
                            maxWidth: '460px',
                            width: '100%',
                            boxShadow: '0 24px 60px rgba(0, 0, 0, 0.35)',
                            border: '1.5px solid #cbd5e1'
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
                            <div>
                              {openPoZoomPhoto.itemCode && (
                                <span style={{
                                  display: 'inline-block',
                                  background: '#eff6ff',
                                  color: '#1e3a8a',
                                  border: '1px solid #93c5fd',
                                  fontFamily: 'monospace',
                                  fontWeight: '800',
                                  fontSize: '12px',
                                  padding: '2px 8px',
                                  borderRadius: '6px',
                                  marginRight: '8px'
                                }}>
                                  {openPoZoomPhoto.itemCode}
                                </span>
                              )}
                              <span style={{ fontWeight: '800', fontSize: '14px', color: '#0f172a' }}>
                                {openPoZoomPhoto.name || 'Item Photo'}
                              </span>
                            </div>
                            <button
                              type="button"
                              onClick={() => setOpenPoZoomPhoto(null)}
                              style={{ background: '#f1f5f9', border: 'none', borderRadius: '8px', padding: '6px', cursor: 'pointer', color: '#334155' }}
                            >
                              <X size={16} />
                            </button>
                          </div>
                          <div style={{ borderRadius: '10px', overflow: 'hidden', border: '1px solid #e2e8f0', background: '#f8fafc', textAlign: 'center' }}>
                            <img
                              src={openPoZoomPhoto.url}
                              alt={openPoZoomPhoto.name || openPoZoomPhoto.itemCode}
                              style={{ maxWidth: '100%', maxHeight: '360px', objectFit: 'contain', display: 'block', margin: '0 auto' }}
                            />
                          </div>
                        </div>
                      </div>,
                      document.body
                    )}
                  </div>
                ) : (
                  <div className="custom-table-container" style={{ borderRadius: '10px', border: '1px solid #cbd5e1', overflow: 'hidden', boxShadow: '0 2px 10px rgba(15, 23, 42, 0.04)' }}>
                    <table className="custom-table" style={{ background: 'transparent', width: '100%', borderCollapse: 'collapse' }}>
                      <thead>
                        <tr style={{ background: 'linear-gradient(135deg, #1e3a8a 0%, #0f172a 100%)' }}>
                          <th style={{ width: '38px', textAlign: 'center', color: '#ffffff', fontSize: '11px', fontWeight: '700', letterSpacing: '0.05em', padding: '10px 8px', background: 'transparent' }}>#</th>
                          {(poViewMode === 'lot_po' || poViewMode === 'shade_po' || poMode !== 'normal') && lotNoEnabled && <th style={{ width: '125px', color: '#ffffff', fontSize: '11px', fontWeight: '700', letterSpacing: '0.05em', padding: '10px 8px', background: 'transparent' }}>LOT NO</th>}
                          <th style={{ width: '145px', color: '#ffffff', fontSize: '11px', fontWeight: '700', letterSpacing: '0.05em', padding: '10px 8px', background: 'transparent' }}>
                            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '4px' }}>
                              <span>ITEM NAME *</span>
                              {poViewMode !== 'lot_po' && (
                                <button
                                  type="button"
                                  onClick={() => {
                                    setTargetRowForDept(null);
                                    setNewDeptInput("");
                                    setShowAddDeptDialog(true);
                                  }}
                                  style={{
                                    background: 'rgba(255, 255, 255, 0.18)',
                                    color: '#ffffff',
                                    border: '1px solid rgba(255, 255, 255, 0.35)',
                                    borderRadius: '5px',
                                    padding: '2px 7px',
                                    fontSize: '10px',
                                    fontWeight: '700',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '2px'
                                  }}
                                  title="Add custom item name"
                                >
                                  + Add
                                </button>
                              )}
                            </div>
                          </th>
                          <th style={{ color: '#ffffff', fontSize: '11px', fontWeight: '700', letterSpacing: '0.05em', padding: '10px 8px', background: 'transparent' }}>DESCRIPTION *</th>
                          {brandEnabled && <th style={{ width: '120px', color: '#ffffff', fontSize: '11px', fontWeight: '700', letterSpacing: '0.05em', padding: '10px 8px', background: 'transparent' }}>BRAND</th>}
                          {shadeEnabled && <th style={{ width: '120px', color: '#ffffff', fontSize: '11px', fontWeight: '700', letterSpacing: '0.05em', padding: '10px 8px', background: 'transparent' }}>SHADE</th>}
                          <th style={{ width: '95px', textAlign: 'right', color: '#ffffff', fontSize: '11px', fontWeight: '700', letterSpacing: '0.05em', padding: '10px 8px', background: 'transparent' }}>IN STOCK</th>
                          <th style={{ width: '90px', textAlign: 'center', color: '#ffffff', fontSize: '11px', fontWeight: '700', letterSpacing: '0.05em', padding: '10px 8px', background: 'transparent' }}>UOM *</th>
                          <th style={{ width: '85px', textAlign: 'right', color: '#ffffff', fontSize: '11px', fontWeight: '700', letterSpacing: '0.05em', padding: '10px 8px', background: 'transparent' }}>QTY *</th>
                          <th style={{ width: '90px', textAlign: 'right', color: '#ffffff', fontSize: '11px', fontWeight: '700', letterSpacing: '0.05em', padding: '10px 8px', background: 'transparent' }}>RATE (₹)</th>
                          <th style={{ width: '95px', textAlign: 'right', color: '#ffffff', fontSize: '11px', fontWeight: '700', letterSpacing: '0.05em', padding: '10px 8px', background: 'transparent' }}>AMOUNT</th>
                          <th style={{ width: '36px', textAlign: 'center', background: 'transparent' }}></th>
                        </tr>
                      </thead>
                      <tbody>
                        {rows.map((row, idx) => {
                          const rowAmt = (+row.qty || 0) * (+row.rate || 0);
                          let dropdownOptions;
                          const designItems = (designs || []).flatMap(d => d.bom || []);

                          if (row.department) {
                            const deptLower = row.department.toLowerCase().trim();
                            const sheetItems = itemsByDept[row.department] || [];
                            const bomItems = designItems
                              .filter(item => (item.category || 'Trims').toLowerCase().trim() === deptLower)
                              .map(item => item.name);
                            const catItems = (materials || [])
                              .filter(m => (m.category || 'Trims').toLowerCase().trim() === deptLower)
                              .map(m => m.name);
                            dropdownOptions = [...sheetItems, ...bomItems, ...catItems];
                          } else {
                            const sheetItems = sheetRows.map(r => r.item).filter(Boolean);
                            const bomItems = designItems.map(item => item.name);
                            const catItems = (materials || []).map(m => m.name);
                            dropdownOptions = [...sheetItems, ...bomItems, ...catItems];
                          }

                          const cleanDropdownOptions = Array.from(new Set(dropdownOptions.filter(Boolean)));
                          const finalOptions = Array.from(new Set([...cleanDropdownOptions, ...savedDescriptions])).sort((a, b) => a.localeCompare(b));

                          return (
                            <tr key={idx}>
                              <td style={{ textAlign: 'center', fontWeight: '600', color: 'var(--text-muted)', padding: '8px' }}>{idx + 1}</td>
                              {(poViewMode === 'lot_po' || poViewMode === 'shade_po' || poMode !== 'normal') && lotNoEnabled && (
                                <td style={{ padding: '8px' }}>
                                  <input
                                    type="text"
                                    className="form-input"
                                    autoComplete="off"
                                    placeholder="Lot No..."
                                    value={row.lotNo || ''}
                                    readOnly={poViewMode === 'lot_po'}
                                    disabled={poViewMode === 'lot_po'}
                                    title={poViewMode === 'lot_po' ? 'Locked after Step 1 verification' : undefined}
                                    onChange={e => {
                                      if (poViewMode === 'lot_po') return;
                                      const val = e.target.value;
                                      const nextRow = { ...row, lotNo: val };
                                      updateRow(idx, { lotNo: val });
                                      scheduleRowDupCheck(idx, nextRow, false);
                                    }}
                                    onBlur={e => {
                                      if (poViewMode === 'lot_po') return;
                                      checkRowDuplicateAndAlert(idx, { ...row, lotNo: e.target.value });
                                    }}
                                    style={{
                                      padding: '4px 8px',
                                      fontSize: '12px',
                                      height: '32px',
                                      width: '100%',
                                      boxSizing: 'border-box',
                                      borderColor: duplicatePoRowMatches.byRowIdx.has(idx) ? '#ef4444' : undefined,
                                      ...(poViewMode === 'lot_po' ? { background: '#f1f5f9', color: '#1e3a8a', fontWeight: '700', cursor: 'not-allowed' } : {})
                                    }}
                                  />
                                  {(() => {
                                    const cleanRowLot = String(row.lotNo || '').trim().replace(/^(lot\s*#?|#)/i, '').trim();
                                    const cQty = cleanRowLot ? lotCuttingQtyMap[cleanRowLot] : null;
                                    return cQty > 0 ? (
                                      <div style={{ marginTop: '4px', fontSize: '10.5px', fontWeight: '700', color: '#0369a1', background: '#e0f2fe', padding: '2px 7px', borderRadius: '5px', border: '1px solid #bae6fd', display: 'inline-block' }}>
                                        Cut Qty: {Number(cQty).toLocaleString()} pcs
                                      </div>
                                    ) : null;
                                  })()}
                                  {duplicatePoRowMatches.byRowIdx.has(idx) && (
                                    <div style={{ marginTop: '2px', fontSize: '10px', fontWeight: '800', color: '#b91c1c' }}>
                                      ⚠ Already Created
                                    </div>
                                  )}
                                </td>
                              )}
                              <td style={{ padding: '8px' }}>
                                {poViewMode === 'lot_po' ? (
                                  <input
                                    type="text"
                                    className="form-input"
                                    value={row.department || ''}
                                    readOnly
                                    disabled
                                    title="Locked after Step 1 verification"
                                    style={{
                                      padding: '4px 8px',
                                      fontSize: '12px',
                                      height: '32px',
                                      width: '100%',
                                      boxSizing: 'border-box',
                                      background: '#f1f5f9',
                                      color: '#1e3a8a',
                                      fontWeight: '700',
                                      cursor: 'not-allowed'
                                    }}
                                  />
                                ) : (
                                  <select
                                    value={row.department}
                                    onChange={e => {
                                      const newDept = e.target.value;
                                      if (newDept === '__ADD_NEW__') {
                                        setTargetRowForDept(idx);
                                        setNewDeptInput("");
                                        setShowAddDeptDialog(true);
                                        return;
                                      }
                                      const nextRow = { ...row, department: newDept };
                                      updateRow(idx, { department: newDept });
                                      scheduleRowDupCheck(idx, nextRow, true);
                                    }}
                                    style={{ padding: '4px 6px', fontSize: '12px', width: '100%', borderRadius: '6px', border: duplicatePoRowMatches.byRowIdx.has(idx) ? '1.5px solid #ef4444' : '1px solid var(--border-color)' }}
                                  >
                                    <option value="">Item Name</option>
                                    {departments.map(d => (
                                      <option key={d} value={d}>{d}</option>
                                    ))}
                                    <option value="__ADD_NEW__" style={{ fontWeight: 'bold', color: 'var(--accent-color, #6366f1)' }}>
                                      + Add New Item Name...
                                    </option>
                                  </select>
                                )}
                              </td>
                              <td style={{ padding: '8px' }}>
                                <SmartDropdown
                                  value={row.description}
                                  onChange={val => {
                                    const matchedRow = sheetRows.find(r => String(r.item).toLowerCase().trim() === String(val).toLowerCase().trim());
                                    const extraUpdate = {};
                                    if (matchedRow && matchedRow.dept) {
                                      extraUpdate.department = matchedRow.dept;
                                    }
                                    const nextRow = { ...row, description: val, ...extraUpdate };
                                    updateRow(idx, { description: val, ...extraUpdate });
                                    saveDescriptionWithDebounce(val);
                                    scheduleRowDupCheck(idx, nextRow, false);
                                  }}
                                  options={finalOptions}
                                  placeholder="Type item..."
                                  localStorageKey={LOCAL_STORAGE_KEYS.DESCRIPTIONS}
                                  onSaveToLocalStorage={() => setSavedDescriptions(getLocalStorageItem(LOCAL_STORAGE_KEYS.DESCRIPTIONS, []))}
                                  required
                                />
                                {duplicatePoRowMatches.byRowIdx.has(idx) && (
                                  <div style={{ marginTop: '3px', fontSize: '10.5px', fontWeight: '800', color: '#b91c1c' }}>
                                    ⚠ Already Created ({duplicatePoRowMatches.byRowIdx.get(idx).existingPoNumbers.join(', ')})
                                  </div>
                                )}
                              </td>
                              {brandEnabled && (
                                <td style={{ padding: '8px' }}>
                                  <SmartDropdown
                                    value={row.brand}
                                    onChange={val => {
                                      updateRow(idx, { brand: val });
                                      saveBrandWithDebounce(val);
                                    }}
                                    options={allBrandOptions}
                                    placeholder={matchedDesign?.brand || "Brand"}
                                    localStorageKey={LOCAL_STORAGE_KEYS.BRANDS}
                                    onSaveToLocalStorage={() => setSavedBrands(getLocalStorageItem(LOCAL_STORAGE_KEYS.BRANDS, []))}
                                  />
                                </td>
                              )}
                              {shadeEnabled && (
                                <td style={{ padding: '8px' }}>
                                  <SmartDropdown
                                    value={row.shade}
                                    onChange={val => {
                                      updateRow(idx, { shade: val });
                                      saveShadeWithDebounce(val);
                                    }}
                                    options={savedShades}
                                    placeholder="Color"
                                    localStorageKey={LOCAL_STORAGE_KEYS.SHADES}
                                    onSaveToLocalStorage={() => setSavedShades(getLocalStorageItem(LOCAL_STORAGE_KEYS.SHADES, []))}
                                  />
                                </td>
                              )}
                              <td style={{ padding: '8px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                                {(() => {
                                  let storeStock = null;
                                  const d = row.lotNo ? findDesignForLotNo(row.lotNo) : null;
                                  let dBom = d?.bom;
                                  if (typeof dBom === 'string') {
                                    try { dBom = JSON.parse(dBom); } catch (_) { dBom = []; }
                                  }
                                  if (Array.isArray(dBom)) {
                                    const targetTok = String(row.department || row.description || '').trim().toLowerCase();
                                    const bomLine = dBom.find(b => {
                                      const bName = String(b?.name || b?.accessoryName || b?.componentName || b?.description || '').trim().toLowerCase();
                                      return bName && targetTok && bName === targetTok;
                                    });
                                    if (bomLine?.materialId) {
                                      const mat = (materials || []).find(m => String(m.id) === String(bomLine.materialId));
                                      if (mat) storeStock = Number(mat.stock) || 0;
                                    }
                                  }
                                  if (storeStock === null) {
                                    const descKey = String(row.description || '').trim();
                                    const deptKey = String(row.department || '').trim();
                                    if (descKey || deptKey) {
                                      const stByName = getOpenPoItemStats('', descKey || deptKey, row.brand, row.itemCode);
                                      if (stByName.inStock > 0) {
                                        storeStock = stByName.inStock;
                                      } else {
                                        const catLower = (deptKey || descKey).toLowerCase();
                                        const catMats = (materials || []).filter(m =>
                                          String(m?.category || '').trim().toLowerCase() === catLower ||
                                          String(m?.name || '').trim().toLowerCase() === catLower
                                        );
                                        storeStock = catMats.reduce((sum, m) => sum + (Number(m?.stock) || 0), 0);
                                      }
                                    }
                                  }
                                  if (storeStock === null) return <span style={{ color: '#94a3b8' }}>—</span>;
                                  const rounded = Math.round(storeStock * 100) / 100;
                                  return (
                                    <span style={{
                                      display: 'inline-block',
                                      padding: '3px 8px',
                                      borderRadius: '6px',
                                      fontWeight: '800',
                                      fontSize: '12px',
                                      background: rounded > 0 ? '#f0fdf4' : '#fef2f2',
                                      color: rounded > 0 ? '#15803d' : '#b91c1c',
                                      border: rounded > 0 ? '1px solid #bbf7d0' : '1px solid #fecaca'
                                    }}>
                                      {rounded.toLocaleString()}
                                    </span>
                                  );
                                })()}
                              </td>
                              <td style={{ padding: '8px' }}>
                                <select
                                  value={row.uom}
                                  onChange={e => updateRow(idx, { uom: e.target.value })}
                                  style={{ padding: '4px 6px', fontSize: '12px' }}
                                >
                                  <option value="">UOM</option>
                                  {UOM_OPTIONS.map(u => (
                                    <option key={u} value={u}>{u}</option>
                                  ))}
                                </select>
                              </td>
                              <td style={{ padding: '8px' }}>
                                <input
                                  type="number"
                                  value={row.qty || ""}
                                  onChange={e => updateRow(idx, { qty: parseFloat(e.target.value) || 0 })}
                                  style={{ textAlign: 'right', padding: '4px 6px', fontSize: '12px' }}
                                  placeholder="0"
                                  min="0"
                                  required
                                />
                              </td>
                              <td style={{ padding: '8px' }}>
                                <input
                                  type="number"
                                  value={row.rate || ""}
                                  onChange={e => updateRow(idx, { rate: parseFloat(e.target.value) || 0 })}
                                  style={{ textAlign: 'right', padding: '4px 6px', fontSize: '12px' }}
                                  placeholder="0.00"
                                  min="0"
                                />
                              </td>
                              <td style={{ textAlign: 'right', fontWeight: '700', color: 'var(--text-main)', fontSize: '12px', padding: '8px' }}>
                                ₹{fmtMoney(rowAmt)}
                              </td>
                              <td style={{ textAlign: 'center', padding: '8px' }}>
                                <button
                                  className="btn btn-secondary btn-sm"
                                  onClick={() => removeRow(idx)}
                                  style={{ background: 'none', border: 'none', padding: 0, color: 'var(--danger)' }}
                                >
                                  <Trash2 size={14} />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )}

                {poViewMode !== 'lot_po' && (
                  <button
                    className="btn btn-secondary"
                    onClick={addRow}
                    style={{ border: '1.5px dashed #93c5fd', background: '#eff6ff', width: '100%', padding: '9px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '8px', color: '#1e3a8a', fontWeight: '700', marginTop: '12px', borderRadius: '9px', fontSize: '12.5px', cursor: 'pointer' }}
                  >
                    <PlusCircle size={15} /> Add New PO Item
                  </button>
                )}
              </div>

              <div>
                {/* Calculations & Signatures footer inside paper */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '20px', borderTop: '2px solid #cbd5e1', paddingTop: '16px', marginTop: '20px', alignItems: 'center' }}>
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px', fontSize: '12.5px', background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '12px 16px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', borderBottom: '1px dashed #cbd5e1', color: '#475569' }}>
                      <span>Subtotal:</span>
                      <strong style={{ color: '#0f172a' }}>₹{fmtMoney(totals.sub)}</strong>
                    </div>
                    {gstEnabled && (
                      <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', borderBottom: '1px dashed #cbd5e1', color: '#475569' }}>
                        <span>GST ({gstPercentage}%):</span>
                        <strong style={{ color: '#0f172a' }}>₹{fmtMoney(totals.gstAmount)}</strong>
                      </div>
                    )}
                    <div style={{ display: 'flex', justifyContent: 'space-between', padding: '6px 0 2px', fontSize: '15px', color: '#1e3a8a', fontWeight: '800' }}>
                      <span>Grand Total:</span>
                      <strong style={{ fontSize: '18px', fontWeight: '900' }}>₹{fmtMoney(totals.grandTotal)}</strong>
                    </div>
                  </div>

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', justifyContent: 'center' }}>
                    <button
                      className="btn btn-primary"
                      onClick={() => {
                        if (duplicatePoRowMatches.list.length > 0) {
                          const summary = duplicatePoRowMatches.list
                            .map(d => `• Lot #${d.lotNo} + "${d.materialName}" (${d.existingPoNumbers.join(', ')})`)
                            .join('\n');
                          return alert(`Already Created!\n\nA PO already exists for:\n${summary}`);
                        }
                        if (poViewMode === 'lot_po') {
                          const missingBomLots = rows
                            .map(r => String(r.lotNo || '').trim().replace(/^(lot\s*#?|#)/i, '').trim())
                            .filter(Boolean)
                            .filter(lot => {
                              const d = findDesignForLotNo(lot);
                              return !d || !Array.isArray(d.bom) || d.bom.length === 0;
                            });
                          if (missingBomLots.length > 0) {
                            return alert(`❌ Cannot generate PO!\n\nBOM is not created for Lot(s): ${Array.from(new Set(missingBomLots)).join(', ')}. Please create the BOM first.`);
                          }
                          setLotPoStep(3);
                        } else {
                          setShowSupervisorDialog(true);
                        }
                      }}
                      disabled={isSubmitting || duplicatePoRowMatches.list.length > 0}
                      style={{
                        width: '100%',
                        height: '42px',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                        fontSize: '13.5px',
                        fontWeight: '700',
                        borderRadius: '9px',
                        border: 'none',
                        color: '#ffffff',
                        background: 'linear-gradient(135deg, #1e3a8a 0%, #172554 100%)',
                        boxShadow: '0 4px 14px rgba(30, 58, 138, 0.25)',
                        opacity: duplicatePoRowMatches.list.length > 0 ? 0.55 : 1,
                        cursor: duplicatePoRowMatches.list.length > 0 ? 'not-allowed' : 'pointer'
                      }}
                    >
                      {isSubmitting
                        ? 'Saving PO...'
                        : duplicatePoRowMatches.list.length > 0
                          ? 'Already Created (Duplicate Lot + Item)'
                          : poViewMode === 'lot_po'
                            ? 'Confirm & Next: Signatures →'
                            : <><CheckCircle size={16} /> Confirm & Save PO</>}
                    </button>
                    <button
                      className="btn btn-secondary"
                      onClick={handleDownloadPdfPreview}
                      style={{ width: '100%', height: '36px', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px', fontSize: '12.5px', fontWeight: '700', borderRadius: '9px', border: '1px solid #bfdbfe', background: '#eff6ff', color: '#1e3a8a', cursor: 'pointer' }}
                    >
                      <Eye size={14} /> Preview Bill
                    </button>
                  </div>
                </div>

                {/* Dynamic signatures drawn on paper */}
                <div className="paper-signatures">
                  <div className="sig-box">
                    <div>Raised By:</div>
                    <div style={{ color: 'var(--text-main)', fontWeight: '700', fontSize: '12px', marginTop: '4px' }}>{requisitionRaisedBy || '________'}</div>
                    <div className="sig-line"></div>
                    <div>Signature & Date</div>
                  </div>
                  <div className="sig-box">
                    <div>Prepared By:</div>
                    <div style={{ color: 'var(--text-main)', fontWeight: '700', fontSize: '12px', marginTop: '4px' }}>{preparedBy || '________'}</div>
                    <div className="sig-line"></div>
                    <div>Signature & Date</div>
                  </div>
                  <div className="sig-box">
                    <div>Approved By:</div>
                    <div style={{ color: 'var(--text-main)', fontWeight: '700', fontSize: '12px', marginTop: '4px' }}>{approvedBy || '________'}</div>
                    <div className="sig-line"></div>
                    <div>Signature & Date</div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div >
      ) : poViewMode === 'shade_po' && shadePoStep === 1 ? (
        <PoShadeOrderView
          key={shadeResetKey}
          designs={designs}
          onProceedToPo={({ lotNo, supervisor, brand, rows: shadeRows }) => {
            setPoMode('lot');
            setLotNoEnabled(true);
            setShadeEnabled(true);
            setLocalStorageItem(LOCAL_STORAGE_KEYS.SHADE_ENABLED, true);
            if (brand) {
              setBrandEnabled(true);
              setLocalStorageItem(LOCAL_STORAGE_KEYS.BRAND_ENABLED, true);
            }
            if (lotNo) setSelectedDesignId(lotNo);
            if (supervisor) setSupervisorName(supervisor);
            setRows(shadeRows && shadeRows.length > 0 ? shadeRows : [blankRow()]);
            setShadePoStep(2);
          }}
        />
      ) : poViewMode === 'lot_po' && lotPoStep === 1 ? (
        renderLotPoStep1Gatekeeper()
      ) : poViewMode === 'lot_po' && lotPoStep === 3 ? (
        <div className="panel" style={{ width: '100%', boxSizing: 'border-box', padding: '24px', borderRadius: '16px', border: '1.5px solid #93c5fd', background: 'linear-gradient(180deg, #f8fbff 0%, #ffffff 100%)', boxShadow: '0 8px 24px rgba(30, 58, 138, 0.08)', display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {/* Top Header Bar */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', borderBottom: '1px solid #e9d5ff', paddingBottom: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setLotPoStep(2)}
                style={{ padding: '7px 15px', borderRadius: '8px', border: '1.5px solid #93c5fd', background: '#ffffff', color: '#172554', fontSize: '12.5px', fontWeight: '800', cursor: 'pointer' }}
              >
                ← Back
              </button>
              <span style={{ padding: '4px 12px', borderRadius: '8px', background: 'linear-gradient(135deg, #1e3a8a 0%, #172554 100%)', color: '#ffffff', fontSize: '11.5px', fontWeight: '800' }}>
                STEP 3 / 3 • SIGNATURES
              </span>
              <span style={{ fontSize: '16px', fontWeight: '800', color: '#0f172a' }}>
                Enter Signatures & Confirm PO
              </span>
            </div>
            <div style={{ fontSize: '12px', fontWeight: '700', color: '#172554', background: '#f8fafc', padding: '6px 12px', borderRadius: '8px', border: '1px solid #bfdbfe' }}>
              Final Step — Ready to Generate & Save
            </div>
          </div>

          {/* Full-Width 4-Card PO Summary Strip */}
          <div className="lot-summary-strip">
            <div style={{ padding: '12px 16px', borderRadius: '12px', background: '#ffffff', border: '1px solid #bfdbfe', display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <span style={{ fontSize: '10px', fontWeight: '800', color: '#1e3a8a', textTransform: 'uppercase', letterSpacing: '0.06em' }}>PO Reference #</span>
              <span style={{ fontSize: '15px', fontWeight: '800', color: '#0f172a' }}>{poNumber}</span>
            </div>
            <div style={{ padding: '12px 16px', borderRadius: '12px', background: '#ffffff', border: '1px solid #bfdbfe', display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <span style={{ fontSize: '10px', fontWeight: '800', color: '#1e3a8a', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Supplier / Vendor</span>
              <span style={{ fontSize: '15px', fontWeight: '800', color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{supplierName || '—'}</span>
            </div>
            <div style={{ padding: '12px 16px', borderRadius: '12px', background: '#ffffff', border: '1px solid #bfdbfe', display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <span style={{ fontSize: '10px', fontWeight: '800', color: '#1e3a8a', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Line Items</span>
              <span style={{ fontSize: '15px', fontWeight: '800', color: '#0f172a' }}>{rows.length} Item{rows.length > 1 ? 's' : ''}</span>
            </div>
            <div style={{ padding: '12px 16px', borderRadius: '12px', background: '#f8fafc', border: '1px solid #93c5fd', display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <span style={{ fontSize: '10px', fontWeight: '800', color: '#172554', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Grand Total</span>
              <span style={{ fontSize: '16px', fontWeight: '900', color: '#0f172a' }}>₹{fmtMoney(totals.grandTotal)}</span>
            </div>
          </div>

          {/* Balanced 2-Column Main Content Covering Left & Right Space */}
          <div className="lot-step3-grid">
            {/* Left Card: Signatures & Authorizations */}
            <div style={{ background: '#ffffff', border: '1px solid #e9d5ff', borderRadius: '14px', padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #f3e8ff', paddingBottom: '10px' }}>
                <span style={{ fontSize: '13.5px', fontWeight: '800', color: '#0f172a' }}>✍️ Signatures & Authorizations</span>
                <span style={{ fontSize: '11px', fontWeight: '700', color: '#1e3a8a' }}>* Required Fields</span>
              </div>

              <div className="lot-sig-fields-grid">
                <div>
                  <label className="FormLabel">Requisition Raised By *</label>
                  <SmartDropdown
                    value={requisitionRaisedBy}
                    onChange={setRequisitionRaisedBy}
                    options={savedRequisitionNames}
                    placeholder="Search or type raiser name..."
                    localStorageKey={LOCAL_STORAGE_KEYS.REQUISITION_NAMES}
                    onSaveToLocalStorage={refreshSavedNames}
                    required
                  />
                </div>
                <div>
                  <label className="FormLabel">Prepared By *</label>
                  <SmartDropdown
                    value={preparedBy}
                    onChange={setPreparedBy}
                    options={savedPreparedNames}
                    placeholder="Search or type preparer name..."
                    localStorageKey={LOCAL_STORAGE_KEYS.PREPARED_NAMES}
                    onSaveToLocalStorage={refreshSavedNames}
                    required
                  />
                </div>
                <div>
                  <label className="FormLabel">Authorized By (Approved By) *</label>
                  <SmartDropdown
                    value={approvedBy}
                    onChange={setApprovedBy}
                    options={savedApprovedNames}
                    placeholder="Search or type authorizer name..."
                    localStorageKey={LOCAL_STORAGE_KEYS.APPROVED_NAMES}
                    onSaveToLocalStorage={refreshSavedNames}
                    required
                  />
                </div>
                <div>
                  <label className="FormLabel">Supervisor Name (Floor Incharge)</label>
                  <input
                    type="text"
                    className="form-input"
                    list="po-supervisor-suggestions"
                    placeholder="Search or type supervisor name..."
                    value={supervisorName}
                    onChange={e => setSupervisorName(e.target.value)}
                    style={{ borderRadius: '8px', height: '42px' }}
                  />
                </div>
              </div>
            </div>

            {/* Right Card: Schedule, Remarks & Confirm Actions */}
            <div style={{ background: '#ffffff', border: '1px solid #e9d5ff', borderRadius: '14px', padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '16px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ borderBottom: '1px solid #f3e8ff', paddingBottom: '10px' }}>
                  <span style={{ fontSize: '13.5px', fontWeight: '800', color: '#0f172a' }}>📅 Order Schedule & Remarks</span>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <label className="FormLabel" style={{ margin: 0 }}>Supplier / Vendor Name *</label>
                    <button
                      type="button"
                      onClick={() => {
                        if (isManualVendor) {
                          setIsManualVendor(false);
                          setSelectedVendorId('');
                          setSupplierName('');
                        } else {
                          setIsManualVendor(true);
                          setSelectedVendorId('__manual__');
                        }
                      }}
                      style={{ background: 'none', border: 'none', color: '#1e3a8a', fontSize: '11.5px', fontWeight: '700', cursor: 'pointer', padding: '2px 4px' }}
                    >
                      {isManualVendor ? '📋 Pick from Saved' : '✍️ Enter Manually'}
                    </button>
                  </div>
                  {isManualVendor ? (
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="Type supplier / vendor name manually..."
                        value={supplierName}
                        onChange={e => setSupplierName(e.target.value)}
                        style={{ flex: 1, height: '42px', borderRadius: '8px', fontWeight: '700' }}
                        required
                      />
                      {supplierName.trim() && (
                        <button
                          type="button"
                          onClick={handleSaveVendorNow}
                          disabled={isSavingVendor}
                          style={{ height: '42px', padding: '0 12px', borderRadius: '8px', border: '1px solid #bfdbfe', background: '#eff6ff', color: '#1d4ed8', fontWeight: '700', fontSize: '11.5px', cursor: 'pointer', whiteSpace: 'nowrap' }}
                        >
                          {isSavingVendor ? 'Saving...' : '💾 Save'}
                        </button>
                      )}
                    </div>
                  ) : (
                    <select
                      className="FilterSelect"
                      value={selectedVendorId}
                      onChange={e => handleVendorChange(e.target.value)}
                      style={{ width: '100%', height: '42px', borderRadius: '8px', border: '1px solid var(--border-color)' }}
                    >
                      <option value="">-- Choose Supplier / Vendor --</option>
                      <option value="__manual__">✍️ Enter Vendor Name Manually...</option>
                      {allVendors.map(v => (
                        <option key={v.id} value={String(v.id)}>{v.name}</option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="po-grid-2">
                  <div>
                    <label className="FormLabel">Order Date *</label>
                    <input type="date" className="form-input" value={orderDate} onChange={e => setOrderDate(e.target.value)} style={{ height: '42px' }} required />
                  </div>
                  <div>
                    <label className="FormLabel">Expected Date</label>
                    <input type="date" className="form-input" value={expectedDate} onChange={e => setExpectedDate(e.target.value)} style={{ height: '42px' }} />
                  </div>
                </div>

                <div>
                  <label className="FormLabel">Remarks / Instructions</label>
                  <textarea
                    className="form-input"
                    placeholder="Type optional PO terms, remarks..."
                    value={remarks}
                    onChange={e => setRemarks(e.target.value)}
                    style={{ width: '100%', height: '84px', padding: '10px 12px', resize: 'vertical', borderRadius: '8px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', paddingTop: '6px', borderTop: '1px solid #f3e8ff' }}>
                <button
                  type="button"
                  onClick={handleConfirmSubmit}
                  disabled={isSubmitting}
                  style={{ flex: 1, minWidth: '180px', height: '44px', borderRadius: '10px', border: 'none', background: 'linear-gradient(135deg, #1e3a8a 0%, #172554 100%)', color: '#ffffff', fontSize: '13.5px', fontWeight: '800', cursor: isSubmitting ? 'wait' : 'pointer', boxShadow: '0 4px 12px rgba(30, 58, 138, 0.25)' }}
                >
                  {isSubmitting ? 'Saving PO...' : '✓ Confirm & Save PO'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleDownloadPdfPreview}
                  style={{ height: '44px', padding: '0 18px', borderRadius: '10px', fontSize: '12.5px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '6px', border: '1px solid #bfdbfe', background: '#eff6ff', color: '#1e3a8a' }}
                >
                  <Eye size={15} /> Preview Bill
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : poViewMode === 'shade_po' && shadePoStep === 1 ? (
        <PoShadeOrderView
          key={shadeResetKey}
          designs={designs}
          onProceedToPo={({ lotNo, supervisor, brand, rows: shadeRows }) => {
            setPoMode('lot');
            setLotNoEnabled(true);
            setShadeEnabled(true);
            setLocalStorageItem(LOCAL_STORAGE_KEYS.SHADE_ENABLED, true);
            if (brand) {
              setBrandEnabled(true);
              setLocalStorageItem(LOCAL_STORAGE_KEYS.BRAND_ENABLED, true);
            }
            if (lotNo) setSelectedDesignId(lotNo);
            if (supervisor) setSupervisorName(supervisor);
            setRows(shadeRows && shadeRows.length > 0 ? shadeRows : [blankRow()]);
            setShadePoStep(2);
          }}
        />
      ) : poViewMode === 'lot_po' && lotPoStep === 1 ? (
        renderLotPoStep1Gatekeeper()
      ) : poViewMode === 'lot_po' && lotPoStep === 3 ? (
        <div className="panel" style={{ width: '100%', boxSizing: 'border-box', padding: '24px', borderRadius: '16px', border: '1.5px solid #93c5fd', background: 'linear-gradient(180deg, #f8fbff 0%, #ffffff 100%)', boxShadow: '0 8px 24px rgba(30, 58, 138, 0.08)', display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {/* Top Header Bar */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', borderBottom: '1px solid #e9d5ff', paddingBottom: '14px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
              <button
                type="button"
                onClick={() => setLotPoStep(2)}
                style={{ padding: '7px 15px', borderRadius: '8px', border: '1.5px solid #93c5fd', background: '#ffffff', color: '#172554', fontSize: '12.5px', fontWeight: '800', cursor: 'pointer' }}
              >
                ← Back
              </button>
              <span style={{ padding: '4px 12px', borderRadius: '8px', background: 'linear-gradient(135deg, #1e3a8a 0%, #172554 100%)', color: '#ffffff', fontSize: '11.5px', fontWeight: '800' }}>
                STEP 3 / 3 • SIGNATURES
              </span>
              <span style={{ fontSize: '16px', fontWeight: '800', color: '#0f172a' }}>
                Enter Signatures & Confirm PO
              </span>
            </div>
            <div style={{ fontSize: '12px', fontWeight: '700', color: '#172554', background: '#f8fafc', padding: '6px 12px', borderRadius: '8px', border: '1px solid #bfdbfe' }}>
              Final Step — Ready to Generate & Save
            </div>
          </div>

          {/* Full-Width 4-Card PO Summary Strip */}
          <div className="lot-summary-strip">
            <div style={{ padding: '12px 16px', borderRadius: '12px', background: '#ffffff', border: '1px solid #bfdbfe', display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <span style={{ fontSize: '10px', fontWeight: '800', color: '#1e3a8a', textTransform: 'uppercase', letterSpacing: '0.06em' }}>PO Reference #</span>
              <span style={{ fontSize: '15px', fontWeight: '800', color: '#0f172a' }}>{poNumber}</span>
            </div>
            <div style={{ padding: '12px 16px', borderRadius: '12px', background: '#ffffff', border: '1px solid #bfdbfe', display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <span style={{ fontSize: '10px', fontWeight: '800', color: '#1e3a8a', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Supplier / Vendor</span>
              <span style={{ fontSize: '15px', fontWeight: '800', color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>{supplierName || '—'}</span>
            </div>
            <div style={{ padding: '12px 16px', borderRadius: '12px', background: '#ffffff', border: '1px solid #bfdbfe', display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <span style={{ fontSize: '10px', fontWeight: '800', color: '#1e3a8a', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Line Items</span>
              <span style={{ fontSize: '15px', fontWeight: '800', color: '#0f172a' }}>{rows.length} Item{rows.length > 1 ? 's' : ''}</span>
            </div>
            <div style={{ padding: '12px 16px', borderRadius: '12px', background: '#f8fafc', border: '1px solid #93c5fd', display: 'flex', flexDirection: 'column', gap: '2px' }}>
              <span style={{ fontSize: '10px', fontWeight: '800', color: '#172554', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Grand Total</span>
              <span style={{ fontSize: '16px', fontWeight: '900', color: '#0f172a' }}>₹{fmtMoney(totals.grandTotal)}</span>
            </div>
          </div>

          {/* Balanced 2-Column Main Content Covering Left & Right Space */}
          <div className="lot-step3-grid">
            {/* Left Card: Signatures & Authorizations */}
            <div style={{ background: '#ffffff', border: '1px solid #e9d5ff', borderRadius: '14px', padding: '20px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid #f3e8ff', paddingBottom: '10px' }}>
                <span style={{ fontSize: '13.5px', fontWeight: '800', color: '#0f172a' }}>✍️ Signatures & Authorizations</span>
                <span style={{ fontSize: '11px', fontWeight: '700', color: '#1e3a8a' }}>* Required Fields</span>
              </div>

              <div className="lot-sig-fields-grid">
                <div>
                  <label className="FormLabel">Requisition Raised By *</label>
                  <SmartDropdown
                    value={requisitionRaisedBy}
                    onChange={setRequisitionRaisedBy}
                    options={savedRequisitionNames}
                    placeholder="Search or type raiser name..."
                    localStorageKey={LOCAL_STORAGE_KEYS.REQUISITION_NAMES}
                    onSaveToLocalStorage={refreshSavedNames}
                    required
                  />
                </div>
                <div>
                  <label className="FormLabel">Prepared By *</label>
                  <SmartDropdown
                    value={preparedBy}
                    onChange={setPreparedBy}
                    options={savedPreparedNames}
                    placeholder="Search or type preparer name..."
                    localStorageKey={LOCAL_STORAGE_KEYS.PREPARED_NAMES}
                    onSaveToLocalStorage={refreshSavedNames}
                    required
                  />
                </div>
                <div>
                  <label className="FormLabel">Authorized By (Approved By) *</label>
                  <SmartDropdown
                    value={approvedBy}
                    onChange={setApprovedBy}
                    options={savedApprovedNames}
                    placeholder="Search or type authorizer name..."
                    localStorageKey={LOCAL_STORAGE_KEYS.APPROVED_NAMES}
                    onSaveToLocalStorage={refreshSavedNames}
                    required
                  />
                </div>
                <div>
                  <label className="FormLabel">Supervisor Name (Floor Incharge)</label>
                  <input
                    type="text"
                    className="form-input"
                    list="po-supervisor-suggestions"
                    placeholder="Search or type supervisor name..."
                    value={supervisorName}
                    onChange={e => setSupervisorName(e.target.value)}
                    style={{ borderRadius: '8px', height: '42px' }}
                  />
                </div>
              </div>
            </div>

            {/* Right Card: Schedule, Remarks & Confirm Actions */}
            <div style={{ background: '#ffffff', border: '1px solid #e9d5ff', borderRadius: '14px', padding: '20px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '16px' }}>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div style={{ borderBottom: '1px solid #f3e8ff', paddingBottom: '10px' }}>
                  <span style={{ fontSize: '13.5px', fontWeight: '800', color: '#0f172a' }}>📅 Order Schedule & Remarks</span>
                </div>

                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                    <label className="FormLabel" style={{ margin: 0 }}>Supplier / Vendor Name *</label>
                    <button
                      type="button"
                      onClick={() => {
                        if (isManualVendor) {
                          setIsManualVendor(false);
                          setSelectedVendorId('');
                          setSupplierName('');
                        } else {
                          setIsManualVendor(true);
                          setSelectedVendorId('__manual__');
                        }
                      }}
                      style={{ background: 'none', border: 'none', color: '#1e3a8a', fontSize: '11.5px', fontWeight: '700', cursor: 'pointer', padding: '2px 4px' }}
                    >
                      {isManualVendor ? '📋 Pick from Saved' : '✍️ Enter Manually'}
                    </button>
                  </div>
                  {isManualVendor ? (
                    <div style={{ display: 'flex', gap: '6px' }}>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="Type supplier / vendor name manually..."
                        value={supplierName}
                        onChange={e => setSupplierName(e.target.value)}
                        style={{ flex: 1, height: '42px', borderRadius: '8px', fontWeight: '700' }}
                        required
                      />
                      {supplierName.trim() && (
                        <button
                          type="button"
                          onClick={handleSaveVendorNow}
                          disabled={isSavingVendor}
                          style={{ height: '42px', padding: '0 12px', borderRadius: '8px', border: '1px solid #bfdbfe', background: '#eff6ff', color: '#1d4ed8', fontWeight: '700', fontSize: '11.5px', cursor: 'pointer', whiteSpace: 'nowrap' }}
                        >
                          {isSavingVendor ? 'Saving...' : '💾 Save'}
                        </button>
                      )}
                    </div>
                  ) : (
                    <select
                      className="FilterSelect"
                      value={selectedVendorId}
                      onChange={e => handleVendorChange(e.target.value)}
                      style={{ width: '100%', height: '42px', borderRadius: '8px', border: '1px solid var(--border-color)' }}
                    >
                      <option value="">-- Choose Supplier / Vendor --</option>
                      <option value="__manual__">✍️ Enter Vendor Name Manually...</option>
                      {allVendors.map(v => (
                        <option key={v.id} value={String(v.id)}>{v.name}</option>
                      ))}
                    </select>
                  )}
                </div>

                <div className="po-grid-2">
                  <div>
                    <label className="FormLabel">Order Date *</label>
                    <input type="date" className="form-input" value={orderDate} onChange={e => setOrderDate(e.target.value)} style={{ height: '42px' }} required />
                  </div>
                  <div>
                    <label className="FormLabel">Expected Date</label>
                    <input type="date" className="form-input" value={expectedDate} onChange={e => setExpectedDate(e.target.value)} style={{ height: '42px' }} />
                  </div>
                </div>

                <div>
                  <label className="FormLabel">Remarks / Instructions</label>
                  <textarea
                    className="form-input"
                    placeholder="Type optional PO terms, remarks..."
                    value={remarks}
                    onChange={e => setRemarks(e.target.value)}
                    style={{ width: '100%', height: '84px', padding: '10px 12px', resize: 'vertical', borderRadius: '8px' }}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', gap: '10px', flexWrap: 'wrap', paddingTop: '6px', borderTop: '1px solid #f3e8ff' }}>
                <button
                  type="button"
                  onClick={handleConfirmSubmit}
                  disabled={isSubmitting}
                  style={{ flex: 1, minWidth: '180px', height: '44px', borderRadius: '10px', border: 'none', background: 'linear-gradient(135deg, #1e3a8a 0%, #172554 100%)', color: '#ffffff', fontSize: '13.5px', fontWeight: '800', cursor: isSubmitting ? 'wait' : 'pointer', boxShadow: '0 4px 12px rgba(30, 58, 138, 0.25)' }}
                >
                  {isSubmitting ? 'Saving PO...' : '✓ Confirm & Save PO'}
                </button>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={handleDownloadPdfPreview}
                  style={{ height: '44px', padding: '0 18px', borderRadius: '10px', fontSize: '12.5px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '6px', border: '1px solid #bfdbfe', background: '#eff6ff', color: '#1e3a8a' }}
                >
                  <Eye size={15} /> Preview Bill
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : poViewMode === 'pending_receiving' ? (() => {
        const q = pendingReceivingSearch.trim().toLowerCase();
        const filteredPending = pendingReceivingPOs.filter(po => {
          if (!q) return true;
          const itemsStr = typeof po.items === 'string' ? po.items : JSON.stringify(po.items || []);
          const invStr = Array.isArray(po.invoiceNos) ? po.invoiceNos.join(' ') : '';
          return (
            String(po.poNumber || '').toLowerCase().includes(q) ||
            String(po.vendorName || '').toLowerCase().includes(q) ||
            String(po.lotNo || '').toLowerCase().includes(q) ||
            String(po.designName || '').toLowerCase().includes(q) ||
            invStr.toLowerCase().includes(q) ||
            itemsStr.toLowerCase().includes(q)
          );
        });
        const totalPendingOrderQty = filteredPending.reduce((s, po) => {
          const ordered = Number(po.totalOrdered || 0);
          const received = Number(po.totalReceived || 0);
          return s + Math.max(0, ordered - received);
        }, 0);

        return (
          <div className="panel" style={{ padding: '24px', borderRadius: '16px', border: '1.5px solid #fde68a', boxShadow: '0 10px 28px -5px rgba(180, 83, 9, 0.08)', backgroundColor: '#ffffff' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '18px', gap: '14px', flexWrap: 'wrap', paddingBottom: '16px', borderBottom: '2px solid #fef3c7' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                <div style={{ width: '6px', height: '40px', borderRadius: '4px', background: 'linear-gradient(180deg, #d97706 0%, #f59e0b 100%)' }} />
                <div>
                  <h3 style={{ fontSize: '1.3rem', fontWeight: '900', margin: 0, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                    <Clock size={20} style={{ color: '#d97706' }} />
                    <span>Pending Order Receiving</span>
                    <span style={{ padding: '2px 10px', borderRadius: '999px', fontSize: '12px', fontWeight: '800', background: '#fef3c7', color: '#b45309', border: '1px solid #fcd34d' }}>
                      {filteredPending.length} Pending
                    </span>
                  </h3>
                  <p style={{ fontSize: '0.8rem', color: '#64748b', margin: '3px 0 0 0', fontWeight: '500' }}>
                    Tracked by PO # &amp; Bill #. Partial receipts show Received &amp; Remaining Pending Qty until full order is received.
                  </p>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <div style={{ position: 'relative', minWidth: '250px' }}>
                  <Search size={15} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#64748b' }} />
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Search PO #, Bill No, Vendor, Lot, Item..."
                    value={pendingReceivingSearch}
                    onChange={(e) => setPendingReceivingSearch(e.target.value)}
                    style={{ paddingLeft: '34px', height: '38px', borderRadius: '9px' }}
                  />
                </div>
                <button
                  type="button"
                  onClick={fetchLivePOs}
                  disabled={loadingLivePOs}
                  style={{ height: '38px', borderRadius: '9px', padding: '0 14px', display: 'inline-flex', alignItems: 'center', gap: '6px', fontWeight: '700', color: '#b45309', border: '1px solid #fcd34d', backgroundColor: '#fffbeb', cursor: 'pointer' }}
                >
                  <RefreshCw size={14} /> {loadingLivePOs ? 'Refreshing...' : 'Refresh'}
                </button>
              </div>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '12px', marginBottom: '18px' }}>
              <div style={{ padding: '12px 16px', borderRadius: '12px', background: '#fffbeb', border: '1px solid #fde68a', borderLeft: '4px solid #d97706' }}>
                <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#b45309', textTransform: 'uppercase' }}>Pending Receiving POs</div>
                <div style={{ fontSize: '22px', fontWeight: '900', color: '#b45309', marginTop: '3px' }}>{filteredPending.length}</div>
              </div>
              <div style={{ padding: '12px 16px', borderRadius: '12px', background: '#f8fafc', border: '1px solid #cbd5e1', borderLeft: '4px solid #1e3a8a' }}>
                <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#475569', textTransform: 'uppercase' }}>Remaining Pending Qty</div>
                <div style={{ fontSize: '22px', fontWeight: '900', color: '#0f172a', marginTop: '3px' }}>{totalPendingOrderQty.toLocaleString('en-IN')}</div>
              </div>
            </div>

            <div style={{ overflowX: 'auto', borderRadius: '12px', border: '1px solid #cbd5e1', background: '#ffffff' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                <thead>
                  <tr style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)', color: '#ffffff', textAlign: 'left', fontWeight: '800', fontSize: '11px', textTransform: 'uppercase' }}>
                    <th style={{ padding: '12px 14px' }}>PO NO / BILL NO</th>
                    <th style={{ padding: '12px' }}>ORDER / EXPECTED</th>
                    <th style={{ padding: '12px' }}>VENDOR / PARTY</th>
                    <th style={{ padding: '12px' }}>TYPE</th>
                    <th style={{ padding: '12px' }}>ITEMS</th>
                    <th style={{ padding: '12px', textAlign: 'center' }}>ORDERED / REC / PENDING</th>
                    <th style={{ padding: '12px', textAlign: 'center' }}>STATUS</th>
                    <th style={{ padding: '12px 14px', textAlign: 'center' }}>ACTIONS</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPending.length === 0 ? (
                    <tr>
                      <td colSpan="8" style={{ padding: '36px', textAlign: 'center', color: '#64748b' }}>
                        <div style={{ fontWeight: '800', fontSize: '14px', color: '#059669', marginBottom: '4px' }}>
                          ✓ All POs have been received in Material Add!
                        </div>
                        <div style={{ fontSize: '12px' }}>No pending receiving purchase orders found.</div>
                      </td>
                    </tr>
                  ) : (
                    filteredPending.map((po, idx) => {
                      let poItems = [];
                      try { poItems = typeof po.items === 'string' ? JSON.parse(po.items) : (po.items || []); } catch (_) { }
                      const orderedQty = Number(po.totalOrdered || (Array.isArray(poItems) ? poItems.reduce((s, it) => s + (parseFloat(it.qty || it.quantity || 0) || 0), 0) : 0));
                      const receivedQty = Number(po.totalReceived || 0);
                      const remainingQty = Math.max(0, orderedQty - receivedQty);
                      const isPartial = receivedQty > 0 && remainingQty > 0;
                      const billList = Array.isArray(po.invoiceNos) ? po.invoiceNos : [];
                      const rawPoStr = String(po.poNumber || '').trim().toUpperCase();
                      const isShadeType = rawPoStr.startsWith('SHADE-PO/') || po.poViewMode === 'shade_po' || (Array.isArray(poItems) && poItems.some(r => String(r?.shade || '').trim()));
                      const isLotType = !isShadeType && (rawPoStr.startsWith('LOT-PO/') || po.poViewMode === 'lot_po' || po.poMode === 'lot' || (po.lotNo && String(po.lotNo).trim()));
                      const poTypeLabel = isShadeType ? 'Shade PO' : (isLotType ? 'Lot PO' : 'Open PO');
                      const lotLabel = po.lotNo || poItems?.[0]?.lotNo || '';

                      return (
                        <tr key={po.id || po.poNumber} style={{ borderBottom: '1px solid #e2e8f0', background: idx % 2 === 1 ? '#f8fafc' : '#ffffff' }}>
                          <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                            <span style={{ display: 'inline-block', padding: '4px 10px', borderRadius: '6px', background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1e3a8a', fontSize: '12px', fontWeight: '800', fontFamily: 'monospace' }}>
                              {po.poNumber}
                            </span>
                            {billList.length > 0 && (
                              <div style={{ fontSize: '10.5px', color: '#0369a1', fontWeight: '700', marginTop: '4px' }}>
                                Bill: {billList.join(', ')}
                              </div>
                            )}
                          </td>
                          <td style={{ padding: '12px', whiteSpace: 'nowrap' }}>
                            <div style={{ fontWeight: '600', color: '#0f172a' }}>{po.date || 'N/A'}</div>
                            {po.deliveryDate && <div style={{ fontSize: '11px', color: '#b45309', fontWeight: '700' }}>Exp: {po.deliveryDate}</div>}
                          </td>
                          <td style={{ padding: '12px', fontWeight: '700', color: '#0f172a' }}>
                            {po.vendorName || 'N/A'}
                          </td>
                          <td style={{ padding: '12px', whiteSpace: 'nowrap' }}>
                            <span style={{ display: 'inline-block', padding: '4px 10px', borderRadius: '6px', background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1d4ed8', fontSize: '11.5px', fontWeight: '700' }}>
                              {poTypeLabel}
                            </span>
                          </td>
                          <td style={{ padding: '12px', color: '#334155' }}>
                            {Array.isArray(poItems) && poItems.length > 1 ? (
                              <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '4px 10px', borderRadius: '7px', background: '#f8fafc', border: '1px solid #cbd5e1', fontSize: '11.5px', fontWeight: '700', color: '#1e3a8a' }}>
                                📦 {poItems.length} Items{lotLabel ? ` • Lot ${lotLabel}` : ''}
                              </span>
                            ) : Array.isArray(poItems) && poItems.length === 1 ? (
                              <div style={{ fontSize: '12px', fontWeight: '600' }}>
                                {poItems[0].name || poItems[0].description || poItems[0].item || 'N/A'}
                              </div>
                            ) : (
                              <span>{po.designName || 'N/A'}</span>
                            )}
                          </td>
                          <td style={{ padding: '12px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                            <div style={{ fontSize: '11px', color: '#475569', fontWeight: '600' }}>
                              Ord: <strong>{orderedQty.toLocaleString('en-IN')}</strong> • Rec: <strong style={{ color: '#059669' }}>{receivedQty.toLocaleString('en-IN')}</strong>
                            </div>
                            <div style={{ fontWeight: '900', fontSize: '13px', color: '#b45309', marginTop: '2px' }}>
                              Pending: {remainingQty.toLocaleString('en-IN')}
                            </div>
                          </td>
                          <td style={{ padding: '12px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '4px 11px', borderRadius: '999px', fontSize: '11px', fontWeight: '800', background: isPartial ? '#e0f2fe' : '#fef3c7', color: isPartial ? '#0369a1' : '#b45309', border: isPartial ? '1px solid #7dd3fc' : '1px solid #fcd34d' }}>
                              • {isPartial ? 'Half Received (Pending)' : 'Pending Receiving'}
                            </span>
                          </td>
                          <td style={{ padding: '12px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
                              <button
                                type="button"
                                onClick={() => setViewPoModalRecord(po)}
                                style={{ padding: '5px 12px', borderRadius: '7px', fontSize: '11.5px', fontWeight: '700', height: '30px', display: 'inline-flex', alignItems: 'center', gap: '5px', border: 'none', background: '#2563eb', color: '#ffffff', cursor: 'pointer' }}
                              >
                                <Eye size={13} /> View
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadPOFromHistory(po)}
                                style={{ padding: '5px 12px', borderRadius: '7px', fontSize: '11.5px', fontWeight: '700', height: '30px', display: 'inline-flex', alignItems: 'center', gap: '5px', border: 'none', background: '#450a0a', color: '#ffffff', cursor: 'pointer' }}
                              >
                                <Download size={13} /> PDF
                              </button>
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
        );
      })() : (poViewMode === 'history' || poViewMode === 'report') ? (
        <div className="panel" style={{ padding: '24px', borderRadius: '16px', border: '1.5px solid #bfdbfe', boxShadow: '0 10px 28px -5px rgba(15, 23, 42, 0.06)', backgroundColor: '#ffffff' }}>
          {/* Top Header & Export Action Bar */}
          <div style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '20px',
            gap: '16px',
            flexWrap: 'wrap',
            paddingBottom: '16px',
            borderBottom: '2px solid #e2e8f0'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
              <div style={{ width: '6px', height: '40px', borderRadius: '4px', background: 'linear-gradient(180deg, #1e3a8a 0%, #3b82f6 100%)' }} />
              <div>
                <h3 style={{ fontSize: '1.3rem', fontWeight: '900', margin: 0, color: '#0f172a', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span>📊 PO Transactions</span>
                </h3>
                <p style={{ fontSize: '0.8rem', color: '#64748b', margin: '3px 0 0 0', fontWeight: '500' }}>
                  Track all purchase order transactions, line-item breakdowns, approval status, PDF exports, and Excel reports.
                </p>
              </div>
            </div>

            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleExportPOReportPDF}
                style={{ height: '38px', borderRadius: '9px', padding: '0 14px', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '700', color: '#dc2626', border: '1px solid #fca5a5', backgroundColor: '#fef2f2', cursor: 'pointer' }}
                title="Export Filtered PO Report to PDF"
              >
                <Download size={14} />
                <span>Export PDF</span>
              </button>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleExportPOReportCSV}
                style={{ height: '38px', borderRadius: '9px', padding: '0 14px', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '700', color: '#059669', border: '1px solid #6ee7b7', backgroundColor: '#ecfdf5', cursor: 'pointer' }}
                title="Export Filtered PO Report to Excel (CSV)"
              >
                <Download size={14} />
                <span>Export Excel</span>
              </button>

              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={fetchLivePOs}
                disabled={loadingLivePOs}
                style={{ height: '38px', borderRadius: '9px', padding: '0 14px', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '700', color: '#1e3a8a', border: '1px solid #bfdbfe', backgroundColor: '#eff6ff', cursor: 'pointer' }}
                title="Refresh Live PO Records"
              >
                <RefreshCw size={14} />
                <span>{loadingLivePOs ? 'Refreshing...' : 'Refresh'}</span>
              </button>
            </div>
          </div>

          {/* Summary KPI Cards (Filtered POs, Sent, Pending, Completed) */}
          {(() => {
            const totalCount = filteredHistoryPOs.length;
            const pendingCount = filteredHistoryPOs.filter(p => (p.status || '').toLowerCase().includes('pending')).length;
            const completedCount = filteredHistoryPOs.filter(p => (p.status || '').toLowerCase().includes('completed') || (p.status || '').toLowerCase().includes('received')).length;
            const sentCount = filteredHistoryPOs.filter(p => !p.status || (p.status || '').toLowerCase().includes('sent')).length;
            return (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: '12px', marginBottom: '18px' }}>
                <div style={{ padding: '13px 16px', borderRadius: '12px', background: '#f8fafc', border: '1px solid #cbd5e1', borderLeft: '4px solid #1e3a8a' }}>
                  <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Filtered POs</div>
                  <div style={{ fontSize: '22px', fontWeight: '900', color: '#0f172a', marginTop: '3px' }}>{totalCount}</div>
                </div>
                <div style={{ padding: '13px 16px', borderRadius: '12px', background: '#f8fbff', border: '1px solid #bfdbfe', borderLeft: '4px solid #2563eb' }}>
                  <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#1d4ed8', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Sent to Vendor</div>
                  <div style={{ fontSize: '22px', fontWeight: '900', color: '#1d4ed8', marginTop: '3px' }}>{sentCount}</div>
                </div>
                <div style={{ padding: '13px 16px', borderRadius: '12px', background: '#fffbeb', border: '1px solid #fde68a', borderLeft: '4px solid #d97706' }}>
                  <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#b45309', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Pending Approval</div>
                  <div style={{ fontSize: '22px', fontWeight: '900', color: '#b45309', marginTop: '3px' }}>{pendingCount}</div>
                </div>
                <div style={{ padding: '13px 16px', borderRadius: '12px', background: '#f0fdf4', border: '1px solid #bbf7d0', borderLeft: '4px solid #16a34a' }}>
                  <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#15803d', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Completed</div>
                  <div style={{ fontSize: '22px', fontWeight: '900', color: '#15803d', marginTop: '3px' }}>{completedCount}</div>
                </div>
              </div>
            );
          })()}

          {/* Filter & Search Bar */}
          <div style={{ display: 'flex', gap: '10px', marginBottom: '16px', flexWrap: 'wrap', alignItems: 'center', padding: '12px', borderRadius: '12px', background: '#f8fafc', border: '1px solid #e2e8f0' }}>
            <select
              className="form-input"
              value={poDateSort}
              onChange={e => setPoDateSort(e.target.value)}
              style={{ width: 'auto', minWidth: '175px', height: '38px', borderRadius: '8px', backgroundColor: 'var(--bg-primary)' }}
            >
              <option value="newest">⚡ Newest First (New → Old)</option>
              <option value="oldest">🕰️ Oldest First (Old → New)</option>
            </select>

            <select
              className="form-input"
              value={poDateFilter}
              onChange={e => setPoDateFilter(e.target.value)}
              style={{ width: 'auto', minWidth: '150px', height: '38px', borderRadius: '8px', backgroundColor: 'var(--bg-primary)' }}
            >
              <option value="all">📅 All Dates</option>
              <option value="today">Today</option>
              <option value="week">Last 7 Days</option>
              <option value="month">This Month</option>
              <option value="custom">Custom Range</option>
            </select>

            <select
              className="form-input"
              value={poStatusFilter}
              onChange={e => setPoStatusFilter(e.target.value)}
              style={{ width: 'auto', minWidth: '145px', height: '38px', borderRadius: '8px', backgroundColor: 'var(--bg-primary)' }}
            >
              <option value="all">All Statuses</option>
              <option value="Sent to Vendor">Sent to Vendor</option>
              <option value="Pending Approval">Pending Approval</option>
              <option value="Partially Received">Partially Received</option>
              <option value="Completed">Completed</option>
            </select>

            <div style={{ position: 'relative', flex: 1, minWidth: '220px' }}>
              <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', display: 'flex', alignItems: 'center' }}>
                <Search size={16} />
              </span>
              <input
                type="text"
                className="form-input"
                placeholder="Search PO #, Vendor, Material, Raised By..."
                value={poSearchQuery}
                onChange={e => setPoSearchQuery(e.target.value)}
                style={{ paddingLeft: '36px', width: '100%', borderRadius: '8px', height: '38px', backgroundColor: 'var(--bg-primary)' }}
              />
            </div>
          </div>

          {/* Main Master Table */}
          <div style={{ overflowX: 'auto', borderRadius: '12px', border: '1px solid #cbd5e1', background: '#ffffff', boxShadow: '0 4px 16px rgba(15, 23, 42, 0.06)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', fontFamily: 'inherit' }}>
              <thead>
                <tr style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)', borderBottom: '2px solid #1e3a8a', color: '#ffffff', textAlign: 'left', fontWeight: '800', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  <th style={{ padding: '13px 14px', whiteSpace: 'nowrap', color: '#ffffff' }}>PO NO</th>
                  <th style={{ padding: '13px 12px', whiteSpace: 'nowrap', color: '#ffffff' }}>DATE</th>
                  <th style={{ padding: '13px 12px', whiteSpace: 'nowrap', color: '#ffffff' }}>VENDOR / PARTY</th>
                  <th style={{ padding: '13px 12px', whiteSpace: 'nowrap', color: '#ffffff' }}>TYPE</th>
                  <th style={{ padding: '13px 12px', minWidth: '210px', color: '#ffffff' }}>ITEMS</th>
                  <th style={{ padding: '13px 12px', textAlign: 'center', whiteSpace: 'nowrap', color: '#ffffff' }}>TOTAL QTY</th>
                  <th style={{ padding: '13px 12px', whiteSpace: 'nowrap', color: '#ffffff' }}>SCAN AUDIT</th>
                  <th style={{ padding: '13px 12px', textAlign: 'center', whiteSpace: 'nowrap', color: '#ffffff' }}>STATUS</th>
                  <th style={{ padding: '13px 14px', textAlign: 'center', whiteSpace: 'nowrap', color: '#ffffff' }}>ACTIONS</th>
                </tr>
              </thead>
              <tbody>
                {filteredHistoryPOs.length === 0 ? (
                  <tr>
                    <td colSpan="9" style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
                      <div style={{ fontWeight: '700', fontSize: '13.5px', color: 'var(--text-main)', marginBottom: '4px' }}>No Purchase Order records found</div>
                      <div style={{ fontSize: '11.5px' }}>No purchase orders match your filter criteria or search query.</div>
                    </td>
                  </tr>
                ) : (
                  paginatedHistoryPOs.map((po, rowIndex) => {
                    const isPendingApproval = po.status === 'Pending Approval';
                    let poItems = [];
                    if (po.items) {
                      try {
                        poItems = typeof po.items === 'string' ? JSON.parse(po.items) : po.items;
                      } catch (_) { }
                    }
                    const totalQtySum = Array.isArray(poItems)
                      ? poItems.reduce((sum, itm) => sum + (parseFloat(itm.qty || itm.quantity || 0) || 0), 0)
                      : 0;
                    const rawPoStr = String(po.poNumber || '').trim().toUpperCase();
                    const isShadeType = rawPoStr.startsWith('SHADE-PO/') || po.poViewMode === 'shade_po' || (Array.isArray(poItems) && poItems.some(r => String(r?.shade || '').trim()));
                    const isLotType = !isShadeType && (rawPoStr.startsWith('LOT-PO/') || po.poViewMode === 'lot_po' || po.poMode === 'lot' || (po.lotNo && String(po.lotNo).trim()));
                    const poTypeLabel = isShadeType
                      ? 'Shade PO'
                      : isLotType
                        ? 'Lot PO'
                        : (poItems?.[0]?.department || poItems?.[0]?.dept || 'Open PO');
                    const lotLabel = po.lotNo || poItems?.[0]?.lotNo || '';
                    const scanPerson = po.store_scanned || po.material_scanned || po.gate_scanned || '';
                    const scanTime = po.store_scanned_at || po.material_scanned_at || po.gate_scanned_at || '';

                    const isCompleted = po.status === 'Completed' || po.status === 'Received Done' || po.status === 'At Gate (Complete)';
                    const statusBg = isPendingApproval ? '#fef3c7' : (isCompleted ? '#ecfdf5' : '#eff6ff');
                    const statusColor = isPendingApproval ? '#b45309' : (isCompleted ? '#059669' : '#1d4ed8');
                    const statusBorder = isPendingApproval ? '#fde68a' : (isCompleted ? '#a7f3d0' : '#bfdbfe');

                    return (
                      <tr
                        key={po.id}
                        style={{
                          borderBottom: '1px solid #e2e8f0',
                          background: rowIndex % 2 === 1 ? '#f8fafc' : '#ffffff',
                          transition: 'background 0.15s ease',
                          verticalAlign: 'middle'
                        }}
                      >
                        {/* PO NO */}
                        <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                          <span style={{ display: 'inline-block', padding: '4px 10px', borderRadius: '6px', background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1e3a8a', fontSize: '12px', fontWeight: '800', fontFamily: 'monospace' }}>
                            {po.poNumber}
                          </span>
                        </td>

                        {/* DATE */}
                        <td style={{ padding: '12px', color: '#0f172a', whiteSpace: 'nowrap' }}>
                          <div style={{ fontWeight: '600', fontSize: '12.5px' }}>{po.date || 'N/A'}</div>
                          {po.deliveryDate && (
                            <div style={{ fontSize: '10.5px', color: '#64748b', marginTop: '2px' }}>Exp: {po.deliveryDate}</div>
                          )}
                        </td>

                        {/* VENDOR / PARTY */}
                        <td style={{ padding: '12px', fontWeight: '700', fontSize: '12.5px', color: '#0f172a' }}>
                          {po.vendorName || 'N/A'}
                        </td>

                        {/* TYPE */}
                        <td style={{ padding: '12px', whiteSpace: 'nowrap' }}>
                          <span style={{ display: 'inline-block', padding: '4px 10px', borderRadius: '6px', background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1d4ed8', fontSize: '11.5px', fontWeight: '700' }}>
                            {poTypeLabel}
                          </span>
                        </td>

                        {/* ITEMS */}
                        <td style={{ padding: '12px', color: '#334155' }}>
                          {Array.isArray(poItems) && poItems.length > 1 ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '4px 10px', borderRadius: '7px', background: '#f8fafc', border: '1px solid #cbd5e1', fontSize: '11.5px', fontWeight: '700', color: '#1e3a8a' }}>
                              📦 {poItems.length} Items{lotLabel ? ` • Lot ${lotLabel}` : ''}
                            </span>
                          ) : Array.isArray(poItems) && poItems.length === 1 ? (
                            <div style={{ fontSize: '12px', fontWeight: '600', color: '#334155' }}>
                              {poItems[0].name || poItems[0].description || poItems[0].item || 'N/A'}
                              {lotLabel && !String(poItems[0].name || poItems[0].description || '').includes(lotLabel) ? ` • Lot ${lotLabel}` : ''}
                            </div>
                          ) : (
                            <span style={{ fontSize: '12px', color: '#64748b' }}>{po.designName || 'N/A'}</span>
                          )}
                        </td>

                        {/* TOTAL QTY */}
                        <td style={{ padding: '12px', textAlign: 'center', whiteSpace: 'nowrap', fontWeight: '800', fontSize: '13px', color: '#1e3a8a' }}>
                          {totalQtySum.toLocaleString('en-IN')}
                        </td>

                        {/* SCAN AUDIT */}
                        <td style={{ padding: '12px', whiteSpace: 'nowrap', fontSize: '11.5px' }}>
                          {scanPerson ? (
                            <div>
                              <div style={{ fontWeight: '700', color: '#1d4ed8' }}>Scan: {scanPerson}</div>
                              {scanTime && <div style={{ fontSize: '10.5px', color: '#64748b' }}>{scanTime}</div>}
                            </div>
                          ) : (
                            <span style={{ color: '#94a3b8', fontWeight: '500' }}>Not Scanned</span>
                          )}
                        </td>

                        {/* STATUS */}
                        <td style={{ padding: '12px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '5px',
                            padding: '4px 11px',
                            borderRadius: '999px',
                            fontSize: '11px',
                            fontWeight: '800',
                            whiteSpace: 'nowrap',
                            backgroundColor: statusBg,
                            color: statusColor,
                            border: `1px solid ${statusBorder}`
                          }}>
                            • {isPendingApproval ? 'Pending Approval' : (po.status || 'Sent to Vendor')}
                          </span>
                        </td>

                        {/* ACTIONS */}
                        <td style={{ padding: '12px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
                            <button
                              type="button"
                              onClick={() => setViewPoModalRecord(po)}
                              style={{ padding: '5px 12px', borderRadius: '7px', fontSize: '11.5px', fontWeight: '700', height: '30px', display: 'inline-flex', alignItems: 'center', gap: '5px', border: 'none', background: '#2563eb', color: '#ffffff', cursor: 'pointer' }}
                              title="View full PO items and details"
                            >
                              <Eye size={13} /> View
                            </button>
                            <button
                              type="button"
                              onClick={() => handleDownloadPOFromHistory(po)}
                              style={{ padding: '5px 12px', borderRadius: '7px', fontSize: '11.5px', fontWeight: '700', height: '30px', display: 'inline-flex', alignItems: 'center', gap: '5px', border: 'none', background: '#450a0a', color: '#ffffff', cursor: 'pointer' }}
                              title="Download Purchase Order PDF"
                            >
                              <Download size={13} /> PDF
                            </button>
                          </div>
                        </td>
                      </tr>
                    );
                  })
                )}
              </tbody>
            </table>
          </div>
          <PaginationBar
            page={poHistoryPage}
            setPage={setPoHistoryPage}
            rpp={poHistoryRpp}
            setRpp={setPoHistoryRpp}
            totalItems={filteredHistoryPOs.length}
            rppOptions={[5, 10, 20, 50, 100]}
          />
        </div>
      ) : poViewMode === 'itemcode' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '24px' }}>
          {/* Item Code Generator Panel */}
          <div className="panel" style={{ padding: '24px', borderRadius: '16px', border: '1px solid var(--border-color)', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.02)', backgroundColor: 'var(--bg-primary)' }}>
            <div style={{ marginBottom: '16px' }}>
              <h3 style={{ fontSize: '1.2rem', fontWeight: '800', margin: 0, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                <Award size={20} style={{ color: 'var(--accent-color)' }} />
                <span>Generate New Item Code</span>
              </h3>
              <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
                Fill in item name, brand, style, and category to automatically generate a unique, standardized item code stored in system database.
              </p>
            </div>

            <form onSubmit={handleCreateItemCode} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '14px', alignItems: 'end' }}>
              <div>
                <label className="FormLabel">Item Name *</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Metallic Zipper 5#, Satin Label..."
                  value={icItemName}
                  onChange={e => setIcItemName(e.target.value)}
                  style={{ width: '100%', borderRadius: '8px', height: '40px' }}
                  required
                />
              </div>

              <div>
                <label className="FormLabel">Brand Name</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. Brooks Brothers, StitchPro..."
                  value={icBrand}
                  onChange={e => setIcBrand(e.target.value)}
                  style={{ width: '100%', borderRadius: '8px', height: '40px' }}
                />
              </div>

              <div>
                <label className="FormLabel">Style / Style No.</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. SS26-001, Formal Shirt..."
                  value={icStyle}
                  onChange={e => setIcStyle(e.target.value)}
                  style={{ width: '100%', borderRadius: '8px', height: '40px' }}
                />
              </div>

              <div>
                <label className="FormLabel">Category / Dept *</label>
                <select
                  className="FilterSelect"
                  value={icCategory}
                  onChange={e => setIcCategory(e.target.value)}
                  style={{ width: '100%', height: '40px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '13px', padding: '0 10px', fontWeight: '600' }}
                >
                  {departments.map(d => (
                    <option key={d} value={d}>{d}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="FormLabel">UOM (Unit of Measure)</label>
                <select
                  className="FilterSelect"
                  value={icUom}
                  onChange={e => setIcUom(e.target.value)}
                  style={{ width: '100%', height: '40px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '13px', padding: '0 10px', fontWeight: '600' }}
                >
                  {UOM_OPTIONS.slice(0, 15).map(u => (
                    <option key={u} value={u}>{u}</option>
                  ))}
                </select>
              </div>

              <div>
                <label className="FormLabel">Default Rate (₹)</label>
                <input
                  type="number"
                  step="0.01"
                  className="form-input"
                  placeholder="0.00"
                  value={icRate}
                  onChange={e => setIcRate(e.target.value)}
                  style={{ width: '100%', borderRadius: '8px', height: '40px' }}
                />
              </div>

              <div style={{ gridColumn: '1 / -1', marginTop: '4px' }}>
                <button
                  type="submit"
                  className="btn btn-primary"
                  style={{ height: '42px', padding: '0 24px', borderRadius: '10px', fontWeight: '800', display: 'inline-flex', alignItems: 'center', gap: '8px', fontSize: '13px' }}
                >
                  <PlusCircle size={18} />
                  <span>Create Item Code</span>
                </button>
              </div>
            </form>
          </div>

          {/* Master Report of Item Codes */}
          <div className="panel" style={{ padding: '24px', borderRadius: '16px', border: '1px solid var(--border-color)', boxShadow: '0 10px 25px -5px rgba(0,0,0,0.02)', backgroundColor: 'var(--bg-primary)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', gap: '16px', flexWrap: 'wrap' }}>
              <div>
                <h3 style={{ fontSize: '1.2rem', fontWeight: '800', margin: 0, color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <span>📋 System Item Codes Master Report</span>
                </h3>
                <p style={{ fontSize: '0.8rem', color: 'var(--text-muted)', margin: '4px 0 0 0' }}>
                  View, filter, export, and load all registered system item codes.
                </p>
              </div>

              <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleExportItemCodeReportPDF}
                  style={{ height: '38px', borderRadius: '8px', padding: '0 12px', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '700', color: '#dc2626', borderColor: '#fca5a5', backgroundColor: '#fef2f2' }}
                  title="Export Item Codes to PDF Report"
                >
                  <Download size={14} />
                  <span>Export PDF</span>
                </button>

                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleExportItemCodeReportCSV}
                  style={{ height: '38px', borderRadius: '8px', padding: '0 12px', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '700', color: '#059669', borderColor: '#6ee7b7', backgroundColor: '#ecfdf5' }}
                  title="Export Item Codes to Excel/CSV"
                >
                  <Download size={14} />
                  <span>Export Excel</span>
                </button>

                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={fetchItemCodes}
                  disabled={loadingItemCodes}
                  style={{ height: '38px', borderRadius: '8px', padding: '0 12px', display: 'flex', alignItems: 'center', gap: '6px', fontWeight: '700' }}
                >
                  <RefreshCw size={14} className={loadingItemCodes ? 'spin' : ''} />
                  <span>Refresh</span>
                </button>
              </div>
            </div>

            {/* Filter Bar */}
            <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', background: 'var(--bg-secondary)', padding: '10px 14px', borderRadius: '12px', border: '1px solid var(--border-color)' }}>
              <select
                className="FilterSelect"
                value={icCategoryFilter}
                onChange={e => setIcCategoryFilter(e.target.value)}
                style={{ height: '38px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '12.5px', padding: '0 10px', fontWeight: '600', backgroundColor: 'var(--bg-primary)', color: 'var(--text-main)', minWidth: '150px' }}
              >
                <option value="all">📁 All Categories</option>
                {departments.map(d => (
                  <option key={d} value={d}>{d}</option>
                ))}
              </select>

              <div style={{ position: 'relative', flex: 1, minWidth: '220px' }}>
                <span style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', display: 'flex', alignItems: 'center' }}>
                  <Search size={16} />
                </span>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Search by Item Code, Name, Brand, Style..."
                  value={icSearchQuery}
                  onChange={e => setIcSearchQuery(e.target.value)}
                  style={{ paddingLeft: '36px', width: '100%', borderRadius: '8px', height: '38px', backgroundColor: 'var(--bg-primary)' }}
                />
              </div>
            </div>

            {/* Table */}
            <div style={{ overflowX: 'auto' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '0.85rem' }}>
                <thead>
                  <tr style={{ borderBottom: '1.5px solid var(--border-color)', color: 'var(--text-muted)', textAlign: 'left', fontWeight: '800' }}>
                    <th style={{ padding: '12px 10px', width: '40px', textAlign: 'center' }}>#</th>
                    <th style={{ padding: '12px 10px' }}>Item Code</th>
                    <th style={{ padding: '12px 10px' }}>Item Name</th>
                    <th style={{ padding: '12px 10px' }}>Brand</th>
                    <th style={{ padding: '12px 10px', textAlign: 'center' }}>UOM</th>
                    <th style={{ padding: '12px 10px', textAlign: 'right' }}>Rate (₹)</th>
                    <th style={{ padding: '12px 10px', textAlign: 'center' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredItemCodes.length === 0 ? (
                    <tr>
                      <td colSpan="9" style={{ padding: '28px', textAlign: 'center', color: 'var(--text-muted)' }}>
                        <div style={{ fontWeight: '700', fontSize: '13px', color: 'var(--text-main)', marginBottom: '4px' }}>No Item Codes registered</div>
                        <div style={{ fontSize: '11.5px' }}>Use the form above to generate your first item code!</div>
                      </td>
                    </tr>
                  ) : (
                    filteredItemCodes.map((ic, idx) => (
                      <tr key={ic.id || idx} style={{ borderBottom: '1px solid var(--border-color)', transition: 'background 0.15s' }}>
                        <td style={{ padding: '12px 10px', textAlign: 'center', color: 'var(--text-muted)', fontWeight: '600' }}>{idx + 1}</td>
                        <td style={{ padding: '12px 10px' }}>
                          <span style={{ background: 'var(--accent-light, #e0e7ff)', color: 'var(--accent-color, #4f46e5)', padding: '3px 8px', borderRadius: '6px', fontWeight: '800', fontSize: '12px' }}>
                            {ic.item_code}
                          </span>
                        </td>
                        <td style={{ padding: '12px 10px', fontWeight: '700', color: 'var(--text-main)' }}>{ic.item_name}</td>
                        <td style={{ padding: '12px 10px', color: 'var(--text-main)' }}>{ic.brand || 'General'}</td>
                        <td style={{ padding: '12px 10px', color: 'var(--text-muted)' }}>{ic.style || 'N/A'}</td>
                        <td style={{ padding: '12px 10px' }}>
                          <span style={{ background: 'var(--bg-secondary)', padding: '2px 8px', borderRadius: '4px', fontSize: '11px', fontWeight: '600' }}>
                            {ic.category}
                          </span>
                        </td>
                        <td style={{ padding: '12px 10px', textAlign: 'center', color: 'var(--text-muted)' }}>{ic.uom || 'PCS'}</td>
                        <td style={{ padding: '12px 10px', textAlign: 'right', fontWeight: '700', color: 'var(--text-main)' }}>₹{fmtMoney(ic.rate || 0)}</td>
                        <td style={{ padding: '12px 10px', textAlign: 'center' }}>
                          <button
                            type="button"
                            className="btn btn-secondary btn-sm"
                            onClick={() => handleUseItemCodeInPo && handleUseItemCodeInPo(ic)}
                            style={{ borderRadius: '6px', padding: '4px 10px', fontSize: '11.5px', fontWeight: '700' }}
                          >
                            Use in PO
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}

      {/* MODAL: Created Item Code Popup */}
      {createdItemCodePopup && (
        <div className="modal-overlay">
          <div className="modal-content animate-scale" style={{ maxWidth: '420px', borderRadius: '16px', textAlign: 'center' }}>
            <div className="modal-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <h3 className="modal-title" style={{ fontSize: '1.1rem', fontWeight: '800', margin: 0 }}>Item Code Created</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setCreatedItemCodePopup(null)} style={{ borderRadius: '50%', padding: '6px' }}>
                <X size={16} />
              </button>
            </div>
            <div style={{ background: 'var(--accent-light, #e0e7ff)', borderRadius: '16px', padding: '16px', marginBottom: '16px', border: '1.5px solid var(--accent-color, #6366f1)' }}>
              <div style={{ fontSize: '11px', color: 'var(--accent-color)', fontWeight: '700', textTransform: 'uppercase', marginBottom: '4px' }}>GENERATED ITEM CODE</div>
              <div style={{ fontSize: '24px', fontWeight: '900', color: 'var(--accent-color)', letterSpacing: '0.04em' }}>
                {createdItemCodePopup.item_code}
              </div>
            </div>
            {createdItemCodePopup.qrDataUrl && (
              <div style={{ display: 'flex', justifyContent: 'center', marginBottom: '16px' }}>
                <img src={createdItemCodePopup.qrDataUrl} alt="Item Code Barcode" style={{ width: '150px', height: '150px', borderRadius: '12px', border: '1px solid var(--border-color)', padding: '6px', background: '#fff' }} />
              </div>
            )}
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', marginTop: '12px' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setCreatedItemCodePopup(null)}>
                Close
              </button>
            </div>
          </div>
        </div>
      )}

      {/* MODAL: Load PO Form Sheet dialog */}
      {
        showLoadDialog && (
          <div className="modal-overlay">
            <div className="modal-content animate-scale" style={{ maxWidth: '460px', borderRadius: '16px' }}>
              <div className="modal-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <h3 className="modal-title" style={{ fontSize: '1.1rem', fontWeight: '800', margin: 0 }}>
                  Load Saved PO
                </h3>
                <button className="btn btn-secondary btn-sm" onClick={() => setShowLoadDialog(false)} style={{ borderRadius: '50%', padding: '6px' }}>
                  <X size={16} />
                </button>
              </div>
              <div style={{ padding: '14px 0', maxHeight: '340px', overflowY: 'auto' }}>
                {isLoadingPO ? (
                  <div style={{ textAlign: 'center', padding: '20px', color: '#64748b' }}>Loading POs...</div>
                ) : availablePONumbers.length === 0 ? (
                  <div style={{ textAlign: 'center', padding: '20px', color: '#64748b' }}>No saved POs found.</div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    {availablePONumbers.map(poNo => (
                      <button
                        key={poNo}
                        type="button"
                        onClick={() => handleLoadPO && handleLoadPO(poNo)}
                        style={{
                          textAlign: 'left',
                          padding: '10px 12px',
                          borderRadius: '8px',
                          border: '1px solid #e2e8f0',
                          background: '#f8fafc',
                          fontWeight: '700',
                          color: '#1e3a8a',
                          cursor: 'pointer'
                        }}
                      >
                        {poNo}
                      </button>
                    ))}
                  </div>
                )}
              </div>
              <div className="modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', borderTop: '1px solid var(--border-color)', paddingTop: '12px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setShowLoadDialog(false)}>
                  Close
                </button>
              </div>
            </div>
          </div>
        )
      }

      {/* MODAL: Manage & Add Item Names */}
      {
        showAddDeptDialog && (() => {
          const addedItemNames = Array.from(new Set(
            (customDepartments || []).filter(d => d && !DEFAULT_DEPARTMENTS.includes(d))
          )).sort((a, b) => a.localeCompare(b));
          return (
            <div className="modal-overlay">
              <div className="modal-content animate-scale" style={{ maxWidth: '470px', borderRadius: '16px' }}>
                <div className="modal-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                  <h3 className="modal-title" style={{ fontSize: '1.1rem', fontWeight: '800', margin: 0, color: '#0f172a' }}>
                    Manage &amp; Add Item Names
                  </h3>
                  <button className="btn btn-secondary btn-sm" onClick={() => setShowAddDeptDialog(false)} style={{ borderRadius: '50%', padding: '6px' }}>
                    <X size={16} />
                  </button>
                </div>

                <div style={{ padding: '16px 0' }}>
                  <label className="FormLabel" style={{ display: 'block', marginBottom: '6px', fontWeight: '700' }}>
                    New Item Name *
                  </label>
                  <div style={{ display: 'flex', gap: '8px', marginBottom: '16px' }}>
                    <input
                      type="text"
                      className="form-input"
                      autoComplete="off"
                      placeholder="Enter new item name..."
                      value={newDeptInput}
                      onChange={e => setNewDeptInput(e.target.value)}
                      onKeyDown={e => { if (e.key === 'Enter') handleSaveNewDepartment(); }}
                      style={{ flex: 1, borderRadius: '8px', padding: '8px 12px' }}
                      autoFocus
                    />
                    <button
                      type="button"
                      className="btn btn-primary"
                      onClick={() => handleSaveNewDepartment()}
                      disabled={!newDeptInput.trim()}
                      style={{ borderRadius: '8px', fontWeight: '700', padding: '0 16px', background: '#1e3a8a', border: 'none', color: '#ffffff' }}
                    >
                      Add Item
                    </button>
                  </div>

                  <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '12px' }}>
                    <span style={{ fontSize: '11px', fontWeight: '800', color: 'var(--text-muted)', textTransform: 'uppercase', display: 'block', marginBottom: '8px', letterSpacing: '0.04em' }}>
                      All Added Item Names ({addedItemNames.length})
                    </span>
                    {addedItemNames.length === 0 ? (
                      <div style={{ fontSize: '12px', color: '#64748b', padding: '12px', textAlign: 'center', background: '#f8fafc', borderRadius: '8px', border: '1px dashed #cbd5e1' }}>
                        No custom item names added yet.
                      </div>
                    ) : (
                      <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', maxHeight: '180px', overflowY: 'auto', paddingRight: '4px' }}>
                        {addedItemNames.map(itemName => (
                          <span
                            key={itemName}
                            style={{
                              fontSize: '11.5px',
                              padding: '4px 10px',
                              borderRadius: '16px',
                              background: '#eff6ff',
                              border: '1px solid #bfdbfe',
                              color: '#1e3a8a',
                              fontWeight: '700',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px'
                            }}
                          >
                            <span>{itemName}</span>
                            <button
                              type="button"
                              onClick={() => handleDeleteCustomDepartment && handleDeleteCustomDepartment(itemName)}
                              style={{
                                background: 'none',
                                border: 'none',
                                color: '#ef4444',
                                cursor: 'pointer',
                                padding: 0,
                                display: 'inline-flex',
                                alignItems: 'center',
                                fontWeight: '800'
                              }}
                              title={`Remove ${itemName}`}
                            >
                              <X size={12} />
                            </button>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                </div>

                <div className="modal-footer" style={{ display: 'flex', justifyContent: 'flex-end', gap: '8px', borderTop: '1px solid var(--border-color)', paddingTop: '12px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setShowAddDeptDialog(false)}
                    style={{ borderRadius: '8px', padding: '8px 16px', fontWeight: '700' }}
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          );
        })()
      }

      {/* Confirm & Save PO Modal (triggered by setShowSupervisorDialog(true)) */}
      {showSupervisorDialog && (() => {
        const modalErrors = [
          ...validate(),
          ...(!requisitionRaisedBy.trim() ? ['Requisition Raised By is required.'] : []),
          ...(!preparedBy.trim() ? ['Prepared By is required.'] : []),
          ...(!approvedBy.trim() ? ['Approved / Authorized By is required.'] : [])
        ];
        return (
          <div className="modal-overlay" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10050 }}>
            <div className="panel animate-scale" style={{ maxWidth: '540px', width: '95%', maxHeight: '92vh', overflowY: 'auto', margin: '20px', padding: '24px', borderRadius: '14px', border: '1.5px solid #cbd5e1', background: '#ffffff', boxShadow: '0 20px 50px rgba(15, 23, 42, 0.25)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', paddingBottom: '12px', borderBottom: '1px solid #e2e8f0' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                  <CheckCircle size={20} style={{ color: '#1e3a8a' }} />
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#0f172a' }}>Confirm &amp; Save Purchase Order</h3>
                </div>
                <button
                  type="button"
                  onClick={() => setShowSupervisorDialog(false)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
                >
                  <X size={18} />
                </button>
              </div>

              <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '12px 14px', marginBottom: '14px', fontSize: '12.5px', display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                <div><span style={{ color: '#64748b', fontWeight: '600' }}>PO Number:</span> <strong style={{ color: '#0f172a' }}>{poNumber || 'Auto'}</strong></div>
                <div><span style={{ color: '#64748b', fontWeight: '600' }}>Supplier:</span> <strong style={{ color: supplierName.trim() ? '#0f172a' : '#dc2626' }}>{supplierName || 'Not Selected'}</strong></div>
                <div><span style={{ color: '#64748b', fontWeight: '600' }}>Total Items:</span> <strong style={{ color: '#0f172a' }}>{rows.length}</strong></div>
                <div><span style={{ color: '#64748b', fontWeight: '600' }}>Grand Total:</span> <strong style={{ color: '#1e3a8a' }}>₹{fmtMoney(totals.grandTotal)}</strong></div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: '12px', marginBottom: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: '800', color: '#475569', marginBottom: '4px', textTransform: 'uppercase' }}>
                    Vendor / Supplier *
                  </label>
                  <select
                    className="form-input"
                    value={allVendors.some(v => v.name === supplierName) ? supplierName : (supplierName ? '__manual__' : '')}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (val !== '__manual__') setSupplierName(val);
                    }}
                    style={{ width: '100%', borderColor: !supplierName.trim() ? '#f87171' : undefined }}
                  >
                    <option value="">-- Choose Vendor / Supplier --</option>
                    {allVendors.map(v => (
                      <option key={v.id || v.name} value={v.name}>{v.name}</option>
                    ))}
                    {supplierName && !allVendors.some(v => v.name === supplierName) && (
                      <option value="__manual__">{supplierName}</option>
                    )}
                  </select>
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: '800', color: '#475569', marginBottom: '4px', textTransform: 'uppercase' }}>
                    Requisition Raised By *
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    value={requisitionRaisedBy}
                    onChange={(e) => setRequisitionRaisedBy(e.target.value)}
                    placeholder="Enter Requisition Raised By..."
                    style={{ width: '100%' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: '800', color: '#475569', marginBottom: '4px', textTransform: 'uppercase' }}>
                    Prepared By *
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    value={preparedBy}
                    onChange={(e) => setPreparedBy(e.target.value)}
                    placeholder="Enter Prepared By..."
                    style={{ width: '100%' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: '800', color: '#475569', marginBottom: '4px', textTransform: 'uppercase' }}>
                    Approved / Authorized By *
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    value={approvedBy}
                    onChange={(e) => setApprovedBy(e.target.value)}
                    placeholder="Enter Approved By..."
                    style={{ width: '100%' }}
                  />
                </div>
                <div>
                  <label style={{ display: 'block', fontSize: '11.5px', fontWeight: '800', color: '#475569', marginBottom: '4px', textTransform: 'uppercase' }}>
                    Supervisor Name
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    value={supervisorName}
                    onChange={(e) => setSupervisorName(e.target.value)}
                    placeholder="Enter Supervisor Name (optional)"
                    style={{ width: '100%' }}
                  />
                </div>
              </div>

              {modalErrors.length > 0 && (
                <div style={{ background: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', padding: '10px 12px', marginBottom: '14px', fontSize: '12px', color: '#b91c1c', fontWeight: '600' }}>
                  {modalErrors.map((err, i) => (
                    <div key={i}>• {err}</div>
                  ))}
                </div>
              )}

              <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowSupervisorDialog(false)}
                  disabled={isSubmitting}
                  style={{ borderRadius: '8px', padding: '9px 16px', fontWeight: '700' }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleConfirmSubmit}
                  disabled={isSubmitting}
                  style={{
                    borderRadius: '8px',
                    padding: '9px 18px',
                    fontWeight: '800',
                    background: 'linear-gradient(135deg, #1e3a8a 0%, #172554 100%)',
                    color: '#ffffff',
                    border: 'none',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '6px',
                    cursor: isSubmitting ? 'wait' : 'pointer'
                  }}
                >
                  <CheckCircle size={16} />
                  {isSubmitting ? 'Saving PO...' : 'Confirm & Save PO'}
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* View PO Details Modal (triggered by View button in PO Transactions) */}
      {viewPoModalRecord && (() => {
        let modalItems = [];
        if (Array.isArray(viewPoModalRecord.items)) {
          modalItems = viewPoModalRecord.items;
        } else {
          try {
            modalItems = JSON.parse(viewPoModalRecord.items || '[]');
          } catch (_) { }
        }
        let modalSnapshot = [];
        if (Array.isArray(viewPoModalRecord.balance_sheet_json)) {
          modalSnapshot = viewPoModalRecord.balance_sheet_json;
        } else if (typeof viewPoModalRecord.balance_sheet_json === 'string' && viewPoModalRecord.balance_sheet_json.trim()) {
          try {
            modalSnapshot = JSON.parse(viewPoModalRecord.balance_sheet_json);
          } catch (_) { }
        }

        return (
          <div className="modal-overlay" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10050 }}>
            <div className="panel animate-scale" style={{ maxWidth: '920px', width: '95%', maxHeight: '90vh', overflowY: 'auto', margin: '20px', padding: '24px', borderRadius: '14px', border: '1.5px solid #cbd5e1', background: '#ffffff', boxShadow: '0 20px 50px rgba(15, 23, 42, 0.25)' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px', paddingBottom: '12px', borderBottom: '1.5px solid #e2e8f0' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <FileText size={20} style={{ color: '#1e3a8a' }} />
                  <h3 style={{ margin: 0, fontSize: '17px', fontWeight: '800', color: '#0f172a' }}>
                    Purchase Order: {viewPoModalRecord.poNumber}
                  </h3>
                  <span style={{ padding: '3px 10px', borderRadius: '999px', fontSize: '11px', fontWeight: '800', background: '#eff6ff', color: '#1e3a8a', border: '1px solid #bfdbfe' }}>
                    {viewPoModalRecord.status || 'Sent to Vendor'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setViewPoModalRecord(null)}
                  style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
                >
                  <X size={20} />
                </button>
              </div>

              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))', gap: '10px', background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '10px', padding: '14px', marginBottom: '16px', fontSize: '12.5px' }}>
                <div><span style={{ color: '#64748b', fontWeight: '600', display: 'block', fontSize: '11px' }}>VENDOR / SUPPLIER</span><strong style={{ color: '#0f172a' }}>{viewPoModalRecord.vendorName || 'N/A'}</strong></div>
                <div><span style={{ color: '#64748b', fontWeight: '600', display: 'block', fontSize: '11px' }}>ORDER DATE</span><strong style={{ color: '#0f172a' }}>{viewPoModalRecord.date || 'N/A'}</strong></div>
                <div><span style={{ color: '#64748b', fontWeight: '600', display: 'block', fontSize: '11px' }}>EXPECTED DELIVERY</span><strong style={{ color: '#0f172a' }}>{viewPoModalRecord.deliveryDate || 'N/A'}</strong></div>
                <div><span style={{ color: '#64748b', fontWeight: '600', display: 'block', fontSize: '11px' }}>RAISED / PREPARED / APPROVED</span><strong style={{ color: '#0f172a' }}>{[viewPoModalRecord.requisitionRaisedBy, viewPoModalRecord.preparedBy, viewPoModalRecord.approvedBy].filter(Boolean).join(' • ') || 'N/A'}</strong></div>
              </div>

              <div style={{ overflowX: 'auto', marginBottom: '16px' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', border: '1px solid #e2e8f0' }}>
                  <thead>
                    <tr style={{ background: '#0f172a', color: '#ffffff', textAlign: 'left', fontSize: '11px', textTransform: 'uppercase' }}>
                      <th style={{ padding: '9px 10px' }}>#</th>
                      <th style={{ padding: '9px 10px' }}>ST ID / Item</th>
                      <th style={{ padding: '9px 10px' }}>Description</th>
                      <th style={{ padding: '9px 10px', textAlign: 'right' }}>In Stock</th>
                      <th style={{ padding: '9px 10px', textAlign: 'right' }}>V. Allot</th>
                      <th style={{ padding: '9px 10px', textAlign: 'right' }}>Balance</th>
                      <th style={{ padding: '9px 10px', textAlign: 'right' }}>Order Qty</th>
                      <th style={{ padding: '9px 10px', textAlign: 'right' }}>Rate</th>
                      <th style={{ padding: '9px 10px', textAlign: 'right' }}>Amount</th>
                    </tr>
                  </thead>
                  <tbody>
                    {modalItems.map((it, idx) => {
                      const snap = modalSnapshot.find(s => Number(s?.line) === Number(it.line || idx + 1)) || modalSnapshot[idx] || null;
                      const stId = it.itemCode || it.stCode || it.stId || snap?.itemCode || snap?.stId || '';
                      const inStockVal = Number(it.inStock ?? snap?.inStock ?? 0) || 0;
                      const vAllotVal = Number(it.virtualAllotment ?? snap?.virtualAllotment ?? 0) || 0;
                      const balVal = it.balance !== undefined ? Number(it.balance) : (snap?.balance !== undefined ? Number(snap.balance) : (inStockVal - vAllotVal));
                      const qtyVal = Number(it.qty ?? it.quantity ?? 0) || 0;
                      const rateVal = Number(it.price ?? it.rate ?? 0) || 0;
                      const amtVal = Number(it.amount ?? (qtyVal * rateVal)) || 0;
                      return (
                        <tr key={idx} style={{ borderBottom: '1px solid #e2e8f0', background: idx % 2 === 1 ? '#f8fafc' : '#ffffff' }}>
                          <td style={{ padding: '8px 10px', fontWeight: '700' }}>{it.line || idx + 1}</td>
                          <td style={{ padding: '8px 10px' }}>
                            {stId && <div style={{ fontWeight: '800', color: '#1d4ed8', fontFamily: 'monospace', fontSize: '11px' }}>{stId}</div>}
                            <div style={{ fontWeight: '700', color: '#0f172a' }}>{it.department || it.category || 'Trims'}</div>
                          </td>
                          <td style={{ padding: '8px 10px' }}>
                            <div style={{ fontWeight: '600', color: '#0f172a' }}>{it.name || it.description || it.item || ''}</div>
                            {(it.brand || it.shade) && (
                              <div style={{ fontSize: '11px', color: '#64748b' }}>
                                {[it.brand && `Brand: ${it.brand}`, it.shade && `Shade: ${it.shade}`].filter(Boolean).join(' • ')}
                              </div>
                            )}
                          </td>
                          <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '700', color: '#15803d' }}>{inStockVal.toLocaleString('en-IN')}</td>
                          <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '700', color: '#1d4ed8' }}>{vAllotVal.toLocaleString('en-IN')}</td>
                          <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '700', color: balVal >= 0 ? '#15803d' : '#dc2626' }}>{balVal >= 0 ? `+${balVal.toLocaleString('en-IN')}` : balVal.toLocaleString('en-IN')}</td>
                          <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '800', color: '#0f172a' }}>{qtyVal.toLocaleString('en-IN')} {it.unit || it.uom || 'PCS'}</td>
                          <td style={{ padding: '8px 10px', textAlign: 'right' }}>₹{fmtMoney(rateVal)}</td>
                          <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '800', color: '#1e3a8a' }}>₹{fmtMoney(amtVal)}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', paddingTop: '12px', borderTop: '1.5px solid #e2e8f0' }}>
                <div style={{ fontSize: '13px', fontWeight: '700', color: '#0f172a' }}>
                  Subtotal: ₹{fmtMoney(viewPoModalRecord.subtotal || 0)} &nbsp;|&nbsp;
                  Tax: ₹{fmtMoney(viewPoModalRecord.tax || 0)} &nbsp;|&nbsp;
                  <span style={{ color: '#1e3a8a', fontSize: '15px', fontWeight: '900' }}>Grand Total: ₹{fmtMoney(viewPoModalRecord.total || 0)}</span>
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className="btn btn-primary"
                    onClick={() => handleDownloadPOFromHistory(viewPoModalRecord)}
                    style={{ borderRadius: '8px', padding: '8px 16px', fontWeight: '800', background: 'linear-gradient(135deg, #1e3a8a 0%, #172554 100%)', color: '#ffffff', border: 'none', display: 'inline-flex', alignItems: 'center', gap: '6px', cursor: 'pointer' }}
                  >
                    <Download size={14} /> Download PDF
                  </button>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setViewPoModalRecord(null)}
                    style={{ borderRadius: '8px', padding: '8px 16px', fontWeight: '700' }}
                  >
                    Close
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}
      {/* Pending Order Receiving Alert Popup (Open PO / Lot PO duplicate pending warning) */}
      {pendingAlertModal && (
        <div className="modal-overlay" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', zIndex: 10060 }}>
          <div className="panel animate-scale" style={{ maxWidth: '640px', width: '95%', maxHeight: '85vh', overflowY: 'auto', margin: '20px', padding: '24px', borderRadius: '14px', border: '2px solid #f59e0b', background: '#ffffff', boxShadow: '0 20px 50px rgba(15, 23, 42, 0.3)' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', paddingBottom: '10px', borderBottom: '1px solid #fde68a' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <AlertTriangle size={22} style={{ color: '#d97706' }} />
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#92400e' }}>{pendingAlertModal.title}</h3>
              </div>
              <button
                type="button"
                onClick={() => setPendingAlertModal(null)}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#64748b' }}
              >
                <X size={18} />
              </button>
            </div>
            <p style={{ fontSize: '13px', color: '#475569', margin: '0 0 14px 0', fontWeight: '500' }}>
              {pendingAlertModal.subtitle}
            </p>
            <div style={{ overflowX: 'auto', border: '1px solid #fde68a', borderRadius: '10px', marginBottom: '16px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px' }}>
                <thead>
                  <tr style={{ background: '#fef3c7', color: '#92400e', textAlign: 'left', fontWeight: '800', fontSize: '11px', textTransform: 'uppercase' }}>
                    <th style={{ padding: '8px 10px' }}>PO #</th>
                    <th style={{ padding: '8px 10px' }}>Vendor</th>
                    <th style={{ padding: '8px 10px' }}>Bill No</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right' }}>Ordered</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right' }}>Received</th>
                    <th style={{ padding: '8px 10px', textAlign: 'right' }}>Pending</th>
                  </tr>
                </thead>
                <tbody>
                  {pendingAlertModal.matches.map((m, i) => {
                    const ord = Number(m.totalOrdered || 0);
                    const rec = Number(m.totalReceived || 0);
                    const pend = Math.max(0, ord - rec);
                    return (
                      <tr key={i} style={{ borderTop: '1px solid #fef3c7' }}>
                        <td style={{ padding: '8px 10px', fontWeight: '800', fontFamily: 'monospace', color: '#1e3a8a' }}>{m.poNumber}</td>
                        <td style={{ padding: '8px 10px', fontWeight: '700' }}>{m.vendorName || 'N/A'}</td>
                        <td style={{ padding: '8px 10px', color: '#0369a1', fontWeight: '600' }}>{Array.isArray(m.invoiceNos) && m.invoiceNos.length > 0 ? m.invoiceNos.join(', ') : '—'}</td>
                        <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '700' }}>{ord.toLocaleString('en-IN')}</td>
                        <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '700', color: '#059669' }}>{rec.toLocaleString('en-IN')}</td>
                        <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '800', color: '#b45309' }}>{pend.toLocaleString('en-IN')}</td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => {
                  setPendingAlertModal(null);
                  setPoViewMode('pending_receiving');
                }}
                style={{ borderRadius: '8px', padding: '8px 14px', fontWeight: '700', color: '#b45309', border: '1px solid #fcd34d', background: '#fffbeb' }}
              >
                View Pending Receiving
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setPendingAlertModal(null)}
                style={{ borderRadius: '8px', padding: '8px 16px', fontWeight: '800', background: '#1e3a8a', color: '#ffffff', border: 'none' }}
              >
                OK, Continue
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}