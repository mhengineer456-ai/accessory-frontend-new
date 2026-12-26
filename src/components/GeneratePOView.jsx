import { getBackendUrl } from '../utils/api';
import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { createPortal } from 'react-dom';
import {
  FileText, PlusCircle, Trash2, Download, RefreshCw,
  CheckCircle, AlertTriangle, Play, Settings, X, Search,
  Briefcase, Truck, Award, UserCheck, Shield, ChevronDown, History,
  ChevronLeft, ChevronRight, Layers, Check, Edit2, Save, Eye
} from 'lucide-react';
import QRCode from 'qrcode';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import PoShadeOrderView from './PoShadeOrderView';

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

function generateNextPoNumber(existingPoNumbers, yearOrDate = null) {
  const targetYear = extractPoYear(yearOrDate);
  let maxSeq = 0;
  if (Array.isArray(existingPoNumbers)) {
    existingPoNumbers.forEach(poStr => {
      if (poStr) {
        const match = String(poStr).trim().match(/^PO\/(\d{4})\/(\d+)$/i);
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

  return `PO/${targetYear}/${maxSeq + 1}`;
}

const blankRow = () => ({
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

    const drawPageHeader = (isSupplierCopyHeader = false) => {
      const innerW = page.w - 2 * page.m;
      const bannerH = 30;
      doc.setFillColor(15, 23, 42);
      doc.roundedRect(page.m, y - 10, innerW, bannerH, 5, 5, "F");

      doc.setTextColor(255, 255, 255);
      setSize(13);
      bold();
      const baseTitle = isShadePo ? "PURCHASE ORDER SHADE" : "PURCHASE ORDER";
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
      if (brandEnabled && shadeEnabled) {
        cols = [
          { key: "line", title: "#", pct: 0.05, align: "right" },
          { key: "department", title: "ITEM NAME", pct: 0.13 },
          { key: "description", title: "DESCRIPTION", pct: 0.25 },
          { key: "brand", title: "BRAND", pct: 0.12 },
          { key: "shade", title: "SHADE", pct: 0.12 },
          { key: "uom", title: "UOM", pct: 0.07, align: "center" },
          { key: "qty", title: "QTY", pct: 0.08, align: "right" },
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
          { key: "qty", title: "QTY", pct: 0.09, align: "right" },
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
          { key: "qty", title: "QTY", pct: 0.09, align: "right" },
          { key: "rate", title: "RATE", pct: 0.09, align: "right" },
          { key: "amount", title: "AMOUNT", pct: 0.09, align: "right" },
        ];
      } else {
        cols = [
          { key: "line", title: "#", pct: 0.05, align: "right" },
          { key: "department", title: "ITEM NAME", pct: 0.15 },
          { key: "description", title: "DESCRIPTION", pct: 0.45 },
          { key: "uom", title: "UOM", pct: 0.08, align: "center" },
          { key: "qty", title: "QTY", pct: 0.09, align: "right" },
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
        setSize(8); bold();
        cols.forEach((c, i) => {
          const cx = c.align === "right" ? xs[i + 1] - 5 :
            c.align === "center" ? (xs[i] + xs[i + 1]) / 2 :
              xs[i] + 5;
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
        setSize(8.5); normal();
        const descColIndex = cols.findIndex(col => col.key === "description");
        const brandColIndex = brandEnabled ? cols.findIndex(col => col.key === "brand") : -1;
        const shadeColIndex = shadeEnabled ? cols.findIndex(col => col.key === "shade") : -1;
        const descWidth = descColIndex >= 0 ? cols[descColIndex].w - 10 : 0;
        const brandWidth = brandColIndex >= 0 ? cols[brandColIndex].w - 10 : 0;
        const shadeWidth = shadeColIndex >= 0 ? cols[shadeColIndex].w - 10 : 0;

        const descLines = doc.splitTextToSize(r.description || "", Math.max(20, descWidth));
        const brandLines = brandEnabled ? doc.splitTextToSize(r.brand || "", Math.max(20, brandWidth)) : [];
        const shadeLines = shadeEnabled ? doc.splitTextToSize(r.shade || "", Math.max(20, shadeWidth)) : [];
        const rowH = Math.max(baseH, descLines.length * 10 + 7, brandLines.length * 10 + 7, shadeLines.length * 10 + 7);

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
        rtext(r.line ?? idx + 1, xs[colIndex + 1] - 5, yy);
        colIndex++;
        text(r.department || "", xs[colIndex] + 5, yy);
        colIndex++;
        descLines.forEach((ln, j) => text(ln, xs[colIndex] + 5, yy + j * 10));
        colIndex++;

        if (brandEnabled) {
          if (brandLines.length > 0) {
            brandLines.forEach((ln, j) => text(ln, xs[colIndex] + 5, yy + j * 10));
          } else {
            text(r.brand || "", xs[colIndex] + 5, yy);
          }
          colIndex++;
        }

        if (shadeEnabled) {
          if (shadeLines.length > 0) {
            shadeLines.forEach((ln, j) => text(ln, xs[colIndex] + 5, yy + j * 10));
          } else {
            text(r.shade || "", xs[colIndex] + 5, yy);
          }
          colIndex++;
        }

        text(r.uom || "", (xs[colIndex] + xs[colIndex + 1]) / 2, yy, { align: "center" });
        colIndex++;
        rtext(r._qtyStr, xs[colIndex + 1] - 5, yy);
        colIndex++;
        rtext(r._rateStr, xs[colIndex + 1] - 5, yy);
        colIndex++;
        rtext(r._amtStr, xs[colIndex + 1] - 5, yy);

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
      for (let i = Math.max(1, qtyColIndex); i < xs.length - 1; i++) {
        doc.setDrawColor(0, 0, 0);
        line(xs[i], y, xs[i], y + subtotalH);
      }
      setSize(9); bold();
      text("TOTAL QTY", x0 + 6, y + 13);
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

  const fallbackDate = new Date().toISOString().split("T")[0];
  const orderDatePart = po.date ? (po.date.includes(" ") ? po.date.split(" ")[0] : po.date) : fallbackDate;
  const orderTimePart = po.date && po.date.includes(" ") ? po.date.split(" ")[1] : "";

  const payload = {
    meta: {
      poNumber: po.poNumber,
      lotNo: po.lotNo || null,
      designName: po.designName || null,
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
      const isMySQLFormat = r.name !== undefined;
      const qtyVal = parseFloat(isMySQLFormat ? (r.qty ?? r.quantity) : (r.qty || r.quantity)) || 0;
      const rateVal = parseFloat(isMySQLFormat ? (r.price ?? r.rate) : (r.rate || r.price)) || 0;
      return {
        line: r.line || i + 1,
        department: r.department || r.dept || "Trims",
        description: isMySQLFormat ? r.name : (r.description || r.item || ""),
        brand: r.brand || "",
        shade: r.shade || (isMySQLFormat && r.description && r.description !== r.name ? r.description : ""),
        uom: isMySQLFormat ? (r.unit || r.uom || "PCS") : (r.uom || r.unit || "PCS"),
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

  const systemBaseUrl = await resolveLocalSystemUrl();
  const { gateUrl, recvUrl, storeUrl } = buildPoQrUrls({
    base: systemBaseUrl || WEB_APP_BASE,
    poNo: po.poNumber,
    orderDate: payload.meta.orderDate,
    expectedDate: payload.meta.expectedDate,
    supervisorName: (po.supervisorName || po.supervisor || po.Supervisor || "").trim() || po.preparedBy || po.approvedBy,
  });

  const [gateQR, recvQR, storeQR] = await Promise.all([
    toDataURL_QR(gateUrl, 320),
    toDataURL_QR(recvUrl, 320),
    toDataURL_QR(storeUrl, 320),
  ]);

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
  initialPoViewMode = 'create',
  currentUser = null,
  allowAgainstLotPo = false,
  approvalRequests = []
}) {
  const approvedDesigns = designs.filter(d => d.status === 'Approved');
  const navigate = useNavigate();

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

    let poRows = [];
    if (Array.isArray(po.items)) {
      poRows = po.items;
    } else {
      try {
        poRows = JSON.parse(po.items || '[]');
      } catch (err) {
        console.error("Failed to parse po items:", err);
      }
    }

    const orderDatePart = po.date ? (po.date.includes(' ') ? po.date.split(' ')[0] : po.date) : todayISO();
    const orderTimePart = po.date && po.date.includes(' ') ? po.date.split(' ')[1] : '';

    const payload = {
      meta: {
        poNumber: po.poNumber,
        lotNo: po.lotNo || null,
        designName: po.designName || null,
        orderDate: orderDatePart,
        orderTime: orderTimePart,
        expectedDate: po.deliveryDate || null,
        expectedTime: null,
        supervisorName: (po.supervisorName || po.supervisor || po.Supervisor || '').trim() || null,
        requisitionRaisedBy: (po.requisitionRaisedBy || '').trim(),
        preparedBy: (po.preparedBy || '').trim(),
        approvedBy: (po.approvedBy || '').trim(),
        remarks: po.remarks || "",
        createdAt: po.date || new Date().toISOString(),
        brandEnabled: poRows.some(r => r.brand) || !!po.brand,
        shadeEnabled: poRows.some(r => r.shade || (r.description && r.description !== r.name)),
        gstEnabled: po.tax > 0,
        gstPercentage: po.taxRate || 18,
      },
      supplierName: po.vendorName || '',
      // supplierAddress: po.vendorAddress || '',
      // supplierEmail: po.vendorEmail || '',
      // supplierPhone: '',
      rows: poRows.map((r, i) => {
        const isMySQLFormat = r.name !== undefined;
        return {
          line: r.line || (i + 1),
          department: r.department || r.dept || "Trims",
          description: isMySQLFormat ? r.name : (r.description || r.item || ""),
          brand: r.brand || "",
          shade: r.shade || (isMySQLFormat && r.description && r.description !== r.name ? r.description : ""),
          uom: isMySQLFormat ? (r.unit || r.uom || "PCS") : (r.uom || r.unit || "PCS"),
          qty: parseFloat(isMySQLFormat ? (r.qty ?? r.quantity) : (r.qty || r.quantity)) || 0,
          rate: parseFloat(isMySQLFormat ? (r.price ?? r.rate) : (r.rate || r.price)) || 0,
          amount: (parseFloat(isMySQLFormat ? (r.qty ?? r.quantity) : (r.qty || r.quantity)) || 0) * (parseFloat(isMySQLFormat ? (r.price ?? r.rate) : (r.rate || r.price)) || 0)
        };
      }),
      totals: {
        sub: po.subtotal || 0,
        gstAmount: po.tax || 0,
        grandTotal: po.total || 0
      }
    };

    const systemBaseUrl = await resolveLocalSystemUrl();
    const { gateUrl, recvUrl, storeUrl } = buildPoQrUrls({
      base: systemBaseUrl || WEB_APP_BASE,
      poNo: po.poNumber,
      orderDate: payload.meta.orderDate,
      expectedDate: payload.meta.expectedDate,
      supervisorName: (po.supervisorName || po.supervisor || po.Supervisor || '').trim() || po.preparedBy || po.approvedBy,
    });

    const [gateQR, recvQR, storeQR] = await Promise.all([
      toDataURL_QR(gateUrl, 320),
      toDataURL_QR(recvUrl, 320),
      toDataURL_QR(storeUrl, 320),
    ]);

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
        gstPercentage: payload.meta.gstPercentage
      },
    });

    downloadPdfBlob(doc, `${po.poNumber}.pdf`);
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
    return generateNextPoNumber(Array.isArray(pos) ? pos.map(p => p.poNumber) : []);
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
  const [rows, setRows] = useState([blankRow()]);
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

  const handleAddGateLot = async (rawLotVal, rawItemVal) => {
    const rawLotSource = rawLotVal !== undefined ? rawLotVal : (gateLotPickMode === 'pick' ? gateLotSelectedPick : gateLotInput);
    const cleanLot = String(rawLotSource || '').trim().replace(/^(lot\s*#?|#)/i, '').trim();
    const cleanItem = String(rawItemVal !== undefined ? rawItemVal : gateItemNameInput || '').trim().replace(/\s+/g, ' ');
    if (!cleanLot) return alert('Please select or enter a Lot No.');
    if (!cleanItem) return alert('Please select an Item Name.');
    const addedItemNames = Array.from(new Set((customDepartments || []).filter(d => d && !DEFAULT_DEPARTMENTS.includes(d))));
    const matchedAddedItem = addedItemNames.find(d => d.toLowerCase() === cleanItem.toLowerCase());
    if (!matchedAddedItem) {
      return alert('Please choose a valid Item Name from the added list (or click "+ Add Item Name" to add it first).');
    }
    const finalItemName = matchedAddedItem;

    const matched = findDesignForLotNo(cleanLot);
    if (!matched || !Array.isArray(matched.bom) || matched.bom.length === 0) {
      return alert(`❌ Cannot generate PO for Lot #${cleanLot}!\n\nBOM is not created for this lot. Please create the BOM for Lot #${cleanLot} first.`);
    }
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
      const bomList = (d && Array.isArray(d.bom))
        ? d.bom.filter(item => String(item.status).toLowerCase() === 'yes')
        : [];
      const matchingBom = bomList.find(b =>
        String(b.category || '').trim().toLowerCase() === itemNorm ||
        String(b.name || '').trim().toLowerCase() === itemNorm
      );
      const descText = matchedDept
        ? (matchingBom ? matchingBom.name + (matchingBom.detail ? ` (${matchingBom.detail})` : '') : '')
        : gl.itemName;
      return {
        department: matchedDept || gl.itemName,
        description: descText,
        lotNo: gl.lotNo,
        brand: d?.brand || '',
        shade: '',
        uom: 'PCS',
        qty: 100,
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
              <button
                type="button"
                onClick={() => {
                  setTargetRowForDept(null);
                  setNewDeptInput('');
                  setShowAddDeptDialog(true);
                }}
                style={{ background: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '6px', color: '#1d4ed8', fontSize: '11.5px', fontWeight: '700', cursor: 'pointer', padding: '3px 10px' }}
                title="Add new Item Name to list"
              >
                + Add Item Name
              </button>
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
              options={Array.from(new Set((customDepartments || []).filter(d => d && !DEFAULT_DEPARTMENTS.includes(d)))).sort((a, b) => a.localeCompare(b))}
              placeholder="🔍 Search & Select Item Name *..."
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
        const localNext = generateNextPoNumber(combined, orderDate);
        setPoNumber(serverNextPo || localNext);
      }
    } catch (e) {
      console.warn("Could not load PO numbers list:", e);
    }
  }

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
    rows: rows.map((r, i) => ({
      line: i + 1,
      department: r.department,
      description: r.lotNo ? `${r.description} [Lot #${String(r.lotNo).trim()}]` : r.description,
      lotNo: (r.lotNo || "").trim(),
      brand: r.brand || "",
      shade: r.shade || "",
      uom: r.uom,
      qty: +r.qty || 0,
      rate: +r.rate || 0,
      amount: (+r.qty || 0) * (+r.rate || 0),
    })),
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

      // Save locally to MySQL Database via Parent App Handler
      const mappedItemsForMySQL = payload.rows.map(r => ({
        line: r.line,
        department: r.department || 'Trims',
        name: r.description,
        description: r.description,
        lotNo: r.lotNo || '',
        brand: r.brand || '',
        shade: r.shade || '',
        qty: r.qty,
        rate: r.rate,
        price: r.rate,
        unit: r.uom,
        uom: r.uom,
        amount: (r.qty || 0) * (r.rate || 0)
      }));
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

      const [gateQR, recvQR, storeQR] = await Promise.all([
        toDataURL_QR(gateUrl, 320),
        toDataURL_QR(recvUrl, 320),
        toDataURL_QR(storeUrl, 320),
      ]);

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
          grid-template-columns: 1fr;
          gap: 28px;
          align-items: start;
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
          padding: 36px;
          min-height: 700px;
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
            <PlusCircle size={16} /> Create PO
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
      ) : (poViewMode === 'history' || poViewMode === 'report') ? (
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
                title="Export Filtered PO Report to PDF with solid black cell borders"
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
                <RefreshCw size={14} className={loadingLivePOs ? 'spin' : ''} />
                <span>{loadingLivePOs ? 'Refreshing...' : 'Refresh'}</span>
              </button>
            </div>
          </div>

          {/* KPI Summary Cards */}
          {(() => {
            const totalCount = filteredHistoryPOs.length;
            const totalSum = filteredHistoryPOs.reduce((s, p) => s + (parseFloat(p.total) || 0), 0);
            const pendingCount = filteredHistoryPOs.filter(p => (p.status || '').toLowerCase().includes('pending')).length;
            const completedCount = filteredHistoryPOs.filter(p => (p.status || '').toLowerCase().includes('completed') || (p.status || '').toLowerCase().includes('received')).length;
            const sentCount = filteredHistoryPOs.filter(p => !p.status || (p.status || '').toLowerCase().includes('sent')).length;

            return (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(165px, 1fr))', gap: '12px', marginBottom: '18px' }}>
                <div style={{ padding: '13px 16px', borderRadius: '12px', background: '#f8fafc', border: '1px solid #cbd5e1', borderLeft: '4px solid #1e3a8a' }}>
                  <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#475569', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Filtered POs</div>
                  <div style={{ fontSize: '22px', fontWeight: '900', color: '#0f172a', marginTop: '3px' }}>{totalCount}</div>
                </div>

                <div style={{ padding: '13px 16px', borderRadius: '12px', background: '#eff6ff', border: '1px solid #bfdbfe', borderLeft: '4px solid #1d4ed8' }}>
                  <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#1e3a8a', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Total Value</div>
                  <div style={{ fontSize: '22px', fontWeight: '900', color: '#1e3a8a', marginTop: '3px' }}>₹{fmtMoney(totalSum)}</div>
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

          {/* Filters Bar */}
          <div style={{ display: 'flex', gap: '10px', alignItems: 'center', marginBottom: '16px', flexWrap: 'wrap', background: '#f1f5f9', padding: '11px 14px', borderRadius: '12px', border: '1px solid #cbd5e1' }}>
            <select
              className="FilterSelect"
              value={poDateSort}
              onChange={e => setPoDateSort(e.target.value)}
              title="Sort Order (New / Old)"
              style={{ height: '38px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '12.5px', padding: '0 10px', fontWeight: '700', backgroundColor: 'var(--bg-primary)', color: 'var(--text-main)', cursor: 'pointer' }}
            >
              <option value="newest">⚡ Newest First (New → Old)</option>
              <option value="oldest">⏳ Oldest First (Old → New)</option>
            </select>

            <select
              className="FilterSelect"
              value={poDateFilter}
              onChange={e => setPoDateFilter(e.target.value)}
              title="Date Period Filter"
              style={{ height: '38px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '12.5px', padding: '0 10px', fontWeight: '600', backgroundColor: 'var(--bg-primary)', color: 'var(--text-main)', cursor: 'pointer' }}
            >
              <option value="all">📅 All Dates</option>
              <option value="today">📅 Today</option>
              <option value="yesterday">📅 Yesterday</option>
              <option value="last7">📅 Last 7 Days</option>
              <option value="thisMonth">📅 This Month</option>
              <option value="custom">📅 Custom Date Range...</option>
            </select>

            {poDateFilter === 'custom' && (
              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                <input
                  type="date"
                  className="form-input"
                  value={poCustomStartDate}
                  onChange={e => setPoCustomStartDate(e.target.value)}
                  style={{ height: '38px', fontSize: '12px', padding: '0 8px', borderRadius: '8px', backgroundColor: 'var(--bg-primary)', color: 'var(--text-main)', border: '1px solid var(--border-color)' }}
                  title="From Date"
                />
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>to</span>
                <input
                  type="date"
                  className="form-input"
                  value={poCustomEndDate}
                  onChange={e => setPoCustomEndDate(e.target.value)}
                  style={{ height: '38px', fontSize: '12px', padding: '0 8px', borderRadius: '8px', backgroundColor: 'var(--bg-primary)', color: 'var(--text-main)', border: '1px solid var(--border-color)' }}
                  title="To Date"
                />
              </div>
            )}

            <select
              className="FilterSelect"
              value={poStatusFilter}
              onChange={e => setPoStatusFilter(e.target.value)}
              style={{ height: '38px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '12.5px', padding: '0 10px', fontWeight: '600', backgroundColor: 'var(--bg-primary)', color: 'var(--text-main)' }}
            >
              <option value="all">All Statuses</option>
              <option value="pending approval">⏳ Pending Approval</option>
              <option value="completed">✔ Completed</option>
              <option value="partially received">📦 Partial Inward</option>
              <option value="sent to vendor">Sent to Vendor</option>
            </select>

            {(() => {
              const targetList = livePOs.length > 0 ? livePOs : (pos || []);
              const matSet = new Set(backendMaterialsList);
              targetList.forEach(po => {
                if (po.items) {
                  try {
                    const itms = typeof po.items === 'string' ? JSON.parse(po.items) : po.items;
                    if (Array.isArray(itms)) {
                      itms.forEach(i => {
                        const n = (i.name || i.description || i.item || '').trim();
                        if (n) matSet.add(n);
                      });
                    }
                  } catch (_) { }
                }
              });
              const uniqueMats = Array.from(matSet).filter(Boolean).sort();

              return (
                <select
                  className="FilterSelect"
                  value={poMaterialFilter}
                  onChange={e => setPoMaterialFilter(e.target.value)}
                  style={{ height: '38px', borderRadius: '8px', border: '1px solid var(--border-color)', fontSize: '12.5px', padding: '0 10px', fontWeight: '600', backgroundColor: 'var(--bg-primary)', color: 'var(--text-main)', maxWidth: '180px' }}
                >
                  <option value="all">🧵 All Materials</option>
                  {uniqueMats.map(mat => (
                    <option key={mat} value={mat}>{mat}</option>
                  ))}
                </select>
              );
            })()}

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
          <div style={{ overflowX: 'auto', borderRadius: '12px', border: '1px solid #bfdbfe', background: 'var(--bg-primary, #ffffff)', boxShadow: '0 4px 16px rgba(76, 29, 149, 0.08)' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', fontFamily: 'inherit' }}>
              <thead>
                <tr style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)', borderBottom: '2px solid #3b0764', color: '#ffffff', textAlign: 'left', fontWeight: '800', fontSize: '11.5px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                  <th style={{ padding: '13px 14px', whiteSpace: 'nowrap', color: '#ffffff' }}>PO Reference</th>
                  <th style={{ padding: '13px 12px', whiteSpace: 'nowrap', color: '#ffffff' }}>Date Issued</th>
                  <th style={{ padding: '13px 12px', whiteSpace: 'nowrap', color: '#ffffff' }}>Vendor / Supplier</th>
                  <th style={{ padding: '13px 12px', minWidth: '250px', color: '#ffffff' }}>Item Breakdown &amp; Dept</th>
                  <th style={{ padding: '13px 12px', textAlign: 'center', whiteSpace: 'nowrap', color: '#ffffff' }}>Status</th>
                  <th style={{ padding: '13px 14px', textAlign: 'center', whiteSpace: 'nowrap', color: '#ffffff' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredHistoryPOs.length === 0 ? (
                  <tr>
                    <td colSpan="6" style={{ padding: '32px', textAlign: 'center', color: 'var(--text-muted)' }}>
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
                        <td style={{ padding: '12px 14px', fontWeight: '800', color: '#1e3a8a', whiteSpace: 'nowrap' }}>
                          <span style={{ display: 'inline-block', padding: '3px 9px', borderRadius: '6px', background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1e3a8a', fontSize: '12px', fontFamily: 'monospace' }}>
                            {po.poNumber}
                          </span>
                          <div>
                            {po.designName && po.designName !== 'Custom PO' ? (
                              <span style={{ backgroundColor: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1', fontWeight: '700', padding: '2px 7px', borderRadius: '5px', fontSize: '10.5px', marginTop: '4px', display: 'inline-block' }}>
                                {po.designName}
                              </span>
                            ) : (
                              <span style={{ fontSize: '10.5px', color: '#64748b', fontStyle: 'italic', marginTop: '4px', display: 'inline-block' }}>General PO</span>
                            )}
                          </div>
                        </td>
                        <td style={{ padding: '14px 12px', color: '#0f172a', whiteSpace: 'nowrap' }}>
                          <div style={{ fontWeight: '600', fontSize: '12.5px' }}>{po.date || 'N/A'}</div>
                          {po.deliveryDate && (
                            <div style={{ fontSize: '10.5px', color: '#64748b', marginTop: '3px' }}>Exp: {po.deliveryDate}</div>
                          )}
                        </td>
                        <td style={{ padding: '14px 12px', fontWeight: '700', fontSize: '12.5px', color: '#0f172a', textTransform: 'capitalize' }}>
                          {po.vendorName || 'N/A'}
                        </td>
                        <td style={{ padding: '12px' }}>
                          {Array.isArray(poItems) && poItems.length > 0 ? (() => {
                            const firstItem = poItems[0];
                            const extraCount = poItems.length - 1;
                            const totalQtySum = poItems.reduce((sum, itm) => sum + (parseFloat(itm.qty || itm.quantity || 0) || 0), 0);
                            const unitStr = firstItem.unit || firstItem.uom || 'PCS';
                            return (
                              <div
                                style={{
                                  fontSize: '11.5px',
                                  display: 'flex',
                                  justifyContent: 'space-between',
                                  alignItems: 'center',
                                  gap: '8px',
                                  background: '#f8fbff',
                                  border: '1px solid #e2e8f0',
                                  borderRadius: '8px',
                                  padding: '7px 10px',
                                  minHeight: '34px',
                                  boxSizing: 'border-box'
                                }}
                              >
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0, overflow: 'hidden' }}>
                                  <span style={{ background: '#eff6ff', border: '1px solid #bfdbfe', padding: '1px 6px', borderRadius: '4px', fontSize: '10px', fontWeight: '800', color: '#1e3a8a', flexShrink: 0 }}>
                                    {firstItem.department || firstItem.dept || 'Trims'}
                                  </span>
                                  <span style={{ fontWeight: '600', color: '#0f172a', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }} title={firstItem.name || firstItem.description || firstItem.item}>
                                    {firstItem.name || firstItem.description || firstItem.item}
                                  </span>
                                  {extraCount > 0 && (
                                    <span style={{ background: '#1e3a8a', color: '#ffffff', padding: '1px 6px', borderRadius: '9999px', fontSize: '10px', fontWeight: '800', flexShrink: 0 }}>
                                      +{extraCount} more
                                    </span>
                                  )}
                                </div>
                                <span style={{ color: '#1e3a8a', fontWeight: '800', whiteSpace: 'nowrap', flexShrink: 0, fontSize: '11px' }}>
                                  {extraCount > 0 ? `${poItems.length} Items • ` : ''}{totalQtySum.toLocaleString()} {unitStr}
                                </span>
                              </div>
                            );
                          })() : (
                            <div style={{ fontSize: '11.5px', color: '#64748b', background: '#f8fbff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '7px 10px', minHeight: '34px', display: 'flex', alignItems: 'center' }}>
                              {po.designName || 'N/A'}
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '14px 12px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                          <span style={{
                            display: 'inline-flex',
                            alignItems: 'center',
                            gap: '4px',
                            padding: '4px 11px',
                            borderRadius: '999px',
                            fontSize: '10.5px',
                            fontWeight: '800',
                            whiteSpace: 'nowrap',
                            backgroundColor:
                              isPendingApproval
                                ? '#fef3c7'
                                : (po.status === 'Completed' || po.status === 'Received Done'
                                  ? '#dcfce7'
                                  : po.status === 'Partially Received'
                                    ? '#fef3c7'
                                    : '#eff6ff'),
                            color:
                              isPendingApproval
                                ? '#b45309'
                                : (po.status === 'Completed' || po.status === 'Received Done'
                                  ? '#15803d'
                                  : po.status === 'Partially Received'
                                    ? '#b45309'
                                    : '#1e3a8a'),
                            border: isPendingApproval
                              ? '1px solid #fde68a'
                              : (po.status === 'Completed' || po.status === 'Received Done'
                                ? '1px solid #bbf7d0'
                                : '1px solid #bfdbfe')
                          }}>
                            {isPendingApproval ? '⏳ Pending Approval' : (po.status || 'Sent to Vendor')}
                          </span>
                        </td>
                        <td style={{ padding: '14px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => setViewPoModalRecord(po)}
                              style={{ padding: '5px 11px', borderRadius: '7px', fontSize: '11px', fontWeight: '700', height: '29px', display: 'inline-flex', alignItems: 'center', gap: '4px', border: '1px solid #cbd5e1', background: '#ffffff', color: '#1e3a8a', cursor: 'pointer' }}
                              title="View full PO items and details"
                            >
                              <Eye size={12} /> View
                            </button>
                            <button
                              type="button"
                              className="btn btn-primary btn-sm"
                              onClick={() => handleDownloadPOFromHistory(po)}
                              style={{ padding: '5px 11px', borderRadius: '7px', fontSize: '11px', fontWeight: '700', height: '29px', display: 'inline-flex', alignItems: 'center', gap: '4px', border: 'none', background: 'linear-gradient(135deg, #1e3a8a 0%, #172554 100%)', color: '#ffffff', cursor: 'pointer' }}
                              title="Download Purchase Order PDF"
                            >
                              <Download size={12} /> PDF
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
                    <th style={{ padding: '12px 10px' }}>Style No.</th>
                    <th style={{ padding: '12px 10px' }}>Category</th>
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
                          <div style={{ display: 'flex', gap: '6px', justifyContent: 'center' }}>
                            <button
                              type="button"
                              className="btn btn-secondary btn-sm"
                              onClick={() => handleUseItemCodeInPO(ic)}
                              style={{ padding: '4px 8px', borderRadius: '6px', fontSize: '11px', fontWeight: '700', height: '26px', display: 'flex', alignItems: 'center', gap: '4px' }}
                              title="Add item directly into active PO editor"
                            >
                              <PlusCircle size={12} /> Use in PO
                            </button>
                            <button
                              type="button"
                              className="btn btn-ghost btn-sm"
                              onClick={() => handleDeleteItemCode(ic.id, ic.item_code)}
                              style={{ padding: '4px 6px', borderRadius: '6px', color: 'var(--danger)', height: '26px' }}
                              title="Delete Item Code"
                            >
                              <Trash2 size={13} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null
      }

      {/* MODAL: Created Item Code Popup Window */}
      {
        createdItemCodePopup && (
          <div className="modal-overlay">
            <div className="modal-content animate-scale" style={{ maxWidth: '440px', borderRadius: '20px', padding: '24px', textAlign: 'center' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
                <span style={{ fontSize: '12px', fontWeight: '800', color: 'var(--accent-color)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                  🎉 Item Code Generated
                </span>
                <button
                  className="btn btn-secondary btn-sm"
                  onClick={() => setCreatedItemCodePopup(null)}
                  style={{ borderRadius: '50%', padding: '6px' }}
                >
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

              <div style={{ background: 'var(--bg-secondary)', padding: '12px', borderRadius: '12px', textAlign: 'left', fontSize: '12px', display: 'flex', flexDirection: 'column', gap: '6px', marginBottom: '20px', border: '1px solid var(--border-color)' }}>
                <div><strong>Item Name:</strong> {createdItemCodePopup.item_name}</div>
                <div><strong>Brand:</strong> {createdItemCodePopup.brand}</div>
                <div><strong>Style:</strong> {createdItemCodePopup.style}</div>
                <div><strong>Category / Dept:</strong> {createdItemCodePopup.category}</div>
                <div><strong>UOM / Rate:</strong> {createdItemCodePopup.uom} (₹{fmtMoney(createdItemCodePopup.rate)})</div>
              </div>

              <div style={{ display: 'flex', gap: '10px', justifyContent: 'center' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => {
                    navigator.clipboard.writeText(createdItemCodePopup.item_code);
                    setCopyFeedback(true);
                    setTimeout(() => setCopyFeedback(false), 2000);
                  }}
                  style={{ flex: 1, borderRadius: '10px', height: '40px', fontWeight: '700', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                >
                  {copyFeedback ? <Check size={16} /> : <FileText size={16} />}
                  <span>{copyFeedback ? 'Copied!' : 'Copy Code'}</span>
                </button>

                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => {
                    handleUseItemCodeInPO(createdItemCodePopup);
                    setCreatedItemCodePopup(null);
                  }}
                  style={{ flex: 1, borderRadius: '10px', height: '40px', fontWeight: '700', display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '6px' }}
                >
                  <PlusCircle size={16} />
                  <span>Use in PO</span>
                </button>
              </div>
            </div>
          </div>
        )
      }

      {/* MODAL: Load PO Form Sheet dialog */}
      {
        showLoadDialog && (
          <div className="modal-overlay">
            <div className="modal-content animate-scale" style={{ maxWidth: '400px', borderRadius: '16px' }}>
              <div className="modal-header">
                <h3 className="modal-title">Load Purchase Order</h3>
                <button className="btn btn-secondary btn-sm" onClick={() => setShowLoadDialog(false)} style={{ borderRadius: '50%', padding: '6px' }}><X size={16} /></button>
              </div>
              <div style={{ padding: '16px 0' }}>
                <label className="FormLabel">Select from Generated POs</label>
                <select
                  className="form-input"
                  value={searchPoNumber}
                  onChange={e => setSearchPoNumber(e.target.value)}
                  style={{ width: '100%', marginBottom: '12px', borderRadius: '8px', padding: '8px 12px', border: '1.5px solid var(--border-color)', backgroundColor: '#fff' }}
                >
                  <option value="">-- Choose PO --</option>
                  {Array.from(new Set(availablePONumbers)).map((no, idx) => (
                    <option key={`${no}-${idx}`} value={no}>{no}</option>
                  ))}
                </select>

                <div style={{ textAlign: 'center', margin: '4px 0 12px 0', fontSize: '11px', color: 'var(--text-muted)', fontWeight: 'bold' }}>— OR TYPE MANUALLY —</div>

                <label className="FormLabel">Enter PO Reference Number</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="PO-XXXXXX"
                  value={searchPoNumber}
                  onChange={e => setSearchPoNumber(e.target.value)}
                  style={{ width: '100%', marginBottom: '10px', borderRadius: '8px' }}
                />
                {loadError && (
                  <div style={{ color: 'var(--danger)', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                    <AlertTriangle size={14} /> {loadError}
                  </div>
                )}
              </div>
              <div className="modal-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', borderTop: '1px solid var(--border-color)', paddingTop: '12px' }}>
                <button className="btn btn-secondary" onClick={() => setShowLoadDialog(false)} style={{ borderRadius: '8px' }}>Cancel</button>
                <button
                  className="btn btn-primary"
                  onClick={handleLoadPO}
                  disabled={isLoadingPO}
                  style={{ borderRadius: '8px' }}
                >
                  {isLoadingPO ? 'Loading...' : 'Fetch PO Data'}
                </button>
              </div>
            </div>
          </div>
        )
      }

      {/* MODAL: View PO Full Details */}
      {viewPoModalRecord && (() => {
        const vp = viewPoModalRecord;
        let vpItems = [];
        try {
          vpItems = Array.isArray(vp.items) ? vp.items : (typeof vp.items === 'string' ? JSON.parse(vp.items) : []);
        } catch (_) { vpItems = []; }
        const totalQtySum = vpItems.reduce((sum, itm) => sum + (parseFloat(itm.qty || itm.quantity || 0) || 0), 0);
        const totalAmtSum = vpItems.reduce((sum, itm) => sum + ((parseFloat(itm.qty || itm.quantity || 0) || 0) * (parseFloat(itm.rate || itm.price || 0) || 0)), 0);

        return (
          <div className="modal-overlay" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', zIndex: 9999 }} onClick={() => setViewPoModalRecord(null)}>
            <div className="modal-content animate-scale" style={{ maxWidth: '880px', width: '100%', borderRadius: '18px', padding: 0, overflow: 'hidden', border: '1px solid rgba(30, 58, 138, 0.25)', boxShadow: '0 24px 50px rgba(15, 23, 42, 0.3)' }} onClick={e => e.stopPropagation()}>
              {/* Navy Header */}
              <div style={{
                background: 'linear-gradient(135deg, #0f172a 0%, #172554 55%, #1e3a8a 100%)',
                padding: '16px 22px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px'
              }}>
                <div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                    <h3 style={{ margin: 0, fontSize: '17px', fontWeight: '800', color: '#ffffff', fontFamily: 'monospace' }}>
                      {vp.poNumber || vp.id}
                    </h3>
                    <span style={{ padding: '3px 10px', borderRadius: '9999px', fontSize: '11px', fontWeight: '800', background: 'rgba(255,255,255,0.16)', color: '#e0f2fe', border: '1px solid rgba(255,255,255,0.28)' }}>
                      {vp.status || 'Sent to Vendor'}
                    </span>
                  </div>
                  <div style={{ fontSize: '12px', color: '#bfdbfe', marginTop: '4px' }}>
                    Date: {vp.date || 'N/A'} • Vendor: <strong style={{ color: '#ffffff' }}>{vp.vendorName || 'N/A'}</strong>{vp.lotNo ? ` • Lot #${vp.lotNo}` : ''}
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setViewPoModalRecord(null)}
                  style={{ width: '32px', height: '32px', borderRadius: '50%', border: '1px solid rgba(255,255,255,0.25)', background: 'rgba(255,255,255,0.1)', color: '#ffffff', display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer' }}
                >
                  <X size={16} />
                </button>
              </div>

              {/* Body */}
              <div style={{ padding: '18px 22px', maxHeight: '65vh', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                {/* Meta strip */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))', gap: '10px', padding: '10px 14px', borderRadius: '10px', background: 'var(--bg-primary, #f8fafc)', border: '1px solid var(--border-color, #e2e8f0)', fontSize: '12px' }}>
                  <div><span style={{ color: 'var(--text-muted)' }}>Supervisor:</span> <strong>{vp.supervisorName || vp.supervisor || '—'}</strong></div>
                  <div><span style={{ color: 'var(--text-muted)' }}>Raised By:</span> <strong>{vp.requisitionRaisedBy || '—'}</strong></div>
                  <div><span style={{ color: 'var(--text-muted)' }}>Prepared By:</span> <strong>{vp.preparedBy || '—'}</strong></div>
                  <div><span style={{ color: 'var(--text-muted)' }}>Approved By:</span> <strong>{vp.approvedBy || '—'}</strong></div>
                </div>

                {/* Items Table */}
                <div style={{ overflowX: 'auto', border: '1px solid var(--border-color, #cbd5e1)', borderRadius: '10px' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)', color: '#ffffff', fontSize: '11px', textTransform: 'uppercase' }}>
                        <th style={{ padding: '9px 10px', textAlign: 'center' }}>#</th>
                        <th style={{ padding: '9px 10px' }}>Item Name</th>
                        <th style={{ padding: '9px 10px' }}>Description</th>
                        <th style={{ padding: '9px 10px' }}>Brand</th>
                        <th style={{ padding: '9px 10px' }}>Shade</th>
                        <th style={{ padding: '9px 10px', textAlign: 'center' }}>UOM</th>
                        <th style={{ padding: '9px 10px', textAlign: 'right' }}>Qty</th>
                        <th style={{ padding: '9px 10px', textAlign: 'right' }}>Rate</th>
                        <th style={{ padding: '9px 10px', textAlign: 'right' }}>Amount</th>
                      </tr>
                    </thead>
                    <tbody>
                      {vpItems.length === 0 ? (
                        <tr><td colSpan="9" style={{ padding: '20px', textAlign: 'center', color: 'var(--text-muted)' }}>No items recorded.</td></tr>
                      ) : (
                        vpItems.map((itm, idx) => {
                          const q = parseFloat(itm.qty || itm.quantity || 0) || 0;
                          const r = parseFloat(itm.rate || itm.price || 0) || 0;
                          return (
                            <tr key={idx} style={{ borderBottom: '1px solid var(--border-color, #e2e8f0)', background: idx % 2 === 1 ? 'var(--bg-primary, #f8fafc)' : 'transparent' }}>
                              <td style={{ padding: '8px 10px', textAlign: 'center', fontWeight: '700' }}>{idx + 1}</td>
                              <td style={{ padding: '8px 10px', fontWeight: '700' }}>{itm.department || itm.dept || 'Trims'}</td>
                              <td style={{ padding: '8px 10px' }}>{itm.name || itm.description || itm.item || '—'}</td>
                              <td style={{ padding: '8px 10px' }}>{itm.brand || '—'}</td>
                              <td style={{ padding: '8px 10px', fontWeight: '700', color: '#1e3a8a' }}>{itm.shade || '—'}</td>
                              <td style={{ padding: '8px 10px', textAlign: 'center' }}>{itm.unit || itm.uom || 'PCS'}</td>
                              <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '800' }}>{q.toLocaleString()}</td>
                              <td style={{ padding: '8px 10px', textAlign: 'right' }}>₹{r.toFixed(2)}</td>
                              <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '800' }}>₹{(q * r).toFixed(2)}</td>
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Footer */}
              <div style={{ padding: '14px 22px', borderTop: '1px solid var(--border-color, #e2e8f0)', background: 'var(--bg-primary, #f8fafc)', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px' }}>
                <div style={{ fontSize: '12.5px', fontWeight: '800', color: 'var(--text-main)' }}>
                  Total Items: {vpItems.length} • Total Qty: {totalQtySum.toLocaleString()} • Total Value: ₹{(parseFloat(vp.total) || totalAmtSum).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                </div>
                <div style={{ display: 'flex', gap: '8px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setViewPoModalRecord(null)}
                    style={{ borderRadius: '8px', padding: '8px 16px', fontWeight: '700' }}
                  >
                    Close
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownloadPOFromHistory(vp)}
                    style={{ borderRadius: '8px', padding: '8px 18px', border: 'none', background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)', color: '#ffffff', fontWeight: '800', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
                  >
                    <Download size={14} /> Download PDF
                  </button>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* MODAL: Confirm submission supervisor popup */}
      {
        showSupervisorDialog && (
          <div className="modal-overlay" style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', padding: '16px', zIndex: 9999 }}>
            <div className="modal-content animate-scale" style={{ maxWidth: '580px', width: '100%', borderRadius: '18px', padding: 0, overflow: 'visible', border: '1px solid rgba(30, 58, 138, 0.2)', boxShadow: '0 24px 48px rgba(15, 23, 42, 0.28)' }}>
              {/* Navy Blue Gradient Header */}
              <div style={{
                background: 'linear-gradient(135deg, #0f172a 0%, #172554 55%, #1e3a8a 100%)',
                padding: '18px 22px',
                borderTopLeftRadius: '18px',
                borderTopRightRadius: '18px',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '12px'
              }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                  <div style={{
                    width: '40px',
                    height: '40px',
                    borderRadius: '10px',
                    background: 'rgba(255, 255, 255, 0.14)',
                    border: '1px solid rgba(255, 255, 255, 0.24)',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    color: '#ffffff'
                  }}>
                    <CheckCircle size={20} />
                  </div>
                  <div>
                    <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: '#ffffff', letterSpacing: '-0.01em' }}>
                      Confirm PO Generation
                    </h3>
                    <div style={{ fontSize: '12px', color: '#bfdbfe', marginTop: '2px' }}>
                      Verify supplier &amp; authorization signatures before saving
                    </div>
                  </div>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  {poNumber && (
                    <span style={{
                      padding: '4px 10px',
                      borderRadius: '9999px',
                      background: 'rgba(255, 255, 255, 0.16)',
                      border: '1px solid rgba(255, 255, 255, 0.28)',
                      color: '#ffffff',
                      fontSize: '11.5px',
                      fontWeight: '800',
                      fontFamily: 'monospace'
                    }}>
                      {poNumber}
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => setShowSupervisorDialog(false)}
                    style={{
                      width: '32px',
                      height: '32px',
                      borderRadius: '50%',
                      border: '1px solid rgba(255, 255, 255, 0.25)',
                      background: 'rgba(255, 255, 255, 0.1)',
                      color: '#ffffff',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer'
                    }}
                  >
                    <X size={16} />
                  </button>
                </div>
              </div>

              {/* Modal Body */}
              <div style={{ padding: '18px 22px', display: 'flex', flexDirection: 'column', gap: '16px' }}>
                {/* Compact PO Summary Strip */}
                <div style={{
                  display: 'flex',
                  flexWrap: 'wrap',
                  justifyContent: 'space-between',
                  gap: '10px',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  background: 'var(--bg-primary, #f8fafc)',
                  border: '1px solid var(--border-color, #e2e8f0)',
                  fontSize: '12px'
                }}>
                  <span><strong style={{ color: 'var(--text-muted)' }}>Order Date:</strong> <strong style={{ color: 'var(--text-main)' }}>{orderDate || 'Today'}</strong></span>
                  <span><strong style={{ color: 'var(--text-muted)' }}>Total Items:</strong> <strong style={{ color: 'var(--text-main)' }}>{rows.length}</strong></span>
                  <span><strong style={{ color: 'var(--text-muted)' }}>Supplier:</strong> <strong style={{ color: supplierName ? '#1e3a8a' : '#dc2626' }}>{supplierName || 'Not Selected'}</strong></span>
                </div>

                {/* Supplier / Vendor Card */}
                {(poViewMode === 'shade_po' || !supplierName) && (
                  <div style={{
                    padding: '12px 14px',
                    borderRadius: '12px',
                    background: 'var(--bg-primary, #f8fafc)',
                    border: '1px solid var(--border-color, #cbd5e1)'
                  }}>
                    <label className="FormLabel" style={{ marginBottom: '8px', display: 'block', fontSize: '11.5px', fontWeight: '800', color: '#1e3a8a', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                      Supplier / Vendor Name
                    </label>
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))', gap: '10px' }}>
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
                        style={{ borderRadius: '8px', padding: '8px 10px', fontSize: '12.5px', fontWeight: '600' }}
                      >
                        <option value="">-- Select Registered Vendor --</option>
                        {allVendors.map(v => (
                          <option key={v.id || v.name} value={v.name}>{v.name}</option>
                        ))}
                        <option value="__manual__">✍️ Enter Manually...</option>
                      </select>
                      <input
                        type="text"
                        className="form-input"
                        placeholder="Or type supplier / vendor name..."
                        value={supplierName}
                        onChange={(e) => setSupplierName(e.target.value)}
                        style={{ borderRadius: '8px', padding: '8px 10px', fontSize: '12.5px', fontWeight: '700' }}
                      />
                    </div>
                  </div>
                )}

                {/* 2x2 Authorization & Signatures Grid */}
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '14px' }}>
                  <div>
                    <label className="FormLabel" style={{ fontSize: '11.5px', fontWeight: '800', marginBottom: '5px', display: 'block' }}>
                      Requisition Raised By *
                    </label>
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
                    <label className="FormLabel" style={{ fontSize: '11.5px', fontWeight: '800', marginBottom: '5px', display: 'block' }}>
                      Prepared By *
                    </label>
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
                    <label className="FormLabel" style={{ fontSize: '11.5px', fontWeight: '800', marginBottom: '5px', display: 'block' }}>
                      Authorized By *
                    </label>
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
                    <label className="FormLabel" style={{ fontSize: '11.5px', fontWeight: '800', marginBottom: '5px', display: 'block' }}>
                      Supervisor Name
                    </label>
                    <input
                      type="text"
                      className="form-input"
                      placeholder="Enter supervisor name..."
                      value={supervisorName}
                      onChange={(e) => setSupervisorName(e.target.value)}
                      style={{ borderRadius: '8px', height: '42px', padding: '0 12px', fontSize: '13px', fontWeight: '600' }}
                    />
                  </div>
                </div>
              </div>

              {/* Clean Footer */}
              <div style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: '10px',
                padding: '14px 22px',
                borderTop: '1px solid var(--border-color, #e2e8f0)',
                background: 'var(--bg-primary, #f8fafc)',
                borderBottomLeftRadius: '18px',
                borderBottomRightRadius: '18px'
              }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setShowSupervisorDialog(false)}
                  style={{ borderRadius: '9px', padding: '9px 18px', fontWeight: '700' }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleConfirmSubmit}
                  disabled={isSubmitting}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '7px',
                    borderRadius: '9px',
                    padding: '9px 22px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #0f172a 0%, #172554 55%, #1e3a8a 100%)',
                    color: '#ffffff',
                    fontSize: '13.5px',
                    fontWeight: '800',
                    cursor: isSubmitting ? 'not-allowed' : 'pointer',
                    boxShadow: '0 4px 12px rgba(30, 58, 138, 0.28)'
                  }}
                >
                  {isSubmitting ? 'Saving...' : <><CheckCircle size={16} /> Confirm &amp; Issue PO</>}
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
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              fontWeight: '700'
                            }}
                          >
                            <span
                              style={{ cursor: 'pointer' }}
                              title="Click to use this item name"
                              onClick={() => {
                                if (targetRowForDept !== null && targetRowForDept !== undefined && targetRowForDept >= 0) {
                                  updateRow(targetRowForDept, { department: itemName });
                                } else {
                                  setGateItemNameInput(itemName);
                                }
                                setShowAddDeptDialog(false);
                              }}
                            >
                              {itemName}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleDeleteDepartment(itemName)}
                              style={{ background: 'none', border: 'none', color: '#ef4444', cursor: 'pointer', padding: 0, display: 'flex' }}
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

                <div className="modal-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', borderTop: '1px solid var(--border-color)', paddingTop: '12px' }}>
                  <button className="btn btn-secondary" onClick={() => setShowAddDeptDialog(false)} style={{ borderRadius: '8px' }}>
                    Close
                  </button>
                </div>
              </div>
            </div>
          );
        })()
      }

      {/* MODAL: Edit PO Signatures */}
      {
        editingPoSignatures && (
          <div className="modal-overlay" style={{ zIndex: 99999 }}>
            <div className="modal-content animate-scale" style={{ maxWidth: '440px', borderRadius: '16px' }}>
              <div className="modal-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h3 className="modal-title" style={{ fontSize: '1.15rem', fontWeight: '800', margin: 0, color: 'var(--text-main)' }}>
                    Edit PO Signatures
                  </h3>
                  <span style={{ fontSize: '11px', color: 'var(--accent-color)', fontWeight: '700' }}>
                    {editingPoSignatures.poNumber} • {editingPoSignatures.vendorName || 'General PO'}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setEditingPoSignatures(null)}
                  style={{ borderRadius: '50%', padding: '6px' }}
                >
                  <X size={16} />
                </button>
              </div>

              <div style={{ padding: '16px 0', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: 0, lineHeight: 1.4 }}>
                  Update the designated signature names for this Purchase Order. Once saved, they will appear on the table and on the printed PDF.
                </p>

                <div>
                  <label className="FormLabel" style={{ display: 'block', marginBottom: '4px', fontWeight: '700', fontSize: '12px' }}>
                    Requisition Raised By:
                  </label>
                  <SmartDropdown
                    value={editSigRaised}
                    onChange={setEditSigRaised}
                    options={savedRequisitionNames}
                    placeholder="Select or type raiser name..."
                    localStorageKey={LOCAL_STORAGE_KEYS.REQUISITION_NAMES}
                    onSaveToLocalStorage={refreshSavedNames}
                  />
                </div>

                <div>
                  <label className="FormLabel" style={{ display: 'block', marginBottom: '4px', fontWeight: '700', fontSize: '12px' }}>
                    Prepared By:
                  </label>
                  <SmartDropdown
                    value={editSigPrep}
                    onChange={setEditSigPrep}
                    options={savedPreparedNames}
                    placeholder="Select or type preparer name..."
                    localStorageKey={LOCAL_STORAGE_KEYS.PREPARED_NAMES}
                    onSaveToLocalStorage={refreshSavedNames}
                  />
                </div>

                <div>
                  <label className="FormLabel" style={{ display: 'block', marginBottom: '4px', fontWeight: '700', fontSize: '12px' }}>
                    Authorized By (Approved By):
                  </label>
                  <SmartDropdown
                    value={editSigApp}
                    onChange={setEditSigApp}
                    options={savedApprovedNames}
                    placeholder="Select or type approver name..."
                    localStorageKey={LOCAL_STORAGE_KEYS.APPROVED_NAMES}
                    onSaveToLocalStorage={refreshSavedNames}
                  />
                </div>

                <div>
                  <label className="FormLabel" style={{ display: 'block', marginBottom: '4px', fontWeight: '700', fontSize: '12px' }}>
                    Supervisor Name:
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    list="po-edit-supervisor-suggestions"
                    placeholder="Select or type supervisor name..."
                    value={editSigSup}
                    onChange={e => setEditSigSup(e.target.value)}
                    style={{ borderRadius: '8px' }}
                  />
                  <datalist id="po-edit-supervisor-suggestions">
                    {supervisorSuggestions.map((s, idx) => (
                      <option key={idx} value={s} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="modal-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', borderTop: '1px solid var(--border-color)', paddingTop: '12px' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditingPoSignatures(null)}
                  style={{ borderRadius: '8px', fontSize: '12px' }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleSaveSignatures}
                  disabled={isSavingSignatures}
                  style={{ display: 'flex', alignItems: 'center', gap: '6px', borderRadius: '8px', fontSize: '12px', fontWeight: '700' }}
                >
                  {isSavingSignatures ? 'Saving...' : <><CheckCircle size={15} /> Save Signatures</>}
                </button>
              </div>
            </div>
          </div>
        )
      }

      {/* MODAL: Update PO Scanning Details (Gate Scanned, Material Scanned, Store Scanned) */}
      {
        editingPoScans && (
          <div className="modal-overlay" style={{ zIndex: 99999 }}>
            <div className="modal-content animate-scale" style={{ maxWidth: '450px', borderRadius: '16px' }}>
              <div className="modal-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h3 className="modal-title" style={{ fontSize: '1.15rem', fontWeight: '800', margin: 0, color: 'var(--text-main)' }}>
                    Update PO Scanning Details
                  </h3>
                  <span style={{ fontSize: '11px', color: 'var(--accent-color)', fontWeight: '700' }}>
                    {editingPoScans.poNumber} • {editingPoScans.vendorName || 'General PO'}
                  </span>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setEditingPoScans(null)}
                  style={{ borderRadius: '50%', padding: '6px' }}
                >
                  <X size={16} />
                </button>
              </div>

              <div style={{ padding: '16px 0', display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <p style={{ fontSize: '12px', color: 'var(--text-muted)', margin: 0, lineHeight: 1.4 }}>
                  Record or update who scanned this Purchase Order at each checkpoint. Leave blank to keep a checkpoint Pending.
                </p>

                <div>
                  <label className="FormLabel" style={{ display: 'block', marginBottom: '4px', fontWeight: '700', fontSize: '12px' }}>
                    Gate Scanned By (GATE IN — SCAN):
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter gate guard / receiver name..."
                    value={editScanGate}
                    onChange={e => setEditScanGate(e.target.value)}
                    style={{ borderRadius: '8px', width: '100%' }}
                  />
                  {editingPoScans.gate_scanned_at && (
                    <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', marginTop: '3px' }}>
                      Last scanned: {editingPoScans.gate_scanned_at}
                    </div>
                  )}
                </div>

                <div>
                  <label className="FormLabel" style={{ display: 'block', marginBottom: '4px', fontWeight: '700', fontSize: '12px' }}>
                    Material Scanned By (MATERIAL RECEIVED):
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter material receiver name..."
                    value={editScanMaterial}
                    onChange={e => setEditScanMaterial(e.target.value)}
                    style={{ borderRadius: '8px', width: '100%' }}
                  />
                  {editingPoScans.material_scanned_at && (
                    <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', marginTop: '3px' }}>
                      Last scanned: {editingPoScans.material_scanned_at}
                    </div>
                  )}
                </div>

                <div>
                  <label className="FormLabel" style={{ display: 'block', marginBottom: '4px', fontWeight: '700', fontSize: '12px' }}>
                    Store Scanned By (STORE SCANNER):
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter store incharge / scanner name..."
                    value={editScanStore}
                    onChange={e => setEditScanStore(e.target.value)}
                    style={{ borderRadius: '8px', width: '100%' }}
                  />
                  {editingPoScans.store_scanned_at && (
                    <div style={{ fontSize: '10.5px', color: 'var(--text-muted)', marginTop: '3px' }}>
                      Last scanned: {editingPoScans.store_scanned_at}
                    </div>
                  )}
                </div>
              </div>

              <div className="modal-actions" style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', borderTop: '1px solid var(--border-color)', paddingTop: '12px' }}>
                <button
                  type="button"
                  className="btn btn-secondary"
                  onClick={() => setEditingPoScans(null)}
                  style={{ borderRadius: '8px', fontSize: '12px' }}
                >
                  Cancel
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={handleSaveScans}
                  disabled={isSavingScans}
                  style={{ display: 'flex', alignItems: 'center', gap: '6px', borderRadius: '8px', fontSize: '12px', fontWeight: '700' }}
                >
                  {isSavingScans ? 'Saving...' : <><CheckCircle size={15} /> Save Scanning Details</>}
                </button>
              </div>
            </div>
          </div>
        )
      }

      {
        pdfPreviewUrl && createPortal(
          <div
            style={{
              position: 'fixed',
              inset: 0,
              width: '100vw',
              height: '100vh',
              zIndex: 99999,
              backgroundColor: '#0f172a',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden'
            }}
          >
            <div
              style={{
                height: '54px',
                minHeight: '54px',
                padding: '0 20px',
                background: 'linear-gradient(135deg, #1e1b4b 0%, #312e81 100%)',
                borderBottom: '1px solid rgba(255,255,255,0.14)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '16px',
                color: '#ffffff'
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: '14px', flexWrap: 'wrap', minWidth: 0 }}>
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: '7px', fontWeight: '800', fontSize: '14px', color: '#ffffff' }}>
                  <Eye size={16} /> Purchase Order Bill Preview
                </span>
                {pdfPreviewMeta && (
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap', fontSize: '12px', color: '#e0e7ff', fontWeight: '700' }}>
                    <span style={{ padding: '3px 10px', borderRadius: '999px', background: 'rgba(255,255,255,0.12)' }}>
                      {pdfPreviewMeta.poNumber}
                    </span>
                    <span>Supplier: {pdfPreviewMeta.supplierName}</span>
                    <span>Items: {pdfPreviewMeta.itemCount}</span>
                    <span>Grand Total: ₹{pdfPreviewMeta.grandTotal}</span>
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={closePdfPreview}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '7px 16px',
                  borderRadius: '8px',
                  border: '1px solid rgba(255,255,255,0.28)',
                  background: 'rgba(255,255,255,0.12)',
                  color: '#ffffff',
                  fontSize: '12.5px',
                  fontWeight: '800',
                  cursor: 'pointer'
                }}
              >
                <X size={15} /> Close Preview
              </button>
            </div>
            <div style={{ flex: 1, width: '100%', height: 'calc(100vh - 54px)', background: '#e2e8f0', overflowY: 'auto', padding: '24px 16px' }}>
              {(() => {
                const p = pdfPreviewMeta?.payload || {};
                const meta = p.meta || {};
                const pRows = Array.isArray(p.rows) ? p.rows : [];
                const pTotals = pdfPreviewMeta?.totals || totals;
                const qrs = pdfPreviewMeta?.qrImages || {};
                return (
                  <div style={{
                    maxWidth: '960px',
                    margin: '0 auto',
                    background: '#ffffff',
                    borderRadius: '14px',
                    border: '1.5px solid #cbd5e1',
                    boxShadow: '0 12px 32px rgba(15, 23, 42, 0.14)',
                    padding: '28px 32px',
                    color: '#0f172a'
                  }}>
                    {/* Header */}
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '2.5px solid #1e3a8a', paddingBottom: '14px', marginBottom: '18px' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                        <div style={{ width: '6px', height: '38px', borderRadius: '4px', background: 'linear-gradient(180deg, #1e3a8a 0%, #3b82f6 100%)' }} />
                        <div>
                          <div style={{ fontSize: '20px', fontWeight: '900', letterSpacing: '0.03em', color: '#0f172a' }}>STITCHPRO PVT. LTD.</div>
                          <div style={{ fontSize: '11px', fontWeight: '700', letterSpacing: '0.08em', textTransform: 'uppercase', color: '#64748b' }}>Purchase Order Document</div>
                        </div>
                      </div>
                      <div style={{ background: 'linear-gradient(135deg, #1e3a8a 0%, #172554 100%)', color: '#ffffff', padding: '7px 16px', borderRadius: '999px', fontSize: '13px', fontWeight: '800' }}>
                        {meta.poNumber || poNumber}
                      </div>
                    </div>

                    {/* Details Grid */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '14px', marginBottom: '18px' }}>
                      <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '12px 14px', fontSize: '12.5px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <div style={{ fontSize: '10px', fontWeight: '800', letterSpacing: '0.08em', textTransform: 'uppercase', color: '#1e3a8a', borderBottom: '1px solid #e2e8f0', paddingBottom: '4px', marginBottom: '3px' }}>
                          Order &amp; Lot Details
                        </div>
                        <div><strong>Order Date:</strong> {meta.orderDate || orderDate} {meta.orderTime || orderTime}</div>
                        {(meta.expectedDate || expectedDate) && <div><strong>Expected Date:</strong> {meta.expectedDate || expectedDate}</div>}
                        {(meta.supervisorName || supervisorName) && <div><strong>Supervisor:</strong> {meta.supervisorName || supervisorName}</div>}
                        {selectedDesignId && <div><strong>Lot No:</strong> Lot #{selectedDesignId}</div>}
                      </div>
                      <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '12px 14px', fontSize: '12.5px', display: 'flex', flexDirection: 'column', gap: '4px' }}>
                        <div style={{ fontSize: '10px', fontWeight: '800', letterSpacing: '0.08em', textTransform: 'uppercase', color: '#1e3a8a', borderBottom: '1px solid #e2e8f0', paddingBottom: '4px', marginBottom: '3px' }}>
                          Supplier Information
                        </div>
                        <div><strong>Supplier:</strong> {p.supplierName || supplierName || 'N/A'}</div>
                        {p.supplierAddress && <div><strong>Address:</strong> {p.supplierAddress}</div>}
                        {p.supplierPhone && <div><strong>Contact:</strong> {p.supplierPhone}</div>}
                      </div>
                    </div>

                    {/* Items Table */}
                    <div style={{ overflowX: 'auto', border: '1px solid #cbd5e1', borderRadius: '10px', marginBottom: '18px' }}>
                      <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                        <thead>
                          <tr style={{ background: 'linear-gradient(135deg, #1e3a8a 0%, #0f172a 100%)', color: '#ffffff' }}>
                            <th style={{ padding: '9px 8px', textAlign: 'center' }}>#</th>
                            {lotNoEnabled && <th style={{ padding: '9px 10px', textAlign: 'left' }}>LOT NO</th>}
                            <th style={{ padding: '9px 10px', textAlign: 'left' }}>ITEM NAME</th>
                            <th style={{ padding: '9px 10px', textAlign: 'left' }}>DESCRIPTION</th>
                            {brandEnabled && <th style={{ padding: '9px 10px', textAlign: 'left' }}>BRAND</th>}
                            {shadeEnabled && <th style={{ padding: '9px 10px', textAlign: 'left' }}>SHADE</th>}
                            <th style={{ padding: '9px 8px', textAlign: 'center' }}>UOM</th>
                            <th style={{ padding: '9px 10px', textAlign: 'right' }}>QTY</th>
                            <th style={{ padding: '9px 10px', textAlign: 'right' }}>RATE (₹)</th>
                            <th style={{ padding: '9px 10px', textAlign: 'right' }}>AMOUNT</th>
                          </tr>
                        </thead>
                        <tbody>
                          {pRows.map((r, rIdx) => {
                            const amt = (Number(r.qty) || 0) * (Number(r.rate) || 0);
                            return (
                              <tr key={rIdx} style={{ background: rIdx % 2 === 0 ? '#ffffff' : '#f8fafc', borderTop: '1px solid #e2e8f0' }}>
                                <td style={{ padding: '8px', textAlign: 'center', fontWeight: '600' }}>{rIdx + 1}</td>
                                {lotNoEnabled && <td style={{ padding: '8px 10px', fontWeight: '700', color: '#1e3a8a' }}>{r.lotNo || '—'}</td>}
                                <td style={{ padding: '8px 10px', fontWeight: '700' }}>{r.department || '—'}</td>
                                <td style={{ padding: '8px 10px' }}>{r.description || '—'}</td>
                                {brandEnabled && <td style={{ padding: '8px 10px' }}>{r.brand || '—'}</td>}
                                {shadeEnabled && <td style={{ padding: '8px 10px' }}>{r.shade || '—'}</td>}
                                <td style={{ padding: '8px', textAlign: 'center' }}>{r.uom || 'PCS'}</td>
                                <td style={{ padding: '8px 10px', textAlign: 'right' }}>{(Number(r.qty) || 0).toLocaleString()}</td>
                                <td style={{ padding: '8px 10px', textAlign: 'right' }}>₹{fmtMoney(r.rate || 0)}</td>
                                <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '800' }}>₹{fmtMoney(amt)}</td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>

                    {/* Totals & Remarks */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '16px', marginBottom: '20px' }}>
                      <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '12px 14px', fontSize: '12.5px' }}>
                        <div style={{ fontSize: '10px', fontWeight: '800', letterSpacing: '0.08em', textTransform: 'uppercase', color: '#1e3a8a', marginBottom: '6px' }}>
                          Remarks / Instructions
                        </div>
                        <div style={{ color: '#334155', whiteSpace: 'pre-wrap' }}>{p.remarks || remarks || 'No remarks.'}</div>
                      </div>
                      <div style={{ background: '#f8fafc', border: '1px solid #cbd5e1', borderRadius: '10px', padding: '12px 16px', fontSize: '12.5px', display: 'flex', flexDirection: 'column', gap: '6px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px dashed #cbd5e1', paddingBottom: '4px' }}>
                          <span>Subtotal:</span>
                          <strong>₹{fmtMoney(pTotals.sub)}</strong>
                        </div>
                        {gstEnabled && (
                          <div style={{ display: 'flex', justifyContent: 'space-between', borderBottom: '1px dashed #cbd5e1', paddingBottom: '4px' }}>
                            <span>GST ({gstPercentage}%):</span>
                            <strong>₹{fmtMoney(pTotals.gstAmount)}</strong>
                          </div>
                        )}
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '15px', fontWeight: '900', color: '#1e3a8a', paddingTop: '4px' }}>
                          <span>Grand Total:</span>
                          <span>₹{fmtMoney(pTotals.grandTotal)}</span>
                        </div>
                      </div>
                    </div>

                    {/* Authorizations & QRs */}
                    <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))', gap: '12px', borderTop: '1.5px solid #e2e8f0', paddingTop: '16px', fontSize: '12px' }}>
                      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '10px' }}>
                        <div style={{ color: '#64748b', fontSize: '10.5px', fontWeight: '700' }}>RAISED BY</div>
                        <div style={{ fontWeight: '800', marginTop: '4px' }}>{p.requisitionRaisedBy || requisitionRaisedBy || '________'}</div>
                      </div>
                      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '10px' }}>
                        <div style={{ color: '#64748b', fontSize: '10.5px', fontWeight: '700' }}>PREPARED BY</div>
                        <div style={{ fontWeight: '800', marginTop: '4px' }}>{p.preparedBy || preparedBy || '________'}</div>
                      </div>
                      <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '10px' }}>
                        <div style={{ color: '#64748b', fontSize: '10.5px', fontWeight: '700' }}>APPROVED BY</div>
                        <div style={{ fontWeight: '800', marginTop: '4px' }}>{p.approvedBy || approvedBy || '________'}</div>
                      </div>
                      {qrs.gateQR && (
                        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '8px', textAlign: 'center' }}>
                          <div style={{ color: '#64748b', fontSize: '10px', fontWeight: '700', marginBottom: '4px' }}>GATE QR</div>
                          <img src={qrs.gateQR} alt="Gate QR" style={{ width: '60px', height: '60px' }} />
                        </div>
                      )}
                      {qrs.recvQR && (
                        <div style={{ background: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '8px', textAlign: 'center' }}>
                          <div style={{ color: '#64748b', fontSize: '10px', fontWeight: '700', marginBottom: '4px' }}>RECEIVE QR</div>
                          <img src={qrs.recvQR} alt="Receive QR" style={{ width: '60px', height: '60px' }} />
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>
          </div>,
          document.body
        )
      }
    </div >
  );
}