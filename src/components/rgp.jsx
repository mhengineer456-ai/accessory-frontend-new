import { getBackendUrl } from '../utils/api';
import React, { useState, useEffect } from "react";
import { useNavigate } from "react-router-dom";
import { jsPDF } from "jspdf";
import autoTable from "jspdf-autotable";
import QRCode from "qrcode";
import SmartSelectWithManual from "./SmartSelectWithManual";
import { Zap, PenLine, BarChart3, FilePlus2, Download, Search, Ban, X, Eye, EyeOff } from "lucide-react";

// MUST be your deployed /exec URL
export const WEB_APP_URL =
  import.meta.env.VITE_GOOGLE_RGP_WEB_APP_URL || "";

// Enhanced local + offline QR code generator (Fast, zero network dependency)
export const generateQRCode = async (url) => {
  if (!url) return null;
  try {
    return await QRCode.toDataURL(String(url), {
      width: 300,
      margin: 1,
      color: { dark: "#000000", light: "#ffffff" }
    });
  } catch (err) {
    console.warn("Local QRCode error, falling back to network services:", err);
    const services = [
      `https://api.qrserver.com/v1/create-qr-code/?size=300x300&data=${encodeURIComponent(url)}`,
      `https://quickchart.io/qr?text=${encodeURIComponent(url)}&size=300&margin=4`
    ];

    for (let serviceUrl of services) {
      try {
        const response = await fetch(serviceUrl);
        if (response.ok) {
          const blob = await response.blob();
          return new Promise((resolve) => {
            const reader = new FileReader();
            reader.onloadend = () => resolve(reader.result);
            reader.readAsDataURL(blob);
          });
        }
      } catch (e) {
        continue;
      }
    }
    return null;
  }
};

// Convert image URL to data URL with better error handling
export const toDataURL = (src) =>
  new Promise((resolve, reject) => {
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      try {
        const canvas = document.createElement("canvas");
        canvas.width = img.width;
        canvas.height = img.height;
        const ctx = canvas.getContext("2d");
        ctx.drawImage(img, 0, 0);
        resolve(canvas.toDataURL("image/png"));
      } catch (error) {
        reject(new Error("Canvas conversion failed: " + error.message));
      }
    };
    img.onerror = () => reject(new Error("Failed to load QR image"));
    img.src = src;
  });

function Emoji({ children, size = 18, mr = 0, ml = 0 }) {
  return (
    <span style={{ fontSize: size, lineHeight: 1, marginRight: mr, marginLeft: ml }}>
      {children}
    </span>
  );
}

const DEPT_OPTIONS = [
  "Cutting", "Stitching", "Finishing", "Quality", "Packing", "Store",
  "Knitting", "Weaving", "Dyeing", "Washing", "Bleaching", "Printing",
  "Embroidery", "Handwork", "Applique", "Fabric Store", "Accessories Store",
  "Sampling", "Pattern Making", "CAD", "Merchandising", "Production",
  "Maintenance", "Cutting Room", "Trimming", "Dispatch", "HR", "Accounts",
  "Admin", "Security", "jacket", "Other"
];

const UOM_OPTIONS = [
  "M", "CM", "MM", "KM", "IN", "FT", "YD", "MI", "ROLL", "BALE", "BUNDLE",
  "THAN", "PKT", "BOLT", "PIECE", "CUT", "KG", "GM", "MG", "TON", "LBS", "OZ",
  "PCS", "UNIT", "PAIR", "SET", "DOZEN", "GROSS", "REAM", "COUNT", "EA", "NO",
  "SQM", "SQCM", "SQFT", "SQIN", "SQYD", "ACRE", "HECTARE", "L", "ML", "CC",
  "M3", "GAL", "CBM", "HR", "MIN", "DAY", "WK", "MONTH", "YR", "CONE", "CARD",
  "SHEET", "SHT", "STRIP", "POLY", "BOX", "CARTON", "PACK", "TUBE", "SPOOL",
  "REEL", "BOBBIN", "HANK", "MTR", "COIL", "LOT", "KIT", "ASSY", "BAG", "SACK",
  "DRUM", "CAN", "JAR", "BOTTLE", "TIN", "CASE", "CRATE", "PALLET", "GARMENT",
  "SHIRT", "PANT", "DRESS", "JACKET", "SUIT", "LTR", "KG/L", "CANISTER", "OTHER"
];

const RGP_TYPES = ["Fabric", "Tools", "Machine", "Sample", "Other"];

// Prepared By & Authorized By Options
const PREPARED_BY_OPTIONS = [
  "RASHMI",
  "PARAS",
  "STORE STAFF",
  "ADMIN",
  "DISPATCH INCHARGE"
];

const AUTHORIZED_BY_OPTIONS = [
  "MOHIT SIR",
  "EA",
  "VARUN SIR",
  "SAHIL CA",
  "STORE MANAGER",
  "ADMIN"
];

// Enhanced RGP PDF Generator - With Prepared By & Authorized By
// Enhanced RGP PDF Generator - Multi-page, robust columns, and Scanners & Signatures on EVERY page
export function generateRgpPDF({ payload, options = {} }) {
  const { qrEntryImage = null, qrReturnImage = null, qrGateImage = null, qrSide = 78 } = options;
  const doc = new jsPDF({ unit: "pt", format: "a4" });
  doc.setFont("helvetica", "normal");
  doc.setLineWidth(0.6);

  const page = { w: doc.internal.pageSize.getWidth(), h: doc.internal.pageSize.getHeight(), m: 32, gap: 10 };
  const setSize = (s) => doc.setFontSize(s);
  const bold = () => doc.setFont(undefined, "bold");
  const normal = () => doc.setFont(undefined, "normal");
  const text = (t, x, y, opt = {}) => doc.text(String(t ?? ""), x, y, opt);
  const rtext = (t, x, y, opt = {}) => text(t, x, y, { align: "right", ...opt });
  const line = (x1, y1, x2, y2) => doc.line(x1, y1, x2, y2);
  const wrap = (str, w) => doc.splitTextToSize(String(str || ""), w);
  const roundRect = (x, y, w, h, r = 6, style = "S") =>
    doc.roundedRect ? doc.roundedRect(x, y, w, h, r, r, style) : doc.rect(x, y, w, h, style);

  // Check if this RGP pass or its materials were created manually or without BOM
  const isWithoutBom = Boolean(
    payload.isWithoutBom === true ||
    payload.rgpMode === "without_bom" ||
    payload.mode === "without_bom" ||
    payload.withoutBom === true ||
    (payload.entries && payload.entries.length > 0 && payload.entries.some(e => e.isWithoutBom))
  );

  const isManual = Boolean(
    payload.isManual === true ||
    payload.rgpMode === "manual" ||
    payload.mode === "manual" ||
    payload.isManualCreated === true ||
    (payload.entries && payload.entries.length > 0 && payload.entries.some(e => {
      const lot = String(e.lotNo || "").trim().toUpperCase();
      return !lot || lot === "N/A" || lot === "NA" || lot === "MANUAL" || e.isManual;
    }))
  );

  const headingText = isWithoutBom
    ? "RETURNABLE GATE PASS (WITHOUT BOM)"
    : (isManual ? "RETURNABLE GATE PASS (MANUAL)" : "RETURNABLE GATE PASS");

  const SIG_H = 68;
  const QR_TITLE_H = 15;
  const QR_SIDE = qrSide || 74;
  const BOTTOM_QR_H = 100;
  const sigBottom = page.h - 38; // ~804 pt (safe margin from page bottom)
  const sigTop = sigBottom - SIG_H; // ~736 pt
  const blockBottom = sigTop - 8; // ~728 pt
  const blockTop = blockBottom - BOTTOM_QR_H; // ~628 pt
  const maxTableY = blockTop - 12; // ~616 pt

  let y = page.m;

  // Title on Page 1
  setSize(17);
  bold();
  text(headingText, page.w / 2, y + 14, { align: "center" });
  normal();
  doc.setDrawColor(0, 0, 0);
  doc.setLineWidth(1.0);
  line(page.m, y + 20, page.w - page.m, y + 20);
  doc.setLineWidth(0.5);
  y += 28;

  // TOP ROW on Page 1
  (function topRow() {
    const innerW = page.w - 2 * page.m;
    const rRGP = 0.38, rParty = 0.28, rGate = 0.34;
    const wAvail = innerW - page.gap * 2;
    const wRGP = Math.floor(wAvail * rRGP);
    const wParty = Math.floor(wAvail * rParty);
    const wGate = wAvail - wRGP - wParty;

    const x1 = page.m;
    const x2 = x1 + wRGP + page.gap;
    const x3 = x2 + wParty + page.gap;

    const metaPad = 10, lblW = 76;
    const valMaxW = wRGP - metaPad * 2 - lblW;
    setSize(8.5);
    const mRows = [
      ["RGP #", (payload.rgpNo || "").replace(/\s+/g, "")],
      ["Date", payload.date || ""],
      ["Type", payload.rgpType || ""],
      ...(payload.expectedReturnDate ? [["Exp. Return", payload.expectedReturnDate]] : []),
      ...(payload.vehicleNo ? [["Vehicle No", payload.vehicleNo]] : []),
    ];
    const wrappedMRows = mRows.map(([label, value]) => {
      const lines = wrap(String(value || ""), valMaxW);
      return [label, lines.length > 0 ? lines : [""]];
    });
    const totalMetaLines = wrappedMRows.reduce((sum, [, lines]) => sum + lines.length, 0);
    const metaH = 22 + totalMetaLines * 11 + wrappedMRows.length * 5 + 8;

    const partyPad = 10;
    const partyBodyW = wParty - partyPad * 2;
    const partyLines = [
      payload.vendor || "",
      ...wrap(payload.partyAddress || "", partyBodyW),
      ...(payload.partyPhone ? [`Phone: ${payload.partyPhone}`] : []),
      ...(payload.partyContact ? [`Contact: ${payload.partyContact}`] : []),
    ];
    const partyH = 18 + partyLines.filter(Boolean).length * 12 + 8;

    const gateH = QR_TITLE_H + 5 + QR_SIDE + 8;
    const blockH = Math.max(metaH, partyH, gateH, 106);

    // Box 1: RGP Details - Crisp Black and White
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.75);
    roundRect(x1, y, wRGP, blockH, 5, "S");
    setSize(9.5); bold();
    text("RGP DETAILS", x1 + 10, y + 13);
    normal();
    doc.setLineWidth(0.5);
    line(x1 + 10, y + 17, x1 + wRGP - 10, y + 17);
    let my = y + 28;
    setSize(8.5);
    wrappedMRows.forEach(([label, lines]) => {
      bold(); text(`${label}:`, x1 + metaPad, my);
      normal();
      lines.forEach((ln, idx) => {
        text(ln, x1 + metaPad + lblW, my + idx * 11);
      });
      my += lines.length * 11 + 5;
    });

    // Box 2: Party / Vendor - Crisp Black and White
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.75);
    roundRect(x2, y, wParty, blockH, 5, "S");
    setSize(9.5); bold();
    text("PARTY / VENDOR", x2 + 10, y + 13);
    normal();
    doc.setLineWidth(0.5);
    line(x2 + 10, y + 17, x2 + wParty - 10, y + 17);
    let py = y + 28;
    setSize(8.5);
    partyLines.forEach((ln, idx) => {
      if (ln) {
        if (idx === 0) bold(); else normal();
        text(ln, x2 + partyPad, py, { maxWidth: partyBodyW });
        py += 12;
      }
    });
    normal();

    // Box 3: Material Out Scan - Crisp Black and White
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.75);
    roundRect(x3, y, wGate, blockH, 5, "S");
    setSize(9.5); bold();
    text("MATERIAL OUT — SCAN", x3 + 10, y + 13);
    normal();
    doc.setLineWidth(0.5);
    line(x3 + 10, y + 17, x3 + wGate - 10, y + 17);
    if (qrEntryImage) {
      const qx = x3 + (wGate - QR_SIDE) / 2;
      const qy = y + 20;
      try { doc.addImage(qrEntryImage, "PNG", qx, qy, QR_SIDE, QR_SIDE); } catch { }
    } else {
      const qx = x3 + (wGate - QR_SIDE) / 2;
      const qy = y + 20;
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.5);
      doc.rect(qx, qy, QR_SIDE, QR_SIDE, "S");
      setSize(8); normal();
      text("Scan Out at Gate", x3 + wGate / 2, y + 56, { align: "center" });
    }

    y += blockH + 12;
  })();

  // Table & Continuation Layout
  (function drawTable() {
    const x0 = page.m;
    const innerW = page.w - 2 * page.m;

    const rows = (payload.entries || []).map((r, i) => {
      const qty1 = (+r.qty1 || 0).toLocaleString();
      const qty2 = (+r.qty2 || 0).toLocaleString();
      const totalQty = (+r.qty1 || 0);
      return {
        ...r,
        _i: i + 1,
        _qty1Str: qty1,
        _qty2Str: qty2,
        _totalQty: totalQty,
        _totalQtyStr: totalQty.toLocaleString()
      };
    });

    const totalRowsCount = rows.length;
    let currentPageNum = 1;

    // Dynamically calculate row height so table comfortably covers available space
    // instead of leaving a large blank void on the page
    const headerH = 20;
    const totalH = 22;
    const availableRowSpace = maxTableY - y - headerH - totalH;
    const idealRowH = Math.floor((availableRowSpace - 8) / Math.max(1, totalRowsCount));
    // For 1-8 rows: row height 32-38 pt (generous, elegant, covers space)
    // For 9-14 rows: row height 26-30 pt (all 14 rows fit cleanly on Page 1)
    // For 15+ rows: row height 21-23 pt (compact, paginates naturally)
    const baseRowH = Math.min(38, Math.max(21, idealRowH));

    const lineW = 22;
    const lotNoW = 54;
    const depW = 68;
    const purposeW = 60;
    const uomW = 32;
    const qty1W = 40;
    const qty2W = 38;
    const totalQtyW = 45;
    const fixedUsed = lineW + lotNoW + depW + purposeW + uomW + qty1W + qty2W + totalQtyW;
    const descW = innerW - fixedUsed;

    const cols = [
      { key: "line", title: "#", w: lineW, align: "center" },
      { key: "lotNo", title: "LOT NO.", w: lotNoW, align: "left" },
      { key: "department", title: "DEPARTMENT", w: depW, align: "left" },
      { key: "description", title: "DESCRIPTION", w: descW, align: "left" },
      { key: "purpose", title: "PURPOSE", w: purposeW, align: "left" },
      { key: "uom", title: "UOM", w: uomW, align: "center" },
      { key: "qty1", title: "QTY 1", w: qty1W, align: "right" },
      { key: "qty2", title: "BAGS", w: qty2W, align: "right" },
      { key: "totalQty", title: "T.QTY", w: totalQtyW, align: "right" },
    ];
    const xs = [x0];
    cols.forEach((c, i) => xs.push(xs[i] + c.w));

    const drawHeader = () => {
      // Crisp light gray background with solid black border for B&W printing
      doc.setFillColor(235, 235, 235);
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.75);
      doc.rect(x0, y, innerW, headerH, "FD");
      setSize(8);
      bold();
      cols.forEach((c, i) => {
        const cx = c.align === "right"
          ? xs[i + 1] - 4
          : c.align === "center"
            ? (xs[i] + xs[i + 1]) / 2
            : xs[i] + 4;
        const opt = c.align === "right" ? { align: "right" } : c.align === "center" ? { align: "center" } : {};
        text(c.title, cx, y + 13, opt);
        if (i > 0) {
          doc.setDrawColor(0, 0, 0);
          doc.setLineWidth(0.5);
          line(xs[i], y, xs[i], y + headerH);
        }
      });
      normal();
      doc.setDrawColor(0, 0, 0);
    };

    const drawContinuationHeader = () => {
      setSize(13);
      bold();
      text(headingText, page.m, page.m + 13);
      setSize(8.5);
      normal();
      const rgpNoStr = (payload.rgpNo || "").replace(/\s+/g, "");
      const sub = `RGP #: ${rgpNoStr}   |   Date: ${payload.date || ""}   |   Party: ${payload.vendor || ""}`;
      rtext(sub, page.w - page.m, page.m + 13);
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.75);
      line(page.m, page.m + 18, page.w - page.m, page.m + 18);
      y = page.m + 25;
    };

    const drawRow = (r, idx) => {
      const descText = String(r.itemDesc || r.description || "").trim();
      const purposeText = String(r.purpose || r.department || "").trim();

      const rowFontSize = 8.5;
      const lineStep = 11;
      normal();
      setSize(rowFontSize);

      const descLines = doc.splitTextToSize(descText, cols[3].w - 10);
      const purposeLines = doc.splitTextToSize(purposeText, cols[4].w - 10);
      const maxLines = Math.max(1, descLines.length, purposeLines.length);
      const minTextH = maxLines * lineStep + 10;
      const rowH = Math.max(baseRowH, minTextH);

      const shouldBreak = y + rowH > maxTableY;

      if (shouldBreak) {
        doc.addPage();
        currentPageNum++;
        drawContinuationHeader();
        drawHeader();
        y += headerH;
      }

      // Crisp pure white background with solid black border for B&W printing
      doc.setFillColor(255, 255, 255);
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.5);
      doc.rect(x0, y, innerW, rowH, "FD");

      // Solid black vertical column divider lines
      for (let i = 1; i < xs.length - 1; i++) {
        line(xs[i], y, xs[i], y + rowH);
      }

      // Vertically center text in the row using the same font size used for splitTextToSize
      const textBlockH = maxLines * lineStep;
      const yy = y + Math.max(11, Math.floor((rowH - textBlockH) / 2) + 8.5);
      setSize(rowFontSize);
      normal();

      text(String(r._i), (xs[0] + xs[1]) / 2, yy, { align: "center", maxWidth: cols[0].w - 2 });
      text(r.lotNo || "", xs[1] + 4, yy, { maxWidth: cols[1].w - 6 });
      text(r.department || "", xs[2] + 4, yy, { maxWidth: cols[2].w - 6 });
      descLines.forEach((ln, j) => {
        text(ln, xs[3] + 4, yy + j * lineStep);
      });
      purposeLines.forEach((ln, j) => {
        text(ln, xs[4] + 4, yy + j * lineStep);
      });
      text(r.uom || "", (xs[5] + xs[6]) / 2, yy, { align: "center", maxWidth: cols[5].w - 4 });
      rtext(r._qty1Str, xs[7] - 4, yy, { maxWidth: cols[6].w - 6 });
      rtext(r._qty2Str, xs[8] - 4, yy, { maxWidth: cols[7].w - 6 });
      bold();
      rtext(r._totalQtyStr, xs[9] - 4, yy, { maxWidth: cols[8].w - 6 });
      normal();

      y += rowH;
      return r._totalQty;
    };

    drawHeader();
    y += headerH;

    let totalQuantity = 0;
    rows.forEach((r, i) => {
      totalQuantity += drawRow(r, i);
    });

    if (y + totalH > maxTableY) {
      doc.addPage();
      drawContinuationHeader();
      drawHeader();
      y += headerH;
    }
    doc.setFillColor(235, 235, 235);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.75);
    doc.rect(x0, y, innerW, totalH, "FD");
    line(xs[xs.length - 2], y, xs[xs.length - 2], y + totalH);
    setSize(9.5);
    bold();
    text("TOTAL QUANTITY", x0 + 8, y + 15);
    rtext(totalQuantity.toLocaleString(), xs[9] - 4, y + 15);
    normal();
    y += totalH;
  })();

  // BOTTOM BLOCKS on EVERY PAGE - Crisp Solid Black and White
  const drawBottomBlocks = (pageIndex, totalPages) => {
    const innerW = page.w - 2 * page.m;
    const colW = (innerW - page.gap * 2) / 3;
    const x1 = page.m;
    const x2 = x1 + colW + page.gap;
    const x3 = x2 + colW + page.gap;

    // Left box: MATERIAL RETURN SCAN - Solid Black
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.75);
    roundRect(x1, blockTop, colW, BOTTOM_QR_H, 5, "S");
    setSize(9.5);
    bold();
    text("MATERIAL RETURN", x1 + 8, blockTop + 13);
    normal();
    doc.setLineWidth(0.5);
    line(x1 + 8, blockTop + 17, x1 + colW - 8, blockTop + 17);
    if (qrReturnImage) {
      const qx = x1 + (colW - QR_SIDE) / 2;
      const qy = blockTop + 20;
      try { doc.addImage(qrReturnImage, "PNG", qx, qy, QR_SIDE, QR_SIDE); } catch { }
    } else {
      const qx = x1 + (colW - QR_SIDE) / 2;
      const qy = blockTop + 20;
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.5);
      doc.rect(qx, qy, QR_SIDE, QR_SIDE, "S");
      setSize(8);
      normal();
      text("Scan on Return", x1 + colW / 2, blockTop + 56, { align: "center" });
    }

    // Center box: GATE ENTRY SCAN - Solid Black
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.75);
    roundRect(x2, blockTop, colW, BOTTOM_QR_H, 5, "S");
    setSize(9.5);
    bold();
    text("GATE ENTRY", x2 + 8, blockTop + 13);
    normal();
    doc.setLineWidth(0.5);
    line(x2 + 8, blockTop + 17, x2 + colW - 8, blockTop + 17);
    if (qrGateImage) {
      const qx = x2 + (colW - QR_SIDE) / 2;
      const qy = blockTop + 20;
      try { doc.addImage(qrGateImage, "PNG", qx, qy, QR_SIDE, QR_SIDE); } catch { }
    } else {
      const qx = x2 + (colW - QR_SIDE) / 2;
      const qy = blockTop + 20;
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.5);
      doc.rect(qx, qy, QR_SIDE, QR_SIDE, "S");
      setSize(8);
      normal();
      text("Scan at Gate", x2 + colW / 2, blockTop + 56, { align: "center" });
    }

    // Right box: REMARKS - Solid Black
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.75);
    roundRect(x3, blockTop, colW, BOTTOM_QR_H, 5, "S");
    setSize(9.5);
    bold();
    text("REMARKS", x3 + 8, blockTop + 13);
    normal();
    doc.setLineWidth(0.5);
    line(x3 + 8, blockTop + 17, x3 + colW - 8, blockTop + 17);
    setSize(8);
    if (payload.remarks) {
      const remarkLines = wrap(payload.remarks, colW - 16);
      let ry = blockTop + 26;
      remarkLines.slice(0, 5).forEach((line) => {
        text(line, x3 + 8, ry, { maxWidth: colW - 16 });
        ry += 11;
      });
    }

    // Signatures: PREPARED BY, AUTHORIZED BY, SECURITY - Solid Black
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.75);
    [x1, x2, x3].forEach((x) => roundRect(x, sigTop, colW, SIG_H, 5, "S"));
    setSize(9);
    bold();
    text("PREPARED BY", x1 + 8, sigTop + 13);
    text("AUTHORIZED BY", x2 + 8, sigTop + 13);
    text("SECURITY", x3 + 8, sigTop + 13);
    normal();

    const writeSig = (x, name) => {
      setSize(7.5);
      normal();
      text("Signature:", x + 8, sigTop + 28);
      doc.setDrawColor(0, 0, 0);
      doc.setLineWidth(0.5);
      line(x + 48, sigTop + 28, x + colW - 8, sigTop + 28);
      text("Name:", x + 8, sigTop + 42);
      if (name) {
        bold();
        text(String(name), x + 38, sigTop + 42, { maxWidth: colW - 46 });
        normal();
      }
      text("Date:", x + 8, sigTop + 55);
      if (payload.date) {
        text(String(payload.date), x + 38, sigTop + 55);
      }
    };

    writeSig(x1, payload.preparedBy || "ADMIN");
    writeSig(x2, payload.authorizedBy || "");
    writeSig(x3, "");

    // Page indicator - placed safely inside bottom margin
    setSize(8);
    normal();
    doc.setTextColor(0, 0, 0);
    text(`Page ${pageIndex} of ${totalPages}`, page.w - page.m - 4, page.h - 22, { align: "right" });
  };

  // Stamp Outer Frame and Bottom Blocks on EVERY page
  const totalPages = doc.internal.getNumberOfPages();
  for (let p = 1; p <= totalPages; p++) {
    doc.setPage(p);
    doc.setDrawColor(0, 0, 0);
    doc.setLineWidth(0.8);
    roundRect(14, 14, page.w - 28, page.h - 28, 5, "S");
    drawBottomBlocks(p, totalPages);
  }

  return doc;
}

// Preview Modal Component - Direct HTML Bill Preview (no PDF download / iframe)
function PreviewModal({ payload, onClose, onConfirm, loading }) {
  const [qrImages, setQrImages] = useState({ entry: null, ret: null, gate: null });

  const previewRgpNo = !payload.rgpNo || payload.rgpNo === "(auto)" ? "RGP-PREVIEW-001" : String(payload.rgpNo).replace(/\s+/g, "");

  const isWithoutBom = Boolean(
    payload.isWithoutBom === true ||
    payload.rgpMode === "without_bom" ||
    payload.mode === "without_bom" ||
    payload.withoutBom === true ||
    (payload.entries && payload.entries.length > 0 && payload.entries.some(e => e.isWithoutBom))
  );

  const isManual = Boolean(
    payload.isManual === true ||
    payload.rgpMode === "manual" ||
    payload.mode === "manual" ||
    payload.isManualCreated === true ||
    (payload.entries && payload.entries.length > 0 && payload.entries.some(e => {
      const lot = String(e.lotNo || "").trim().toUpperCase();
      return !lot || lot === "N/A" || lot === "NA" || lot === "MANUAL" || e.isManual;
    }))
  );

  const headingText = isWithoutBom
    ? "RETURNABLE GATE PASS (WITHOUT BOM)"
    : (isManual ? "RETURNABLE GATE PASS (MANUAL)" : "RETURNABLE GATE PASS");

  const rows = (payload.entries || []).map((r, i) => {
    const q1 = Number(r.qty1) || 0;
    const q2 = Number(r.qty2) || 0;
    return {
      ...r,
      _i: i + 1,
      _qty1: q1,
      _qty2: q2,
      _totalQty: q1
    };
  });

  const totalQty = rows.reduce((sum, r) => sum + r._totalQty, 0);
  const totalBags = rows.reduce((sum, r) => sum + r._qty2, 0);

  useEffect(() => {
    let isMounted = true;
    const loadQrs = async () => {
      try {
        const host = window.location.origin;
        const entryUrl = `${host}/?action=rgpEntryForm&rgp=${encodeURIComponent(previewRgpNo)}`;
        const returnUrl = `${host}/?action=rgpReturnForm&rgp=${encodeURIComponent(previewRgpNo)}`;
        const gateUrl = `${host}/?action=gateForm&rgp=${encodeURIComponent(previewRgpNo)}`;
        const [entry, ret, gate] = await Promise.all([
          generateQRCode(entryUrl).catch(() => null),
          generateQRCode(returnUrl).catch(() => null),
          generateQRCode(gateUrl).catch(() => null)
        ]);
        if (isMounted) setQrImages({ entry, ret, gate });
      } catch (_) { }
    };
    loadQrs();
    return () => { isMounted = false; };
  }, [previewRgpNo]);

  return (
    <div style={modalStyles.overlay}>
      <div style={modalStyles.modal}>
        <div style={modalStyles.header}>
          <h2 style={modalStyles.title}>
            <Emoji size={22} mr={8}>👁️</Emoji>
            Preview RGP Bill
          </h2>
          <button onClick={onClose} style={modalStyles.closeButton} disabled={loading}>
            <Emoji size={18}>✕</Emoji>
          </button>
        </div>

        <div style={modalStyles.previewContainer}>
          <div style={{
            maxWidth: '960px',
            margin: '0 auto',
            backgroundColor: '#ffffff',
            borderRadius: '14px',
            border: '1.5px solid #cbd5e1',
            boxShadow: '0 8px 28px rgba(15, 23, 42, 0.08)',
            padding: '28px 32px',
            color: '#0f172a',
            fontFamily: 'inherit'
          }}>
            {/* Bill Title */}
            <div style={{
              textAlign: 'center',
              borderBottom: '2px solid #0f172a',
              paddingBottom: '10px',
              marginBottom: '18px'
            }}>
              <div style={{ fontSize: '20px', fontWeight: '800', letterSpacing: '0.06em', color: '#0f172a' }}>
                {headingText}
              </div>
              <div style={{ fontSize: '12px', color: '#64748b', marginTop: '2px' }}>
                Gate Pass Bill Preview — Verify all details before saving
              </div>
            </div>

            {/* Top 3 Info Boxes */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '14px',
              marginBottom: '20px'
            }}>
              {/* RGP Details */}
              <div style={{ border: '1.5px solid #1e293b', borderRadius: '8px', padding: '12px 14px', backgroundColor: '#f8fafc' }}>
                <div style={{ fontSize: '11px', fontWeight: '800', letterSpacing: '0.05em', color: '#00296b', borderBottom: '1px solid #cbd5e1', paddingBottom: '6px', marginBottom: '8px' }}>
                  RGP DETAILS
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: '92px 1fr', rowGap: '5px', fontSize: '12.5px' }}>
                  <span style={{ fontWeight: '700', color: '#475569' }}>RGP #:</span>
                  <span style={{ fontWeight: '800', color: '#0f172a' }}>{previewRgpNo}</span>

                  <span style={{ fontWeight: '700', color: '#475569' }}>Date:</span>
                  <span>{payload.date || '-'}</span>

                  <span style={{ fontWeight: '700', color: '#475569' }}>Type:</span>
                  <span>{payload.rgpType || '-'}</span>

                  {payload.expectedReturnDate && (
                    <>
                      <span style={{ fontWeight: '700', color: '#475569' }}>Exp. Return:</span>
                      <span>{payload.expectedReturnDate}</span>
                    </>
                  )}
                  {payload.vehicleNo && (
                    <>
                      <span style={{ fontWeight: '700', color: '#475569' }}>Vehicle No:</span>
                      <span>{payload.vehicleNo}</span>
                    </>
                  )}
                </div>
              </div>

              {/* Party / Vendor */}
              <div style={{ border: '1.5px solid #1e293b', borderRadius: '8px', padding: '12px 14px', backgroundColor: '#f8fafc' }}>
                <div style={{ fontSize: '11px', fontWeight: '800', letterSpacing: '0.05em', color: '#00296b', borderBottom: '1px solid #cbd5e1', paddingBottom: '6px', marginBottom: '8px' }}>
                  PARTY / VENDOR
                </div>
                <div style={{ fontSize: '13px', fontWeight: '800', color: '#0f172a', marginBottom: '4px' }}>
                  {payload.vendor || '-'}
                </div>
                {payload.partyAddress && (
                  <div style={{ fontSize: '12px', color: '#334155', lineHeight: 1.45, marginBottom: '4px', whiteSpace: 'pre-wrap' }}>
                    {payload.partyAddress}
                  </div>
                )}
                {payload.partyPhone && (
                  <div style={{ fontSize: '12px', color: '#334155' }}>
                    <strong>Phone:</strong> {payload.partyPhone}
                  </div>
                )}
                {payload.partyContact && (
                  <div style={{ fontSize: '12px', color: '#334155' }}>
                    <strong>Contact:</strong> {payload.partyContact}
                  </div>
                )}
              </div>

              {/* Material Out Scan */}
              <div style={{ border: '1.5px solid #1e293b', borderRadius: '8px', padding: '12px 14px', backgroundColor: '#f8fafc', display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
                <div style={{ width: '100%', fontSize: '11px', fontWeight: '800', letterSpacing: '0.05em', color: '#00296b', borderBottom: '1px solid #cbd5e1', paddingBottom: '6px', marginBottom: '8px', textAlign: 'center' }}>
                  MATERIAL OUT — SCAN
                </div>
                {qrImages.entry ? (
                  <img src={qrImages.entry} alt="Entry QR" style={{ width: '84px', height: '84px', objectFit: 'contain' }} />
                ) : (
                  <div style={{ width: '84px', height: '84px', border: '1px dashed #94a3b8', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '11px', color: '#64748b', textAlign: 'center' }}>
                    QR Ready
                  </div>
                )}
              </div>
            </div>

            {/* Items Table */}
            <div style={{ overflowX: 'auto', border: '1.5px solid #1e293b', borderRadius: '8px', marginBottom: '18px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                <thead>
                  <tr style={{ backgroundColor: '#00296b', color: '#ffffff' }}>
                    <th style={{ padding: '9px 8px', borderRight: '1px solid #334155', textAlign: 'center', width: '36px' }}>#</th>
                    <th style={{ padding: '9px 10px', borderRight: '1px solid #334155', textAlign: 'left' }}>LOT NO.</th>
                    <th style={{ padding: '9px 10px', borderRight: '1px solid #334155', textAlign: 'left' }}>DEPARTMENT</th>
                    <th style={{ padding: '9px 10px', borderRight: '1px solid #334155', textAlign: 'left' }}>DESCRIPTION</th>
                    <th style={{ padding: '9px 10px', borderRight: '1px solid #334155', textAlign: 'left' }}>PURPOSE</th>
                    <th style={{ padding: '9px 8px', borderRight: '1px solid #334155', textAlign: 'center' }}>UOM</th>
                    <th style={{ padding: '9px 10px', borderRight: '1px solid #334155', textAlign: 'right' }}>QTY 1</th>
                    <th style={{ padding: '9px 10px', borderRight: '1px solid #334155', textAlign: 'right' }}>BAGS</th>
                    <th style={{ padding: '9px 10px', textAlign: 'right' }}>T.QTY</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.length === 0 ? (
                    <tr>
                      <td colSpan={9} style={{ padding: '20px', textAlign: 'center', color: '#64748b' }}>
                        No material rows added.
                      </td>
                    </tr>
                  ) : (
                    rows.map((r, idx) => (
                      <tr key={idx} style={{ backgroundColor: idx % 2 === 0 ? '#ffffff' : '#f8fafc', borderTop: '1px solid #cbd5e1' }}>
                        <td style={{ padding: '8px', borderRight: '1px solid #cbd5e1', textAlign: 'center', fontWeight: '600' }}>{r._i}</td>
                        <td style={{ padding: '8px 10px', borderRight: '1px solid #cbd5e1', fontWeight: '700', color: '#00296b' }}>{r.lotNo || '-'}</td>
                        <td style={{ padding: '8px 10px', borderRight: '1px solid #cbd5e1' }}>{r.department || '-'}</td>
                        <td style={{ padding: '8px 10px', borderRight: '1px solid #cbd5e1', fontWeight: '500' }}>{r.description || '-'}</td>
                        <td style={{ padding: '8px 10px', borderRight: '1px solid #cbd5e1' }}>{r.purpose || '-'}</td>
                        <td style={{ padding: '8px 8px', borderRight: '1px solid #cbd5e1', textAlign: 'center' }}>{r.uom || '-'}</td>
                        <td style={{ padding: '8px 10px', borderRight: '1px solid #cbd5e1', textAlign: 'right' }}>{r._qty1.toLocaleString()}</td>
                        <td style={{ padding: '8px 10px', borderRight: '1px solid #cbd5e1', textAlign: 'right' }}>{r._qty2.toLocaleString()}</td>
                        <td style={{ padding: '8px 10px', textAlign: 'right', fontWeight: '800' }}>{r._totalQty.toLocaleString()}</td>
                      </tr>
                    ))
                  )}
                </tbody>
                <tfoot>
                  <tr style={{ backgroundColor: '#e2e8f0', borderTop: '2px solid #1e293b', fontWeight: '800', fontSize: '13px' }}>
                    <td colSpan={6} style={{ padding: '10px 12px', textAlign: 'left' }}>
                      TOTAL ({rows.length} {rows.length === 1 ? 'Item' : 'Items'})
                    </td>
                    <td style={{ padding: '10px', textAlign: 'right', borderLeft: '1px solid #94a3b8' }}>
                      {totalQty.toLocaleString()}
                    </td>
                    <td style={{ padding: '10px', textAlign: 'right', borderLeft: '1px solid #94a3b8' }}>
                      {totalBags.toLocaleString()}
                    </td>
                    <td style={{ padding: '10px', textAlign: 'right', borderLeft: '1px solid #94a3b8', color: '#00296b' }}>
                      {totalQty.toLocaleString()}
                    </td>
                  </tr>
                </tfoot>
              </table>
            </div>

            {/* Remarks if any */}
            {payload.remarks && (
              <div style={{
                marginBottom: '18px',
                padding: '10px 14px',
                backgroundColor: '#f8fafc',
                border: '1px solid #cbd5e1',
                borderRadius: '8px',
                fontSize: '12.5px'
              }}>
                <strong>Remarks:</strong> {payload.remarks}
              </div>
            )}

            {/* Bottom QR & Signatures Summary */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: '14px',
              marginBottom: '14px'
            }}>
              <div style={{ border: '1px solid #cbd5e1', borderRadius: '8px', padding: '10px', textAlign: 'center', backgroundColor: '#f8fafc' }}>
                <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#475569', marginBottom: '6px' }}>MATERIAL RETURN SCAN</div>
                {qrImages.ret && <img src={qrImages.ret} alt="Return QR" style={{ width: '64px', height: '64px', margin: '0 auto' }} />}
              </div>
              <div style={{ border: '1px solid #cbd5e1', borderRadius: '8px', padding: '10px', textAlign: 'center', backgroundColor: '#f8fafc' }}>
                <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#475569', marginBottom: '6px' }}>GATE VERIFICATION SCAN</div>
                {qrImages.gate && <img src={qrImages.gate} alt="Gate QR" style={{ width: '64px', height: '64px', margin: '0 auto' }} />}
              </div>
              <div style={{ border: '1px solid #cbd5e1', borderRadius: '8px', padding: '10px', display: 'flex', flexDirection: 'column', justifyContent: 'space-between', backgroundColor: '#f8fafc', fontSize: '11.5px' }}>
                <div style={{ fontWeight: '800', color: '#475569' }}>AUTHORIZATION</div>
                <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: '24px', borderTop: '1px dashed #94a3b8', paddingTop: '4px', fontSize: '11px', color: '#475569' }}>
                  <span>Prepared By</span>
                  <span>Receiver Sign</span>
                </div>
              </div>
            </div>
          </div>
        </div>

        <div style={modalStyles.footer}>
          <button onClick={onClose} style={modalStyles.cancelButton} disabled={loading}>
            <Emoji size={16} mr={6}>←</Emoji> Back to Edit
          </button>
          <button onClick={onConfirm} style={modalStyles.confirmButton} disabled={loading}>
            <Emoji size={16} mr={6}>{loading ? "⏳" : "✓"}</Emoji>
            {loading ? "Submitting..." : "Confirm & Submit"}
          </button>
        </div>
      </div>
    </div>
  );
}

const modalStyles = {
  overlay: {
    position: 'fixed', top: 0, left: 0, right: 0, bottom: 0,
    backgroundColor: 'rgba(0, 0, 0, 0.75)', backdropFilter: 'blur(8px)',
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    zIndex: 1000, padding: '20px',
  },
  modal: {
    backgroundColor: 'white', borderRadius: '24px', width: '90%', maxWidth: '1200px',
    maxHeight: '90vh', display: 'flex', flexDirection: 'column',
    boxShadow: '0 25px 50px -12px rgba(0, 0, 0, 0.5)', overflow: 'hidden',
  },
  header: {
    padding: '28px 36px', backgroundColor: '#f8fafc', borderBottom: '2px solid #e2e8f0',
    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
  },
  title: { margin: 0, fontSize: '1.9rem', fontWeight: '700', color: '#00296b', display: 'flex', alignItems: 'center' },
  closeButton: {
    background: 'none', border: '2px solid #e2e8f0', borderRadius: '12px', width: '48px', height: '48px',
    display: 'flex', alignItems: 'center', justifyContent: 'center', cursor: 'pointer',
    fontSize: '20px', transition: 'all 0.3s ease', color: '#64748b',
  },
  previewContainer: { flex: 1, padding: '28px', overflow: 'auto', backgroundColor: '#f1f5f9' },
  previewFrame: { width: '100%', height: '550px', border: 'none', borderRadius: '16px', boxShadow: '0 4px 20px rgba(0,0,0,0.1)' },
  loadingPreview: { display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', height: '550px', color: '#64748b' },
  footer: { padding: '28px 36px', backgroundColor: '#f8fafc', borderTop: '2px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', gap: '20px' },
  cancelButton: {
    padding: '16px 32px', backgroundColor: 'white', color: '#4b5563', border: '2px solid #d1d5db',
    borderRadius: '14px', fontSize: '1rem', fontWeight: '600', cursor: 'pointer',
    transition: 'all 0.3s ease', display: 'flex', alignItems: 'center', fontFamily: 'inherit',
  },
  confirmButton: {
    padding: '16px 36px', background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
    color: 'white', border: 'none', borderRadius: '14px', fontSize: '1.1rem', fontWeight: '700',
    cursor: 'pointer', transition: 'all 0.3s ease', display: 'flex', alignItems: 'center',
    fontFamily: 'inherit', boxShadow: '0 6px 20px rgba(16, 185, 129, 0.3)',
  },
};

export default function FabricRgpForm({ today = new Date(), onSubmit, onBack, prefilledRgpData = null, setPrefilledRgpData = null, currentUser = null, initialMode = "automatic" }) {
  const navigate = useNavigate();
  const toYMD = (d) =>
    `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;

  const [form, setForm] = useState({
    rgpNo: "(auto)",
    date: toYMD(today),
    vendor: "",
    rgpType: "Fabric",
    department: "",
    purpose: "",
    itemDesc: "",
    qty: "",
    uom: "",
    entries: [],
    expectedReturnDate: "",
    vehicleNo: "",
    preparedBy: "",
    authorizedBy: "",
    remarks: "",
  });

  const [errors, setErrors] = useState({});
  const [submitting, setSubmitting] = useState(false);
  const [customRgpType, setCustomRgpType] = useState("");
  const [customDepartments, setCustomDepartments] = useState({});
  const [customUoms, setCustomUoms] = useState({});
  const [showPreview, setShowPreview] = useState(false);
  const [submissionComplete, setSubmissionComplete] = useState(false);

  // New states for Prepared By & Authorized By
  const [isPreparedByCustom, setIsPreparedByCustom] = useState(false);
  const [isAuthorizedByCustom, setIsAuthorizedByCustom] = useState(false);
  const [preparedByCustomValue, setPreparedByCustomValue] = useState("");
  const [authorizedByCustomValue, setAuthorizedByCustomValue] = useState("");

  // Multi-mode configuration: "automatic", "without_bom", "manual", or "report"
  const [rgpMode, setRgpMode] = useState(initialMode || "automatic");
  const [lockWithoutBomRgp, setLockWithoutBomRgp] = useState(() => {
    try {
      const saved = localStorage.getItem('gpdms_lock_without_bom_rgp');
      if (saved === 'false') return false;
      if (saved === 'true') return true;
    } catch (_) { }
    return true;
  });

  useEffect(() => {
    fetch(`${getBackendUrl()}/api/settings`, { cache: 'no-store' })
      .then(r => (r.ok ? r.json() : null))
      .then(d => {
        if (d && d.lockWithoutBomRgp !== undefined) {
          const val = Boolean(d.lockWithoutBomRgp);
          setLockWithoutBomRgp(val);
          try { localStorage.setItem('gpdms_lock_without_bom_rgp', String(val)); } catch (_) { }
        }
      })
      .catch(() => { });
  }, []);
  const [wizardStep, setWizardStep] = useState(1); // 1 = Lot Search, 2 = Config & Matrix, 3 = Details & Review

  useEffect(() => {
    if (initialMode && (initialMode === "without_bom" || initialMode === "automatic" || initialMode === "manual" || initialMode === "report")) {
      setRgpMode(initialMode);
    }
  }, [initialMode]);

  // RGP All Entries Master Report Tab State
  const [reportSearch, setReportSearch] = useState('');
  const [reportFilterType, setReportFilterType] = useState('all');
  const [reportFilterStatus, setReportFilterStatus] = useState('all');
  const [reportVisibleLimit, setReportVisibleLimit] = useState(100);

  const [zipHeaders, setZipHeaders] = useState([]);
  const [doriOrders, setDoriOrders] = useState([]);
  const [trimPOs, setTrimPOs] = useState([]);

  useEffect(() => {
    if (prefilledRgpData) {
      setRgpMode("manual");
      setForm((prev) => ({
        ...prev,
        rgpType: prefilledRgpData.rgpType || prev.rgpType,
        department: prefilledRgpData.department || prev.department,
        purpose: prefilledRgpData.purpose || prev.purpose,
        itemDesc: prefilledRgpData.itemDesc || prev.itemDesc,
        qty: prefilledRgpData.qty || prev.qty,
        uom: prefilledRgpData.uom || prev.uom,
        entries: prefilledRgpData.entries || prev.entries,
        preparedBy: currentUser?.name || prev.preparedBy
      }));
      if (setPrefilledRgpData) {
        setPrefilledRgpData(null);
      }
    }
  }, [prefilledRgpData, setPrefilledRgpData, currentUser]);

  // Prefill from previous RGP / PO state
  const [showPrefillPanel, setShowPrefillPanel] = useState(false);
  const [oldRgpSearch, setOldRgpSearch] = useState("");
  const [fetchingOldRgp, setFetchingOldRgp] = useState(false);
  const [oldRgpError, setOldRgpError] = useState("");

  // Prefill from previous PO state
  const [oldPoSearch, setOldPoSearch] = useState("");
  const [fetchingOldPo, setFetchingOldPo] = useState(false);
  const [oldPoError, setOldPoError] = useState("");

  const handleFetchOldRgpDetails = async () => {
    const trimmed = oldRgpSearch.trim();
    if (!trimmed) return;
    setFetchingOldRgp(true);
    setOldRgpError("");
    try {
      const backendUrl = getBackendUrl();

      // 1. Try to fetch from the new dedicated RGP endpoint first
      let oldPayload = null;
      try {
        const res = await fetch(`${backendUrl}/api/rgp/${encodeURIComponent(trimmed)}`);
        if (res.ok) {
          const rgpData = await res.json();
          if (rgpData) {
            oldPayload = rgpData;
          }
        }
      } catch (err) {
        console.warn("Could not fetch RGP from dedicated table, falling back to scans:", err.message);
      }

      // 2. Fallback to scans if not found in dedicated rgp table
      if (!oldPayload) {
        const res = await fetch(`${backendUrl}/api/scans`);
        if (!res.ok) throw new Error("Failed to fetch scan logs");
        const scans = await res.json();
        const foundScan = scans.find(
          (s) =>
            s.scan_type === "rgp_entry" &&
            s.lot_number &&
            s.lot_number.toLowerCase().trim() === trimmed.toLowerCase()
        );
        if (!foundScan) {
          setOldRgpError("RGP not found in database.");
          return;
        }
        if (!foundScan.rgp_payload) {
          setOldRgpError("RGP found, but no saved payload data exists.");
          return;
        }
        oldPayload = typeof foundScan.rgp_payload === "string"
          ? JSON.parse(foundScan.rgp_payload)
          : foundScan.rgp_payload;
      }

      // Prefill form
      const oldEntries = Array.isArray(oldPayload.entries) ? oldPayload.entries : [];
      const mappedEntries = oldEntries.map((r, idx) => ({
        lotNo: r.lotNo || "N/A",
        itemDesc: r.itemDesc || "",
        qty1: r.qty1 !== undefined ? String(r.qty1) : "",
        qty2: r.qty2 !== undefined ? String(r.qty2) : "0",
        uom: r.uom || "PCS",
        department: r.department || "Stitching",
        purpose: r.purpose || "Stitching"
      }));

      setForm((prev) => ({
        ...prev,
        vendor: oldPayload.vendor || prev.vendor,
        rgpType: oldPayload.rgpType || prev.rgpType,
        department: oldPayload.department || prev.department,
        purpose: oldPayload.purpose || prev.purpose,
        itemDesc: oldPayload.itemDesc || prev.itemDesc,
        qty: oldPayload.qty || prev.qty,
        uom: oldPayload.uom || prev.uom,
        entries: mappedEntries,
        expectedReturnDate: oldPayload.expectedReturnDate || prev.expectedReturnDate,
        vehicleNo: oldPayload.vehicleNo || prev.vehicleNo,
        preparedBy: oldPayload.preparedBy || prev.preparedBy,
        authorizedBy: oldPayload.authorizedBy || prev.authorizedBy,
        remarks: oldPayload.remarks || prev.remarks,
      }));

      // Handle custom Prepared By option
      if (oldPayload.preparedBy) {
        const isDefaultPrep = PREPARED_BY_OPTIONS.map(x => x.toLowerCase()).includes(oldPayload.preparedBy.toLowerCase());
        if (!isDefaultPrep) {
          setIsPreparedByCustom(true);
          setPreparedByCustomValue(oldPayload.preparedBy);
        } else {
          setIsPreparedByCustom(false);
          setPreparedByCustomValue("");
        }
      }

      // Handle custom Authorized By option
      if (oldPayload.authorizedBy) {
        const isDefaultAuth = AUTHORIZED_BY_OPTIONS.map(x => x.toLowerCase()).includes(oldPayload.authorizedBy.toLowerCase());
        if (!isDefaultAuth) {
          setIsAuthorizedByCustom(true);
          setAuthorizedByCustomValue(oldPayload.authorizedBy);
        } else {
          setIsAuthorizedByCustom(false);
          setAuthorizedByCustomValue("");
        }
      }

      setOldRgpSearch("");
      alert("Old RGP details successfully loaded!");
    } catch (err) {
      console.error(err);
      setOldRgpError("Error fetching RGP data: " + err.message);
    } finally {
      setFetchingOldRgp(false);
    }
  };

  const handleFetchOldPoDetails = async () => {
    const trimmed = oldPoSearch.trim();
    if (!trimmed) return;
    setFetchingOldPo(true);
    setOldPoError("");
    try {
      const backendUrl = getBackendUrl();
      let foundPoDetails = null;
      let poType = ""; // "general", "zip", "dori"

      // 1. Try fetching from general POs (/api/pos/:poNumber)
      try {
        const res = await fetch(`${backendUrl}/api/pos/${encodeURIComponent(trimmed)}`);
        if (res.ok) {
          const po = await res.json();
          if (po) {
            foundPoDetails = po;
            poType = "general";
          }
        }
      } catch (err) {
        console.warn("Not found in general POs or error:", err.message);
      }

      // 2. Try fetching from Zip POs (cutting headers)
      if (!foundPoDetails) {
        try {
          const res = await fetch(`${backendUrl}/api/cutting-headers`);
          if (res.ok) {
            const headers = await res.json();
            const matchingHeader = headers.find(h => {
              if (!h.zip_payload) return false;
              try {
                const parsed = typeof h.zip_payload === 'string' ? JSON.parse(h.zip_payload) : h.zip_payload;
                return parsed.poNumber && parsed.poNumber.toLowerCase().trim() === trimmed.toLowerCase();
              } catch (_) {
                return false;
              }
            });
            if (matchingHeader) {
              foundPoDetails = typeof matchingHeader.zip_payload === 'string'
                ? JSON.parse(matchingHeader.zip_payload)
                : matchingHeader.zip_payload;
              poType = "zip";
            }
          }
        } catch (err) {
          console.warn("Not found in zip POs or error:", err.message);
        }
      }

      // 3. Try fetching from Dori POs (doori orders)
      if (!foundPoDetails) {
        try {
          const res = await fetch(`${backendUrl}/api/doori-orders`);
          if (res.ok) {
            const orders = await res.json();
            const matchingOrder = orders.find(o =>
              o.po_number && o.po_number.toLowerCase().trim() === trimmed.toLowerCase()
            );
            if (matchingOrder) {
              foundPoDetails = matchingOrder.dori_payload
                ? (typeof matchingOrder.dori_payload === 'string' ? JSON.parse(matchingOrder.dori_payload) : matchingOrder.dori_payload)
                : matchingOrder;
              poType = "dori";
            }
          }
        } catch (err) {
          console.warn("Not found in doori POs or error:", err.message);
        }
      }

      if (!foundPoDetails) {
        setOldPoError("Purchase Order (PO) not found in database.");
        return;
      }

      // Prefill RGP form using PO details
      if (poType === "general") {
        const mappedEntries = (foundPoDetails.items || []).map((item) => ({
          lotNo: foundPoDetails.designName || foundPoDetails.poNumber || "N/A",
          itemDesc: item.description || item.item || "",
          qty1: String(item.qty || item.quantity || 0),
          qty2: "0",
          uom: item.uom || item.unit || "PCS",
          department: item.department || item.dept || "Store",
          purpose: "Issue under PO",
        }));

        setForm((prev) => ({
          ...prev,
          vendor: foundPoDetails.vendorName || prev.vendor,
          rgpType: "Tools",
          remarks: `Prefilled from Purchase Order #${foundPoDetails.poNumber}.`,
          entries: mappedEntries,
        }));
      } else if (poType === "zip" || poType === "dori") {
        const mappedEntries = [];
        if (foundPoDetails.zipSelections) {
          Object.entries(foundPoDetails.zipSelections).forEach(([color, selection]) => {
            if (selection && selection.trim() !== "" && selection !== "BLOCKED") {
              mappedEntries.push({
                lotNo: foundPoDetails.poNumber || "N/A",
                itemDesc: `${poType.toUpperCase()} Shade: ${color} (${selection})`,
                qty1: "0",
                qty2: "0",
                uom: "PCS",
                department: "Stitching",
                purpose: "Stitching/Finishing",
              });
            }
          });
        }

        setForm((prev) => ({
          ...prev,
          vendor: prev.vendor,
          rgpType: "Other",
          remarks: `Prefilled from ${poType.toUpperCase()} PO #${foundPoDetails.poNumber}.`,
          entries: mappedEntries,
        }));
      }

      setOldPoSearch("");
      alert(`PO details loaded into RGP form successfully!`);
    } catch (err) {
      console.error(err);
      setOldPoError("Error fetching PO data: " + err.message);
    } finally {
      setFetchingOldPo(false);
    }
  };

  const fetchNextRgpNo = async () => {
    const RGP_SERIES_BASE = 130000;
    let maxSeq = RGP_SERIES_BASE;

    const considerRgpNo = (raw) => {
      const val = String(raw || "").trim().toUpperCase();
      if (!val.startsWith("RGP-")) return;
      const parts = val.split("-");
      const seq = parseInt(parts[parts.length - 1], 10);
      if (!isNaN(seq) && seq > maxSeq && seq < 999999) {
        maxSeq = seq;
      }
    };

    try {
      const [scansRes, rgpRes] = await Promise.all([
        fetch(`${getBackendUrl()}/api/scans`).catch(() => null),
        fetch(`${getBackendUrl()}/api/rgp`).catch(() => null)
      ]);
      if (scansRes && scansRes.ok) {
        const scans = await scansRes.json();
        if (Array.isArray(scans)) {
          scans.forEach((s) => considerRgpNo(s.lot_number));
        }
      }
      if (rgpRes && rgpRes.ok) {
        const rgps = await rgpRes.json();
        if (Array.isArray(rgps)) {
          rgps.forEach((r) => considerRgpNo(r.rgpNo || r.rgp_no));
        }
      }
    } catch (err) {
      console.warn("Failed to fetch scans/RGPs for sequential RGP numbering:", err);
    }

    const localLast = localStorage.getItem("gpdms_last_rgp_seq");
    let localSeq = localLast ? parseInt(localLast, 10) : RGP_SERIES_BASE;
    if (isNaN(localSeq) || localSeq < RGP_SERIES_BASE || localSeq >= 999999) {
      localSeq = RGP_SERIES_BASE;
    }
    const finalSeq = Math.max(maxSeq, localSeq) + 1;

    const paddedSeq = String(finalSeq).padStart(6, "0");
    const nextNo = `RGP-${paddedSeq}`;

    setForm((f) => ({ ...f, rgpNo: nextNo }));
  };

  useEffect(() => {
    fetchNextRgpNo();
  }, []);

  // RGP live tracking states
  const [showTrackerModal, setShowTrackerModal] = useState(false);
  const [trackerRgpNo, setTrackerRgpNo] = useState("");
  const [trackerLoading, setTrackerLoading] = useState(false);
  const [trackerLogs, setTrackerLogs] = useState([]);
  const [trackerRgpList, setTrackerRgpList] = useState([]);
  const [cancelledRgpNos, setCancelledRgpNos] = useState(new Set());
  const [trackerStatusFilter, setTrackerStatusFilter] = useState("all");
  const [trackerError, setTrackerError] = useState("");
  const [expandedTrackerRgp, setExpandedTrackerRgp] = useState(null);
  const [expandedReportRgpItems, setExpandedReportRgpItems] = useState({});
  const [viewingReportRgpRow, setViewingReportRgpRow] = useState(null);
  const [lotExistingRgps, setLotExistingRgps] = useState([]);
  const [manualLotExistingRgps, setManualLotExistingRgps] = useState([]);
  const [showLotExistingRgps, setShowLotExistingRgps] = useState(true);
  const [rgpColorLockPopup, setRgpColorLockPopup] = useState(null);
  const [loadingViewReportRgp, setLoadingViewReportRgp] = useState(false);
  const [downloadingReportRgp, setDownloadingReportRgp] = useState(null);

  const isAdmin = String(currentUser?.role || "").trim().toLowerCase() === "admin";
  const [cancelModalRgp, setCancelModalRgp] = useState(null);
  const [cancelReason, setCancelReason] = useState("");
  const [cancelRemarks, setCancelRemarks] = useState("");
  const [isCancellingRgp, setIsCancellingRgp] = useState(false);
  const [cancelRgpError, setCancelRgpError] = useState("");

  const handleOpenCancelRgp = (row) => {
    if (!isAdmin || !row?.rgpNo) return;
    setCancelModalRgp(row);
    setCancelReason("");
    setCancelRemarks("");
    setCancelRgpError("");
  };

  const handleConfirmCancelRgp = async (e) => {
    e.preventDefault();
    if (!isAdmin || !cancelModalRgp?.rgpNo) return;
    const reason = cancelReason.trim();
    if (!reason) {
      setCancelRgpError("Please enter a cancellation reason.");
      return;
    }

    setIsCancellingRgp(true);
    setCancelRgpError("");
    try {
      const res = await fetch(`${getBackendUrl()}/api/transactions/cancel`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          transactionType: "RGP",
          transactionRef: cancelModalRgp.rgpNo,
          reason,
          remarks: cancelRemarks.trim(),
          cancelledBy: currentUser?.name || "Admin",
          meta: {
            vendor: cancelModalRgp.supplierName || "",
            totalQty: cancelModalRgp.totalIssuedQty || 0
          }
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        throw new Error(data.error || "Failed to cancel RGP.");
      }

      const normRef = String(cancelModalRgp.rgpNo).trim().toLowerCase();
      setCancelledRgpNos((prev) => {
        const next = new Set(prev);
        next.add(normRef);
        return next;
      });
      setTrackerRgpList((prev) =>
        prev.map((item) =>
          String(item.rgpNo || "").trim().toLowerCase() === normRef
            ? { ...item, status: "Cancelled" }
            : item
        )
      );
      setCancelModalRgp(null);
    } catch (err) {
      setCancelRgpError(err.message || "Failed to cancel RGP.");
    } finally {
      setIsCancellingRgp(false);
    }
  };

  // States for search and matrix workflow
  const [searchLotNo, setSearchLotNo] = useState("");
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [searchedDesign, setSearchedDesign] = useState(null);
  const [searchedMatrix, setSearchedMatrix] = useState(null);
  const [selectedBomItem, setSelectedBomItem] = useState(null);
  const [qtyPerPiece, setQtyPerPiece] = useState("1");
  const [rowPerPiece, setRowPerPiece] = useState({});
  const [rowDescriptions, setRowDescriptions] = useState({});
  const [showDescriptionColumn, setShowDescriptionColumn] = useState(false);
  const [commonDescription, setCommonDescription] = useState("");
  const [itemUom, setItemUom] = useState("PCS");
  const [itemDepartment, setItemDepartment] = useState("Stitching");
  const [itemBags, setItemBags] = useState("0");
  const [selectedMatrixRows, setSelectedMatrixRows] = useState(new Set());
  const [flatQuantity, setFlatQuantity] = useState("");
  const [flatDescription, setFlatDescription] = useState("");
  const [useMatrix, setUseMatrix] = useState(true);

  // States for custom entry fallback
  const [customItemLot, setCustomItemLot] = useState("");
  const [customItemDesc, setCustomItemDesc] = useState("");
  const [customItemQty, setCustomItemQty] = useState("");
  const [customItemUom, setCustomItemUom] = useState("PCS");
  const [customItemDept, setCustomItemDept] = useState("Store");
  const [customItemPurpose, setCustomItemPurpose] = useState("Stitching");
  const [customItemBags, setCustomItemBags] = useState("0");
  const [manualLotCuttingInfo, setManualLotCuttingInfo] = useState(null);

  useEffect(() => {
    const cleanLot = String(customItemLot || "").trim();
    if (!cleanLot || cleanLot.length < 2) {
      setManualLotCuttingInfo(null);
      setManualLotExistingRgps([]);
      return;
    }

    let cancelled = false;
    setManualLotExistingRgps([]);
    setManualLotCuttingInfo({ lotNo: cleanLot, cuttingQty: 0, loading: true, notFound: false });

    const timer = setTimeout(async () => {
      try {
        const [cutRes, allRgpsRes, cancellationsRes] = await Promise.all([
          fetch(`${getBackendUrl()}/api/cutting/${encodeURIComponent(cleanLot)}`),
          fetch(`${getBackendUrl()}/api/rgp`).catch(() => null),
          fetch(`${getBackendUrl()}/api/transactions/cancellations`).catch(() => null)
        ]);
        if (cancelled) return;

        // Check existing RGPs created against this lot
        const cleanLotLower = cleanLot.toLowerCase();
        const allRgpsData = allRgpsRes && allRgpsRes.ok ? await allRgpsRes.json().catch(() => []) : [];
        const cancellationsData = cancellationsRes && cancellationsRes.ok ? await cancellationsRes.json().catch(() => []) : [];
        const cancelledRefs = new Set(
          (Array.isArray(cancellationsData) ? cancellationsData : [])
            .filter(c => !c.transactionType || String(c.transactionType).toUpperCase() === 'RGP')
            .map(c => String(c.transactionRef || c.transaction_ref || '').trim().toLowerCase())
            .filter(Boolean)
        );
        const matchedRgps = (Array.isArray(allRgpsData) ? allRgpsData : []).filter(rgp => {
          const rgpNoLower = String(rgp.rgpNo || '').trim().toLowerCase();
          const statusLower = String(rgp.status || '').trim().toLowerCase();
          if (!rgpNoLower || statusLower === 'cancelled' || statusLower === 'canceled' || cancelledRefs.has(rgpNoLower)) {
            return false;
          }
          const entries = Array.isArray(rgp.entries) ? rgp.entries : [];
          return (
            String(rgp.lotNo || '').trim().toLowerCase() === cleanLotLower ||
            entries.some(e => String(e.lotNo || '').trim().toLowerCase() === cleanLotLower)
          );
        });
        setManualLotExistingRgps(matchedRgps);

        if (cutRes.ok) {
          const data = await cutRes.json();
          const qty = Number(
            data?.header?.Total_Pieces ??
            data?.header?.total_pieces ??
            data?.totalPieces ??
            data?.cuttingQty ??
            data?.Total_Pieces ??
            0
          );
          if (qty > 0 || data?.header || (Array.isArray(data?.rows) && data.rows.length > 0)) {
            setManualLotCuttingInfo({ lotNo: cleanLot, cuttingQty: qty, loading: false, notFound: false });
            return;
          }
        }
        setManualLotCuttingInfo({ lotNo: cleanLot, cuttingQty: 0, loading: false, notFound: true });
      } catch {
        if (!cancelled) {
          setManualLotCuttingInfo({ lotNo: cleanLot, cuttingQty: 0, loading: false, notFound: true });
        }
      }
    }, 300);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [customItemLot]);

  const update = (k, v) => setForm((f) => ({ ...f, [k]: v }));

  const fetchAllRgpHistory = async () => {
    setTrackerLoading(true);
    setTrackerError("");
    setTrackerLogs([]);
    try {
      const backendUrl = getBackendUrl();
      const [rgpRes, oldRgpRes, cancellationsRes, scansRes, scanAppRes, scannerDetailsRes, zipRes, doriRes, posRes] = await Promise.all([
        fetch(`${backendUrl}/api/rgp`),
        fetch(`${backendUrl}/api/old-rgp?limit=3500`).catch(() => null),
        fetch(`${backendUrl}/api/transactions/cancellations`).catch(() => null),
        fetch(`${backendUrl}/api/scans`),
        fetch(`${backendUrl}/api/scan-app?limit=2000`).catch(() => null),
        fetch(`${backendUrl}/api/scanner-details-app?limit=2000`).catch(() => null),
        fetch(`${backendUrl}/api/cutting-headers`),
        fetch(`${backendUrl}/api/doori-orders`),
        fetch(`${backendUrl}/api/pos`)
      ]);

      const rgpData = rgpRes.ok ? await rgpRes.json() : [];
      const oldRgpJson = oldRgpRes && oldRgpRes.ok ? await oldRgpRes.json().catch(() => null) : null;
      const oldRgpRecords = Array.isArray(oldRgpJson?.records) ? oldRgpJson.records : [];
      const cancellationsJson = cancellationsRes && cancellationsRes.ok ? await cancellationsRes.json().catch(() => []) : [];
      const cancelledSet = new Set(
        (Array.isArray(cancellationsJson) ? cancellationsJson : [])
          .filter(c => !c.transactionType || String(c.transactionType).toLowerCase() === 'rgp')
          .map(c => String(c.transactionRef || c.transaction_ref || '').trim().toLowerCase())
          .filter(Boolean)
      );
      setCancelledRgpNos(cancelledSet);
      const scansData = scansRes.ok ? await scansRes.json() : [];
      const scanAppRaw = scanAppRes && scanAppRes.ok ? await scanAppRes.json().catch(() => []) : [];
      const scannerDetailsRaw = scannerDetailsRes && scannerDetailsRes.ok ? await scannerDetailsRes.json().catch(() => []) : [];
      const zipsData = zipRes.ok ? await zipRes.json() : [];
      const dorisData = doriRes.ok ? await doriRes.json() : [];
      const posData = posRes.ok ? await posRes.json() : [];

      const mergedRgpList = [...(Array.isArray(rgpData) ? rgpData : [])];
      const seenRgpNos = new Set(mergedRgpList.map(r => String(r.rgpNo || '').trim().toLowerCase()).filter(Boolean));
      oldRgpRecords.forEach(rec => {
        const rgpNo = String(rec['RGP No'] || rec['RGP No.'] || rec.rgp_no || '').trim();
        if (!rgpNo || seenRgpNos.has(rgpNo.toLowerCase())) return;
        seenRgpNos.add(rgpNo.toLowerCase());
        const itemRecords = Array.isArray(rec.items) ? rec.items : [];
        const entries = itemRecords.length > 0
          ? itemRecords.map(it => ({
              lotNo: it['Lot No '] || it['Lot No'] || it['Lot'] || '',
              itemDesc: it['Description'] || it['Item Description'] || '',
              qty1: Number(it['Qty1']) || Number(it['Qty']) || 0,
              qty2: Number(it['Qty2']) || Number(it['Bags']) || 0,
              bags: Number(it['Bags']) || Number(it['Qty2']) || 0,
              uom: it['UOM'] || rec['UOM'] || 'PCS',
              department: it['Department'] || rec['Department'] || 'Store',
              purpose: it['Purpose'] || rec['Purpose'] || ''
            }))
          : [{
              lotNo: '',
              itemDesc: rec['Item Description'] || rec['Purpose'] || '—',
              qty1: Number(rec['Quantity Sent']) || Number(rec['Qty']) || 0,
              qty2: 0,
              bags: 0,
              uom: rec['UOM'] || 'PCS',
              department: rec['Department'] || 'Store',
              purpose: rec['Purpose'] || ''
            }];

        mergedRgpList.push({
          rgpNo,
          date: rec['Date'] || '',
          rgpType: rec['RGP Type'] || 'Fabric',
          vendor: rec['Vendor / Party'] || rec['Vendor'] || rec['Party'] || '',
          expectedReturnDate: rec['Expected Return Date'] || '',
          vehicleNo: rec['Vehicle No'] || rec['Vehicle No.'] || '',
          preparedBy: rec['Prepared By'] || '',
          authorizedBy: rec['Authorized By'] || '',
          remarks: rec['Remarks'] || '',
          department: rec['Department'] || 'Store',
          purpose: rec['Purpose'] || '',
          status: rec['Status'] || '',
          gate_entry_scanned: rec['Gate In By'] || '',
          gate_entry_scanned_at: rec['Gate In At'] || '',
          material_out_scanned: rec['Gate Out By'] || '',
          material_out_scanned_at: rec['Gate Out At'] || '',
          entries,
          isOldRgp: true
        });
      });

      setTrackerRgpList(mergedRgpList);
      setZipHeaders(zipsData);
      setDoriOrders(dorisData);
      setTrimPOs(posData);

      const mergedScans = [...(Array.isArray(scansData) ? scansData : [])];
      const seenKeys = new Set(
        mergedScans.map(s => `${String(s.lot_number || '').trim().toLowerCase()}::${String(s.scan_type || '').trim().toLowerCase()}`)
      );
      const normalizeAppLog = (sa, idx) => {
        const ref = String(sa.reference_no || sa.po_number || sa.lot_number || sa.rgp_no || '').trim();
        const st = String(sa.scan_type || sa.stage || '').trim();
        return {
          id: `app-${sa.id ?? idx}`,
          lot_number: ref,
          scan_type: st,
          person_name: sa.person_name || sa.scanned_by || sa.user_name || '',
          material_name: sa.material_name || '',
          quantity: sa.quantity || 0,
          supplier_name: sa.supplier_name || '',
          scanned_at: sa.scanned_at || sa.updated_at || sa.update_at || sa.created_at || '',
          status: sa.status || ''
        };
      };
      [...(Array.isArray(scanAppRaw) ? scanAppRaw : []), ...(Array.isArray(scannerDetailsRaw) ? scannerDetailsRaw : [])]
        .forEach((sa, idx) => {
          const norm = normalizeAppLog(sa, idx);
          if (!norm.lot_number) return;
          const k = `${norm.lot_number.toLowerCase()}::${norm.scan_type.toLowerCase()}`;
          if (!seenKeys.has(k)) {
            seenKeys.add(k);
            mergedScans.push(norm);
          }
        });

      const filtered = mergedScans.filter(
        (s) => s.lot_number && s.lot_number.trim() !== ''
      );

      filtered.sort((a, b) => new Date(b.scanned_at) - new Date(a.scanned_at));

      setTrackerLogs(filtered);
      if (filtered.length === 0 && (!rgpData || rgpData.length === 0)) {
        setTrackerError("No RGP or scan records found in the database.");
      }
    } catch (err) {
      console.error("Tracker fetch all error:", err);
      setTrackerError("Could not retrieve history. Verify that backend is running.");
    } finally {
      setTrackerLoading(false);
    }
  };

  const fetchRgpTracking = async (rgpNoToSearch) => {
    const trimmed = (rgpNoToSearch || "").trim();
    if (!trimmed) {
      fetchAllRgpHistory();
      return;
    }
    setTrackerLoading(true);
    setTrackerError("");
    setTrackerLogs([]);
    try {
      const backendUrl = getBackendUrl();
      const [rgpRes, scansRes, zipRes, doriRes, posRes] = await Promise.all([
        fetch(`${backendUrl}/api/rgp`),
        fetch(`${backendUrl}/api/scans`),
        fetch(`${backendUrl}/api/cutting-headers`),
        fetch(`${backendUrl}/api/doori-orders`),
        fetch(`${backendUrl}/api/pos`)
      ]);

      const rgpData = rgpRes.ok ? await rgpRes.json() : [];
      const scansData = scansRes.ok ? await scansRes.json() : [];
      const zipsData = zipRes.ok ? await zipRes.json() : [];
      const dorisData = doriRes.ok ? await doriRes.json() : [];
      const posData = posRes.ok ? await posRes.json() : [];

      const qLower = trimmed.toLowerCase();
      const filteredRgps = (Array.isArray(rgpData) ? rgpData : []).filter(r =>
        String(r.rgpNo || '').toLowerCase().includes(qLower) ||
        String(r.vendor || '').toLowerCase().includes(qLower) ||
        String(r.department || '').toLowerCase().includes(qLower)
      );
      setTrackerRgpList(filteredRgps);
      setZipHeaders(zipsData);
      setDoriOrders(dorisData);
      setTrimPOs(posData);

      const filteredScans = scansData.filter(
        (s) => (s.lot_number || "").trim().toLowerCase().includes(qLower)
      );

      filteredScans.sort((a, b) => new Date(a.scanned_at) - new Date(b.scanned_at));
      setTrackerLogs(filteredScans);

      if (filteredScans.length === 0 && filteredRgps.length === 0) {
        setTrackerError(`No records found matching: "${trimmed}".`);
      }
    } catch (err) {
      console.error("Tracker fetch error:", err);
      setTrackerError("Could not retrieve tracking details. Verify that backend is running.");
    } finally {
      setTrackerLoading(false);
    }
  };

  useEffect(() => {
    if (showTrackerModal) {
      setTrackerRgpNo("");
      setTrackerError("");
      fetchAllRgpHistory();
    }
  }, [showTrackerModal]);

  const handleSearchLot = async () => {
    if (!searchLotNo.trim()) return;
    setSearchLoading(true);
    setSearchError("");
    setSearchedDesign(null);
    setSearchedMatrix(null);
    setSelectedBomItem(null);
    setSelectedMatrixRows(new Set());
    setRowPerPiece({});
    setRowDescriptions({});
    setShowDescriptionColumn(false);
    setCommonDescription("");

    try {
      if (rgpMode === "without_bom") {
        const cleanLot = searchLotNo.trim();
        // 1. Fetch cutting matrix directly
        let cuttingData = null;
        try {
          const cuttingRes = await fetch(`${getBackendUrl()}/api/cutting/${encodeURIComponent(cleanLot)}`);
          if (cuttingRes.ok) {
            cuttingData = await cuttingRes.json();
          }
        } catch (e) {
          console.warn("Cutting fetch error:", e);
        }

        // 2. Fetch cutting-headers to find style/fabric/party if needed
        let headerFound = null;
        try {
          const hRes = await fetch(`${getBackendUrl()}/api/cutting-headers`);
          if (hRes.ok) {
            const hList = await hRes.json();
            if (Array.isArray(hList)) {
              headerFound = hList.find(h => String(h.lotNo || h.lot_no || '').trim().toLowerCase() === cleanLot.toLowerCase());
            }
          }
        } catch (e) {
          console.warn("Headers fetch error:", e);
        }

        // 3. Optional design fetch (read style/category if design happens to exist, but NEVER enforce approval or fail if missing!)
        let designData = null;
        try {
          const dRes = await fetch(`${getBackendUrl()}/api/public/lot/${encodeURIComponent(cleanLot)}`);
          if (dRes.ok) {
            designData = await dRes.json();
          }
        } catch (_) { }

        const resolvedStyle = cuttingData?.style || cuttingData?.header?.Style || headerFound?.style || designData?.style || 'Garment Lot';
        const resolvedFabric = cuttingData?.fabric || cuttingData?.header?.Fabric || headerFound?.fabric || designData?.category || 'Without BOM';
        const resolvedBrand = cuttingData?.brand || cuttingData?.header?.Brand || headerFound?.brand || '';
        const resolvedParty = cuttingData?.partyName || cuttingData?.header?.Party_Name || headerFound?.partyName || '';
        const matrixRows = cuttingData?.rows || [];
        const matrixTotal = matrixRows.reduce((sum, r) => sum + (Number(r.totalPcs) || 0), 0);
        const resolvedTotalPcs = matrixTotal > 0 ? matrixTotal : (Number(cuttingData?.cuttingQty) || Number(headerFound?.totalPcs) || Number(headerFound?.cuttingQty) || 0);

        const syntheticDesign = {
          id: cleanLot,
          style: resolvedStyle,
          category: resolvedFabric,
          fabric: resolvedFabric,
          brand: resolvedBrand,
          partyName: resolvedParty,
          totalPcs: resolvedTotalPcs,
          isWithoutBom: true,
          bom: []
        };

        setSearchedDesign(syntheticDesign);

        if (cuttingData && matrixRows.length > 0) {
          setSearchedMatrix(cuttingData);
          const initialColors = new Set(matrixRows.map(r => r.color));
          setSelectedMatrixRows(initialColors);
          setUseMatrix(true);
        } else {
          setSearchedMatrix({ rows: [] });
          setUseMatrix(false);
        }

        // Set default initial item configuration
        const defaultItem = {
          name: "Elastic",
          description: `${resolvedStyle} - Elastic`,
          detail: "1",
          isWithoutBom: true
        };
        setSelectedBomItem(defaultItem);
        update("rgpType", "Elastic");
        setItemUom("MTR");
        setItemDepartment("Stitching");
        setFlatDescription(`${resolvedStyle} - Elastic`);
        setQtyPerPiece("1");

        setWizardStep(2);
        return;
      }

      // STANDARD AUTOMATIC RGP MODE (Requires approved design/BOM)
      // 1. Fetch design/BOM requirements
      const designRes = await fetch(`${getBackendUrl()}/api/public/lot/${searchLotNo.trim()}`);
      let designData = null;
      if (designRes.ok) {
        designData = await designRes.json();

        // Enforce design approval check
        if (designData.status !== 'Approved') {
          setSearchError(`Design lot #${searchLotNo.trim()} is currently "${designData.status || 'Pending'}". It must be approved before creating an RGP.`);
          setSearchLoading(false);
          return;
        }

        setSearchedDesign(designData);
      } else {
        // Design not registered in system DB yet
        setSearchError(`Design lot #${searchLotNo.trim()} has not been created or approved in the system yet.`);
        setSearchLoading(false);
        return;
      }

      // 2. Fetch cutting matrix + active RGPs & cancellations (to enforce With-BOM lot+color lock)
      const [cuttingRes, allRgpsRes, cancellationsRes] = await Promise.all([
        fetch(`${getBackendUrl()}/api/cutting/${searchLotNo.trim()}`),
        fetch(`${getBackendUrl()}/api/rgp`).catch(() => null),
        fetch(`${getBackendUrl()}/api/transactions/cancellations`).catch(() => null)
      ]);

      let loadedMatrix = null;
      if (cuttingRes.ok) {
        const cuttingData = await cuttingRes.json();
        loadedMatrix = cuttingData;
        setSearchedMatrix(cuttingData);
        if (cuttingData && cuttingData.rows && cuttingData.rows.length > 0) {
          const initialColors = new Set(cuttingData.rows.map(r => r.color));
          setSelectedMatrixRows(initialColors);
          setUseMatrix(true);
        } else {
          setUseMatrix(false);
        }
      } else {
        setUseMatrix(false);
      }

      const cleanLotLower = searchLotNo.trim().toLowerCase();
      const allRgpsData = allRgpsRes && allRgpsRes.ok ? await allRgpsRes.json().catch(() => []) : [];
      const cancellationsData = cancellationsRes && cancellationsRes.ok ? await cancellationsRes.json().catch(() => []) : [];
      const cancelledRefs = new Set(
        (Array.isArray(cancellationsData) ? cancellationsData : [])
          .filter(c => !c.transactionType || String(c.transactionType).toUpperCase() === 'RGP')
          .map(c => String(c.transactionRef || c.transaction_ref || '').trim().toLowerCase())
          .filter(Boolean)
      );
      const activeForLot = (Array.isArray(allRgpsData) ? allRgpsData : []).filter(rgp => {
        const rgpNoLower = String(rgp.rgpNo || '').trim().toLowerCase();
        const statusLower = String(rgp.status || '').trim().toLowerCase();
        if (!rgpNoLower || statusLower === 'cancelled' || statusLower === 'canceled' || cancelledRefs.has(rgpNoLower)) {
          return false;
        }
        const entries = Array.isArray(rgp.entries) ? rgp.entries : [];
        return entries.some(e => String(e.lotNo || '').trim().toLowerCase() === cleanLotLower);
      });
      setLotExistingRgps(activeForLot);

      if (designData) {
        setWizardStep(2);
        if (designData.bom && Array.isArray(designData.bom)) {
          const yesItems = designData.bom.filter(item => item.status && item.status.toLowerCase() === 'yes');
          if (yesItems.length > 0) {
            handleSelectBomItem(yesItems[0], loadedMatrix, activeForLot);
          }
        }
      } else {
        setSearchError(`Lot number "${searchLotNo}" not found in database.`);
      }
    } catch (err) {
      console.error("Search error:", err);
      setSearchError("Failed to fetch Lot details. Make sure the backend server is running.");
    } finally {
      setSearchLoading(false);
    }
  };

  const getClosedColorsForBom = (lotNo, bomName, matrixRows, activeRgps) => {
    const closedMap = new Map();
    const cleanLotLower = String(lotNo || '').trim().toLowerCase();
    const bomLower = String(bomName || '').trim().toLowerCase();
    const rows = Array.isArray(matrixRows) ? matrixRows : [];

    (Array.isArray(activeRgps) ? activeRgps : []).forEach(rgp => {
      const rgpTypeLower = String(rgp.rgpType || '').trim().toLowerCase();
      const rgpNo = String(rgp.rgpNo || '').trim();
      const entries = Array.isArray(rgp.entries) ? rgp.entries : [];

      entries.forEach(entry => {
        if (String(entry.lotNo || '').trim().toLowerCase() !== cleanLotLower) return;
        const descLower = String(entry.itemDesc || '').trim().toLowerCase();
        const matchesBom = !bomLower || rgpTypeLower === bomLower || descLower.startsWith(bomLower);
        if (!matchesBom) return;

        rows.forEach(mRow => {
          const colorStr = String(mRow.color || '').trim();
          const colorUpper = colorStr.toUpperCase();
          if (!colorUpper || closedMap.has(colorUpper)) return;
          const entryColorUpper = String(entry.color || '').trim().toUpperCase();
          if (entryColorUpper === colorUpper || (colorStr && descLower.includes(colorStr.toLowerCase()))) {
            closedMap.set(colorUpper, rgpNo);
          }
        });
      });
    });

    const closedList = [];
    const pendingList = [];
    rows.forEach(mRow => {
      const colorStr = String(mRow.color || '').trim();
      const rgpNo = closedMap.get(colorStr.toUpperCase());
      if (rgpNo) closedList.push({ color: colorStr, rgpNo });
      else pendingList.push(colorStr);
    });
    return { closedMap, closedList, pendingList };
  };

  function handleSelectBomItem(item, matrixOverride = null, activeRgpsOverride = null) {
    setSelectedBomItem(item);
    update("rgpType", item.name);
    setRowPerPiece({});
    setRowDescriptions({});
    setCommonDescription("");

    const activeMatrix = matrixOverride || searchedMatrix;
    const activeRgps = activeRgpsOverride !== null ? activeRgpsOverride : lotExistingRgps;
    if (rgpMode === "automatic" && activeMatrix?.rows?.length > 0) {
      const { closedList, pendingList } = getClosedColorsForBom(
        searchLotNo.trim() || searchedDesign?.id,
        item.name,
        activeMatrix.rows,
        activeRgps
      );
      setSelectedMatrixRows(new Set(pendingList));
      if (closedList.length > 0) {
        setRgpColorLockPopup({
          type: pendingList.length === 0 ? 'all_closed' : 'partial_closed',
          lotNo: searchLotNo.trim() || searchedDesign?.id,
          bomName: item.name,
          closedColors: closedList,
          pendingColors: pendingList
        });
      } else {
        setRgpColorLockPopup(null);
      }
    }

    const detailNum = parseFloat(item.detail);
    if (!isNaN(detailNum) && detailNum > 0) {
      setQtyPerPiece(String(detailNum));
    } else {
      setQtyPerPiece("1");
    }

    // Map UOM
    if (item.name.toLowerCase().includes("zip")) {
      setItemUom("PCS");
    } else if (item.name.toLowerCase().includes("button")) {
      setItemUom("PCS");
    } else {
      setItemUom("PCS");
    }
    setFlatDescription(item.description || item.name || "");
    setFlatQuantity("");
  }

  const handleAddMatrixRowsToRgp = () => {
    if (!searchedDesign || !selectedBomItem) return;

    if (useMatrix) {
      if (selectedMatrixRows.size === 0) {
        alert("Please select at least one color row from the matrix table.");
        return;
      }
      const anyInvalid = Array.from(selectedMatrixRows).some(color => {
        const rowMultiplier = rowPerPiece[color] !== undefined && rowPerPiece[color] !== ""
          ? parseFloat(rowPerPiece[color])
          : parseFloat(qtyPerPiece) || 0;
        return isNaN(rowMultiplier) || rowMultiplier <= 0;
      });
      if (anyInvalid) {
        alert("Please enter a valid Per Piece quantity (> 0) for all selected rows.");
        return;
      }
    }

    const rowsToAdd = [];

    if (useMatrix && searchedMatrix && searchedMatrix.rows && searchedMatrix.rows.length > 0) {
      const { closedMap } = rgpMode === "automatic"
        ? getClosedColorsForBom(searchedDesign?.id || searchLotNo.trim(), selectedBomItem?.name, searchedMatrix.rows, lotExistingRgps)
        : { closedMap: new Map() };

      searchedMatrix.rows.forEach(row => {
        if (closedMap.has(String(row.color || '').trim().toUpperCase())) return;
        if (selectedMatrixRows.has(row.color)) {
          const rowMultiplier = rowPerPiece[row.color] !== undefined && rowPerPiece[row.color] !== ""
            ? parseFloat(rowPerPiece[row.color])
            : parseFloat(qtyPerPiece) || 0;
          const qty = (row.totalPcs || 0) * (rowMultiplier || 0);
          if (qty > 0) {
            let desc = selectedBomItem.name || flatDescription || "Item";
            if (showDescriptionColumn) {
              if (rowDescriptions[row.color] !== undefined && String(rowDescriptions[row.color]).trim()) {
                desc = String(rowDescriptions[row.color]).trim();
              } else if (commonDescription && commonDescription.trim()) {
                desc = commonDescription.trim();
              }
            }
            rowsToAdd.push({
              lotNo: searchedDesign.id,
              color: row.color,
              cuttingPcs: row.totalPcs,
              perPiece: rowMultiplier,
              itemDesc: `${desc} - ${row.color} (${row.totalPcs} cut pcs x ${rowMultiplier}/pc)`,
              qty1: String(qty),
              qty2: itemBags || "0",
              uom: itemUom || "PCS",
              department: itemDepartment || form.department || "Stitching",
              purpose: form.purpose || "Stitching",
              isWithoutBom: rgpMode === "without_bom"
            });
          }
        }
      });
    } else {
      const qty = parseFloat(flatQuantity) || 0;
      if (qty <= 0) {
        alert("Please enter a valid manual quantity (> 0).");
        return;
      }
      rowsToAdd.push({
        lotNo: searchedDesign.id,
        itemDesc: `${selectedBomItem.name} ${flatDescription ? '- ' + flatDescription : ''}`.trim(),
        qty1: String(qty),
        qty2: itemBags || "0",
        uom: itemUom || "PCS",
        department: itemDepartment || form.department || "Stitching",
        purpose: form.purpose || "Stitching",
        isWithoutBom: rgpMode === "without_bom"
      });
    }

    if (rowsToAdd.length === 0) {
      alert("No items were generated. Make sure you selected at least one color row with pieces.");
      return;
    }

    setForm(f => {
      let currentEntries = [...(f.entries || [])];
      if (currentEntries.length === 1 && !currentEntries[0].lotNo && !currentEntries[0].itemDesc) {
        currentEntries = [];
      }
      return {
        ...f,
        entries: [...currentEntries, ...rowsToAdd]
      };
    });

    if (rgpMode === "without_bom") {
      setSelectedBomItem({
        name: "Elastic",
        description: "",
        detail: "1",
        isWithoutBom: true
      });
    } else {
      setSelectedBomItem(null);
    }
    setFlatQuantity("");
    setFlatDescription("");
    setWizardStep(3);
  };

  const handleAddCustomItem = () => {
    if (manualLotCuttingInfo?.loading) {
      alert("Please wait until complete lot details and existing RGPs are fetched.");
      return;
    }
    if (!customItemDesc.trim()) {
      alert("Please enter a description for the custom item.");
      return;
    }
    const qty = parseFloat(customItemQty) || 0;
    if (qty <= 0) {
      alert("Please enter a valid quantity (> 0).");
      return;
    }
    if (!customItemUom) {
      alert("Please select a UOM.");
      return;
    }
    if (!customItemDept) {
      alert("Please select a Department.");
      return;
    }
    if (!customItemPurpose.trim()) {
      alert("Please enter a Purpose.");
      return;
    }

    const newEntry = {
      lotNo: customItemLot.trim() || "N/A",
      itemDesc: customItemDesc.trim(),
      qty1: String(qty),
      qty2: customItemBags || "0",
      uom: customItemUom,
      department: customItemDept,
      purpose: customItemPurpose.trim()
    };

    setForm(f => {
      let currentEntries = [...(f.entries || [])];
      if (currentEntries.length === 1 && !currentEntries[0].lotNo && !currentEntries[0].itemDesc) {
        currentEntries = [];
      }
      return {
        ...f,
        entries: [...currentEntries, newEntry]
      };
    });

    setCustomItemDesc("");
    setCustomItemQty("");
    setCustomItemBags("0");
  };

  useEffect(() => {
    if (selectedBomItem) {
      setItemDepartment("Stitching");
      setItemUom("PCS");
      setItemBags("0");
    }
  }, [selectedBomItem]);

  const removeRow = (idx) =>
    setForm((f) => {
      const entries = [...(f.entries || [])];
      entries.splice(idx, 1);
      return { ...f, entries };
    });

  const required = ["date", "vendor", "expectedReturnDate", "preparedBy", "authorizedBy"];

  const validate = () => {
    const e = {};
    required.forEach((k) => {
      let value = form[k];
      if (k === "preparedBy" && isPreparedByCustom) value = preparedByCustomValue;
      if (k === "authorizedBy" && isAuthorizedByCustom) value = authorizedByCustomValue;
      if (!String(value ?? "").trim()) e[k] = "Required";
    });

    const entries = form.entries || [];
    if (!entries.length) {
      e.entries = "At least one item row is required";
    } else {
      const rowErrs = entries.map((row) => {
        const re = {};
        const q1 = Number(row.qty1);
        const hasQ = (Number.isFinite(q1) && q1 > 0);
        if (!row.itemDesc && !row.lotNo) re.itemDesc = "Add Description or Lot No.";
        if (!row.uom) re.uom = "UOM required";
        if (!row.department) re.department = "Department required";
        if (!String(row.purpose || "").trim()) re.purpose = "Purpose required";
        if (!hasQ) re.qty = "Qty1 must be > 0";
        return re;
      });
      if (rowErrs.some((re) => Object.keys(re).length)) e.entries = rowErrs;
    }

    if (form.expectedReturnDate && form.date && form.expectedReturnDate < form.date)
      e.expectedReturnDate = "Cannot be before Issue Date";

    setErrors(e);
    return Object.keys(e).length === 0;
  };

  const silentRefresh = () => {
    handleReset();
    setSubmissionComplete(false);
    setShowPreview(false);
    setTimeout(() => {
      fetchNextRgpNo().catch(() => {});
      fetchAllRgpHistory().catch(() => {});
    }, 150);
  };

  useEffect(() => {
    const checkForBackup = () => {
      const keys = Object.keys(sessionStorage);
      const backupKey = keys.find(key => key.startsWith('rgp_form_backup_'));
      if (backupKey) {
        try {
          const backup = JSON.parse(sessionStorage.getItem(backupKey));
          if (backup) {
            setForm(backup.form);
            setCustomRgpType(backup.customRgpType);
            setCustomDepartments(backup.customDepartments);
            setCustomUoms(backup.customUoms);
            setIsPreparedByCustom(backup.isPreparedByCustom);
            setIsAuthorizedByCustom(backup.isAuthorizedByCustom);
            setPreparedByCustomValue(backup.preparedByCustomValue);
            setAuthorizedByCustomValue(backup.authorizedByCustomValue);
            setTimeout(() => alert("✅ Form submitted successfully! Data has been restored."), 500);
            sessionStorage.removeItem(backupKey);
          }
        } catch (error) {
          console.error("Failed to restore backup:", error);
          sessionStorage.removeItem(backupKey);
        }
      }
    };
    checkForBackup();
  }, []);

  const handlePreview = (e) => {
    e.preventDefault();
    if (!validate()) {
      alert("❌ Form is incomplete! Please check for missing fields and ensure you added at least one item row before previewing.");
      return;
    }
    setShowPreview(true);
  };

  const handleFinalSubmit = async () => {
    if (submitting) return;

    if (!validate()) {
      alert("❌ Form is incomplete! Please fill in all required fields and ensure you added at least one item row before saving.");
      return;
    }

    const first = (form.entries || [])[0] || {};
    const legacyQty = (Number(first.qty1) || 0) || "";
    const activeRgpType = (rgpMode === "automatic" || rgpMode === "without_bom") && selectedBomItem ? selectedBomItem.name : form.rgpType;
    const rgpTypeFinal = activeRgpType === "Other" ? customRgpType.trim() : activeRgpType;

    // Get final Prepared By and Authorized By values
    const finalPreparedBy = isPreparedByCustom ? preparedByCustomValue : form.preparedBy;
    const finalAuthorizedBy = isAuthorizedByCustom ? authorizedByCustomValue : form.authorizedBy;

    const isWithoutBomMode = rgpMode === "without_bom" || (form.entries || []).some(e => e.isWithoutBom);
    const isManualMode = !isWithoutBomMode && (rgpMode === "manual" || !selectedBomItem || (form.entries || []).some(e => {
      const lot = String(e.lotNo || "").trim().toUpperCase();
      return !lot || lot === "N/A" || lot === "NA" || lot === "MANUAL" || e.isManual;
    }));

    const payload = {
      rgpMode: rgpMode,
      isWithoutBom: isWithoutBomMode,
      isManual: isManualMode,
      date: form.date,
      vendor: form.vendor,
      rgpType: rgpTypeFinal,
      department: first.department || "",
      purpose: first.purpose || "",
      itemDesc: first.itemDesc || "",
      qty: legacyQty,
      uom: first.uom || "",
      entries: (form.entries || []).map((r) => ({
        lotNo: r.lotNo || "",
        itemDesc: r.itemDesc || "",
        qty1: r.qty1 ? Number(r.qty1) : "",
        qty2: r.qty2 ? Number(r.qty2) : "",
        uom: r.uom || "",
        department: r.department || "",
        purpose: r.purpose || "",
        isWithoutBom: isWithoutBomMode || r.isWithoutBom,
        isManual: !isWithoutBomMode && (!r.lotNo || String(r.lotNo).trim() === '' || String(r.lotNo).toUpperCase() === 'N/A' || isManualMode)
      })),
      expectedReturnDate: form.expectedReturnDate,
      vehicleNo: form.vehicleNo,
      preparedBy: finalPreparedBy,
      authorizedBy: finalAuthorizedBy,
      remarks: form.remarks,
      createdAt: new Date().toISOString(),
      meta: {
        poNumber: form.rgpNo && form.rgpNo !== "(auto)" ? form.rgpNo : "RGP-" + String(new Date().getTime()).slice(-6),
        rgpNo: form.rgpNo && form.rgpNo !== "(auto)" ? form.rgpNo : "RGP-" + String(new Date().getTime()).slice(-6)
      }
    };

    const saveRgpToDatabase = async (rgpNoVal) => {
      try {
        const finalPayload = { ...payload, rgpNo: rgpNoVal };
        const response = await fetch(`${getBackendUrl()}/api/rgp`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(finalPayload)
        });
        if (!response.ok) {
          console.error("Failed to save RGP to rgp database:", await response.text());
        }
      } catch (err) {
        console.error("Failed to save RGP to rgp database:", err);
      }
    };

    setSubmitting(true);

    try {
      const localRgpNo = form.rgpNo && form.rgpNo !== "(auto)" ? form.rgpNo : "RGP-" + String(new Date().getTime()).slice(-6);

      if (localRgpNo.startsWith("RGP-")) {
        const parts = localRgpNo.split("-");
        const seq = parseInt(parts[parts.length - 1], 10);
        if (!isNaN(seq)) {
          localStorage.setItem("gpdms_last_rgp_seq", String(seq));
        }
      }

      let assignedRgpNo = localRgpNo;

      // Optional Google Sheet sync (with safe error handling so it never blocks RGP creation)
      if (WEB_APP_URL && WEB_APP_URL.includes("/exec")) {
        try {
          console.log("Submitting payload to Google Sheet Web App:", WEB_APP_URL);
          const sheetPayload = {
            ...payload,
            rgpNo: localRgpNo,
            meta: {
              poNumber: localRgpNo,
              rgpNo: localRgpNo
            }
          };
          const res = await fetch(WEB_APP_URL, {
            method: "POST",
            headers: { "Content-Type": "application/x-www-form-urlencoded;charset=UTF-8", "Accept": "application/json" },
            body: "data=" + encodeURIComponent(JSON.stringify(sheetPayload)),
          });

          if (res.ok) {
            const text = await res.text();
            try {
              const json = JSON.parse(text);
              if (json && json.ok && json.rgpNo) {
                assignedRgpNo = json.rgpNo;
              }
            } catch (_) { }
          }
        } catch (sheetErr) {
          console.warn("Google Sheet sync warning (continuing with local creation):", sheetErr.message);
        }
      }

      const payloadWithNo = {
        ...payload,
        rgpNo: assignedRgpNo,
        meta: {
          poNumber: assignedRgpNo,
          rgpNo: assignedRgpNo
        }
      };

      // 1. Save RGP number to scans database and dedicated rgp table
      await saveRgpToDatabase(assignedRgpNo);

      // 2. Generate URLs and QR codes
      let localSystemUrl = `${window.location.origin}/`;
      const isLocalHostOrIP =
        window.location.hostname === 'localhost' ||
        window.location.hostname === '127.0.0.1' ||
        window.location.hostname.startsWith('192.168.') ||
        window.location.hostname.startsWith('10.') ||
        window.location.hostname.startsWith('172.');

      if (isLocalHostOrIP) {
        let serverIp = window.location.hostname;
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
        localSystemUrl = `http://${serverIp}${port}/`;
      }

      const entryUrl = `${localSystemUrl}?action=rgpEntryForm&rgp=${encodeURIComponent(assignedRgpNo)}`;
      const returnUrl = `${localSystemUrl}?action=rgpReturnForm&rgp=${encodeURIComponent(assignedRgpNo)}`;
      const gateUrl = `${localSystemUrl}?action=gateForm&rgp=${encodeURIComponent(assignedRgpNo)}`;

      let entryQR, returnQR, gateQR;
      try { entryQR = await generateQRCode(entryUrl); } catch (qrError) { console.error("Failed to generate entry QR:", qrError); }
      try { returnQR = await generateQRCode(returnUrl); } catch (qrError) { console.error("Failed to generate return QR:", qrError); }
      try { gateQR = await generateQRCode(gateUrl); } catch (qrError) { console.error("Failed to generate gate QR:", qrError); }

      let entryQRDataUrl = entryQR, returnQRDataUrl = returnQR, gateQRDataUrl = gateQR;
      if (entryQR && entryQR.startsWith('blob:')) { try { entryQRDataUrl = await toDataURL(entryQR); } catch (error) { console.warn("Failed to convert entry QR to data URL:", error); } }
      if (returnQR && returnQR.startsWith('blob:')) { try { returnQRDataUrl = await toDataURL(returnQR); } catch (error) { console.warn("Failed to convert return QR to data URL:", error); } }
      if (gateQR && gateQR.startsWith('blob:')) { try { gateQRDataUrl = await toDataURL(gateQR); } catch (error) { console.warn("Failed to convert gate QR to data URL:", error); } }

      setForm((f) => ({ ...f, rgpNo: assignedRgpNo }));
      if (onSubmit) onSubmit(payloadWithNo);

      // 3. Generate and download PDF
      const pdfDoc = generateRgpPDF({ payload: payloadWithNo, options: { qrEntryImage: entryQRDataUrl, qrReturnImage: returnQRDataUrl, qrGateImage: gateQRDataUrl } });
      const safeNo = assignedRgpNo.replace(/[^\w\-]+/g, "-");
      pdfDoc.save(`RGP-${safeNo}.pdf`);

      setShowPreview(false);
      alert(`✅ RGP Created Successfully!\nRGP No: ${assignedRgpNo}\nPDF has been downloaded.`);
      setSubmitting(false);
      silentRefresh();

    } catch (err) {
      console.error("Submit error:", err);
      alert(`❌ Error creating RGP: ${err.message}`);
      setSubmitting(false);
    }
  };

  const handleReset = () => {
    setForm({
      rgpNo: "(auto)",
      date: toYMD(today),
      vendor: "",
      rgpType: "Fabric",
      department: "",
      purpose: "",
      itemDesc: "",
      qty: "",
      uom: "",
      entries: [],
      expectedReturnDate: "",
      vehicleNo: "",
      preparedBy: "",
      authorizedBy: "",
      remarks: "",
    });
    setErrors({});
    setCustomRgpType("");
    setCustomDepartments({});
    setCustomUoms({});
    setIsPreparedByCustom(false);
    setIsAuthorizedByCustom(false);
    setPreparedByCustomValue("");
    setAuthorizedByCustomValue("");

    // Reset wizard states
    setWizardStep(1);
    setSearchLotNo("");
    setSearchedDesign(null);
    setSearchedMatrix(null);
    setSelectedBomItem(null);
  };

  const handleBack = () => {
    if (typeof onBack === "function") return onBack();
    if (window.history.length > 1) window.history.back();
    else window.location.href = "/";
  };

  const handlePreparedByChange = (e) => {
    const value = e.target.value;
    if (value === "custom") {
      setIsPreparedByCustom(true);
      update("preparedBy", "");
    } else {
      setIsPreparedByCustom(false);
      update("preparedBy", value);
      setPreparedByCustomValue("");
    }
  };

  const handleAuthorizedByChange = (e) => {
    const value = e.target.value;
    if (value === "custom") {
      setIsAuthorizedByCustom(true);
      update("authorizedBy", "");
    } else {
      setIsAuthorizedByCustom(false);
      update("authorizedBy", value);
      setAuthorizedByCustomValue("");
    }
  };

  // Calculate total quantity for display
  const totalQuantity = (form.entries || []).reduce((sum, entry) => sum + (Number(entry.qty1) || 0), 0);

  const renderLotExistingRgpsBanner = (rgpsList = [], targetLotNo = '') => {
    if (!targetLotNo || !Array.isArray(rgpsList) || rgpsList.length === 0) return null;

    const activeRgpsList = rgpsList.filter((rgp) => {
      const rgpNoLower = String(rgp?.rgpNo || '').trim().toLowerCase();
      const statusLower = String(rgp?.status || '').trim().toLowerCase();
      if (!rgpNoLower || statusLower === 'cancelled' || statusLower === 'canceled') return false;
      if (cancelledRgpNos.has(rgpNoLower)) return false;
      return true;
    });
    if (activeRgpsList.length === 0) return null;

    const cleanLotLower = String(targetLotNo).trim().toLowerCase();
    return (
      <div style={{
        marginBottom: '16px',
        background: '#ffffff',
        border: '1.5px solid #93c5fd',
        borderRadius: '12px',
        padding: showLotExistingRgps ? '14px 18px' : '10px 18px',
        boxShadow: '0 3px 10px rgba(11, 29, 81, 0.06)'
      }}>
        <div style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '8px',
          marginBottom: showLotExistingRgps ? '12px' : '0',
          paddingBottom: showLotExistingRgps ? '10px' : '0',
          borderBottom: showLotExistingRgps ? '1px solid #dbeafe' : 'none'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '14px', fontWeight: '800', color: '#0b1d51' }}>
              Already Created RGPs for Lot #{targetLotNo}
            </span>
            <span style={{
              fontSize: '11px',
              fontWeight: '800',
              background: '#fef3c7',
              color: '#9a3412',
              border: '1px solid #fde68a',
              padding: '2px 9px',
              borderRadius: '999px'
            }}>
              {activeRgpsList.length} RGP{activeRgpsList.length > 1 ? 's' : ''} Found
            </span>
          </div>

          <button
            type="button"
            onClick={() => setShowLotExistingRgps(prev => !prev)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '5px',
              padding: '4px 10px',
              borderRadius: '7px',
              border: '1.5px solid #1e3a8a',
              background: showLotExistingRgps ? '#eff6ff' : '#1e3a8a',
              color: showLotExistingRgps ? '#1e3a8a' : '#ffffff',
              fontSize: '11.5px',
              fontWeight: '800',
              cursor: 'pointer'
            }}
          >
            {showLotExistingRgps ? <EyeOff size={13} /> : <Eye size={13} />}
            <span>{showLotExistingRgps ? 'Hide' : `Show (${activeRgpsList.length})`}</span>
          </button>
        </div>

        {showLotExistingRgps && (
          <div style={{ overflowX: 'auto', border: '1px solid #dbeafe', borderRadius: '8px' }}>
            <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '12px' }}>
              <thead>
                <tr style={{ background: '#0b1d51', color: '#ffffff', fontSize: '11px', textTransform: 'uppercase' }}>
                  <th style={{ padding: '7px 10px' }}>RGP No</th>
                  <th style={{ padding: '7px 10px' }}>Date</th>
                  <th style={{ padding: '7px 10px' }}>Vendor / Party</th>
                  <th style={{ padding: '7px 10px' }}>Type</th>
                  <th style={{ padding: '7px 10px' }}>Items for Lot #{targetLotNo}</th>
                  <th style={{ padding: '7px 10px', textAlign: 'right' }}>Total Qty</th>
                  <th style={{ padding: '7px 10px' }}>Status</th>
                </tr>
              </thead>
              <tbody>
                {activeRgpsList.map((rgp, idx) => {
                  const lotEntries = (Array.isArray(rgp.entries) ? rgp.entries : []).filter(
                    e => String(e.lotNo || '').trim().toLowerCase() === cleanLotLower
                  );
                  const displayEntries = lotEntries.length > 0 ? lotEntries : (Array.isArray(rgp.entries) ? rgp.entries : []);
                  const lotQty = displayEntries.reduce((s, e) => s + (Number(e.qty) || 0), 0);
                  return (
                    <tr key={rgp.rgpNo || idx} style={{ background: idx % 2 === 0 ? '#ffffff' : '#f8fbff', borderBottom: '1px solid #e2e8f0' }}>
                      <td style={{ padding: '7px 10px', fontWeight: '800', color: '#1e3a8a', whiteSpace: 'nowrap' }}>
                        {rgp.rgpNo}
                      </td>
                      <td style={{ padding: '7px 10px', color: '#334155', whiteSpace: 'nowrap' }}>
                        {rgp.date || '—'}
                      </td>
                      <td style={{ padding: '7px 10px', fontWeight: '700', color: '#0f172a' }}>
                        {rgp.vendor || rgp.vendorName || '—'}
                      </td>
                      <td style={{ padding: '7px 10px', whiteSpace: 'nowrap' }}>
                        <span style={{ padding: '2px 7px', borderRadius: '5px', background: '#eff6ff', border: '1px solid #bfdbfe', color: '#1d4ed8', fontSize: '10.5px', fontWeight: '700' }}>
                          {rgp.rgpType || rgp.purpose || 'RGP'}
                        </span>
                      </td>
                      <td style={{ padding: '7px 10px', color: '#334155' }}>
                        {displayEntries.map(e => `${e.description || e.bomName || 'Item'}${e.color ? ` (${e.color})` : ''}: ${Number(e.qty || 0)} ${e.uom || 'PCS'}`).join(' • ') || '—'}
                      </td>
                      <td style={{ padding: '7px 10px', textAlign: 'right', fontWeight: '800', color: '#0b1d51', whiteSpace: 'nowrap' }}>
                        {lotQty.toLocaleString()}
                      </td>
                      <td style={{ padding: '7px 10px', whiteSpace: 'nowrap' }}>
                        <span style={{ padding: '2px 8px', borderRadius: '999px', background: '#fef3c7', color: '#b45309', fontSize: '10.5px', fontWeight: '700' }}>
                          {rgp.status || 'Dispatched'}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    );
  };

  const renderTopRgpBanner = ({ showBackToMatrix = false } = {}) => (
    <div style={{ marginBottom: '20px' }}>
      <div style={{
        display: 'flex',
        flexWrap: 'wrap',
        alignItems: 'center',
        justifyContent: 'space-between',
        gap: '14px',
        padding: '14px 20px',
        borderRadius: '14px',
        background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 58%, #1d4ed8 100%)',
        color: '#ffffff',
        boxShadow: '0 8px 22px rgba(30, 58, 138, 0.22)',
        border: '1px solid rgba(147, 197, 253, 0.28)'
      }}>
        {/* Left: Back button (if wizard step 3) + RGP No + Issue Date */}
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '16px' }}>
          {showBackToMatrix && (
            <button
              type="button"
              onClick={() => { setWizardStep(2); }}
              style={{
                padding: '8px 14px',
                borderRadius: '9px',
                border: '1px solid rgba(255,255,255,0.28)',
                background: 'rgba(255,255,255,0.12)',
                color: '#ffffff',
                fontSize: '12.5px',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              ← Back to Matrix
            </button>
          )}

          {/* RGP Number Display */}
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '10px',
            padding: '6px 14px',
            borderRadius: '10px',
            background: 'rgba(255, 255, 255, 0.14)',
            border: '1px solid rgba(255, 255, 255, 0.24)'
          }}>
            <span style={{ fontSize: '11px', fontWeight: '700', letterSpacing: '0.08em', textTransform: 'uppercase', color: '#bfdbfe' }}>
              RGP NO.
            </span>
            <span style={{ fontSize: '1.05rem', fontWeight: '800', letterSpacing: '0.03em', color: '#ffffff' }}>
              {form.rgpNo}
            </span>
          </div>

          {/* Issue Date Picker */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <label style={{ fontSize: '11.5px', fontWeight: '700', letterSpacing: '0.06em', textTransform: 'uppercase', color: '#bfdbfe', whiteSpace: 'nowrap' }}>
              Issue Date *
            </label>
            <input
              type="date"
              value={form.date}
              onChange={(e) => update("date", e.target.value)}
              style={{
                height: '36px',
                padding: '0 12px',
                borderRadius: '9px',
                border: errors.date ? '2px solid #f87171' : '1px solid rgba(255,255,255,0.35)',
                backgroundColor: '#ffffff',
                color: '#0f172a',
                fontSize: '13px',
                fontWeight: '700',
                outline: 'none',
                cursor: 'pointer'
              }}
            />
          </div>
        </div>

        {/* Right: Prefill Toggle Button */}
        <button
          type="button"
          onClick={() => setShowPrefillPanel((prev) => !prev)}
          style={{
            height: '38px',
            padding: '0 16px',
            borderRadius: '10px',
            border: showPrefillPanel ? '1.5px solid #93c5fd' : '1.5px solid rgba(255,255,255,0.38)',
            background: showPrefillPanel ? '#ffffff' : 'rgba(255,255,255,0.16)',
            color: showPrefillPanel ? '#1e3a8a' : '#ffffff',
            fontSize: '13px',
            fontWeight: '800',
            cursor: 'pointer',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '8px',
            boxShadow: '0 2px 8px rgba(0,0,0,0.12)',
            transition: 'all 0.15s ease'
          }}
        >
          <Emoji size={15} mr={0}>{showPrefillPanel ? '✕' : '🔄'}</Emoji>
          <span>{showPrefillPanel ? 'Close Prefill' : 'Prefill Details'}</span>
        </button>
      </div>

      {errors.date && (
        <div style={{ color: '#dc2626', fontSize: '12px', fontWeight: '600', marginTop: '6px', paddingLeft: '4px' }}>
          ⚠️ {errors.date}
        </div>
      )}

      {/* Expandable Prefill Panel */}
      {showPrefillPanel && (
        <div style={{
          marginTop: '12px',
          backgroundColor: '#eff6ff',
          border: '1.5px solid #bfdbfe',
          borderRadius: '12px',
          padding: '14px 18px',
          boxShadow: '0 6px 18px rgba(30, 64, 175, 0.08)'
        }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '8px', marginBottom: '12px' }}>
            <div style={{ display: 'flex', alignItems: 'center' }}>
              <Emoji size={17} mr={8}>🔄</Emoji>
              <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: '800', color: '#1e40af' }}>
                Prefill Details from Previous RGP or PO
              </h4>
            </div>
            <span style={{ fontSize: '0.78rem', color: '#2563eb', fontWeight: '500' }}>
              Copy vendor, authorization &amp; item details to avoid manual typing.
            </span>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '12px' }}>
            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input
                  value={oldRgpSearch}
                  onChange={(e) => setOldRgpSearch(e.target.value)}
                  placeholder="Old RGP (e.g. RGP-000001)"
                  style={{
                    flex: 1,
                    minWidth: 0,
                    height: '38px',
                    boxSizing: 'border-box',
                    padding: '0 12px',
                    borderRadius: '8px',
                    border: '1.5px solid #93c5fd',
                    fontSize: '13px',
                    outline: 'none',
                    backgroundColor: '#ffffff',
                    color: '#0f172a'
                  }}
                />
                <button
                  type="button"
                  onClick={handleFetchOldRgpDetails}
                  disabled={fetchingOldRgp}
                  style={{
                    height: '38px',
                    padding: '0 14px',
                    background: 'linear-gradient(135deg, #2563eb 0%, #1e40af 100%)',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    fontWeight: '700',
                    fontSize: '12.5px',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    flexShrink: 0
                  }}
                >
                  {fetchingOldRgp ? "Loading..." : "Prefill RGP"}
                </button>
              </div>
              {oldRgpError && (
                <div style={{ color: '#dc2626', fontSize: '12px', marginTop: '6px', fontWeight: '500' }}>
                  ⚠️ {oldRgpError}
                </div>
              )}
            </div>

            <div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <input
                  value={oldPoSearch}
                  onChange={(e) => setOldPoSearch(e.target.value)}
                  placeholder="PO # (e.g. PO-83425)"
                  style={{
                    flex: 1,
                    minWidth: 0,
                    height: '38px',
                    boxSizing: 'border-box',
                    padding: '0 12px',
                    borderRadius: '8px',
                    border: '1.5px solid #93c5fd',
                    fontSize: '13px',
                    outline: 'none',
                    backgroundColor: '#ffffff',
                    color: '#0f172a'
                  }}
                />
                <button
                  type="button"
                  onClick={handleFetchOldPoDetails}
                  disabled={fetchingOldPo}
                  style={{
                    height: '38px',
                    padding: '0 14px',
                    background: 'linear-gradient(135deg, #2563eb 0%, #1e40af 100%)',
                    color: '#ffffff',
                    border: 'none',
                    borderRadius: '8px',
                    fontWeight: '700',
                    fontSize: '12.5px',
                    cursor: 'pointer',
                    whiteSpace: 'nowrap',
                    flexShrink: 0
                  }}
                >
                  {fetchingOldPo ? "Loading..." : "Prefill PO"}
                </button>
              </div>
              {oldPoError && (
                <div style={{ color: '#dc2626', fontSize: '12px', marginTop: '6px', fontWeight: '500' }}>
                  ⚠️ {oldPoError}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );

  const renderLeftColumnDetails = () => (
    <>
      {/* Issue Details Section */}
      <div style={styles.section}>
        <div style={styles.sectionHeader}>
          <Emoji size={18} mr={8}>📌</Emoji>
          <h3 style={styles.sectionTitle}>Issue Details</h3>
          <span style={styles.requiredBadge}>Required</span>
        </div>
        <div style={styles.formGrid}>
          <div style={styles.formGroup}>
            <label style={styles.label}>Vendor / Party <span style={styles.requiredStar}>*</span></label>
            <input value={form.vendor} onChange={(e) => update("vendor", e.target.value)} placeholder="Enter vendor or party name" style={errors.vendor ? styles.inputError : styles.input} />
            {errors.vendor && <span style={styles.errorText}>{errors.vendor}</span>}
          </div>
          <div style={styles.formGroup}>
            <label style={styles.label}>Expected Return Date <span style={styles.requiredStar}>*</span></label>
            <input type="date" value={form.expectedReturnDate} onChange={(e) => update("expectedReturnDate", e.target.value)} style={errors.expectedReturnDate ? styles.inputError : styles.input} />
            {errors.expectedReturnDate && <span style={styles.errorText}>{errors.expectedReturnDate}</span>}
          </div>
          <div style={styles.formGroup}>
            <label style={styles.label}>Vehicle Number</label>
            <input value={form.vehicleNo} onChange={(e) => update("vehicleNo", e.target.value)} placeholder="Optional - Vehicle registration" style={styles.input} />
          </div>
        </div>
      </div>

      {/* Authorization Section */}
      <div style={styles.section}>
        <div style={styles.sectionHeader}>
          <Emoji size={18} mr={8}>✍️</Emoji>
          <h3 style={styles.sectionTitle}>Authorization</h3>
          <span style={styles.requiredBadge}>Required</span>
        </div>
        <div style={styles.formGrid}>
          <div style={styles.formGroup}>
            <label style={styles.label}>Prepared By <span style={styles.requiredStar}>*</span></label>
            <SmartSelectWithManual
              value={form.preparedBy}
              onChange={(val) => {
                update("preparedBy", val);
                setIsPreparedByCustom(false);
                setPreparedByCustomValue("");
              }}
              options={PREPARED_BY_OPTIONS}
              placeholder="Select Preparer or + Manual Entry"
              manualPlaceholder="Type name & designation..."
              manualLabel="+ Manual Entry (Preparer)"
              localStorageKey="rgp_prepared_by_options"
              icon="user"
              theme="blue"
              required={true}
            />
            {errors.preparedBy && <span style={styles.errorText}>{errors.preparedBy}</span>}
          </div>
          <div style={styles.formGroup}>
            <label style={styles.label}>Authorized By <span style={styles.requiredStar}>*</span></label>
            <SmartSelectWithManual
              value={form.authorizedBy}
              onChange={(val) => {
                update("authorizedBy", val);
                setIsAuthorizedByCustom(false);
                setAuthorizedByCustomValue("");
              }}
              options={AUTHORIZED_BY_OPTIONS}
              placeholder="Select Authorizer or + Manual Entry"
              manualPlaceholder="Type name & designation..."
              manualLabel="+ Manual Entry (Authorizer)"
              localStorageKey="rgp_authorized_by_options"
              icon="shield"
              theme="blue"
              required={true}
            />
            {errors.authorizedBy && <span style={styles.errorText}>{errors.authorizedBy}</span>}
          </div>
        </div>
      </div>

      {/* Remarks Section */}
      <div style={styles.section}>
        <div style={styles.sectionHeader}>
          <Emoji size={18} mr={8}>💬</Emoji>
          <h3 style={styles.sectionTitle}>Remarks</h3>
        </div>
        <textarea value={form.remarks} onChange={(e) => update("remarks", e.target.value)} placeholder="Additional remarks or special instructions..." style={styles.textarea} rows="3" />
      </div>
    </>
  );

  // Render Helper: Add custom item form card
  const renderCustomItemCard = () => {
    const isManualLotFetching = Boolean(manualLotCuttingInfo?.loading);
    return (
    <div style={styles.section}>
      <div style={{ ...styles.sectionHeader, flexWrap: 'wrap', gap: '10px' }}>
        <Emoji size={18} mr={8}>🔧</Emoji>
        <h3 style={styles.sectionTitle}>Add Custom Item (Manual)</h3>
        {manualLotCuttingInfo && (
          manualLotCuttingInfo.loading ? (
            <span style={{
              fontSize: '0.8rem',
              fontWeight: '800',
              color: '#0b1d51',
              backgroundColor: '#eff6ff',
              border: '1.5px solid #93c5fd',
              padding: '5px 14px',
              borderRadius: '999px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '8px'
            }}>
              <span style={{
                width: '13px',
                height: '13px',
                borderRadius: '50%',
                border: '2px solid #bfdbfe',
                borderTopColor: '#0b1d51',
                animation: 'spin 0.8s linear infinite',
                display: 'inline-block'
              }} />
              <span>Fetching Lot #{manualLotCuttingInfo.lotNo} details &amp; existing RGPs...</span>
            </span>
          ) : manualLotCuttingInfo.notFound ? (
            <span style={{
              fontSize: '0.78rem',
              fontWeight: '700',
              color: '#b45309',
              backgroundColor: '#fffbeb',
              border: '1px solid #fde68a',
              padding: '4px 12px',
              borderRadius: '999px'
            }}>
              Lot #{manualLotCuttingInfo.lotNo}: Not Found
            </span>
          ) : (
            <span style={{
              fontSize: '0.82rem',
              fontWeight: '800',
              color: '#065f46',
              backgroundColor: '#ecfdf5',
              border: '1.5px solid #6ee7b7',
              padding: '5px 14px',
              borderRadius: '999px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px'
            }}>
              <span>✂️ Lot #{manualLotCuttingInfo.lotNo}</span>
              <span>•</span>
              <span>Cutting Qty: {Number(manualLotCuttingInfo.cuttingQty || 0).toLocaleString()} Pcs</span>
            </span>
          )
        )}
      </div>
      <div style={{ ...styles.matrixFormGrid, opacity: isManualLotFetching ? 0.65 : 1, transition: 'opacity 0.15s ease' }}>
        <div style={styles.formGroupCompact}>
          <label style={styles.labelCompact}>Lot Number (Optional)</label>
          <input
            value={customItemLot}
            onChange={(e) => setCustomItemLot(e.target.value)}
            placeholder="e.g. 11028"
            style={styles.inputCompact}
          />
        </div>
        <div style={styles.formGroupCompact}>
          <label style={styles.labelCompact}>Description <span style={styles.requiredStar}>*</span></label>
          <input
            value={customItemDesc}
            onChange={(e) => setCustomItemDesc(e.target.value)}
            disabled={isManualLotFetching}
            placeholder={isManualLotFetching ? "Waiting for lot data..." : "Item description & details"}
            style={styles.inputCompact}
          />
        </div>
        <div style={styles.formGroupCompact}>
          <label style={styles.labelCompact}>Quantity <span style={styles.requiredStar}>*</span></label>
          <input
            type="number"
            min="0"
            step="0.01"
            value={customItemQty}
            onChange={(e) => setCustomItemQty(e.target.value)}
            disabled={isManualLotFetching}
            placeholder="0.00"
            style={styles.inputCompact}
          />
        </div>
        <div style={styles.formGroupCompact}>
          <label style={styles.labelCompact}>UOM <span style={styles.requiredStar}>*</span></label>
          <select value={customItemUom} onChange={(e) => setCustomItemUom(e.target.value)} disabled={isManualLotFetching} style={styles.inputCompact}>
            <option value="">Select UOM</option>
            {UOM_OPTIONS.map((u) => (<option key={u} value={u}>{u}</option>))}
          </select>
        </div>
        <div style={styles.formGroupCompact}>
          <label style={styles.labelCompact}>Department <span style={styles.requiredStar}>*</span></label>
          <select value={customItemDept} onChange={(e) => setCustomItemDept(e.target.value)} disabled={isManualLotFetching} style={styles.inputCompact}>
            <option value="">Select Department</option>
            {DEPT_OPTIONS.map((d) => (<option key={d} value={d}>{d}</option>))}
          </select>
        </div>
        <div style={styles.formGroupCompact}>
          <label style={styles.labelCompact}>Purpose <span style={styles.requiredStar}>*</span></label>
          <input
            value={customItemPurpose}
            onChange={(e) => setCustomItemPurpose(e.target.value)}
            disabled={isManualLotFetching}
            placeholder="Purpose"
            style={styles.inputCompact}
          />
        </div>
        <div style={styles.formGroupCompact}>
          <label style={styles.labelCompact}>Bags / Packages</label>
          <input
            type="number"
            min="0"
            value={customItemBags}
            onChange={(e) => setCustomItemBags(e.target.value)}
            disabled={isManualLotFetching}
            placeholder="0"
            style={styles.inputCompact}
          />
        </div>
      </div>
      <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
        {isManualLotFetching ? (
          <div style={{ fontSize: '12px', fontWeight: '700', color: '#1e3a8a', display: 'inline-flex', alignItems: 'center', gap: '8px' }}>
            <span style={{
              width: '14px',
              height: '14px',
              borderRadius: '50%',
              border: '2px solid #bfdbfe',
              borderTopColor: '#0b1d51',
              animation: 'spin 0.8s linear infinite',
              display: 'inline-block'
            }} />
            <span>Loading lot cutting info &amp; checking existing RGPs... Item entry locked until complete.</span>
          </div>
        ) : <span />}
        <button
          type="button"
          onClick={handleAddCustomItem}
          disabled={isManualLotFetching}
          style={{
            ...styles.addButtonInline,
            opacity: isManualLotFetching ? 0.55 : 1,
            cursor: isManualLotFetching ? 'not-allowed' : 'pointer'
          }}
        >
          {isManualLotFetching ? '⏳ Fetching Lot Data...' : '➕ Add Custom Item to Gate Pass'}
        </button>
      </div>
    </div>
    );
  };

  // Render Helper: RGP entries review panel (Clean ERP Table)
  const renderGatePassItemsListCard = () => {
    const validEntries = (form.entries || [])
      .map((row, idx) => ({ row, idx }))
      .filter(({ row }) => row.itemDesc || row.lotNo);

    return (
      <div style={styles.section}>
        <div style={styles.sectionHeader}>
          <h3 style={styles.sectionTitle}>Gate Pass Items List</h3>
          <span style={{
            fontSize: '0.78rem',
            color: '#1e40af',
            backgroundColor: '#eff6ff',
            border: '1px solid #bfdbfe',
            padding: '3px 10px',
            borderRadius: '6px',
            fontWeight: '700'
          }}>
            {validEntries.length} {validEntries.length === 1 ? 'Item' : 'Items'}
          </span>
        </div>

        <div style={{
          border: '1.5px solid #bfdbfe',
          borderRadius: '10px',
          overflowX: 'auto',
          maxHeight: '460px',
          overflowY: 'auto',
          backgroundColor: '#ffffff'
        }}>
          {validEntries.length === 0 ? (
            <div style={{ padding: '36px', textAlign: 'center', color: '#64748b', fontSize: '0.9rem' }}>
              No items added to the gate pass yet. Select items from the matrix to add.
            </div>
          ) : (
            <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', minWidth: '640px' }}>
              <thead>
                <tr style={{
                  background: 'linear-gradient(135deg, #0f172a 0%, #172554 55%, #1e3a8a 100%)',
                  color: '#ffffff',
                  textAlign: 'left',
                  borderBottom: '2px solid #1e3a8a'
                }}>
                  <th style={{ padding: '12px 10px', width: '40px', textAlign: 'center', fontWeight: '800', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.06em', borderRight: '1px solid rgba(255,255,255,0.14)' }}>#</th>
                  <th style={{ padding: '12px 12px', fontWeight: '800', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.06em', borderRight: '1px solid rgba(255,255,255,0.14)' }}>Item Description</th>
                  <th style={{ padding: '12px 12px', fontWeight: '800', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.06em', borderRight: '1px solid rgba(255,255,255,0.14)' }}>Lot / Color</th>
                  <th style={{ padding: '12px 12px', fontWeight: '800', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.06em', borderRight: '1px solid rgba(255,255,255,0.14)' }}>Dept &amp; Purpose</th>
                  <th style={{ padding: '12px 12px', textAlign: 'right', fontWeight: '800', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.06em', borderRight: '1px solid rgba(255,255,255,0.14)' }}>Qty</th>
                  <th style={{ padding: '12px 10px', width: '64px', textAlign: 'center', fontWeight: '800', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.06em' }}>Action</th>
                </tr>
              </thead>
              <tbody>
                {validEntries.map(({ row, idx }, displayIdx) => (
                  <tr
                    key={idx}
                    style={{
                      backgroundColor: displayIdx % 2 === 0 ? '#eff6ff' : '#ffffff',
                      borderBottom: displayIdx < validEntries.length - 1 ? '1px solid #bfdbfe' : 'none'
                    }}
                  >
                    <td style={{ padding: '10px 10px', textAlign: 'center', fontWeight: '700', color: '#2563eb' }}>
                      {displayIdx + 1}
                    </td>
                    <td style={{ padding: '10px 10px', color: '#0f172a', fontWeight: '600' }}>
                      <div>{row.itemDesc || 'No description'}</div>
                      {row.cuttingPcs !== undefined && row.perPiece !== undefined && (
                        <div style={{ fontSize: '11px', color: '#64748b', fontWeight: '500', marginTop: '2px' }}>
                          {row.cuttingPcs} pcs &times; {row.perPiece}/pc
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '10px 10px', color: '#334155' }}>
                      <div style={{ fontWeight: '700', color: '#1e40af' }}>{row.lotNo || '—'}</div>
                      {row.color && (
                        <div style={{ fontSize: '11.5px', color: '#475569', marginTop: '2px' }}>{row.color}</div>
                      )}
                    </td>
                    <td style={{ padding: '10px 10px', color: '#334155' }}>
                      <div style={{ fontWeight: '600' }}>{row.department || '—'}</div>
                      <div style={{ fontSize: '11.5px', color: '#64748b', marginTop: '2px' }}>{row.purpose || '—'}</div>
                    </td>
                    <td style={{ padding: '10px 10px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                      <span style={{ fontWeight: '800', fontSize: '13.5px', color: '#1e40af' }}>
                        {(Number(row.qty1) || 0).toLocaleString()}
                      </span>
                      <span style={{ fontSize: '11px', fontWeight: '700', color: '#2563eb', marginLeft: '4px' }}>
                        {row.uom}
                      </span>
                      {Number(row.qty2) > 0 && (
                        <div style={{ fontSize: '11px', color: '#64748b', marginTop: '2px' }}>
                          {row.qty2} bags
                        </div>
                      )}
                    </td>
                    <td style={{ padding: '10px 10px', textAlign: 'center' }}>
                      <button
                        type="button"
                        onClick={() => removeRow(idx)}
                        title="Remove item"
                        style={{
                          padding: '5px 8px',
                          borderRadius: '6px',
                          border: '1px solid #fecaca',
                          backgroundColor: '#fef2f2',
                          color: '#dc2626',
                          cursor: 'pointer',
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center'
                        }}
                      >
                        <svg width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round">
                          <polyline points="3 6 5 6 21 6"></polyline>
                          <path d="M19 6v14a2 2 0 0 1-2 2H7a2 2 0 0 1-2-2V6m3 0V4a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"></path>
                        </svg>
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {/* Summary Bar */}
        <div style={{
          ...styles.summaryBar,
          marginTop: '14px',
          padding: '14px 22px',
          borderRadius: '10px'
        }}>
          <div style={styles.summaryItem}>
            <span style={styles.summaryLabel}>Total Items</span>
            <span style={{ ...styles.summaryValue, fontSize: '1.25rem' }}>{validEntries.length}</span>
          </div>
          <div style={styles.summaryDivider}>|</div>
          <div style={styles.summaryItem}>
            <span style={styles.summaryLabel}>Total Quantity</span>
            <span style={{ ...styles.summaryValue, fontSize: '1.25rem' }}>{totalQuantity.toLocaleString()}</span>
          </div>
        </div>
      </div>
    );
  };

  // Render Helper: Step 1 (Lot Search)
  const renderLotSearchStepCard = () => {
    if (rgpMode === "without_bom" && lockWithoutBomRgp) {
      return (
        <div
          className="rgp-locked-card"
          style={{
            ...styles.wizardSearchCard,
            border: '1.5px solid #fecaca',
            background: 'linear-gradient(180deg, #fff5f5 0%, #ffffff 100%)',
            textAlign: 'center',
            padding: '44px 32px'
          }}
        >
          <div style={{
            width: '68px',
            height: '68px',
            margin: '0 auto 16px',
            borderRadius: '18px',
            background: 'linear-gradient(135deg, #dc2626 0%, #b91c1c 100%)',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            fontSize: '30px',
            boxShadow: '0 10px 24px rgba(220, 38, 38, 0.25)'
          }}>
            🔒
          </div>
          <h2 style={{ fontSize: '1.45rem', fontWeight: '800', color: '#991b1b', margin: '0 0 8px 0' }}>
            Without BOM RGP is Locked
          </h2>
          <p className="rgp-locked-desc" style={{ fontSize: '0.92rem', color: '#475569', maxWidth: '420px', margin: '0 auto 22px', lineHeight: '1.5' }}>
            Without BOM RGP mode is locked by default.
          </p>
          <button
            type="button"
            onClick={() => { setRgpMode("automatic"); setWizardStep(1); }}
            style={{
              padding: '10px 22px',
              borderRadius: '10px',
              border: 'none',
              background: 'linear-gradient(135deg, #0f172a 0%, #172554 55%, #1e3a8a 100%)',
              color: '#ffffff',
              fontSize: '13px',
              fontWeight: '700',
              cursor: 'pointer',
              boxShadow: '0 4px 12px rgba(30, 58, 138, 0.25)'
            }}
          >
            ← Switch to Automatic RGP
          </button>
        </div>
      );
    }

    return (
      <div style={styles.wizardSearchCard}>
        <style>{`
        @keyframes rgpSpin {
          0% { transform: rotate(0deg); }
          100% { transform: rotate(360deg); }
        }
        @keyframes rgpSpinReverse {
          0% { transform: rotate(360deg); }
          100% { transform: rotate(0deg); }
        }
        @keyframes rgpPulseSoft {
          0%, 100% { transform: scale(0.92); opacity: 0.7; }
          50% { transform: scale(1.06); opacity: 1; }
        }
      `}</style>
        <div style={{ textAlign: 'center', marginBottom: '24px' }}>
          <Emoji size={48} mr={0}>🔍</Emoji>
          <h2 style={{ fontSize: '1.8rem', fontWeight: '700', color: '#0f2b3d', marginTop: '12px', marginBottom: '8px' }}>
            {rgpMode === "without_bom" ? "Begin RGP (Without BOM)" : "Begin Automatic RGP"}
          </h2>
          <p style={{ fontSize: '0.95rem', color: '#64748b', maxWidth: '400px', margin: '0 auto' }}>
            {rgpMode === "without_bom"
              ? "Enter a style or production lot number to automatically load cutting sizes, fabric, and matrix without requiring pre-created BOM."
              : "Enter a style or production lot number to automatically load BOM accessories requirements & cutting sizes."}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '12px' }}>
          <div style={{ flex: 1 }}>
            <input
              type="text"
              placeholder="Enter Lot Number (e.g. 11028)"
              value={searchLotNo}
              onChange={(e) => setSearchLotNo(e.target.value)}
              onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); handleSearchLot(); } }}
              disabled={searchLoading}
              style={{ ...styles.input, fontSize: '1.1rem', padding: '14px 18px', opacity: searchLoading ? 0.75 : 1 }}
            />
          </div>
          <button
            type="button"
            onClick={handleSearchLot}
            disabled={searchLoading}
            style={{
              ...styles.searchButton,
              padding: '0 28px',
              fontSize: '1.05rem',
              display: 'flex',
              alignItems: 'center',
              gap: '10px',
              opacity: searchLoading ? 0.9 : 1,
              cursor: searchLoading ? 'not-allowed' : 'pointer'
            }}
          >
            {searchLoading ? (
              <>
                <span
                  style={{
                    width: '18px',
                    height: '18px',
                    borderRadius: '50%',
                    border: '2.5px solid rgba(255,255,255,0.35)',
                    borderTopColor: '#ffffff',
                    animation: 'rgpSpin 0.75s linear infinite',
                    display: 'inline-block',
                    flexShrink: 0
                  }}
                />
                Searching...
              </>
            ) : (
              <>
                <Emoji size={16} mr={0}>🔍</Emoji>
                Search
              </>
            )}
          </button>
        </div>

        {searchLoading && (
          <div
            style={{
              marginTop: '24px',
              padding: '24px 20px',
              borderRadius: '14px',
              background: 'linear-gradient(135deg, #eff6ff 0%, #eff6ff 100%)',
              border: '1px solid #bfdbfe',
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              textAlign: 'center',
              gap: '14px'
            }}
          >
            {/* Concentric Circle Loader */}
            <div style={{ position: 'relative', width: '64px', height: '64px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
              {/* Outer soft track + primary spinning arc */}
              <div
                style={{
                  position: 'absolute',
                  inset: 0,
                  borderRadius: '50%',
                  border: '4px solid #e0e7ff',
                  borderTopColor: '#2563eb',
                  borderRightColor: '#3b82f6',
                  animation: 'rgpSpin 0.95s cubic-bezier(0.55, 0.15, 0.45, 0.85) infinite',
                  boxShadow: '0 4px 14px rgba(37, 99, 235, 0.15)'
                }}
              />
              {/* Inner counter-rotating ring */}
              <div
                style={{
                  position: 'absolute',
                  inset: '10px',
                  borderRadius: '50%',
                  border: '3px solid transparent',
                  borderBottomColor: '#3b82f6',
                  borderLeftColor: '#60a5fa',
                  animation: 'rgpSpinReverse 1.2s linear infinite'
                }}
              />
              {/* Center pulsing dot */}
              <div
                style={{
                  width: '14px',
                  height: '14px',
                  borderRadius: '50%',
                  background: 'linear-gradient(135deg, #2563eb, #3b82f6)',
                  animation: 'rgpPulseSoft 1.2s ease-in-out infinite',
                  boxShadow: '0 0 10px rgba(37, 99, 235, 0.4)'
                }}
              />
            </div>

            <div>
              <div style={{ fontSize: '0.98rem', fontWeight: 700, color: '#1e1b4b' }}>
                Loading Lot {searchLotNo ? `#${searchLotNo}` : 'Details'}...
              </div>
              <div style={{ fontSize: '0.84rem', color: '#64748b', marginTop: '4px' }}>
                {rgpMode === "without_bom"
                  ? "Fetching cutting sizes, fabric & color-size matrix..."
                  : "Fetching BOM requirements, cutting sizes & matrix..."}
              </div>
            </div>
          </div>
        )}

        {searchError && (
          <div style={{ ...styles.errorAlert, marginTop: '20px', marginBottom: 0 }}>
            <Emoji size={14} mr={6}>⚠️</Emoji>
            {searchError}
          </div>
        )}
      </div>
    );
  };

  // Render Helper: Step 2 Left (Lot summary & BOM selector)
  const renderLotSummaryAndBomPillsCard = () => (
    <div style={styles.section}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '16px' }}>
        <button
          type="button"
          onClick={() => { setWizardStep(1); }}
          style={styles.wizardBackButton}
        >
          ← Back to Search
        </button>
        {(form.entries || []).length > 0 && (
          <button
            type="button"
            onClick={() => { setWizardStep(3); }}
            style={styles.wizardForwardButton}
          >
            Go to Details →
          </button>
        )}
      </div>

      <div className="rgp-summary-card" style={{
        ...styles.designSummaryCard,
        background: 'linear-gradient(180deg, #ffffff 0%, #f0f7ff 100%)',
        border: '1.5px solid #e0e7ff',
        boxShadow: '0 4px 16px rgba(79, 70, 229, 0.06)'
      }}>
        <div style={{ borderBottom: '1.5px solid #e2e8f0', paddingBottom: '14px', marginBottom: '14px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <span style={{
                fontSize: '0.72rem',
                fontWeight: '800',
                textTransform: 'uppercase',
                letterSpacing: '0.6px',
                color: '#4f46e5',
                backgroundColor: '#eef2ff',
                padding: '3px 8px',
                borderRadius: '6px'
              }}>
                Lot
              </span>
              <span style={{ fontSize: '1.25rem', fontWeight: '800', color: '#0f2b3d' }}>
                #{searchedDesign.id}
              </span>
            </div>
            {rgpMode === "without_bom" && (
              <span style={{
                fontSize: '10.5px',
                fontWeight: '800',
                background: 'linear-gradient(135deg, #eff6ff 0%, #eef2ff 100%)',
                color: '#1d4ed8',
                padding: '4px 10px',
                borderRadius: '999px',
                border: '1px solid #bfdbfe'
              }}>
                ⚡ Without BOM Mode
              </span>
            )}
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '8px', marginTop: '12px' }}>
            {searchedDesign.style && (
              <div style={{ backgroundColor: '#ffffff', padding: '8px 11px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.4px' }}>Style</div>
                <div style={{ fontSize: '0.88rem', fontWeight: '700', color: '#0f172a', marginTop: '2px' }}>{searchedDesign.style}</div>
              </div>
            )}
            {(searchedDesign.fabric || searchedDesign.category) && (
              <div style={{ backgroundColor: '#ffffff', padding: '8px 11px', borderRadius: '8px', border: '1px solid #e2e8f0' }}>
                <div style={{ fontSize: '10px', fontWeight: '700', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.4px' }}>Fabric / Type</div>
                <div style={{ fontSize: '0.88rem', fontWeight: '700', color: '#0f172a', marginTop: '2px' }}>{searchedDesign.fabric || searchedDesign.category}</div>
              </div>
            )}
            {searchedDesign.totalPcs > 0 && (
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                background: 'linear-gradient(135deg, #eff6ff 0%, #eff6ff 100%)',
                padding: '9px 12px',
                borderRadius: '8px',
                border: '1px solid #bfdbfe'
              }}>
                <span style={{ fontSize: '11.5px', fontWeight: '700', color: '#1e3a8a' }}>Total Cutting Pieces</span>
                <span style={{ fontSize: '0.95rem', fontWeight: '800', color: '#2563eb' }}>
                  {Number(searchedDesign.totalPcs).toLocaleString()} Pcs
                </span>
              </div>
            )}
          </div>
        </div>

        {rgpMode === "without_bom" ? (
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '10px' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: '800', color: '#1e3a8a', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                ⚡ Select Material to Issue
              </span>
            </div>

            {/* Quick Component Selection Chips */}
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '7px', marginBottom: '14px' }}>
              {[
                { name: 'Elastic', uom: 'MTR', dept: 'Stitching' },
                { name: 'Twill Tape', uom: 'MTR', dept: 'Stitching' },
                { name: 'Bone / Pocketing', uom: 'KG', dept: 'Cutting Room' },
                { name: 'Zipper', uom: 'PCS', dept: 'Stitching' },
                { name: 'Button', uom: 'PCS', dept: 'Finishing' },
                { name: 'Dori / Drawcord', uom: 'MTR', dept: 'Stitching' },
                { name: 'Label / Tag', uom: 'PCS', dept: 'Finishing' },
                { name: 'Cut Fabric Panels', uom: 'PCS', dept: 'Cutting' },
                { name: 'Fabric Roll', uom: 'MTR', dept: 'Fabric Store' },
                { name: 'Lace / Border', uom: 'MTR', dept: 'Stitching' },
                { name: 'Packing Box / Polybag', uom: 'PCS', dept: 'Packing' },
                { name: 'Sample / Garment Piece', uom: 'PCS', dept: 'Sampling' }
              ].map((comp, idx) => {
                const isActive = selectedBomItem?.name === comp.name;
                return (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => {
                      const itemObj = {
                        name: comp.name,
                        description: `${searchedDesign.style} - ${comp.name}`,
                        detail: qtyPerPiece || "1",
                        isWithoutBom: true
                      };
                      setSelectedBomItem(itemObj);
                      update("rgpType", comp.name);
                      setItemUom(comp.uom);
                      if (comp.dept) setItemDepartment(comp.dept);
                      setFlatDescription(`${searchedDesign.style} - ${comp.name}`);
                    }}
                    style={{
                      padding: '6px 12px',
                      borderRadius: '999px',
                      fontSize: '11.5px',
                      fontWeight: isActive ? '700' : '600',
                      cursor: 'pointer',
                      border: isActive ? '1.5px solid #1d4ed8' : '1px solid #cbd5e1',
                      background: isActive ? 'linear-gradient(135deg, #2563eb 0%, #4f46e5 100%)' : '#ffffff',
                      color: isActive ? '#ffffff' : '#334155',
                      boxShadow: isActive ? '0 3px 10px rgba(91, 33, 182, 0.25)' : '0 1px 2px rgba(15, 23, 42, 0.04)',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    {comp.name}
                  </button>
                );
              })}
            </div>

            {/* Custom Item Name / Detail input */}
            <div style={{ marginTop: '10px', background: '#ffffff', padding: '12px', borderRadius: '10px', border: '1px solid #e2e8f0', boxShadow: '0 1px 3px rgba(15, 23, 42, 0.03)' }}>
              <label style={{ fontSize: '11px', fontWeight: '800', color: '#475569', display: 'block', marginBottom: '6px', textTransform: 'uppercase', letterSpacing: '0.4px' }}>
                ✏️ Item Name / Specification
              </label>
              <input
                type="text"
                value={selectedBomItem?.name || ''}
                onChange={(e) => {
                  const val = e.target.value;
                  const itemObj = {
                    name: val,
                    description: `${searchedDesign.style} - ${val}`,
                    detail: qtyPerPiece || "1",
                    isWithoutBom: true
                  };
                  setSelectedBomItem(itemObj);
                  update("rgpType", val || "Without BOM Material");
                  setFlatDescription(`${searchedDesign.style} - ${val}`);
                }}
                placeholder="e.g. 1.5 Inch Elastic (White), Brass Metal Zipper..."
                style={{
                  width: '100%',
                  padding: '8px 10px',
                  borderRadius: '6px',
                  border: '1.5px solid #cbd5e1',
                  fontSize: '13px',
                  fontWeight: '700',
                  color: '#0f2b3d',
                  outline: 'none',
                  boxSizing: 'border-box'
                }}
              />
            </div>
          </div>
        ) : (
          <div>
            <div style={{ fontSize: '0.85rem', fontWeight: '700', color: '#64748b', marginBottom: '10px', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
              Choose One of BOM Details:
            </div>
            {searchedDesign.bom && searchedDesign.bom.filter(item => item.status && item.status.toLowerCase() === 'yes').length > 0 ? (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px' }}>
                {searchedDesign.bom.filter(item => item.status && item.status.toLowerCase() === 'yes').map((item, idx) => (
                  <button
                    key={idx}
                    type="button"
                    onClick={() => handleSelectBomItem(item)}
                    className="bom-pill"
                    style={{
                      ...styles.bomPill,
                      ...(selectedBomItem?.name === item.name ? styles.bomPillActive : {})
                    }}
                  >
                    {item.name} {item.detail ? `(${item.detail})` : ''}
                  </button>
                ))}
              </div>
            ) : (
              <div style={{ fontSize: '0.9rem', color: '#64748b', fontStyle: 'italic', padding: '12px', backgroundColor: '#f1f5f9', borderRadius: '8px' }}>
                No BOM accessory requirements found. Use direct entry on the right.
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );

  // Render Helper: Step 2 Right (Accessory Matrix Config)
  const renderAccessoryConfigAndMatrixCard = () => (
    <div style={styles.section}>
      <div style={{
        ...styles.sectionHeader,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '10px',
        paddingBottom: '14px',
        borderBottom: '1.5px solid #e2e8f0',
        marginBottom: '16px'
      }}>
        <div style={{ display: 'flex', alignItems: 'center' }}>
          <Emoji size={18} mr={8}>⚙️</Emoji>
          <h3 style={styles.sectionTitle}>Configure Issue: {selectedBomItem.name}</h3>
        </div>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <span style={{
            fontSize: '11px',
            fontWeight: '700',
            color: '#4f46e5',
            backgroundColor: '#eef2ff',
            border: '1px solid #c7d2fe',
            padding: '4px 10px',
            borderRadius: '999px'
          }}>
            UOM: {itemUom}
          </span>
          {searchedMatrix?.rows?.length > 0 && (
            <span style={{
              fontSize: '11px',
              fontWeight: '700',
              color: '#1d4ed8',
              backgroundColor: '#eff6ff',
              border: '1px solid #bfdbfe',
              padding: '4px 10px',
              borderRadius: '999px'
            }}>
              {selectedMatrixRows.size} / {searchedMatrix.rows.length} Colors Selected
            </span>
          )}
        </div>
      </div>

      {/* Mode Switcher Cards */}
      <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', marginBottom: '16px' }}>
        <label style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          cursor: (!searchedMatrix || !searchedMatrix.rows || searchedMatrix.rows.length === 0) ? 'not-allowed' : 'pointer',
          fontSize: '0.9rem',
          fontWeight: '700',
          padding: '9px 16px',
          borderRadius: '10px',
          border: useMatrix ? '1.5px solid #2563eb' : '1px solid #cbd5e1',
          backgroundColor: useMatrix ? '#eff6ff' : '#ffffff',
          color: useMatrix ? '#1e3a8a' : '#475569',
          boxShadow: useMatrix ? '0 2px 8px rgba(37, 99, 235, 0.12)' : 'none',
          transition: 'all 0.15s ease'
        }}>
          <input
            type="radio"
            name="issue_mode"
            checked={useMatrix}
            onChange={() => setUseMatrix(true)}
            disabled={!searchedMatrix || !searchedMatrix.rows || searchedMatrix.rows.length === 0}
            style={{ accentColor: '#2563eb' }}
          />
          Per Piece (Using Cutting Matrix)
        </label>
        <label style={{
          display: 'flex',
          alignItems: 'center',
          gap: '8px',
          cursor: 'pointer',
          fontSize: '0.9rem',
          fontWeight: '700',
          padding: '9px 16px',
          borderRadius: '10px',
          border: !useMatrix ? '1.5px solid #2563eb' : '1px solid #cbd5e1',
          backgroundColor: !useMatrix ? '#eff6ff' : '#ffffff',
          color: !useMatrix ? '#1e3a8a' : '#475569',
          boxShadow: !useMatrix ? '0 2px 8px rgba(37, 99, 235, 0.12)' : 'none',
          transition: 'all 0.15s ease'
        }}>
          <input
            type="radio"
            name="issue_mode"
            checked={!useMatrix}
            onChange={() => setUseMatrix(false)}
            style={{ accentColor: '#2563eb' }}
          />
          Manual / Flat Quantity
        </label>
      </div>

      {useMatrix ? (
        <div>
          {/* Matrix Row Inputs */}
          <div style={{
            ...styles.matrixFormGrid,
            padding: '14px 16px',
            backgroundColor: '#f8fafc',
            borderRadius: '12px',
            border: '1px solid #e2e8f0'
          }}>
            <div style={styles.formGroupCompact}>
              <label style={styles.labelCompact}>Qty Per Piece (Default) <span style={styles.requiredStar}>*</span></label>
              <input
                type="number"
                min="0"
                step="any"
                value={qtyPerPiece}
                onChange={(e) => {
                  setQtyPerPiece(e.target.value);
                  setRowPerPiece({});
                }}
                style={styles.inputCompact}
              />
            </div>
            <div style={styles.formGroupCompact}>
              <label style={styles.labelCompact}>UOM <span style={styles.requiredStar}>*</span></label>
              <select value={itemUom} onChange={(e) => setItemUom(e.target.value)} style={styles.inputCompact}>
                {UOM_OPTIONS.map((u) => (<option key={u} value={u}>{u}</option>))}
              </select>
            </div>
            <div style={styles.formGroupCompact}>
              <label style={styles.labelCompact}>Department <span style={styles.requiredStar}>*</span></label>
              <select value={itemDepartment} onChange={(e) => setItemDepartment(e.target.value)} style={styles.inputCompact}>
                <option value="">Select Department</option>
                {DEPT_OPTIONS.map((d) => (<option key={d} value={d}>{d}</option>))}
              </select>
            </div>
            <div style={styles.formGroupCompact}>
              <label style={styles.labelCompact}>Bags / Packages</label>
              <input
                type="number"
                min="0"
                value={itemBags}
                onChange={(e) => setItemBags(e.target.value)}
                style={styles.inputCompact}
              />
            </div>
          </div>

          {/* Small Box Toggle for Description Column */}
          {searchedMatrix && searchedMatrix.rows && searchedMatrix.rows.length > 0 && (
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '10px',
              marginTop: '14px',
              marginBottom: '6px',
              padding: '8px 14px',
              backgroundColor: showDescriptionColumn ? '#eff6ff' : '#f8fafc',
              borderRadius: '10px',
              border: showDescriptionColumn ? '1.5px solid #93c5fd' : '1px solid #e2e8f0',
              transition: 'all 0.2s ease'
            }}>
              <label style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '8px',
                cursor: 'pointer',
                fontSize: '13px',
                fontWeight: '700',
                color: showDescriptionColumn ? '#1e40af' : '#334155'
              }}>
                <input
                  type="checkbox"
                  checked={showDescriptionColumn}
                  onChange={(e) => setShowDescriptionColumn(e.target.checked)}
                  style={{ width: '16px', height: '16px', cursor: 'pointer', accentColor: '#2563eb' }}
                />
                <span>📝 Need Description (Show &amp; Edit)</span>
              </label>

              {showDescriptionColumn && (
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  <span style={{ fontSize: '11.5px', color: '#475569', fontWeight: '600' }}>Apply to all:</span>
                  <input
                    type="text"
                    placeholder="Enter common description..."
                    value={commonDescription}
                    onChange={(e) => {
                      const val = e.target.value;
                      setCommonDescription(val);
                      if (searchedMatrix && searchedMatrix.rows) {
                        const updated = {};
                        searchedMatrix.rows.forEach(r => { updated[r.color] = val; });
                        setRowDescriptions(updated);
                      }
                    }}
                    style={{
                      padding: '4px 8px',
                      fontSize: '12px',
                      borderRadius: '6px',
                      border: '1px solid #cbd5e1',
                      width: '220px',
                      outline: 'none',
                      backgroundColor: '#ffffff'
                    }}
                  />
                </div>
              )}
            </div>
          )}

          {/* Cutting Matrix Table with optional editable Description, Color, Cutting Pcs, Per Piece Input, and Total Pcs Calculated */}
          {searchedMatrix && searchedMatrix.rows && searchedMatrix.rows.length > 0 && (() => {
            const { closedMap, closedList, pendingList } = rgpMode === "automatic"
              ? getClosedColorsForBom(searchedDesign?.id || searchLotNo.trim(), selectedBomItem?.name, searchedMatrix.rows, lotExistingRgps)
              : { closedMap: new Map(), closedList: [], pendingList: searchedMatrix.rows.map(r => r.color) };

            return (
            <>
              {closedList.length > 0 && (
                <div style={{
                  marginTop: '10px',
                  padding: '10px 14px',
                  borderRadius: '10px',
                  border: pendingList.length === 0 ? '1.5px solid #fca5a5' : '1.5px solid #fcd34d',
                  backgroundColor: pendingList.length === 0 ? '#fef2f2' : '#fffbeb',
                  color: pendingList.length === 0 ? '#991b1b' : '#92400e',
                  fontSize: '12.5px',
                  fontWeight: '600',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '8px'
                }}>
                  <div>
                    {pendingList.length === 0
                      ? `🔒 All ${closedList.length} color(s) for Lot #${searchedDesign?.id || searchLotNo} (${selectedBomItem?.name}) already have active RGP(s). Cancel an existing RGP to create a new one.`
                      : `⚠️ ${closedList.length} color(s) already created (${closedList.map(c => `${c.color} → ${c.rgpNo}`).join(', ')}) and are closed. Select from the ${pendingList.length} pending color(s) below.`}
                  </div>
                </div>
              )}
              <div style={{
              marginTop: '10px',
              border: '1px solid #bfdbfe',
              borderRadius: '12px',
              overflowX: 'auto',
              overflowY: 'hidden',
              WebkitOverflowScrolling: 'touch',
              width: '100%',
              maxWidth: '100%',
              boxSizing: 'border-box',
              boxShadow: '0 4px 16px rgba(91, 33, 182, 0.06)'
            }}>
              <table className="matrixTable" style={{ ...styles.matrixTable, width: '100%', minWidth: showDescriptionColumn ? '850px' : '650px' }}>
                <thead>
                  <tr style={styles.matrixTableHeaderRow}>
                    <th style={{ width: '38px', textAlign: 'center', padding: '11px 4px', color: '#ffffff' }}>
                      <input
                        type="checkbox"
                        disabled={pendingList.length === 0}
                        checked={pendingList.length > 0 && pendingList.every(c => selectedMatrixRows.has(c))}
                        onChange={(e) => {
                          if (e.target.checked) {
                            setSelectedMatrixRows(new Set(pendingList));
                          } else {
                            setSelectedMatrixRows(new Set());
                          }
                        }}
                        style={{ accentColor: '#2563eb', cursor: pendingList.length === 0 ? 'not-allowed' : 'pointer' }}
                      />
                    </th>
                    {showDescriptionColumn && (
                      <th style={{ textAlign: 'left', minWidth: '160px', padding: '11px 8px', color: '#ffffff', fontWeight: '800' }}>
                        Description (Editable)
                      </th>
                    )}
                    <th style={{ textAlign: 'left', minWidth: '90px', padding: '11px 6px', color: '#ffffff', fontWeight: '800' }}>Color</th>
                    <th style={{ textAlign: 'right', padding: '11px 6px', color: '#ffffff', fontWeight: '800' }}>Table</th>
                    <th style={{ textAlign: 'right', padding: '11px 5px', color: '#ffffff', fontWeight: '800' }}>M</th>
                    <th style={{ textAlign: 'right', padding: '11px 5px', color: '#ffffff', fontWeight: '800' }}>L</th>
                    <th style={{ textAlign: 'right', padding: '11px 5px', color: '#ffffff', fontWeight: '800' }}>XL</th>
                    <th style={{ textAlign: 'right', padding: '11px 5px', color: '#ffffff', fontWeight: '800' }}>XXL</th>
                    <th style={{ textAlign: 'right', minWidth: '75px', fontWeight: '800', padding: '11px 6px', color: '#ffffff' }}>Cutting Pcs</th>
                    <th style={{ textAlign: 'center', minWidth: '85px', color: '#ffffff', fontWeight: '800', padding: '11px 6px' }}>Per Piece</th>
                    <th style={{ textAlign: 'right', minWidth: '85px', fontWeight: '800', color: '#ffffff', padding: '11px 8px' }}>Total Pcs</th>
                  </tr>
                </thead>
                <tbody>
                  {searchedMatrix.rows.map((row, idx) => {
                    const closedRgpNo = closedMap.get(String(row.color || '').trim().toUpperCase());
                    const currentRowVal = rowPerPiece[row.color] !== undefined ? rowPerPiece[row.color] : qtyPerPiece;
                    const multiplier = parseFloat(currentRowVal) || 0;
                    const calculated = (row.totalPcs || 0) * multiplier;
                    const isSelected = !closedRgpNo && selectedMatrixRows.has(row.color);
                    const currentDesc = rowDescriptions[row.color] ?? "";

                    return (
                      <tr key={idx} style={{
                        ...styles.matrixTableRow,
                        backgroundColor: closedRgpNo ? '#f1f5f9' : (idx % 2 === 0 ? '#eff6ff' : '#ffffff'),
                        opacity: closedRgpNo ? 0.72 : 1
                      }}>
                        <td style={{ textAlign: 'center', padding: '8px 4px' }}>
                          <input
                            type="checkbox"
                            disabled={Boolean(closedRgpNo)}
                            checked={isSelected}
                            onChange={(e) => {
                              if (closedRgpNo) return;
                              const newSet = new Set(selectedMatrixRows);
                              if (e.target.checked) newSet.add(row.color);
                              else newSet.delete(row.color);
                              setSelectedMatrixRows(newSet);
                            }}
                            style={{ accentColor: '#2563eb', cursor: closedRgpNo ? 'not-allowed' : 'pointer' }}
                          />
                        </td>
                        {showDescriptionColumn && (
                          <td style={{ textAlign: 'left', padding: '6px 8px' }}>
                            <input
                              type="text"
                              value={currentDesc}
                              onChange={(e) => {
                                const val = e.target.value;
                                setRowDescriptions(prev => ({ ...prev, [row.color]: val }));
                              }}
                              placeholder="Enter description..."
                              style={{
                                width: '100%',
                                minWidth: '150px',
                                padding: '5px 8px',
                                fontSize: '12px',
                                fontWeight: '600',
                                color: '#1e293b',
                                borderRadius: '6px',
                                border: '1.5px solid #93c5fd',
                                backgroundColor: '#ffffff',
                                outline: 'none',
                                boxSizing: 'border-box'
                              }}
                            />
                          </td>
                        )}
                        <td style={{ textAlign: 'left', padding: '8px 6px', whiteSpace: 'nowrap' }}>
                          <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            <strong style={{ color: closedRgpNo ? '#64748b' : '#0f2b3d', fontSize: '12px', textDecoration: closedRgpNo ? 'line-through' : 'none' }}>
                              {row.color}
                            </strong>
                            {closedRgpNo && (
                              <span style={{
                                fontSize: '10px',
                                fontWeight: '800',
                                padding: '2px 7px',
                                borderRadius: '999px',
                                backgroundColor: '#fee2e2',
                                color: '#b91c1c',
                                border: '1px solid #fca5a5'
                              }}>
                                🔒 Closed ({closedRgpNo})
                              </span>
                            )}
                          </div>
                        </td>
                        <td style={{ textAlign: 'right', color: '#64748b', padding: '8px 6px' }}>{row.cuttingTable ?? '-'}</td>
                        <td style={{ textAlign: 'right', color: '#64748b', padding: '8px 5px' }}>{row.sizes?.M ?? 0}</td>
                        <td style={{ textAlign: 'right', color: '#64748b', padding: '8px 5px' }}>{row.sizes?.L ?? 0}</td>
                        <td style={{ textAlign: 'right', color: '#64748b', padding: '8px 5px' }}>{row.sizes?.XL ?? 0}</td>
                        <td style={{ textAlign: 'right', color: '#64748b', padding: '8px 5px' }}>{row.sizes?.XXL ?? 0}</td>
                        <td style={{ textAlign: 'right', fontWeight: '700', color: '#1e293b', padding: '8px 6px' }}>
                          {row.totalPcs ?? 0}
                        </td>
                        <td style={{ textAlign: 'center', padding: '8px 6px' }}>
                          <input
                            type="number"
                            min="0"
                            step="any"
                            value={currentRowVal}
                            onChange={(e) => {
                              const val = e.target.value;
                              setRowPerPiece(prev => ({ ...prev, [row.color]: val }));
                            }}
                            style={{
                              width: '65px',
                              padding: '4px 6px',
                              fontSize: '12px',
                              fontWeight: '700',
                              textAlign: 'center',
                              borderRadius: '6px',
                              border: '1.5px solid #93c5fd',
                              backgroundColor: '#eff6ff',
                              color: '#1e40af',
                              outline: 'none'
                            }}
                          />
                        </td>
                        <td style={{ textAlign: 'right', fontWeight: '800', color: '#2563eb', fontSize: '13px', padding: '8px 8px' }}>
                          {calculated.toLocaleString(undefined, { maximumFractionDigits: 2 })}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            </>
            );
          })()}

          <div style={{
            marginTop: '16px',
            padding: '12px 16px',
            borderRadius: '12px',
            backgroundColor: '#f8fafc',
            border: '1px solid #e2e8f0',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            flexWrap: 'wrap',
            gap: '12px'
          }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
              <div style={{ fontSize: '12.5px', color: '#475569' }}>
                Selected Rows: <strong style={{ color: '#4f46e5' }}>{selectedMatrixRows.size}</strong>
              </div>
              {searchedMatrix?.rows?.length > 0 && (
                <div style={{ fontSize: '12.5px', color: '#475569' }}>
                  Total Issue Qty:{' '}
                  <strong style={{ color: '#1d4ed8' }}>
                    {searchedMatrix.rows
                      .filter(r => selectedMatrixRows.has(r.color))
                      .reduce((sum, r) => {
                        const mult = parseFloat(rowPerPiece[r.color] !== undefined ? rowPerPiece[r.color] : qtyPerPiece) || 0;
                        return sum + ((r.totalPcs || 0) * mult);
                      }, 0)
                      .toLocaleString(undefined, { maximumFractionDigits: 2 })}{' '}
                    {itemUom}
                  </strong>
                </div>
              )}
            </div>
            <button
              type="button"
              onClick={handleAddMatrixRowsToRgp}
              style={styles.addButtonInline}
            >
              ➕ Add Selected Matrix Rows to Gate Pass
            </button>
          </div>
        </div>
      ) : (
        <div>
          {/* Manual entry panel */}
          <div style={styles.matrixFormGrid}>
            <div style={styles.formGroupCompact}>
              <label style={styles.labelCompact}>Description / Detail</label>
              <input
                value={flatDescription}
                onChange={(e) => setFlatDescription(e.target.value)}
                placeholder="e.g. YKK Brass Zippers"
                style={styles.inputCompact}
              />
            </div>
            <div style={styles.formGroupCompact}>
              <label style={styles.labelCompact}>Manual Quantity <span style={styles.requiredStar}>*</span></label>
              <input
                type="number"
                min="0"
                step="0.01"
                value={flatQuantity}
                onChange={(e) => setFlatQuantity(e.target.value)}
                placeholder="0.00"
                style={styles.inputCompact}
              />
            </div>
            <div style={styles.formGroupCompact}>
              <label style={styles.labelCompact}>UOM <span style={styles.requiredStar}>*</span></label>
              <select value={itemUom} onChange={(e) => setItemUom(e.target.value)} style={styles.inputCompact}>
                {UOM_OPTIONS.map((u) => (<option key={u} value={u}>{u}</option>))}
              </select>
            </div>
            <div style={styles.formGroupCompact}>
              <label style={styles.labelCompact}>Department <span style={styles.requiredStar}>*</span></label>
              <select value={itemDepartment} onChange={(e) => setItemDepartment(e.target.value)} style={styles.inputCompact}>
                <option value="">Select Department</option>
                {DEPT_OPTIONS.map((d) => (<option key={d} value={d}>{d}</option>))}
              </select>
            </div>
            <div style={styles.formGroupCompact}>
              <label style={styles.labelCompact}>Bags / Packages</label>
              <input
                type="number"
                min="0"
                value={itemBags}
                onChange={(e) => setItemBags(e.target.value)}
                style={styles.inputCompact}
              />
            </div>
          </div>

          <div style={{ marginTop: '16px', display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              onClick={handleAddMatrixRowsToRgp}
              style={styles.addButtonInline}
            >
              ➕ Add Manual Item to Gate Pass
            </button>
          </div>
        </div>
      )}
    </div>
  );

  // Render Helper: Wizard Step indicator bar
  const renderWizardStepsIndicator = () => {
    const steps = [
      { num: 1, label: "Search Lot" },
      { num: 2, label: rgpMode === "without_bom" ? "Select Material & Matrix" : "Select BOM & Matrix" },
      { num: 3, label: "Fill Details & Review" }
    ];

    return (
      <div style={styles.wizardIndicatorContainer}>
        {steps.map((s, idx) => (
          <React.Fragment key={s.num}>
            <div
              style={{
                ...styles.wizardStepNode,
                ...(wizardStep === s.num ? styles.wizardStepNodeActive : {}),
                ...(wizardStep > s.num ? styles.wizardStepNodeCompleted : {})
              }}
              onClick={() => {
                if (searchedDesign || searchedMatrix || s.num === 1) {
                  setWizardStep(s.num);
                }
              }}
            >
              <div
                style={{
                  ...styles.wizardStepNodeNum,
                  ...(wizardStep === s.num ? styles.wizardStepNodeNumActive : {}),
                  ...(wizardStep > s.num ? styles.wizardStepNodeNumCompleted : {})
                }}
              >
                {wizardStep > s.num ? "✓" : s.num}
              </div>
              <div style={styles.wizardStepNodeLabel}>{s.label}</div>
            </div>
            {idx < steps.length - 1 && (
              <div
                style={{
                  ...styles.wizardStepLine,
                  ...(wizardStep > s.num ? styles.wizardStepLineCompleted : {})
                }}
              />
            )}
          </React.Fragment>
        ))}
      </div>
    );
  };

  // 1. Compile real RGP records & associated live scanner checkpoints at component scope
  const compiledRgpRows = React.useMemo(() => {
    const rgpGroups = {};

    trackerRgpList.forEach((rgp) => {
      const rgpNo = String(rgp.rgpNo || '').trim();
      if (!rgpNo) return;

      let parsedEntries = [];
      try {
        if (Array.isArray(rgp.entries)) parsedEntries = rgp.entries;
        else if (typeof rgp.entries === 'string') parsedEntries = JSON.parse(rgp.entries);
      } catch (_) {
        parsedEntries = [];
      }

      const totalQty = parsedEntries.reduce((sum, e) => sum + (parseFloat(e.qty1) || 0), 0);
      const matNames = parsedEntries.map(e => e.itemDesc).filter(Boolean);
      const associatedLots = parsedEntries.map(e => e.lotNo).filter(Boolean);

      rgpGroups[rgpNo] = {
        rgpNo: rgpNo,
        gateEntry: rgp.gate_entry_scanned
          ? { person_name: rgp.gate_entry_scanned, scanned_at: rgp.gate_entry_scanned_at || rgp.date || rgp.createdAt || new Date().toISOString() }
          : null,
        materialIn: null,
        rgpEntry: rgp.material_out_scanned
          ? { person_name: rgp.material_out_scanned, scanned_at: rgp.material_out_scanned_at || rgp.date || rgp.createdAt || new Date().toISOString() }
          : null,
        rgpReturn: rgp.material_return_scanned
          ? { person_name: rgp.material_return_scanned, scanned_at: rgp.material_return_scanned_at || rgp.date || rgp.createdAt || new Date().toISOString() }
          : null,
        materialName: matNames.length > 0 ? matNames.slice(0, 2).join(', ') + (matNames.length > 2 ? ` (+${matNames.length - 2})` : '') : (rgp.purpose || rgp.department || "Fabric/Trims"),
        quantity: totalQty > 0 ? totalQty : (rgp.quantity || "—"),
        supplierName: rgp.vendor || "—",
        department: rgp.department || "Store",
        purpose: rgp.purpose || "Processing",
        firstScanDate: rgp.date || rgp.created_at || new Date().toISOString(),
        expectedReturnDate: rgp.expectedReturnDate,
        vehicleNo: rgp.vehicleNo,
        preparedBy: rgp.preparedBy,
        authorizedBy: rgp.authorizedBy,
        remarks: rgp.remarks,
        isRealRgp: true,
        status: rgp.status || "Dispatched",
        associatedLots: associatedLots,
        rawRgp: rgp,
        rawEntries: parsedEntries,
        allScans: []
      };
    });

    trackerLogs.forEach((log) => {
      const scanLot = String(log.lot_number || "Unknown").trim();
      const scanLower = scanLot.toLowerCase();
      const scanAsRgp = /^po-/i.test(scanLot) ? scanLot.replace(/^po-/i, 'RGP-') : scanLot;

      let targetGroup =
        rgpGroups[scanLot] ||
        rgpGroups[scanAsRgp] ||
        Object.values(rgpGroups).find(g => {
          const gKey = String(g.rgpNo || '').trim().toLowerCase();
          return gKey === scanLower || gKey === scanAsRgp.toLowerCase();
        });
      if (!targetGroup && log.rgp_payload) {
        try {
          const payload = JSON.parse(log.rgp_payload);
          if (payload && payload.rgpNo && rgpGroups[payload.rgpNo]) {
            targetGroup = rgpGroups[payload.rgpNo];
          }
        } catch (_) { }
      }

      if (!targetGroup) {
        const foundKey = Object.keys(rgpGroups).find(k =>
          rgpGroups[k].associatedLots && rgpGroups[k].associatedLots.some(lot => String(lot).toLowerCase() === scanLot.toLowerCase())
        );
        if (foundKey) targetGroup = rgpGroups[foundKey];
      }

      if (!targetGroup) {
        if (!rgpGroups[scanLot]) {
          rgpGroups[scanLot] = {
            rgpNo: scanLot,
            gateEntry: null,
            materialIn: null,
            rgpEntry: null,
            rgpReturn: null,
            materialName: log.material_name || "—",
            quantity: log.quantity || "—",
            supplierName: log.supplier_name || "—",
            department: "Gate / Store",
            purpose: "Check-in",
            firstScanDate: log.scanned_at,
            expectedReturnDate: null,
            vehicleNo: "",
            preparedBy: "",
            authorizedBy: "",
            remarks: "",
            isRealRgp: false,
            status: "Logged",
            associatedLots: [],
            rawRgp: null,
            rawEntries: [],
            allScans: []
          };
        }
        targetGroup = rgpGroups[scanLot];
      }

      targetGroup.allScans.push(log);

      const st = String(log.scan_type || log.status || '').toLowerCase().trim();
      if (st === 'gate_entry' || st === 'gate' || st === 'gate_in' || st === 'stage_1' || st === 'stage 1') {
        targetGroup.gateEntry = log;
        if (!targetGroup.supplierName || targetGroup.supplierName === '—') targetGroup.supplierName = log.supplier_name;
      } else if (st === 'material_in' || st === 'material_received' || st === 'receive' || st === 'stage_2' || st === 'stage 2') {
        targetGroup.materialIn = log;
        if (!targetGroup.materialName || targetGroup.materialName === '—') targetGroup.materialName = log.material_name;
        if (!targetGroup.quantity || targetGroup.quantity === '—') targetGroup.quantity = log.quantity;
      } else if (st === 'rgp_entry' || st === 'rgp_issue' || st === 'rgp issue' || st === 'material_out' || st === 'rgp_out') {
        targetGroup.rgpEntry = log;
        if (log.material_name) targetGroup.materialName = log.material_name;
        if (log.quantity) targetGroup.quantity = log.quantity;
        if (log.supplier_name) targetGroup.supplierName = log.supplier_name;
      } else if (
        st === 'rgp_return' ||
        st === 'material_return' ||
        st === 'rgp_in' ||
        st === 'store_scan' ||
        st === 'store_entry' ||
        st === 'stage_4' ||
        st === 'stage 4' ||
        st === 'closed' ||
        st === 'completed' ||
        st === 'returned' ||
        st === 'received'
      ) {
        targetGroup.rgpReturn = log;
        if (log.material_name) targetGroup.materialName = log.material_name;
        if (log.quantity) targetGroup.quantity = log.quantity;
        if (log.supplier_name) targetGroup.supplierName = log.supplier_name;
      }
    });

    // Also mirror scan/closed status from matching purchase_orders records (e.g. PO-000008 / RGP-000008)
    (Array.isArray(trimPOs) ? trimPOs : []).forEach((po) => {
      const candidates = [po.poNumber, po.id, po.designName]
        .map(v => String(v || '').trim())
        .filter(Boolean);
      const matchedGroup = Object.values(rgpGroups).find((g) => {
        const gKey = String(g.rgpNo || '').trim().toLowerCase();
        const gAsPo = gKey.replace(/^rgp-/i, 'po-');
        return candidates.some(c => {
          const cl = c.toLowerCase();
          return cl === gKey || cl === gAsPo || cl.replace(/^po-/i, 'rgp-') === gKey;
        });
      });
      if (!matchedGroup) return;

      if (!matchedGroup.gateEntry && po.gate_scanned) {
        matchedGroup.gateEntry = {
          person_name: po.gate_scanned,
          scanned_at: po.gate_scanned_at || po.date || new Date().toISOString()
        };
      }
      if (!matchedGroup.rgpEntry && (po.material_scanned || po.gate_scanned)) {
        matchedGroup.rgpEntry = {
          person_name: po.material_scanned || po.gate_scanned,
          scanned_at: po.material_scanned_at || po.gate_scanned_at || po.date || new Date().toISOString()
        };
      }
      const poStatusLower = String(po.status || '').toLowerCase();
      if (!matchedGroup.rgpReturn && (po.store_scanned || poStatusLower === 'completed' || poStatusLower === 'closed' || poStatusLower === 'returned')) {
        matchedGroup.rgpReturn = {
          person_name: po.store_scanned || po.material_scanned || po.supervisorName || 'Supervisor',
          scanned_at: po.store_scanned_at || po.material_scanned_at || po.date || new Date().toISOString()
        };
      }
    });

    // Filter to only include actual Returnable Gate Passes (excludes PO scans like PO-11002)
    let rows = Object.values(rgpGroups).filter(row => row.isRealRgp || row.rgpNo.toUpperCase().startsWith('RGP'));

    rows = rows.map(row => {
      const rowStatusLower = String(row.status || '').trim().toLowerCase();
      const rgpNoLower = String(row.rgpNo || '').trim().toLowerCase();
      const isCancelled = rowStatusLower === 'cancelled' || rowStatusLower === 'canceled' || cancelledRgpNos.has(rgpNoLower);
      const isClosed = !isCancelled && (rowStatusLower === 'closed' || rowStatusLower === 'completed');
      const isReturned = !isCancelled && !isClosed && Boolean(
        row.rgpReturn ||
        rowStatusLower === 'returned' ||
        rowStatusLower === 'received'
      );
      const isActive = !isCancelled && !isClosed && !isReturned && rowStatusLower === 'active';
      const isOverdue = !isCancelled && !isClosed && !isReturned && row.expectedReturnDate && (new Date(row.expectedReturnDate) < new Date());
      let computedStatus = 'in_transit';
      if (isCancelled) computedStatus = 'cancelled';
      else if (isClosed) computedStatus = 'closed';
      else if (isReturned) computedStatus = 'returned';
      else if (isOverdue) computedStatus = 'overdue';
      else if (isActive) computedStatus = 'active';

      const agingDays = Math.max(0, Math.floor((new Date() - new Date(row.firstScanDate || Date.now())) / (1000 * 60 * 60 * 24)));

      return {
        ...row,
        isCancelled,
        isClosed,
        isReturned,
        isActive,
        isOverdue,
        computedStatus,
        agingDays
      };
    });

    rows.sort((a, b) => new Date(b.firstScanDate) - new Date(a.firstScanDate));
    return rows;
  }, [trackerRgpList, trackerLogs, trimPOs, cancelledRgpNos]);

  const renderTrackerModal = () => {
    let rgpRows = [...compiledRgpRows];

    // Summary KPI metrics
    const totalCount = rgpRows.length;
    const returnedCount = rgpRows.filter(r => r.computedStatus === 'returned').length;
    const overdueCount = rgpRows.filter(r => r.computedStatus === 'overdue').length;
    const inTransitCount = rgpRows.filter(r => r.computedStatus === 'in_transit').length;

    // Filter by search text if entered
    if (trackerRgpNo && trackerRgpNo.trim()) {
      const q = trackerRgpNo.trim().toLowerCase();
      rgpRows = rgpRows.filter(r =>
        String(r.rgpNo || '').toLowerCase().includes(q) ||
        String(r.supplierName || '').toLowerCase().includes(q) ||
        String(r.materialName || '').toLowerCase().includes(q) ||
        String(r.department || '').toLowerCase().includes(q) ||
        String(r.purpose || '').toLowerCase().includes(q) ||
        (r.associatedLots && r.associatedLots.some(lot => String(lot).toLowerCase().includes(q)))
      );
    }

    // Filter by status pill if selected
    if (trackerStatusFilter !== 'all') {
      rgpRows = rgpRows.filter(r => r.computedStatus === trackerStatusFilter);
    }

    rgpRows.sort((a, b) => new Date(b.firstScanDate) - new Date(a.firstScanDate));

    return (
      <div style={{
        width: '100%',
        backgroundColor: '#ffffff',
        color: '#0f172a',
        border: '1.5px solid #bfdbfe',
        borderRadius: '16px',
        boxShadow: '0 8px 28px -8px rgba(30, 64, 175, 0.14)',
        overflow: 'hidden',
        marginTop: '4px'
      }}>
        {/* Inline Header */}
        <div style={{
          background: 'linear-gradient(135deg, #faf5ff 0%, #eff6ff 100%)',
          borderBottom: '1.5px solid #dbeafe',
          padding: '18px 24px',
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px'
        }}>
          <div>
            <h2 style={{ fontSize: '1.25rem', fontWeight: '800', color: '#1e40af', margin: 0, display: 'flex', alignItems: 'center', gap: '10px' }}>
              <Emoji size={22} mr={0}>🔍</Emoji> RGP Live Tracking &amp; Status Register
            </h2>
            <p style={{ margin: '4px 0 0 0', fontSize: '12.5px', color: '#64748b' }}>
              Real-time security gate scans, outward issues, and inward return checkpoints.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setShowTrackerModal(false)}
            style={{
              background: '#ffffff',
              border: '1.5px solid #bfdbfe',
              borderRadius: '9px',
              color: '#1e40af',
              padding: '8px 14px',
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              fontSize: '12.5px',
              cursor: 'pointer',
              fontWeight: '700',
              transition: 'all 0.15s'
            }}
            onMouseEnter={(e) => { e.currentTarget.style.backgroundColor = '#eff6ff'; }}
            onMouseLeave={(e) => { e.currentTarget.style.backgroundColor = '#ffffff'; }}
          >
            ← Back to RGP Form
          </button>
        </div>

        <div style={{ padding: '22px 24px', backgroundColor: '#ffffff' }}>

          {/* Top Metric Cards */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(170px, 1fr))',
            gap: '12px',
            marginBottom: '18px'
          }}>
            {[
              { label: 'Total Tracked Passes', count: totalCount, filterId: 'all' },
              { label: 'In Transit', count: inTransitCount, filterId: 'in_transit' },
              { label: 'Fully Returned', count: returnedCount, filterId: 'returned' },
              { label: 'Overdue Alert', count: overdueCount, filterId: 'overdue' }
            ].map((stat, idx) => {
              const isSelected = trackerStatusFilter === stat.filterId;
              return (
                <div
                  key={idx}
                  onClick={() => setTrackerStatusFilter(stat.filterId)}
                  style={{
                    padding: '13px 16px',
                    borderRadius: '12px',
                    backgroundColor: isSelected ? '#eff6ff' : '#faf5ff',
                    border: '1.5px solid',
                    borderColor: isSelected ? '#2563eb' : '#bfdbfe',
                    boxShadow: isSelected ? '0 4px 12px rgba(30, 64, 175, 0.14)' : 'none',
                    cursor: 'pointer',
                    transition: 'all 0.15s'
                  }}
                >
                  <div style={{ fontSize: '11px', fontWeight: '700', color: '#1e40af', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                    {stat.label}
                  </div>
                  <div style={{ fontSize: '22px', fontWeight: '800', color: '#1e40af', marginTop: '2px' }}>
                    {stat.count}
                  </div>
                </div>
              );
            })}
          </div>

          {/* Search & Action Bar */}
          <div style={{ display: 'flex', gap: '10px', marginBottom: '20px', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: 1, minWidth: '260px', display: 'flex', alignItems: 'center' }}>
              <input
                type="text"
                placeholder="Search by RGP number (e.g. RGP-000002), Vendor, Material, Lot #..."
                value={trackerRgpNo}
                onChange={(e) => {
                  setTrackerRgpNo(e.target.value);
                  if (trackerError) setTrackerError("");
                }}
                onKeyDown={(e) => { if (e.key === 'Enter') fetchRgpTracking(trackerRgpNo); }}
                style={{
                  width: '100%',
                  boxSizing: 'border-box',
                  padding: '11px 36px 11px 16px',
                  borderRadius: '10px',
                  border: '1.5px solid #cbd5e1',
                  backgroundColor: '#f8fafc',
                  color: '#0f172a',
                  fontSize: '13.5px',
                  outline: 'none'
                }}
              />
              {trackerRgpNo && (
                <button
                  type="button"
                  onClick={() => {
                    setTrackerRgpNo("");
                    setTrackerError("");
                    fetchAllRgpHistory();
                  }}
                  style={{
                    position: 'absolute',
                    right: '10px',
                    background: 'none',
                    border: 'none',
                    color: '#94a3b8',
                    cursor: 'pointer',
                    fontSize: '14px',
                    fontWeight: 'bold',
                    padding: '4px'
                  }}
                  title="Clear search"
                >
                  ✕
                </button>
              )}
            </div>
            <button
              type="button"
              onClick={() => fetchRgpTracking(trackerRgpNo)}
              disabled={trackerLoading}
              style={{
                background: 'linear-gradient(135deg, #0f172a 0%, #172554 55%, #1e3a8a 100%)',
                color: '#ffffff',
                border: 'none',
                borderRadius: '10px',
                padding: '0 22px',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                fontSize: '13.5px',
                boxShadow: '0 3px 10px rgba(30, 64, 175, 0.22)'
              }}
            >
              {trackerLoading ? "Loading..." : "Track / Search"}
            </button>
            <button
              type="button"
              onClick={() => {
                setTrackerRgpNo("");
                setTrackerError("");
                fetchAllRgpHistory();
              }}
              disabled={trackerLoading}
              style={{
                backgroundColor: '#f1f5f9',
                color: '#334155',
                border: '1.5px solid #cbd5e1',
                borderRadius: '10px',
                padding: '0 18px',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                fontSize: '13.5px',
                whiteSpace: 'nowrap'
              }}
            >
              📋 Refresh All
            </button>
          </div>

          {/* Loading or Error */}
          {trackerLoading && (
            <div style={{ textAlign: 'center', padding: '36px 0', color: '#64748b' }}>
              <Emoji size={28}>⏳</Emoji> Fetching live RGP and scanner checkpoints...
            </div>
          )}

          {trackerError && !trackerLoading && (
            <div style={{
              backgroundColor: 'rgba(239, 68, 68, 0.08)',
              border: '1px solid rgba(239, 68, 68, 0.2)',
              borderRadius: '10px',
              padding: '12px 16px',
              color: '#dc2626',
              fontSize: '13px',
              lineHeight: 1.5,
              marginBottom: '16px'
            }}>
              ⚠️ {trackerError}
            </div>
          )}

          {/* Clean Executive Live Tracking Table */}
          {!trackerLoading && rgpRows.length > 0 && (
            <div style={{
              overflowX: 'auto',
              border: '1px solid #cbd5e1',
              borderRadius: '12px',
              boxShadow: '0 4px 14px rgba(15, 43, 61, 0.06)',
              backgroundColor: '#ffffff'
            }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12px', color: '#0f172a' }}>
                <thead>
                  <tr style={{ background: 'linear-gradient(135deg, #0f172a 0%, #172554 55%, #1e3a8a 100%)', color: '#ffffff', borderBottom: '2px solid #1e3a8a' }}>
                    <th style={{ padding: '11px 6px', textAlign: 'center', fontSize: '10.5px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.04em', width: '34px', borderRight: '1px solid rgba(255,255,255,0.14)' }}>#</th>
                    <th style={{ padding: '11px 8px', textAlign: 'left', fontSize: '10.5px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.04em', width: '135px', borderRight: '1px solid rgba(255,255,255,0.14)' }}>RGP No. &amp; Lot</th>
                    <th style={{ padding: '11px 8px', textAlign: 'left', fontSize: '10.5px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.04em', maxWidth: '190px', borderRight: '1px solid rgba(255,255,255,0.14)' }}>Material Detail</th>
                    <th style={{ padding: '11px 8px', textAlign: 'right', fontSize: '10.5px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.04em', whiteSpace: 'nowrap', borderRight: '1px solid rgba(255,255,255,0.14)' }}>Qty</th>
                    <th style={{ padding: '11px 8px', textAlign: 'left', fontSize: '10.5px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.04em', width: '125px', borderRight: '1px solid rgba(255,255,255,0.14)' }}>Vendor / Supplier</th>
                    <th style={{ padding: '11px 6px', textAlign: 'center', fontSize: '10.5px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.04em', whiteSpace: 'nowrap', borderRight: '1px solid rgba(255,255,255,0.14)' }}>Material Out</th>
                    <th style={{ padding: '11px 6px', textAlign: 'center', fontSize: '10.5px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.04em', whiteSpace: 'nowrap', borderRight: '1px solid rgba(255,255,255,0.14)' }}>Material Return</th>
                    <th style={{ padding: '11px 6px', textAlign: 'center', fontSize: '10.5px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.04em', whiteSpace: 'nowrap', borderRight: '1px solid rgba(255,255,255,0.14)' }}>Gate Entry</th>
                    <th style={{ padding: '11px 8px', textAlign: 'center', fontSize: '10.5px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.04em', whiteSpace: 'nowrap', borderRight: '1px solid rgba(255,255,255,0.14)' }}>Status / Aging</th>
                    <th style={{ padding: '11px 8px', textAlign: 'center', fontSize: '10.5px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.04em', whiteSpace: 'nowrap' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rgpRows.slice(0, 100).map((row, idx) => {
                    const isRgp = String(row.rgpNo).toUpperCase().includes('RGP') || row.isRealRgp;
                    const isExpanded = expandedTrackerRgp === row.rgpNo;
                    const uniqueLots = Array.from(new Set(
                      (row.associatedLots || [])
                        .map(l => String(l || '').trim())
                        .filter(l => l && l.toUpperCase() !== 'N/A')
                    ));

                    const cleanRgpNo = String(row.rgpNo).toLowerCase().trim();
                    const hasZipPo = zipHeaders.some(h => String(h.Lot_Number).toLowerCase().trim() === cleanRgpNo) || uniqueLots.some(lot => zipHeaders.some(h => String(h.Lot_Number).toLowerCase().trim() === lot.toLowerCase()));
                    const hasDoriPo = doriOrders.some(h => String(h.Lot_Number).toLowerCase().trim() === cleanRgpNo) || uniqueLots.some(lot => doriOrders.some(h => String(h.Lot_Number).toLowerCase().trim() === lot.toLowerCase()));
                    const hasTrimPo = trimPOs.some(po =>
                      (po.designName && String(po.designName).toLowerCase().trim() === cleanRgpNo) ||
                      (po.poNumber && String(po.poNumber).toLowerCase().trim() === cleanRgpNo)
                    ) || uniqueLots.some(lot => trimPOs.some(po =>
                      (po.designName && String(po.designName).toLowerCase().trim() === lot.toLowerCase()) ||
                      (po.poNumber && String(po.poNumber).toLowerCase().trim() === lot.toLowerCase())
                    ));

                    const pendingBadgeStyle = {
                      backgroundColor: '#fffbeb',
                      color: '#b45309',
                      border: '1px solid #fde68a',
                      padding: '3px 9px',
                      borderRadius: '999px',
                      fontSize: '10.5px',
                      fontWeight: '700',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px',
                      whiteSpace: 'nowrap'
                    };

                    return (
                      <React.Fragment key={row.rgpNo}>
                        <tr
                          style={{
                            borderBottom: isExpanded ? 'none' : '1px solid #e2e8f0',
                            backgroundColor: isExpanded ? '#f1f5f9' : (idx % 2 === 0 ? '#ffffff' : '#f8fafc'),
                            transition: 'background-color 0.15s'
                          }}
                          onMouseEnter={(e) => { if (!isExpanded) e.currentTarget.style.backgroundColor = '#f1f5f9'; }}
                          onMouseLeave={(e) => { if (!isExpanded) e.currentTarget.style.backgroundColor = idx % 2 === 0 ? '#ffffff' : '#f8fafc'; }}
                        >
                          <td style={{ padding: '10px 6px', textAlign: 'center', fontWeight: '700', color: '#64748b' }}>
                            {idx + 1}
                          </td>

                          {/* RGP NO & Linked Lots */}
                          <td style={{ padding: '10px 8px', verticalAlign: 'middle', maxWidth: '145px' }}>
                            <div style={{ display: 'inline-block', fontWeight: '800', color: '#1e40af', fontSize: '12px', fontFamily: 'monospace', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', padding: '2px 8px', borderRadius: '7px', whiteSpace: 'nowrap' }}>
                              {row.rgpNo}
                            </div>
                            {uniqueLots.length > 0 && (
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '4px', marginTop: '4px' }}>
                                <span
                                  title={`Lot: ${uniqueLots.join(', ')}`}
                                  style={{
                                    backgroundColor: '#f8fafc',
                                    color: '#475569',
                                    border: '1px solid #e2e8f0',
                                    padding: '2px 6px',
                                    borderRadius: '5px',
                                    fontSize: '10px',
                                    fontWeight: '700',
                                    whiteSpace: 'nowrap',
                                    maxWidth: '132px',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    display: 'inline-block'
                                  }}
                                >
                                  Lot: {uniqueLots.slice(0, 2).join(', ')}{uniqueLots.length > 2 ? ` +${uniqueLots.length - 2}` : ''}
                                </span>
                              </div>
                            )}
                          </td>

                          {/* Material Detail */}
                          <td style={{ padding: '10px 8px', maxWidth: '190px', verticalAlign: 'middle' }}>
                            <div
                              title={row.materialName}
                              style={{
                                fontWeight: '700',
                                color: '#0f172a',
                                fontSize: '12px',
                                lineHeight: 1.35,
                                display: '-webkit-box',
                                WebkitLineClamp: 2,
                                WebkitBoxOrient: 'vertical',
                                overflow: 'hidden'
                              }}
                            >
                              {row.materialName}
                            </div>
                            {row.purpose && (
                              <div style={{ fontSize: '10.5px', color: '#64748b', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                                Purpose: {row.purpose}
                              </div>
                            )}
                          </td>

                          {/* Quantity */}
                          <td style={{ padding: '10px 8px', textAlign: 'right', fontWeight: '800', color: '#0f2b3d', fontSize: '12.5px', whiteSpace: 'nowrap' }}>
                            {row.quantity}
                          </td>

                          {/* Supplier / Vendor */}
                          <td style={{ padding: '10px 8px', color: '#1e293b', fontWeight: '700', verticalAlign: 'middle', maxWidth: '135px' }}>
                            <div style={{ fontSize: '12px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }} title={row.supplierName || '—'}>{row.supplierName || '—'}</div>
                            {row.department && <div style={{ fontSize: '10.5px', color: '#64748b', fontWeight: '500', marginTop: '2px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>Dept: {row.department}</div>}
                          </td>

                          {/* Material Out Checkpoint */}
                          <td style={{ padding: '12px 10px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                            {row.rgpEntry ? (
                              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
                                <span style={{ backgroundColor: '#eff6ff', color: '#1e40af', border: '1px solid #bfdbfe', padding: '3px 9px', borderRadius: '999px', fontSize: '10.5px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap' }}>
                                  ✓ Done
                                </span>
                                <span style={{ fontWeight: '600', fontSize: '10.5px', color: '#0f172a', marginTop: '2px' }}>{row.rgpEntry.person_name}</span>
                                <span style={{ fontSize: '9.5px', color: '#64748b' }}>{new Date(row.rgpEntry.updated_at || row.rgpEntry.scanned_at).toLocaleDateString('en-GB')}</span>
                              </div>
                            ) : (
                              <span style={pendingBadgeStyle}>
                                <span style={{ fontSize: '8px' }}>●</span>
                                <span>Pending</span>
                              </span>
                            )}
                          </td>

                          {/* Material Return Checkpoint */}
                          <td style={{ padding: '12px 10px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                            {row.rgpReturn ? (
                              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
                                <span style={{ backgroundColor: '#eff6ff', color: '#1e40af', border: '1px solid #bfdbfe', padding: '3px 9px', borderRadius: '999px', fontSize: '10.5px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap' }}>
                                  ✓ Returned
                                </span>
                                <span style={{ fontWeight: '600', fontSize: '10.5px', color: '#0f172a', marginTop: '2px' }}>{row.rgpReturn.person_name}</span>
                                <span style={{ fontSize: '9.5px', color: '#64748b' }}>{new Date(row.rgpReturn.updated_at || row.rgpReturn.scanned_at).toLocaleDateString('en-GB')}</span>
                              </div>
                            ) : (
                              <span style={pendingBadgeStyle}>
                                <span style={{ fontSize: '8px' }}>●</span>
                                <span>Pending</span>
                              </span>
                            )}
                          </td>

                          {/* Gate Entry Checkpoint */}
                          <td style={{ padding: '12px 10px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                            {row.gateEntry ? (
                              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: '2px' }}>
                                <span style={{ backgroundColor: '#eff6ff', color: '#1e40af', border: '1px solid #bfdbfe', padding: '3px 9px', borderRadius: '999px', fontSize: '10.5px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap' }}>
                                  ✓ Done
                                </span>
                                <span style={{ fontWeight: '600', fontSize: '10.5px', color: '#0f172a', marginTop: '2px' }}>{row.gateEntry.person_name}</span>
                                <span style={{ fontSize: '9.5px', color: '#64748b' }}>{new Date(row.gateEntry.updated_at || row.gateEntry.scanned_at).toLocaleDateString('en-GB')}</span>
                              </div>
                            ) : (
                              <span style={pendingBadgeStyle}>
                                <span style={{ fontSize: '8px' }}>●</span>
                                <span>Pending</span>
                              </span>
                            )}
                          </td>

                          {/* Status & Aging */}
                          <td style={{ padding: '12px 10px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                            {row.isReturned ? (
                              <span style={{ backgroundColor: '#ecfdf5', color: '#059669', border: '1px solid #a7f3d0', padding: '4px 10px', borderRadius: '999px', fontSize: '11px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap' }}>
                                ✓ Returned
                              </span>
                            ) : row.isOverdue ? (
                              <span style={{ backgroundColor: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', padding: '4px 10px', borderRadius: '999px', fontSize: '11px', fontWeight: '800', display: 'inline-flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap' }}>
                                ⚠️ Overdue ({row.agingDays}d)
                              </span>
                            ) : (
                              <span style={{ backgroundColor: '#fef3c7', color: '#b45309', border: '1px solid #fde68a', padding: '4px 10px', borderRadius: '999px', fontSize: '11px', fontWeight: '700', display: 'inline-flex', alignItems: 'center', gap: '4px', whiteSpace: 'nowrap' }}>
                                ⏳ {row.agingDays} days
                              </span>
                            )}
                          </td>

                          {/* Actions */}
                          <td style={{ padding: '12px 12px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                            <div style={{ display: 'inline-flex', gap: '6px', justifyContent: 'center', alignItems: 'center', whiteSpace: 'nowrap' }}>
                              <button
                                type="button"
                                onClick={() => handleOpenViewReportRgp(row)}
                                style={{
                                  padding: '6px 11px',
                                  borderRadius: '7px',
                                  border: 'none',
                                  background: 'linear-gradient(135deg, #2563eb 0%, #1e3a8a 100%)',
                                  color: '#FFFFFF',
                                  fontSize: '11.5px',
                                  fontWeight: '700',
                                  cursor: 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  whiteSpace: 'nowrap',
                                  boxShadow: '0 2px 6px rgba(30, 58, 138, 0.22)'
                                }}
                                title={`View all material & item details for ${row.rgpNo}`}
                              >
                                <span>👁️ View</span>
                              </button>
                              <button
                                type="button"
                                onClick={() => handleDownloadRowRgpPdf(row)}
                                disabled={downloadingReportRgp === row.rgpNo}
                                title={`Download Official ${row.rgpNo} PDF`}
                                style={{
                                  padding: '6px 12px',
                                  borderRadius: '7px',
                                  border: 'none',
                                  background: 'linear-gradient(135deg, #4A181F 0%, #361015 100%)',
                                  color: '#FFFFFF',
                                  fontSize: '11.5px',
                                  fontWeight: '700',
                                  cursor: downloadingReportRgp === row.rgpNo ? 'wait' : 'pointer',
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '5px',
                                  whiteSpace: 'nowrap',
                                  boxShadow: '0 2px 6px rgba(74, 24, 31, 0.2)'
                                }}
                              >
                                <Download size={13} />
                                <span>{downloadingReportRgp === row.rgpNo ? 'Loading...' : 'PDF'}</span>
                              </button>
                              {isAdmin && !row.isCancelled && (
                                <button
                                  type="button"
                                  onClick={() => handleOpenCancelRgp(row)}
                                  title={`Cancel ${row.rgpNo} (Admin Only)`}
                                  style={{
                                    padding: '6px 10px',
                                    borderRadius: '7px',
                                    border: '1px solid #fca5a5',
                                    background: '#fef2f2',
                                    color: '#dc2626',
                                    fontSize: '11.5px',
                                    fontWeight: '700',
                                    cursor: 'pointer',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '4px',
                                    whiteSpace: 'nowrap'
                                  }}
                                >
                                  <Ban size={13} />
                                  <span>Cancel</span>
                                </button>
                              )}
                            </div>
                          </td>
                        </tr>

                        {/* Expanded Detail View */}
                        {isExpanded && (
                          <tr style={{ backgroundColor: '#f8fafc', borderBottom: '2px solid #cbd5e1' }}>
                            <td colSpan={10} style={{ padding: '16px 20px' }}>
                              <div style={{
                                backgroundColor: '#ffffff',
                                borderRadius: '12px',
                                border: '1.5px solid #e2e8f0',
                                padding: '16px 20px',
                                boxShadow: '0 4px 12px rgba(0,0,0,0.03)'
                              }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', flexWrap: 'wrap', gap: '10px' }}>
                                  <h4 style={{ margin: 0, fontSize: '13.5px', fontWeight: '800', color: '#0f2b3d' }}>
                                    📦 Full RGP Pass Breakdown ({row.rgpNo})
                                  </h4>
                                  <div style={{ display: 'flex', gap: '12px', fontSize: '12px', color: '#64748b' }}>
                                    {row.preparedBy && <span><strong>Prepared By:</strong> {row.preparedBy}</span>}
                                    {row.authorizedBy && <span><strong>Authorized:</strong> {row.authorizedBy}</span>}
                                    {row.expectedReturnDate && <span><strong>Exp. Return:</strong> {new Date(row.expectedReturnDate).toLocaleDateString('en-GB')}</span>}
                                    {row.vehicleNo && <span><strong>Vehicle:</strong> {row.vehicleNo}</span>}
                                  </div>
                                </div>

                                {/* Item Matrix Rows */}
                                {row.rawEntries && row.rawEntries.length > 0 ? (
                                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', backgroundColor: '#f8fafc', borderRadius: '8px', overflow: 'hidden', marginBottom: '14px' }}>
                                    <thead>
                                      <tr style={{ backgroundColor: '#f1f5f9', borderBottom: '1px solid #e2e8f0', color: '#475569' }}>
                                        <th style={{ padding: '8px 10px', textAlign: 'left', fontWeight: '700' }}>LOT NO.</th>
                                        <th style={{ padding: '8px 10px', textAlign: 'left', fontWeight: '700' }}>ITEM / MATERIAL DESCRIPTION</th>
                                        <th style={{ padding: '8px 10px', textAlign: 'center', fontWeight: '700' }}>ISSUE QTY</th>
                                        <th style={{ padding: '8px 10px', textAlign: 'center', fontWeight: '700' }}>UOM</th>
                                        <th style={{ padding: '8px 10px', textAlign: 'left', fontWeight: '700' }}>DEPARTMENT</th>
                                        <th style={{ padding: '8px 10px', textAlign: 'left', fontWeight: '700' }}>PURPOSE</th>
                                      </tr>
                                    </thead>
                                    <tbody>
                                      {row.rawEntries.map((ent, eIdx) => (
                                        <tr key={eIdx} style={{ borderBottom: '1px solid #e2e8f0' }}>
                                          <td style={{ padding: '8px 10px', fontWeight: '700', color: '#2563eb', fontFamily: 'monospace' }}>{ent.lotNo || '—'}</td>
                                          <td style={{ padding: '8px 10px', fontWeight: '600', color: '#0f172a' }}>{ent.itemDesc || '—'}</td>
                                          <td style={{ padding: '8px 10px', textAlign: 'center', fontWeight: '800', color: '#059669' }}>{ent.qty1 || 0}</td>
                                          <td style={{ padding: '8px 10px', textAlign: 'center', color: '#64748b' }}>{ent.uom || 'PCS'}</td>
                                          <td style={{ padding: '8px 10px', color: '#334155' }}>{ent.department || 'Store'}</td>
                                          <td style={{ padding: '8px 10px', color: '#334155' }}>{ent.purpose || 'Processing'}</td>
                                        </tr>
                                      ))}
                                    </tbody>
                                  </table>
                                ) : (
                                  <div style={{ padding: '10px 0', fontSize: '12px', color: '#64748b' }}>
                                    No itemized sub-entries logged for this pass.
                                  </div>
                                )}

                                {/* Live Scanner Checkpoint Timeline */}
                                <div style={{ marginTop: '10px' }}>
                                  <div style={{ fontSize: '11.5px', fontWeight: '700', color: '#475569', textTransform: 'uppercase', marginBottom: '8px' }}>
                                    🛡️ Security &amp; Gate Checkpoint Audit Trail ({row.allScans.length} events logged)
                                  </div>
                                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '10px' }}>
                                    {[
                                      { label: 'Material Out', data: row.rgpEntry, color: '#1e40af', bg: '#eff6ff' },
                                      { label: 'Material Return', data: row.rgpReturn, color: '#1e40af', bg: '#eff6ff' },
                                      { label: 'Gate Entry', data: row.gateEntry, color: '#1e40af', bg: '#eff6ff' }
                                    ].map((cp, cpIdx) => (
                                      <div key={cpIdx} style={{
                                        padding: '10px 12px',
                                        borderRadius: '8px',
                                        backgroundColor: cp.data ? cp.bg : '#f8fafc',
                                        border: `1px solid ${cp.data ? cp.color + '40' : '#e2e8f0'}`
                                      }}>
                                        <div style={{ fontSize: '11px', fontWeight: '700', color: cp.data ? cp.color : '#64748b' }}>
                                          {cp.data ? '✓ ' : '● '}{cp.label}
                                        </div>
                                        {cp.data ? (
                                          <div style={{ marginTop: '4px', fontSize: '11.5px', color: '#0f172a' }}>
                                            <div><strong>By:</strong> {cp.data.person_name}</div>
                                            <div style={{ fontSize: '10.5px', color: '#64748b' }}>{new Date(cp.data.scanned_at).toLocaleString('en-GB')}</div>
                                          </div>
                                        ) : (
                                          <div style={{ marginTop: '4px', fontSize: '11px', color: '#94a3b8' }}>
                                            Awaiting checkpoint scan
                                          </div>
                                        )}
                                      </div>
                                    ))}
                                  </div>
                                </div>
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

          {!trackerLoading && rgpRows.length === 0 && (
            <div style={{ textAlign: 'center', padding: '48px 20px', color: '#64748b' }}>
              <Emoji size={36}>🔍</Emoji>
              <h4 style={{ margin: '12px 0 4px 0', fontSize: '15px', color: '#1e40af' }}>No tracking records match</h4>
              <p style={{ margin: 0, fontSize: '13px' }}>Try searching by another RGP number or click "Refresh All".</p>
            </div>
          )}
        </div>
      </div>
    );
  };

  // Helper to format checkpoint scan person and time
  const getScanCheckpointInfo = (scanObj, fallbackPerson = '', fallbackTime = '') => {
    if (scanObj && scanObj.person_name) {
      const person = scanObj.person_name;
      const timeStr = scanObj.scanned_at ? new Date(scanObj.scanned_at).toLocaleString('en-GB') : '';
      return { person, time: timeStr, text: `${person} ${timeStr ? `(${timeStr})` : ''}` };
    }
    if (fallbackPerson) {
      const timeStr = fallbackTime ? new Date(fallbackTime).toLocaleString('en-GB') : '';
      return { person: fallbackPerson, time: timeStr, text: `${fallbackPerson} ${timeStr ? `(${timeStr})` : ''}` };
    }
    return { person: '—', time: '—', text: '—' };
  };

  // Simple status language helper
  const getSimpleStatusText = (row) => {
    if (row.computedStatus === 'returned' || row.rgpReturn) {
      return 'Returned (Material Back)';
    }
    if (row.computedStatus === 'overdue') {
      return `Overdue (${row.agingDays || 0}d - Material Out)`;
    }
    return 'Dispatched (Material Out)';
  };

  // PDF Export for RGP Entries Master Report
  const handleExportReportPDF = (rowsToExport = null) => {
    try {
      const sourceRows = Array.isArray(rowsToExport) && rowsToExport.length >= 0 ? rowsToExport : compiledRgpRows;
      if (!sourceRows.length) {
        alert('No RGP records available to export.');
        return;
      }

      const doc = new jsPDF({ orientation: 'landscape', unit: 'mm', format: 'a4' });
      const pageW = doc.internal.pageSize.getWidth();
      const pageH = doc.internal.pageSize.getHeight();

      // Executive Burgundy Header Banner
      doc.setFillColor(74, 24, 31);
      doc.rect(0, 0, pageW, 20, 'F');
      doc.setDrawColor(158, 139, 118);
      doc.setLineWidth(0.7);
      doc.line(0, 20, pageW, 20);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(13.5);
      doc.setTextColor(255, 255, 255);
      doc.text('RETURNABLE GATE PASS (RGP) — MASTER ENTRIES REPORT', 12, 9.5);

      // Totals & Metadata Strip
      let totalSubItems = 0;
      let totalQtySum = 0;
      sourceRows.forEach((r) => {
        const ents = Array.isArray(r.rawEntries) ? r.rawEntries : [];
        if (ents.length > 0) {
          totalSubItems += ents.length;
          ents.forEach((e) => { totalQtySum += parseFloat(e.qty1) || 0; });
        } else {
          totalSubItems += 1;
          totalQtySum += parseFloat(r.quantity) || 0;
        }
      });

      const filterDesc = [
        reportFilterType !== 'all' ? `Type: ${reportFilterType}` : null,
        reportFilterStatus !== 'all' ? `Status: ${reportFilterStatus}` : null,
        reportSearch.trim() ? `Search: "${reportSearch.trim()}"` : null
      ].filter(Boolean).join(' | ') || 'All Records';

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(246, 243, 238);
      doc.text(
        `RGP Passes: ${sourceRows.length}   |   Item Entries: ${totalSubItems}   |   Total Qty: ${totalQtySum.toLocaleString()}   |   Scope: ${filterDesc}`,
        12,
        15.8
      );
      doc.text(`Generated: ${new Date().toLocaleString('en-GB')}`, pageW - 12, 15.8, { align: 'right' });

      const tableRows = [];
      let grandTotalPcs = 0;
      let pendingRgpCount = 0;
      let completedRgpCount = 0;
      let pendingPcs = 0;
      let completedPcs = 0;

      sourceRows.forEach((row) => {
        const isCompleted = row.computedStatus === 'returned';
        const statusText = isCompleted
          ? 'Returned'
          : (row.computedStatus === 'overdue' ? `Overdue (${row.agingDays}d)` : 'Dispatched');
        const dateStr = row.firstScanDate ? new Date(row.firstScanDate).toLocaleDateString('en-GB') : '-';
        const outInfo = getScanCheckpointInfo(row.rgpEntry, row.preparedBy, row.firstScanDate);
        const returnInfo = getScanCheckpointInfo(row.rgpReturn);
        const typeLabel = row.rawRgp?.rgpType || row.purpose || 'RGP';

        const ents = Array.isArray(row.rawEntries) ? row.rawEntries : [];
        let lotDisplay = '-';
        let descDisplay = row.materialName || '-';
        let deptDisplay = row.department || 'Store';
        let rowTotalQty = parseFloat(row.quantity) || 0;
        let uomDisplay = 'PCS';

        if (ents.length > 0) {
          const uniqueLots = Array.from(new Set(ents.map(e => String(e.lotNo || '').trim()).filter(Boolean)));
          lotDisplay = uniqueLots.length > 0 ? uniqueLots.join(', ') : '-';

          const uniqueDepts = Array.from(new Set(ents.map(e => String(e.department || '').trim()).filter(Boolean)));
          if (uniqueDepts.length > 0) deptDisplay = uniqueDepts.join(', ');

          const computedQty = ents.reduce((sum, e) => sum + (parseFloat(e.qty1) || 0), 0);
          if (computedQty > 0) rowTotalQty = computedQty;

          const uniqueUoms = Array.from(new Set(ents.map(e => String(e.uom || 'PCS').trim()).filter(Boolean)));
          if (uniqueUoms.length === 1) uomDisplay = uniqueUoms[0];

          // Build clean one-line-friendly consolidated description with color/item & qty breakdown
          const itemParts = ents.map((e) => {
            const rawDesc = String(e.itemDesc || '').trim();
            // Strip verbose "(30 cut pcs x 1/pc)" suffix when qty is shown clearly alongside
            const shortName = rawDesc.replace(/\s*\([^)]*(?:cut\s*pcs|pcs\s*x)[^)]*\)\s*/gi, '').trim() || rawDesc;
            return `${shortName || 'Item'} (${e.qty1 || 0} ${e.uom || 'PCS'})`;
          });
          descDisplay = itemParts.join(', ');
        }

        grandTotalPcs += rowTotalQty;
        if (isCompleted) {
          completedRgpCount += 1;
          completedPcs += rowTotalQty;
        } else {
          pendingRgpCount += 1;
          pendingPcs += rowTotalQty;
        }

        tableRows.push({
          statusType: row.computedStatus,
          cells: [
            row.rgpNo || '-',
            dateStr,
            row.supplierName || '-',
            typeLabel,
            lotDisplay,
            descDisplay,
            `${rowTotalQty.toLocaleString()} ${uomDisplay}`,
            deptDisplay,
            outInfo.text || '-',
            returnInfo.text || '-',
            statusText
          ]
        });
      });

      autoTable(doc, {
        startY: 25,
        head: [['RGP NO', 'DATE', 'VENDOR', 'TYPE', 'LOT NO', 'ITEM DESCRIPTION & QTY BREAKDOWN', 'TOTAL PCS', 'DEPT', 'OUT SCAN', 'RETURN SCAN', 'STATUS']],
        body: tableRows.map((r) => r.cells),
        foot: [[
          `TOTAL (${sourceRows.length})`,
          '',
          '',
          '',
          '',
          `${totalSubItems} Item Entries Across ${sourceRows.length} RGP Passes`,
          `${grandTotalPcs.toLocaleString()} PCS`,
          '',
          '',
          '',
          ''
        ]],
        theme: 'grid',
        styles: {
          fontSize: 7.3,
          cellPadding: 2.5,
          lineColor: [226, 217, 206],
          lineWidth: 0.25,
          textColor: [36, 24, 26],
          valign: 'middle'
        },
        headStyles: {
          fillColor: [74, 24, 31],
          textColor: [250, 248, 245],
          fontStyle: 'bold',
          fontSize: 7.5,
          lineColor: [54, 16, 21],
          lineWidth: 0.35
        },
        footStyles: {
          fillColor: [246, 243, 238],
          textColor: [54, 16, 21],
          fontStyle: 'bold',
          fontSize: 8,
          lineColor: [158, 139, 118],
          lineWidth: 0.35
        },
        alternateRowStyles: {
          fillColor: [250, 248, 245]
        },
        columnStyles: {
          0: { cellWidth: 21, fontStyle: 'bold' },
          1: { cellWidth: 18 },
          2: { cellWidth: 23 },
          3: { cellWidth: 16 },
          4: { cellWidth: 16, fontStyle: 'bold' },
          5: { cellWidth: 74 },
          6: { cellWidth: 20, halign: 'right', fontStyle: 'bold' },
          7: { cellWidth: 17 },
          8: { cellWidth: 28 },
          9: { cellWidth: 28 },
          10: { cellWidth: 20, halign: 'center', fontStyle: 'bold' }
        },
        didParseCell: function (data) {
          if (data.section === 'body') {
            const meta = tableRows[data.row.index];
            if (data.column.index === 0) {
              data.cell.styles.textColor = [74, 24, 31];
            }
            if (data.column.index === 6) {
              data.cell.styles.textColor = [21, 128, 61];
            }
            if (data.column.index === 10 && meta) {
              if (meta.statusType === 'returned') {
                data.cell.styles.textColor = [21, 128, 61];
              } else if (meta.statusType === 'overdue') {
                data.cell.styles.textColor = [185, 28, 28];
              } else {
                data.cell.styles.textColor = [180, 83, 9];
              }
            }
          }
          if (data.section === 'foot' && data.column.index === 6) {
            data.cell.styles.halign = 'right';
          }
        },
        didDrawPage: function (data) {
          const pageCount = doc.internal.getNumberOfPages();
          doc.setFontSize(7.5);
          doc.setTextColor(106, 91, 86);
          doc.text('Textile ERP — RGP Master Audit Report', 12, pageH - 6);
          doc.text(`Page ${data.pageNumber} of ${pageCount}`, pageW - 12, pageH - 6, { align: 'right' });
        },
        margin: { left: 8, right: 8, top: 24, bottom: 12 }
      });

      // Small Summary Box at End of Report: Pending RGP, Complete RGP, Total RGP
      let summaryY = (doc.lastAutoTable?.finalY || 40) + 6;
      const boxH = 22;
      if (summaryY + boxH > pageH - 12) {
        doc.addPage();
        summaryY = 18;
      }

      const boxW = 144;
      const boxX = 8;

      // Outer card background & border
      doc.setFillColor(250, 248, 245);
      doc.setDrawColor(158, 139, 118);
      doc.setLineWidth(0.4);
      doc.roundedRect(boxX, summaryY, boxW, boxH, 2, 2, 'FD');

      // Burgundy top strip inside summary box
      doc.setFillColor(74, 24, 31);
      doc.rect(boxX, summaryY, boxW, 6.5, 'F');
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(7.5);
      doc.setTextColor(250, 248, 245);
      doc.text('RGP STATUS SUMMARY', boxX + 4, summaryY + 4.5);

      const colW = boxW / 3;
      const drawMetric = (colIdx, label, countVal, qtyVal, countColor) => {
        const x = boxX + colIdx * colW;
        if (colIdx > 0) {
          doc.setDrawColor(226, 217, 206);
          doc.setLineWidth(0.3);
          doc.line(x, summaryY + 7.5, x, summaryY + boxH - 1.5);
        }
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(7);
        doc.setTextColor(106, 91, 86);
        doc.text(label, x + 4, summaryY + 11.2);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10.5);
        doc.setTextColor(countColor[0], countColor[1], countColor[2]);
        doc.text(`${countVal} RGP`, x + 4, summaryY + 16.5);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        doc.setTextColor(80, 70, 68);
        doc.text(`(${qtyVal.toLocaleString()} PCS)`, x + 4, summaryY + 20.2);
      };

      drawMetric(0, 'PENDING RGP', pendingRgpCount, pendingPcs, [185, 28, 28]);
      drawMetric(1, 'COMPLETE RGP', completedRgpCount, completedPcs, [21, 128, 61]);
      drawMetric(2, 'TOTAL RGP', sourceRows.length, grandTotalPcs, [74, 24, 31]);

      // Refresh footer page numbers if summary added a new page
      const totalPages = doc.internal.getNumberOfPages();
      doc.setPage(totalPages);
      doc.setFontSize(7.5);
      doc.setTextColor(106, 91, 86);
      doc.text('Textile ERP - RGP Master Audit Report', 12, pageH - 6);
      doc.text(`Page ${totalPages} of ${totalPages}`, pageW - 12, pageH - 6, { align: 'right' });

      doc.save(`RGP_Master_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch (err) {
      console.error('PDF export error:', err);
      alert('Failed to generate RGP Report PDF: ' + (err.message || 'Unknown error'));
    }
  };

  // CSV / Excel Export for RGP Entries Master Report
  const handleExportReportCSV = (rowsToExport = null) => {
    try {
      const sourceRows = Array.isArray(rowsToExport) && rowsToExport.length >= 0 ? rowsToExport : compiledRgpRows;
      const headers = [
        'RGP Number', 'Date', 'Vendor / Party', 'Lot Number', 'Item Description', 'Qty', 'UOM',
        'Department', 'Purpose', 'Vehicle No', 'Prepared By', 'Authorized By',
        'Material Out Scan Person', 'Material Out Scan Time',
        'Gate Checkin Scan Person', 'Gate Checkin Scan Time',
        'Store Inward Scan Person', 'Store Inward Scan Time',
        'Return Received Scan Person', 'Return Received Scan Time',
        'Material Status'
      ];
      const csvRows = [headers.join(',')];

      sourceRows.forEach(row => {
        const dateStr = new Date(row.firstScanDate).toLocaleDateString('en-GB');
        const statusText = getSimpleStatusText(row);

        const outInfo = getScanCheckpointInfo(row.rgpEntry, row.preparedBy, row.firstScanDate);
        const gateInfo = getScanCheckpointInfo(row.gateEntry);
        const storeInfo = getScanCheckpointInfo(row.materialIn);
        const returnInfo = getScanCheckpointInfo(row.rgpReturn);

        if (row.rawEntries && row.rawEntries.length > 0) {
          row.rawEntries.forEach(ent => {
            csvRows.push([
              `"${row.rgpNo}"`,
              `"${dateStr}"`,
              `"${row.supplierName || ''}"`,
              `"${ent.lotNo || ''}"`,
              `"${(ent.itemDesc || '').replace(/"/g, '""')}"`,
              `"${ent.qty1 || 0}"`,
              `"${ent.uom || 'PCS'}"`,
              `"${ent.department || row.department || ''}"`,
              `"${ent.purpose || row.purpose || ''}"`,
              `"${row.vehicleNo || ''}"`,
              `"${row.preparedBy || ''}"`,
              `"${row.authorizedBy || ''}"`,
              `"${outInfo.person}"`,
              `"${outInfo.time}"`,
              `"${gateInfo.person}"`,
              `"${gateInfo.time}"`,
              `"${storeInfo.person}"`,
              `"${storeInfo.time}"`,
              `"${returnInfo.person}"`,
              `"${returnInfo.time}"`,
              `"${statusText}"`
            ].join(','));
          });
        } else {
          csvRows.push([
            `"${row.rgpNo}"`,
            `"${dateStr}"`,
            `"${row.supplierName || ''}"`,
            '""',
            `"${(row.materialName || '').replace(/"/g, '""')}"`,
            `"${row.quantity || 0}"`,
            '"PCS"',
            `"${row.department || ''}"`,
            `"${row.purpose || ''}"`,
            `"${row.vehicleNo || ''}"`,
            `"${row.preparedBy || ''}"`,
            `"${row.authorizedBy || ''}"`,
            `"${outInfo.person}"`,
            `"${outInfo.time}"`,
            `"${gateInfo.person}"`,
            `"${gateInfo.time}"`,
            `"${storeInfo.person}"`,
            `"${storeInfo.time}"`,
            `"${returnInfo.person}"`,
            `"${returnInfo.time}"`,
            `"${statusText}"`
          ].join(','));
        }
      });

      const blob = new Blob([csvRows.join('\n')], { type: 'text/csv;charset=utf-8;' });
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.setAttribute('href', url);
      link.setAttribute('download', `RGP_All_Entries_Report_${new Date().toISOString().slice(0, 10)}.csv`);
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } catch (err) {
      console.error('CSV export error:', err);
    }
  };

  // Download real RGP PDF for any row in the RGP Report
  const resolveFullRgpPayload = async (row) => {
    const rgpNo = String(row?.rgpNo || row?.rawRgp?.rgpNo || '').trim();
    const raw = row?.rawRgp || {};
    const existingEntries =
      (Array.isArray(raw.entries) && raw.entries.length > 0 && raw.entries) ||
      (Array.isArray(row?.rawEntries) && row.rawEntries.length > 0 && row.rawEntries) ||
      null;

    if (existingEntries) {
      return {
        ...raw,
        rgpNo,
        date: raw.date || (row.firstScanDate ? new Date(row.firstScanDate).toISOString().split('T')[0] : ''),
        rgpType: raw.rgpType || row.purpose || 'RGP',
        vendor: raw.vendor || row.supplierName || '',
        expectedReturnDate: raw.expectedReturnDate || row.expectedReturnDate || '',
        purpose: raw.purpose || row.purpose || '',
        department: raw.department || row.department || '',
        preparedBy: raw.preparedBy || row.preparedBy || '',
        authorizedBy: raw.authorizedBy || row.authorizedBy || '',
        vehicleNo: raw.vehicleNo || row.vehicleNo || '',
        remarks: raw.remarks || row.remarks || '',
        entries: existingEntries
      };
    }

    // Try fetching from Old RGP (Fabric_RGP / Fabric_RGP_Items synced in MySQL old_rgp)
    try {
      const res = await fetch(`${getBackendUrl()}/api/old-rgp?search=${encodeURIComponent(rgpNo)}&limit=50`);
      if (res.ok) {
        const data = await res.json();
        const records = Array.isArray(data?.records) ? data.records : [];
        const targetNorm = rgpNo.toLowerCase();
        const match = records.find(r => String(r['RGP No'] || r['RGP No.'] || r.rgp_no || '').trim().toLowerCase() === targetNorm);
        if (match) {
          const itemRecords = Array.isArray(match.items) ? match.items : [];
          const mappedEntries = itemRecords.length > 0
            ? itemRecords.map(r => ({
              lotNo: r['Lot No '] || r['Lot No'] || r['Lot'] || '',
              itemDesc: r['Description'] || r['Item Description'] || '',
              qty1: Number(r['Qty1']) || Number(r['Qty']) || 0,
              qty2: Number(r['Qty2']) || Number(r['Bags']) || 0,
              bags: Number(r['Bags']) || Number(r['Qty2']) || 0,
              uom: r['UOM'] || match['UOM'] || 'PCS',
              department: r['Department'] || match['Department'] || 'Store',
              purpose: r['Purpose'] || match['Purpose'] || ''
            }))
            : [{
              lotNo: '',
              itemDesc: match['Item Description'] || row.materialName || '—',
              qty1: Number(match['Quantity Sent']) || Number(match['Qty']) || Number(row.quantity) || 1,
              qty2: 0,
              bags: 0,
              uom: match['UOM'] || 'PCS',
              department: match['Department'] || 'Store',
              purpose: match['Purpose'] || ''
            }];

          return {
            rgpNo: match['RGP No'] || match['RGP No.'] || rgpNo,
            date: match['Date'] || (row.firstScanDate ? new Date(row.firstScanDate).toISOString().split('T')[0] : ''),
            rgpType: match['RGP Type'] || 'Fabric',
            vendor: match['Vendor / Party'] || match['Vendor'] || match['Party'] || row.supplierName || '',
            expectedReturnDate: match['Expected Return Date'] || '',
            vehicleNo: match['Vehicle No'] || match['Vehicle No.'] || '',
            preparedBy: match['Prepared By'] || '',
            authorizedBy: match['Authorized By'] || '',
            remarks: match['Remarks'] || '',
            department: match['Department'] || 'Store',
            purpose: match['Purpose'] || '',
            entries: mappedEntries
          };
        }
      }
    } catch (e) {
      console.warn('Old RGP lookup fallback warning:', e.message);
    }

    // Final fallback to scan row summary
    return {
      ...raw,
      rgpNo,
      date: raw.date || (row.firstScanDate ? new Date(row.firstScanDate).toISOString().split('T')[0] : ''),
      rgpType: raw.rgpType || row.purpose || 'Check-in',
      vendor: raw.vendor || row.supplierName || '',
      purpose: raw.purpose || row.purpose || '',
      department: raw.department || row.department || '',
      preparedBy: raw.preparedBy || row.preparedBy || '',
      authorizedBy: raw.authorizedBy || row.authorizedBy || '',
      vehicleNo: raw.vehicleNo || row.vehicleNo || '',
      remarks: raw.remarks || row.remarks || '',
      entries: [{
        lotNo: row.lotNo || raw.lotNo || '—',
        department: row.department || raw.department || 'Store',
        itemDesc: row.materialName || raw.materialName || '—',
        purpose: row.purpose || raw.purpose || 'Check-in',
        uom: row.uom || raw.uom || 'PCS',
        qty1: Number(row.quantity ?? raw.quantity ?? 1) || 1,
        bags: Number(row.bags ?? raw.bags ?? 0) || 0
      }]
    };
  };

  const handleOpenViewReportRgp = async (row) => {
    setViewingReportRgpRow(row);
    if ((!row.rawRgp || !(row.rawRgp.entries?.length > 0)) && !(row.rawEntries?.length > 0)) {
      setLoadingViewReportRgp(true);
      try {
        const resolved = await resolveFullRgpPayload(row);
        setViewingReportRgpRow(prev => {
          if (!prev || prev.rgpNo !== row.rgpNo) return prev;
          const totalQty = (resolved.entries || []).reduce((s, e) => s + (Number(e.qty1) || 0), 0);
          return {
            ...prev,
            supplierName: resolved.vendor || prev.supplierName,
            firstScanDate: resolved.date || prev.firstScanDate,
            expectedReturnDate: resolved.expectedReturnDate || prev.expectedReturnDate,
            vehicleNo: resolved.vehicleNo || prev.vehicleNo,
            preparedBy: resolved.preparedBy || prev.preparedBy,
            authorizedBy: resolved.authorizedBy || prev.authorizedBy,
            remarks: resolved.remarks || prev.remarks,
            quantity: totalQty > 0 ? totalQty : prev.quantity,
            rawRgp: resolved,
            rawEntries: resolved.entries
          };
        });
      } finally {
        setLoadingViewReportRgp(false);
      }
    } else {
      setLoadingViewReportRgp(false);
    }
  };

  const handleDownloadRowRgpPdf = async (row) => {
    const rgpNo = row?.rgpNo || row?.rawRgp?.rgpNo;
    if (!rgpNo || downloadingReportRgp) return;
    setDownloadingReportRgp(rgpNo);
    try {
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

      const payload = await resolveFullRgpPayload(row);

      const doc = generateRgpPDF({
        payload,
        options: { qrEntryImage: entryQR, qrReturnImage: returnQR, qrGateImage: gateQR }
      });
      doc.save(`${rgpNo}.pdf`);
    } catch (err) {
      console.error('Failed to download RGP PDF:', err);
      alert('Failed to download RGP PDF: ' + (err.message || 'Unknown error'));
    } finally {
      setDownloadingReportRgp(null);
    }
  };

  // Render RGP All Entries Master Report View
  const renderRgpEntriesReportView = () => {
    const filteredReportRows = compiledRgpRows.filter(row => {
      const q = reportSearch.toLowerCase().trim();
      let textMatches = true;
      if (q) {
        const rgpNoMatch = String(row.rgpNo || '').toLowerCase().includes(q);
        const supplierMatch = String(row.supplierName || '').toLowerCase().includes(q);
        const deptMatch = String(row.department || '').toLowerCase().includes(q);
        const purposeMatch = String(row.purpose || '').toLowerCase().includes(q);
        const prepMatch = String(row.preparedBy || '').toLowerCase().includes(q);
        const authMatch = String(row.authorizedBy || '').toLowerCase().includes(q);
        const vehicleMatch = String(row.vehicleNo || '').toLowerCase().includes(q);

        const subEntriesMatch = (row.rawEntries || []).some(ent =>
          String(ent.lotNo || '').toLowerCase().includes(q) ||
          String(ent.itemDesc || '').toLowerCase().includes(q) ||
          String(ent.department || '').toLowerCase().includes(q)
        );

        textMatches = rgpNoMatch || supplierMatch || deptMatch || purposeMatch || prepMatch || authMatch || vehicleMatch || subEntriesMatch;
      }

      let typeMatches = true;
      if (reportFilterType !== 'all') {
        const rgpTypeStr = String(row.rawRgp?.rgpType || row.materialName || '').toLowerCase();
        typeMatches = rgpTypeStr.includes(reportFilterType.toLowerCase());
      }

      let statusMatches = true;
      if (reportFilterStatus !== 'all') {
        if (reportFilterStatus === 'Active') {
          statusMatches = row.computedStatus === 'active';
        } else if (reportFilterStatus === 'Cancelled') {
          statusMatches = row.computedStatus === 'cancelled';
        } else if (reportFilterStatus === 'Closed') {
          statusMatches = row.computedStatus === 'closed';
        } else if (reportFilterStatus === 'Returned') {
          statusMatches = row.computedStatus === 'returned' || row.computedStatus === 'closed';
        } else if (reportFilterStatus === 'Dispatched') {
          statusMatches = row.computedStatus === 'in_transit' || row.computedStatus === 'overdue';
        } else if (reportFilterStatus === 'Overdue') {
          statusMatches = row.computedStatus === 'overdue';
        }
      }

      return textMatches && typeMatches && statusMatches;
    });

    const totalPasses = filteredReportRows.length;
    let totalEntriesCount = 0;
    let totalIssuedQtySum = 0;

    filteredReportRows.forEach(row => {
      if (row.rawEntries && row.rawEntries.length > 0) {
        totalEntriesCount += row.rawEntries.length;
        row.rawEntries.forEach(ent => {
          totalIssuedQtySum += parseFloat(ent.qty1) || 0;
        });
      } else {
        totalEntriesCount += 1;
        totalIssuedQtySum += parseFloat(row.quantity) || 0;
      }
    });

    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '14px', marginTop: '6px' }}>
        {/* KPI Cards Summary Header — Royal Purple & White */}
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: '12px' }}>
          <div style={{ padding: '14px 18px', borderRadius: '12px', backgroundColor: '#f8fbff', border: '1px solid #bfdbfe', borderTop: '3px solid #2563eb', boxShadow: '0 2px 8px rgba(37, 99, 235, 0.06)' }}>
            <div style={{ fontSize: '11px', fontWeight: '800', color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.4px' }}>Total RGP Passes</div>
            <div style={{ fontSize: '24px', fontWeight: '900', color: '#1e3a8a', marginTop: '4px' }}>{totalPasses}</div>
          </div>
          <div style={{ padding: '14px 18px', borderRadius: '12px', backgroundColor: '#f8fbff', border: '1px solid #bfdbfe', borderTop: '3px solid #3b82f6', boxShadow: '0 2px 8px rgba(37, 99, 235, 0.06)' }}>
            <div style={{ fontSize: '11px', fontWeight: '800', color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.4px' }}>Total Item Sub-Entries</div>
            <div style={{ fontSize: '24px', fontWeight: '900', color: '#1d4ed8', marginTop: '4px' }}>{totalEntriesCount}</div>
          </div>
          <div style={{ padding: '14px 18px', borderRadius: '12px', backgroundColor: '#f8fbff', border: '1px solid #bfdbfe', borderTop: '3px solid #2563eb', boxShadow: '0 2px 8px rgba(37, 99, 235, 0.06)' }}>
            <div style={{ fontSize: '11px', fontWeight: '800', color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.4px' }}>Total Issued Quantity</div>
            <div style={{ fontSize: '24px', fontWeight: '900', color: '#15803D', marginTop: '4px' }}>{totalIssuedQtySum.toLocaleString()}</div>
          </div>
        </div>

        {/* Filter & Action Controls Header */}
        <div style={{ padding: '12px 16px', borderRadius: '12px', backgroundColor: '#FFFFFF', border: '1px solid #bfdbfe', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', boxShadow: '0 2px 8px rgba(37, 99, 235, 0.05)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flex: 1, minWidth: '260px', backgroundColor: '#f8fbff', border: '1px solid #bfdbfe', borderRadius: '8px', padding: '0 12px', height: '38px' }}>
            <Search size={15} color="#2563eb" />
            <input
              type="text"
              placeholder="Search RGP No, Vendor, Lot No, Item Description, Prepared By..."
              value={reportSearch}
              onChange={(e) => setReportSearch(e.target.value)}
              style={{ width: '100%', border: 'none', background: 'transparent', outline: 'none', fontSize: '12.5px', color: '#1e1b4b' }}
            />
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <select
              value={reportFilterType}
              onChange={(e) => setReportFilterType(e.target.value)}
              style={{ height: '38px', padding: '0 10px', fontSize: '12.5px', fontWeight: '600', color: '#1e1b4b', borderRadius: '8px', border: '1px solid #bfdbfe', backgroundColor: '#f8fbff', outline: 'none' }}
            >
              <option value="all">All RGP Types</option>
              {RGP_TYPES.map(t => <option key={t} value={t}>{t}</option>)}
            </select>

            <select
              value={reportFilterStatus}
              onChange={(e) => setReportFilterStatus(e.target.value)}
              style={{ height: '38px', padding: '0 10px', fontSize: '12.5px', fontWeight: '600', color: '#1e1b4b', borderRadius: '8px', border: '1px solid #bfdbfe', backgroundColor: '#f8fbff', outline: 'none' }}
            >
              <option value="all">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Dispatched">Dispatched / In-Transit</option>
              <option value="Closed">Closed</option>
              <option value="Returned">Returned</option>
              <option value="Cancelled">Cancelled</option>
              <option value="Overdue">Overdue</option>
            </select>

            <button
              type="button"
              onClick={() => handleExportReportPDF(filteredReportRows)}
              style={{ height: '38px', padding: '0 15px', background: 'linear-gradient(135deg, #2563eb 0%, #1e3a8a 100%)', color: '#ffffff', border: 'none', borderRadius: '8px', fontWeight: '700', fontSize: '12.5px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px', boxShadow: '0 3px 10px rgba(37, 99, 235, 0.25)' }}
            >
              <Download size={14} />
              <span>Export PDF</span>
            </button>

            <button
              type="button"
              onClick={() => handleExportReportCSV(filteredReportRows)}
              style={{ height: '38px', padding: '0 15px', backgroundColor: '#eff6ff', color: '#1d4ed8', border: '1px solid #93c5fd', borderRadius: '8px', fontWeight: '700', fontSize: '12.5px', cursor: 'pointer', display: 'inline-flex', alignItems: 'center', gap: '6px' }}
            >
              <BarChart3 size={14} />
              <span>Export CSV</span>
            </button>
          </div>
        </div>

        {/* Master Entries Table */}
        <div style={{ borderRadius: '14px', border: '1px solid #bfdbfe', overflowX: 'auto', backgroundColor: '#ffffff', boxShadow: '0 4px 16px rgba(37, 99, 235, 0.06)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
            <thead>
              <tr style={{ background: 'linear-gradient(135deg, #0f172a 0%, #172554 55%, #1e3a8a 100%)', borderBottom: '2px solid #1e3a8a', textAlign: 'left', color: '#ffffff', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                <th style={{ padding: '12px 12px', fontWeight: '800', whiteSpace: 'nowrap', borderRight: '1px solid rgba(255,255,255,0.14)' }}>RGP No</th>
                <th style={{ padding: '12px 10px', fontWeight: '800', whiteSpace: 'nowrap', borderRight: '1px solid rgba(255,255,255,0.14)' }}>Date</th>
                <th style={{ padding: '12px 10px', fontWeight: '800', borderRight: '1px solid rgba(255,255,255,0.14)' }}>Vendor / Party</th>
                <th style={{ padding: '12px 10px', fontWeight: '800', whiteSpace: 'nowrap', borderRight: '1px solid rgba(255,255,255,0.14)' }}>Type</th>
                <th style={{ padding: '12px 12px', fontWeight: '800', whiteSpace: 'nowrap', borderRight: '1px solid rgba(255,255,255,0.14)' }}>Items</th>
                <th style={{ padding: '12px 10px', textAlign: 'center', fontWeight: '800', whiteSpace: 'nowrap', borderRight: '1px solid rgba(255,255,255,0.14)' }}>Total Qty</th>
                <th style={{ padding: '12px 10px', fontWeight: '800', whiteSpace: 'nowrap', borderRight: '1px solid rgba(255,255,255,0.14)' }}>Scan Audit</th>
                <th style={{ padding: '12px 10px', textAlign: 'center', fontWeight: '800', whiteSpace: 'nowrap', borderRight: '1px solid rgba(255,255,255,0.14)' }}>Status</th>
                <th style={{ padding: '12px 12px', textAlign: 'center', fontWeight: '800', whiteSpace: 'nowrap' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {trackerLoading ? (
                <tr>
                  <td colSpan={9} style={{ padding: '44px 24px', textAlign: 'center', backgroundColor: '#ffffff' }}>
                    <style>{`
                      @keyframes rgpReportHourglassFlip {
                        0%, 82% { transform: perspective(300px) rotateY(0deg) rotateZ(0deg); }
                        92%, 100% { transform: perspective(300px) rotateY(15deg) rotateZ(180deg); }
                      }
                      @keyframes rgpReportSandTopDrain {
                        0% { transform: scaleY(1); opacity: 1; }
                        82% { transform: scaleY(0.05); opacity: 0.7; }
                        100% { transform: scaleY(0); opacity: 0; }
                      }
                      @keyframes rgpReportSandBottomFill {
                        0% { transform: scaleY(0.05); }
                        82%, 100% { transform: scaleY(1); }
                      }
                      @keyframes rgpReportSandStreamDrop {
                        0% { stroke-dashoffset: 0; opacity: 0.95; }
                        80% { stroke-dashoffset: -28; opacity: 0.95; }
                        85%, 100% { opacity: 0; }
                      }
                    `}</style>
                    <div style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      width: '86px',
                      height: '94px',
                      marginBottom: '12px',
                      borderRadius: '20px',
                      background: 'radial-gradient(circle at 30% 25%, #eff6ff 0%, #dbeafe 100%)',
                      boxShadow: 'inset 0 2px 6px rgba(255,255,255,0.9), 0 10px 22px rgba(30, 58, 138, 0.16)'
                    }}>
                      <svg
                        width="58"
                        height="72"
                        viewBox="0 0 64 80"
                        style={{ animation: 'rgpReportHourglassFlip 2.6s ease-in-out infinite', transformOrigin: 'center center' }}
                      >
                        <defs>
                          <linearGradient id="rgpRepFrameGrad" x1="0" y1="0" x2="1" y2="0">
                            <stop offset="0%" stopColor="#0f172a" />
                            <stop offset="50%" stopColor="#1e3a8a" />
                            <stop offset="100%" stopColor="#0f172a" />
                          </linearGradient>
                          <linearGradient id="rgpRepGlassGrad" x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0%" stopColor="#ffffff" stopOpacity="0.9" />
                            <stop offset="50%" stopColor="#dbeafe" stopOpacity="0.45" />
                            <stop offset="100%" stopColor="#93c5fd" stopOpacity="0.65" />
                          </linearGradient>
                          <linearGradient id="rgpRepSandGrad" x1="0" y1="0" x2="1" y2="1">
                            <stop offset="0%" stopColor="#fbbf24" />
                            <stop offset="60%" stopColor="#f59e0b" />
                            <stop offset="100%" stopColor="#d97706" />
                          </linearGradient>
                          <clipPath id="rgpRepTopBulbClip">
                            <path d="M16,12 L48,12 C48,27 36,36 32,39 C28,36 16,27 16,12 Z" />
                          </clipPath>
                          <clipPath id="rgpRepBottomBulbClip">
                            <path d="M32,41 C36,44 48,53 48,68 L16,68 C16,53 28,44 32,41 Z" />
                          </clipPath>
                        </defs>
                        <rect x="10" y="5" width="44" height="7" rx="3.5" fill="url(#rgpRepFrameGrad)" />
                        <rect x="10" y="68" width="44" height="7" rx="3.5" fill="url(#rgpRepFrameGrad)" />
                        <path
                          d="M16,12 L48,12 C48,27 36,36 32,40 C36,44 48,53 48,68 L16,68 C16,53 28,44 32,40 C28,36 16,27 16,12 Z"
                          fill="url(#rgpRepGlassGrad)"
                          stroke="#1e3a8a"
                          strokeWidth="2.2"
                          strokeLinejoin="round"
                        />
                        <g clipPath="url(#rgpRepTopBulbClip)">
                          <rect x="14" y="16" width="36" height="24" fill="url(#rgpRepSandGrad)" style={{ transformOrigin: '32px 39px', animation: 'rgpReportSandTopDrain 2.6s linear infinite' }} />
                        </g>
                        <line x1="32" y1="39" x2="32" y2="67" stroke="#f59e0b" strokeWidth="2.4" strokeLinecap="round" strokeDasharray="4 3" style={{ animation: 'rgpReportSandStreamDrop 2.6s linear infinite' }} />
                        <g clipPath="url(#rgpRepBottomBulbClip)">
                          <path d="M14,68 Q32,49 50,68 L50,70 L14,70 Z" fill="url(#rgpRepSandGrad)" style={{ transformOrigin: '32px 68px', animation: 'rgpReportSandBottomFill 2.6s linear infinite' }} />
                        </g>
                        <path d="M20,16 C20,25 25,31 28,34" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.75" />
                        <path d="M20,63 C20,54 25,48 28,45" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.65" />
                      </svg>
                    </div>
                    <div style={{ fontSize: '15px', fontWeight: '800', color: '#1e3a8a' }}>
                      Loading All RGP &amp; Old RGP Records...
                    </div>
                    <div style={{ fontSize: '12.5px', color: '#64748b', marginTop: '4px' }}>
                      Syncing new RGPs, old RGP sheets, and scanner checkpoints
                    </div>
                  </td>
                </tr>
              ) : filteredReportRows.length === 0 ? (
                <tr>
                  <td colSpan={9} style={{ padding: '36px', textAlign: 'center', color: '#64748b' }}>
                    No RGP entries found matching your filters.
                  </td>
                </tr>
              ) : (
                filteredReportRows.slice(0, reportVisibleLimit).map((row, idx) => {
                  const outInfo = getScanCheckpointInfo(row.rgpEntry, row.preparedBy, row.firstScanDate);
                  const returnInfo = getScanCheckpointInfo(row.rgpReturn);
                  const gateInfo = getScanCheckpointInfo(row.gateEntry);
                  const rowKey = row.rgpNo || `row-${idx}`;
                  const entries = Array.isArray(row.rawEntries) ? row.rawEntries : [];
                  const isExpanded = Boolean(expandedReportRgpItems[rowKey]);
                  const visibleEntries = isExpanded ? entries : entries.slice(0, 2);
                  const hiddenCount = Math.max(0, entries.length - 2);

                  return (
                    <tr key={rowKey} style={{ borderBottom: '1px solid #dbeafe', verticalAlign: 'top', backgroundColor: idx % 2 === 0 ? '#FFFFFF' : '#f8fbff' }}>
                      <td style={{ padding: '12px', whiteSpace: 'nowrap' }}>
                        <span style={{
                          display: 'inline-block',
                          padding: '4px 9px',
                          borderRadius: '6px',
                          backgroundColor: '#eff6ff',
                          border: '1px solid #bfdbfe',
                          fontWeight: '800',
                          color: '#1e3a8a',
                          fontSize: '12px',
                          whiteSpace: 'nowrap'
                        }}>
                          {row.rgpNo}
                        </span>
                        {row.vehicleNo && <div style={{ fontSize: '10.5px', color: '#64748b', fontWeight: '600', marginTop: '4px' }}>Vehicle: {row.vehicleNo}</div>}
                      </td>
                      <td style={{ padding: '12px 10px', color: '#1e1b4b', whiteSpace: 'nowrap', fontWeight: '600' }}>
                        {new Date(row.firstScanDate).toLocaleDateString('en-GB')}
                      </td>
                      <td style={{ padding: '12px 10px', fontWeight: '700', color: '#1e1b4b' }}>
                        {row.supplierName || '—'}
                      </td>
                      <td style={{ padding: '12px 10px', whiteSpace: 'nowrap' }}>
                        <span style={{ padding: '3px 8px', borderRadius: '6px', backgroundColor: '#eff6ff', border: '1px solid #93c5fd', fontSize: '11px', fontWeight: '700', color: '#1d4ed8' }}>
                          {row.rawRgp?.rgpType || row.purpose || 'RGP'}
                        </span>
                      </td>
                      <td style={{ padding: '12px 10px' }}>
                        {(() => {
                          if (entries.length > 1) {
                            const uniqueLots = [...new Set(entries.map(e => String(e.lotNo || '').trim()).filter(l => l && l !== '—' && l !== 'N/A'))];
                            return (
                              <button
                                type="button"
                                onClick={() => handleOpenViewReportRgp(row)}
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '6px',
                                  padding: '5px 11px',
                                  borderRadius: '8px',
                                  border: '1px solid #bfdbfe',
                                  backgroundColor: '#eff6ff',
                                  color: '#1e3a8a',
                                  fontSize: '12px',
                                  fontWeight: '800',
                                  cursor: 'pointer',
                                  whiteSpace: 'nowrap'
                                }}
                                title="Click to view all material & item details"
                              >
                                <span>📦 {entries.length} Items</span>
                                {uniqueLots.length > 0 && (
                                  <span style={{ fontSize: '11px', fontWeight: '700', color: '#2563eb' }}>
                                    • Lot {uniqueLots.slice(0, 2).join(', ')}{uniqueLots.length > 2 ? ` +${uniqueLots.length - 2}` : ''}
                                  </span>
                                )}
                              </button>
                            );
                          }
                          const singleDesc = entries.length === 1
                            ? (entries[0].itemDesc || row.materialName || '—')
                            : (row.materialName || '—');
                          return (
                            <span style={{ color: '#475569', fontWeight: '500' }}>
                              {singleDesc}
                            </span>
                          );
                        })()}
                      </td>
                      <td style={{ padding: '12px 10px', textAlign: 'center', fontWeight: '900', color: '#1e3a8a', fontSize: '13px', whiteSpace: 'nowrap' }}>
                        {row.quantity}
                      </td>
                      <td style={{ padding: '12px 10px', color: '#1e1b4b', fontSize: '11.5px', whiteSpace: 'nowrap' }}>
                        {(!row.rgpEntry && !row.rgpReturn && !row.gateEntry) ? (
                          <span style={{ color: '#94a3b8', fontWeight: '600', fontSize: '11px' }}>Not Scanned</span>
                        ) : (
                          <>
                            {row.rgpEntry && (
                              <div style={{ marginBottom: (row.rgpReturn || row.gateEntry) ? '4px' : 0 }}>
                                <span style={{ color: '#1d4ed8', fontWeight: '700' }}>Out: </span>
                                <strong>{outInfo.person}</strong>
                                {outInfo.time !== '—' && <div style={{ fontSize: '10.5px', color: '#64748b' }}>{outInfo.time}</div>}
                              </div>
                            )}
                            {row.rgpReturn && (
                              <div style={{ marginBottom: row.gateEntry ? '4px' : 0 }}>
                                <span style={{ color: '#15803D', fontWeight: '700' }}>Return: </span>
                                <strong>{returnInfo.person}</strong>
                                {returnInfo.time !== '—' && <div style={{ fontSize: '10.5px', color: '#64748b' }}>{returnInfo.time}</div>}
                              </div>
                            )}
                            {row.gateEntry && (
                              <div>
                                <span style={{ color: '#0369a1', fontWeight: '700' }}>Gate: </span>
                                <strong>{gateInfo.person}</strong>
                                {gateInfo.time !== '—' && <div style={{ fontSize: '10.5px', color: '#64748b' }}>{gateInfo.time}</div>}
                              </div>
                            )}
                          </>
                        )}
                      </td>
                      <td style={{ padding: '12px 10px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                        {(() => {
                          const st = row.computedStatus;
                          const badgeMap = {
                            cancelled: { bg: '#FEF2F2', color: '#DC2626', border: '#FECACA', text: '🚫 Cancelled' },
                            closed: { bg: '#EEF2FF', color: '#3730A3', border: '#C7D2FE', text: '✓ Closed' },
                            returned: { bg: '#F0FDF4', color: '#15803D', border: '#BBF7D0', text: '✓ Returned' },
                            active: { bg: '#ECFDF5', color: '#047857', border: '#A7F3D0', text: '● Active' },
                            overdue: { bg: '#FEF2F2', color: '#DC2626', border: '#FECACA', text: `⚠️ Overdue (${row.agingDays}d)` },
                            in_transit: { bg: '#FFFBEB', color: '#B45309', border: '#FDE68A', text: '● Dispatched' }
                          };
                          const b = badgeMap[st] || badgeMap.in_transit;
                          return (
                            <span style={{
                              padding: '4px 10px',
                              borderRadius: '999px',
                              fontSize: '11px',
                              fontWeight: '800',
                              whiteSpace: 'nowrap',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              backgroundColor: b.bg,
                              color: b.color,
                              border: `1px solid ${b.border}`
                            }}>
                              {b.text}
                            </span>
                          );
                        })()}
                      </td>
                      <td style={{ padding: '12px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '6px' }}>
                          <button
                            type="button"
                            onClick={() => handleOpenViewReportRgp(row)}
                            style={{
                              padding: '6px 11px',
                              borderRadius: '7px',
                              border: 'none',
                              background: 'linear-gradient(135deg, #2563eb 0%, #1e3a8a 100%)',
                              color: '#FFFFFF',
                              fontSize: '11.5px',
                              fontWeight: '700',
                              cursor: 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '4px',
                              whiteSpace: 'nowrap',
                              boxShadow: '0 2px 6px rgba(30, 58, 138, 0.22)'
                            }}
                            title={`View all material & item details for ${row.rgpNo}`}
                          >
                            <span>👁️ View</span>
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDownloadRowRgpPdf(row)}
                            disabled={downloadingReportRgp === row.rgpNo}
                            style={{
                              padding: '6px 12px',
                              borderRadius: '7px',
                              border: 'none',
                              background: 'linear-gradient(135deg, #4A181F 0%, #361015 100%)',
                              color: '#FFFFFF',
                              fontSize: '11.5px',
                              fontWeight: '700',
                              cursor: downloadingReportRgp === row.rgpNo ? 'wait' : 'pointer',
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '5px',
                              whiteSpace: 'nowrap',
                              boxShadow: '0 2px 6px rgba(74, 24, 31, 0.2)'
                            }}
                            title={`Download Official ${row.rgpNo} PDF`}
                          >
                            <Download size={13} />
                            <span>{downloadingReportRgp === row.rgpNo ? 'Loading...' : 'PDF'}</span>
                          </button>
                          {isAdmin && !row.isCancelled && (
                            <button
                              type="button"
                              onClick={() => handleOpenCancelRgp(row)}
                              title={`Cancel ${row.rgpNo} (Admin Only)`}
                              style={{
                                padding: '6px 10px',
                                borderRadius: '7px',
                                border: '1px solid #fca5a5',
                                background: '#fef2f2',
                                color: '#dc2626',
                                fontSize: '11.5px',
                                fontWeight: '700',
                                cursor: 'pointer',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                whiteSpace: 'nowrap'
                              }}
                            >
                              <Ban size={13} />
                              <span>Cancel</span>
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
          {!trackerLoading && filteredReportRows.length > reportVisibleLimit && (
            <div style={{
              padding: '12px 16px',
              backgroundColor: '#f8fafc',
              borderTop: '1px solid #dbeafe',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '10px'
            }}>
              <span style={{ fontSize: '12.5px', fontWeight: '700', color: '#475569' }}>
                Showing {Math.min(reportVisibleLimit, filteredReportRows.length)} of {filteredReportRows.length} RGP records
              </span>
              <div style={{ display: 'inline-flex', gap: '8px' }}>
                <button
                  type="button"
                  onClick={() => setReportVisibleLimit(prev => prev + 100)}
                  style={{
                    padding: '7px 14px',
                    borderRadius: '8px',
                    border: 'none',
                    background: 'linear-gradient(135deg, #0f172a 0%, #172554 55%, #1e3a8a 100%)',
                    color: '#ffffff',
                    fontSize: '12px',
                    fontWeight: '700',
                    cursor: 'pointer'
                  }}
                >
                  Load +100 More
                </button>
                <button
                  type="button"
                  onClick={() => setReportVisibleLimit(filteredReportRows.length)}
                  style={{
                    padding: '7px 14px',
                    borderRadius: '8px',
                    border: '1px solid #cbd5e1',
                    backgroundColor: '#ffffff',
                    color: '#1e3a8a',
                    fontSize: '12px',
                    fontWeight: '700',
                    cursor: 'pointer'
                  }}
                >
                  Show All ({filteredReportRows.length})
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    );
  };

  const renderViewReportRgpModal = () => {
    if (!viewingReportRgpRow) return null;
    const r = viewingReportRgpRow;
    const raw = r.rawRgp || {};
    const modalEntries = Array.isArray(r.rawEntries) && r.rawEntries.length > 0
      ? r.rawEntries
      : (Array.isArray(raw.entries) && raw.entries.length > 0
        ? raw.entries
        : [{
          lotNo: r.lotNo || '—',
          itemDesc: r.materialName || '—',
          department: r.department || 'Store',
          purpose: r.purpose || '—',
          qty1: r.quantity || 0,
          uom: r.uom || 'PCS',
          bags: raw.bags || 0,
          remarks: raw.remarks || ''
        }]);

    return (
      <div
        onClick={() => setViewingReportRgpRow(null)}
        style={{
          position: 'fixed',
          inset: 0,
          zIndex: 9999,
          backgroundColor: 'rgba(15, 23, 42, 0.6)',
          backdropFilter: 'blur(3px)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '20px'
        }}
      >
        <div
          onClick={(e) => e.stopPropagation()}
          style={{
            width: '100%',
            maxWidth: '920px',
            maxHeight: '88vh',
            backgroundColor: '#ffffff',
            borderRadius: '16px',
            overflow: 'hidden',
            display: 'flex',
            flexDirection: 'column',
            boxShadow: '0 24px 60px rgba(15, 23, 42, 0.35)',
            border: '1px solid #bfdbfe'
          }}
        >
          {/* Modal Header */}
          <div style={{
            padding: '16px 22px',
            background: 'linear-gradient(135deg, #0f172a 0%, #172554 55%, #1e3a8a 100%)',
            color: '#ffffff',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '12px'
          }}>
            <div>
              <div style={{ fontSize: '11px', fontWeight: '700', letterSpacing: '0.08em', color: '#93c5fd', textTransform: 'uppercase' }}>
                RGP Material &amp; Item Details
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '4px', flexWrap: 'wrap' }}>
                <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: '800', color: '#ffffff' }}>
                  {r.rgpNo}
                </h3>
                <span style={{
                  padding: '3px 10px',
                  borderRadius: '999px',
                  fontSize: '11px',
                  fontWeight: '700',
                  backgroundColor: 'rgba(255,255,255,0.16)',
                  color: '#ffffff',
                  border: '1px solid rgba(255,255,255,0.28)'
                }}>
                  {raw.rgpType || r.purpose || 'RGP'}
                </span>
                <span style={{
                  padding: '3px 10px',
                  borderRadius: '999px',
                  fontSize: '11px',
                  fontWeight: '800',
                  backgroundColor: r.computedStatus === 'returned' ? '#dcfce7' : (r.computedStatus === 'overdue' ? '#fee2e2' : '#fef3c7'),
                  color: r.computedStatus === 'returned' ? '#166534' : (r.computedStatus === 'overdue' ? '#b91c1c' : '#92400e')
                }}>
                  {r.computedStatus === 'returned' ? '✓ Returned' : (r.computedStatus === 'overdue' ? `Overdue (${r.agingDays}d)` : 'Dispatched')}
                </span>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setViewingReportRgpRow(null)}
              style={{
                padding: '7px 14px',
                borderRadius: '8px',
                border: '1px solid rgba(255,255,255,0.3)',
                backgroundColor: 'rgba(255,255,255,0.14)',
                color: '#ffffff',
                fontWeight: '700',
                fontSize: '12.5px',
                cursor: 'pointer'
              }}
            >
              ✕ Close
            </button>
          </div>

          {/* Modal Body */}
          <div style={{ padding: '18px 22px', overflowY: 'auto', backgroundColor: '#f8fafc' }}>
            {loadingViewReportRgp ? (
              <div style={{
                padding: '44px 24px',
                textAlign: 'center',
                backgroundColor: '#ffffff',
                borderRadius: '14px',
                border: '1.5px solid #dbeafe',
                boxShadow: '0 8px 24px rgba(15, 23, 42, 0.05)'
              }}>
                <style>{`
                  @keyframes rgpHourglassFlip {
                    0%, 82% { transform: perspective(300px) rotateY(0deg) rotateZ(0deg); }
                    92%, 100% { transform: perspective(300px) rotateY(15deg) rotateZ(180deg); }
                  }
                  @keyframes rgpSandTopDrain {
                    0% { transform: scaleY(1); opacity: 1; }
                    82% { transform: scaleY(0.05); opacity: 0.7; }
                    100% { transform: scaleY(0); opacity: 0; }
                  }
                  @keyframes rgpSandBottomFill {
                    0% { transform: scaleY(0.05); }
                    82%, 100% { transform: scaleY(1); }
                  }
                  @keyframes rgpSandStreamDrop {
                    0% { stroke-dashoffset: 0; opacity: 0.95; }
                    80% { stroke-dashoffset: -28; opacity: 0.95; }
                    85%, 100% { opacity: 0; }
                  }
                `}</style>
                <div style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  width: '86px',
                  height: '94px',
                  marginBottom: '12px',
                  borderRadius: '20px',
                  background: 'radial-gradient(circle at 30% 25%, #eff6ff 0%, #dbeafe 100%)',
                  boxShadow: 'inset 0 2px 6px rgba(255,255,255,0.9), 0 10px 22px rgba(30, 58, 138, 0.16)'
                }}>
                  <svg
                    width="58"
                    height="72"
                    viewBox="0 0 64 80"
                    style={{ animation: 'rgpHourglassFlip 2.6s ease-in-out infinite', transformOrigin: 'center center' }}
                  >
                    <defs>
                      <linearGradient id="rgpFrameGrad" x1="0" y1="0" x2="1" y2="0">
                        <stop offset="0%" stopColor="#0f172a" />
                        <stop offset="50%" stopColor="#1e3a8a" />
                        <stop offset="100%" stopColor="#0f172a" />
                      </linearGradient>
                      <linearGradient id="rgpGlassGrad" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#ffffff" stopOpacity="0.9" />
                        <stop offset="50%" stopColor="#dbeafe" stopOpacity="0.45" />
                        <stop offset="100%" stopColor="#93c5fd" stopOpacity="0.65" />
                      </linearGradient>
                      <linearGradient id="rgpSandGrad" x1="0" y1="0" x2="1" y2="1">
                        <stop offset="0%" stopColor="#fbbf24" />
                        <stop offset="60%" stopColor="#f59e0b" />
                        <stop offset="100%" stopColor="#d97706" />
                      </linearGradient>
                      <clipPath id="rgpTopBulbClip">
                        <path d="M16,12 L48,12 C48,27 36,36 32,39 C28,36 16,27 16,12 Z" />
                      </clipPath>
                      <clipPath id="rgpBottomBulbClip">
                        <path d="M32,41 C36,44 48,53 48,68 L16,68 C16,53 28,44 32,41 Z" />
                      </clipPath>
                    </defs>

                    {/* 3D Top & Bottom Caps */}
                    <rect x="10" y="5" width="44" height="7" rx="3.5" fill="url(#rgpFrameGrad)" />
                    <rect x="10" y="68" width="44" height="7" rx="3.5" fill="url(#rgpFrameGrad)" />

                    {/* Glass Outline */}
                    <path
                      d="M16,12 L48,12 C48,27 36,36 32,40 C36,44 48,53 48,68 L16,68 C16,53 28,44 32,40 C28,36 16,27 16,12 Z"
                      fill="url(#rgpGlassGrad)"
                      stroke="#1e3a8a"
                      strokeWidth="2.2"
                      strokeLinejoin="round"
                    />

                    {/* Top Sand Draining */}
                    <g clipPath="url(#rgpTopBulbClip)">
                      <rect
                        x="14"
                        y="16"
                        width="36"
                        height="24"
                        fill="url(#rgpSandGrad)"
                        style={{ transformOrigin: '32px 39px', animation: 'rgpSandTopDrain 2.6s linear infinite' }}
                      />
                    </g>

                    {/* Dropping Sand Stream */}
                    <line
                      x1="32"
                      y1="39"
                      x2="32"
                      y2="67"
                      stroke="#f59e0b"
                      strokeWidth="2.4"
                      strokeLinecap="round"
                      strokeDasharray="4 3"
                      style={{ animation: 'rgpSandStreamDrop 2.6s linear infinite' }}
                    />

                    {/* Bottom Sand Filling */}
                    <g clipPath="url(#rgpBottomBulbClip)">
                      <path
                        d="M14,68 Q32,49 50,68 L50,70 L14,70 Z"
                        fill="url(#rgpSandGrad)"
                        style={{ transformOrigin: '32px 68px', animation: 'rgpSandBottomFill 2.6s linear infinite' }}
                      />
                    </g>

                    {/* 3D Glass Highlight */}
                    <path d="M20,16 C20,25 25,31 28,34" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.75" />
                    <path d="M20,63 C20,54 25,48 28,45" fill="none" stroke="#ffffff" strokeWidth="2" strokeLinecap="round" opacity="0.65" />
                  </svg>
                </div>
                <div style={{ fontSize: '15px', fontWeight: '800', color: '#1e3a8a' }}>
                  Loading RGP Details...
                </div>
                <div style={{ fontSize: '12.5px', color: '#64748b', marginTop: '4px' }}>
                  Fetching complete material and item records for {r.rgpNo}
                </div>
              </div>
            ) : (
              <>
                {/* Metadata Grid */}
                <div style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
                  gap: '10px',
                  marginBottom: '16px'
                }}>
                  {[
                    { label: 'Issue Date', value: r.firstScanDate ? new Date(r.firstScanDate).toLocaleDateString('en-GB') : '—' },
                    { label: 'Vendor / Party', value: r.supplierName || raw.vendor || '—' },
                    { label: 'Expected Return', value: raw.expectedReturnDate ? new Date(raw.expectedReturnDate).toLocaleDateString('en-GB') : '—' },
                    { label: 'Vehicle No', value: r.vehicleNo || raw.vehicleNo || '—' },
                    { label: 'Prepared By', value: raw.preparedBy || '—' },
                    { label: 'Authorized By', value: raw.authorizedBy || '—' },
                    { label: 'Total Items', value: `${modalEntries.length} Item(s)` },
                    { label: 'Total Quantity', value: `${r.quantity || 0}` }
                  ].map((card, cIdx) => (
                    <div key={cIdx} style={{
                      backgroundColor: '#ffffff',
                      border: '1px solid #dbeafe',
                      borderRadius: '10px',
                      padding: '10px 12px'
                    }}>
                      <div style={{ fontSize: '10.5px', fontWeight: '700', textTransform: 'uppercase', color: '#64748b', letterSpacing: '0.04em' }}>
                        {card.label}
                      </div>
                      <div style={{ fontSize: '13px', fontWeight: '800', color: '#0f172a', marginTop: '3px', wordBreak: 'break-word' }}>
                        {card.value}
                      </div>
                    </div>
                  ))}
                </div>

                {/* All Material & Item Rows */}
                <div style={{
                  backgroundColor: '#ffffff',
                  border: '1.5px solid #dbeafe',
                  borderRadius: '12px',
                  overflow: 'hidden'
                }}>
                  <div style={{
                    padding: '10px 14px',
                    backgroundColor: '#eff6ff',
                    borderBottom: '1px solid #bfdbfe',
                    fontWeight: '800',
                    fontSize: '13px',
                    color: '#1e3a8a',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center'
                  }}>
                    <span>All Materials &amp; Items ({modalEntries.length})</span>
                  </div>
                  <div style={{ overflowX: 'auto' }}>
                    <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px' }}>
                      <thead>
                        <tr style={{
                          background: 'linear-gradient(135deg, #0f172a 0%, #172554 55%, #1e3a8a 100%)',
                          color: '#ffffff',
                          textAlign: 'left',
                          fontSize: '11px',
                          textTransform: 'uppercase',
                          letterSpacing: '0.05em'
                        }}>
                          <th style={{ padding: '10px', textAlign: 'center', width: '40px', borderRight: '1px solid rgba(255,255,255,0.14)' }}>#</th>
                          <th style={{ padding: '10px 12px', borderRight: '1px solid rgba(255,255,255,0.14)' }}>Lot No</th>
                          <th style={{ padding: '10px 12px', borderRight: '1px solid rgba(255,255,255,0.14)' }}>Material / Item Description</th>
                          <th style={{ padding: '10px 12px', borderRight: '1px solid rgba(255,255,255,0.14)' }}>Dept &amp; Purpose</th>
                          <th style={{ padding: '10px 12px', textAlign: 'right', borderRight: '1px solid rgba(255,255,255,0.14)' }}>Qty</th>
                          <th style={{ padding: '10px 10px', textAlign: 'center', borderRight: '1px solid rgba(255,255,255,0.14)' }}>UOM</th>
                          <th style={{ padding: '10px 10px', textAlign: 'center' }}>Bags</th>
                        </tr>
                      </thead>
                      <tbody>
                        {modalEntries.map((ent, mIdx) => (
                          <tr key={mIdx} style={{
                            backgroundColor: mIdx % 2 === 0 ? '#ffffff' : '#f8fbff',
                            borderBottom: mIdx < modalEntries.length - 1 ? '1px solid #e2e8f0' : 'none'
                          }}>
                            <td style={{ padding: '10px', textAlign: 'center', fontWeight: '700', color: '#2563eb' }}>{mIdx + 1}</td>
                            <td style={{ padding: '10px 12px', fontWeight: '700', color: '#1e3a8a', whiteSpace: 'nowrap' }}>{ent.lotNo || '—'}</td>
                            <td style={{ padding: '10px 12px', fontWeight: '600', color: '#0f172a' }}>{ent.itemDesc || '—'}</td>
                            <td style={{ padding: '10px 12px', color: '#475569' }}>
                              <div style={{ fontWeight: '600', color: '#1e293b' }}>{ent.department || 'Store'}</div>
                              {ent.purpose && <div style={{ fontSize: '11px', color: '#64748b' }}>{ent.purpose}</div>}
                            </td>
                            <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '800', color: '#15803d', whiteSpace: 'nowrap' }}>{ent.qty1 ?? 0}</td>
                            <td style={{ padding: '10px 10px', textAlign: 'center', color: '#475569', whiteSpace: 'nowrap' }}>{ent.uom || 'PCS'}</td>
                            <td style={{ padding: '10px 10px', textAlign: 'center', color: '#475569' }}>{ent.bags || 0}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </div>

                {raw.remarks && (
                  <div style={{
                    marginTop: '14px',
                    padding: '10px 14px',
                    backgroundColor: '#fffbeb',
                    border: '1px solid #fde68a',
                    borderRadius: '10px',
                    fontSize: '12.5px',
                    color: '#92400e'
                  }}>
                    <strong>Remarks:</strong> {raw.remarks}
                  </div>
                )}
              </>
            )}
          </div>

          {/* Modal Footer */}
          <div style={{
            padding: '12px 22px',
            backgroundColor: '#ffffff',
            borderTop: '1px solid #e2e8f0',
            display: 'flex',
            justifyContent: 'flex-end',
            gap: '10px'
          }}>
            <button
              type="button"
              onClick={() => handleDownloadRowRgpPdf(r)}
              disabled={downloadingReportRgp === r.rgpNo}
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                border: 'none',
                background: 'linear-gradient(135deg, #4A181F 0%, #361015 100%)',
                color: '#ffffff',
                fontSize: '12.5px',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px'
              }}
            >
              <Download size={14} />
              <span>{downloadingReportRgp === r.rgpNo ? 'Loading...' : 'Download PDF'}</span>
            </button>
            <button
              type="button"
              onClick={() => setViewingReportRgpRow(null)}
              style={{
                padding: '8px 16px',
                borderRadius: '8px',
                border: '1px solid #cbd5e1',
                backgroundColor: '#f1f5f9',
                color: '#334155',
                fontSize: '12.5px',
                fontWeight: '700',
                cursor: 'pointer'
              }}
            >
              Close
            </button>
          </div>
        </div>
      </div>
    );
  };

  return (
    <div className="rgp-dark-root" style={styles.container}>
      {/* Professional Header */}
      <div style={styles.headerWrapper}>
        <style>{`
          @keyframes rgpTruckGo {
            0% { left: 95px; opacity: 0; }
            5% { opacity: 1; }
            44% { opacity: 1; }
            48% { left: calc(100% - 195px); opacity: 0; }
            100% { left: calc(100% - 195px); opacity: 0; }
          }
          @keyframes rgpTruckBack {
            0%, 49% { left: calc(100% - 195px); opacity: 0; transform: scaleX(-1); }
            54% { opacity: 1; }
            93% { opacity: 1; }
            98% { left: 95px; opacity: 0; transform: scaleX(-1); }
            100% { left: 95px; opacity: 0; transform: scaleX(-1); }
          }
          @keyframes rgpRoadDash {
            0% { background-position: 0 0; }
            100% { background-position: 40px 0; }
          }
        `}</style>
        <div style={{
          borderRadius: '16px',
          overflow: 'hidden',
          boxShadow: '0 10px 30px rgba(30, 64, 175, 0.22)',
          border: '1px solid rgba(37, 99, 235, 0.25)'
        }}>
          <div style={styles.header}>
            <div style={styles.headerLeft}>
              <button type="button" onClick={handleBack} style={styles.backButton}>
                <Emoji size={18} mr={8}>←</Emoji>
                Back
              </button>
              <div style={styles.logoContainer}>
                <div style={styles.logoIcon}>🏭</div>
                <div style={styles.logoText}>Textile ERP</div>
              </div>
            </div>
            <div style={styles.headerCenter}>
              <h1 style={styles.headerTitle}>
                <Emoji size={28} mr={12}>📋</Emoji>
                {rgpMode === "without_bom" ? "Returnable Gate Pass (Without BOM)" : "Returnable Gate Pass"}
              </h1>
              <p style={styles.headerSubtitle}>
                <Emoji size={14} mr={6}>🏭</Emoji>
                Material Issue &amp; Return Tracking System
              </p>
            </div>
            <div style={styles.rgpBadge}>
              <div style={styles.badgeLabel}>RGP Number</div>
              <div style={styles.badgeValue}>{form.rgpNo}</div>
            </div>
          </div>

          {/* Animated Outward & Return Truck Track Under Header Box */}
          <div style={{
            position: 'relative',
            height: '38px',
            background: 'linear-gradient(90deg, #1e1b4b 0%, #312e81 50%, #1e1b4b 100%)',
            borderTop: '1px solid rgba(255, 255, 255, 0.16)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '0 18px',
            overflow: 'hidden'
          }}>
            {/* Dashed road line */}
            <div style={{
              position: 'absolute',
              left: '80px',
              right: '80px',
              top: '50%',
              height: '2px',
              transform: 'translateY(-50%)',
              backgroundImage: 'repeating-linear-gradient(90deg, rgba(255,255,255,0.28) 0px, rgba(255,255,255,0.28) 12px, transparent 12px, transparent 24px)',
              animation: 'rgpRoadDash 1.4s linear infinite',
              pointerEvents: 'none'
            }} />

            {/* Left Station Badge */}
            <span style={{
              position: 'relative',
              zIndex: 2,
              fontSize: '10.5px',
              fontWeight: 700,
              color: '#fde68a',
              backgroundColor: 'rgba(15, 23, 42, 0.55)',
              border: '1px solid rgba(251, 191, 36, 0.35)',
              padding: '2px 9px',
              borderRadius: '999px',
              letterSpacing: '0.3px'
            }}>
              🏭 Store Out
            </span>

            {/* Going Truck (Amber/Gold) */}
            <div style={{
              position: 'absolute',
              top: '50%',
              marginTop: '-13px',
              zIndex: 3,
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              animation: 'rgpTruckGo 16s linear infinite',
              pointerEvents: 'none'
            }}>
              <span style={{
                fontSize: '9.5px',
                fontWeight: 800,
                color: '#fef3c7',
                backgroundColor: 'rgba(245, 158, 11, 0.25)',
                border: '1px solid rgba(251, 191, 36, 0.45)',
                padding: '1px 6px',
                borderRadius: '999px',
                whiteSpace: 'nowrap'
              }}>
                Issue ➔
              </span>
              <svg width="36" height="24" viewBox="0 0 36 24" fill="none">
                <rect x="2" y="4" width="21" height="13" rx="2.5" fill="#f59e0b" />
                <path d="M23 8H29.5L33.5 12.5V17H23V8Z" fill="#fbbf24" />
                <path d="M25 9.5H28.8L31.5 12.5H25V9.5Z" fill="#1e293b" />
                <circle cx="9" cy="18.5" r="3" fill="#0f172a" stroke="#e2e8f0" strokeWidth="1.4" />
                <circle cx="27" cy="18.5" r="3" fill="#0f172a" stroke="#e2e8f0" strokeWidth="1.4" />
              </svg>
            </div>

            {/* Returning Truck (Emerald/Cyan - Different Colour) */}
            <div style={{
              position: 'absolute',
              top: '50%',
              marginTop: '-13px',
              zIndex: 3,
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
              animation: 'rgpTruckBack 16s linear infinite',
              pointerEvents: 'none'
            }}>
              <span style={{
                fontSize: '9.5px',
                fontWeight: 800,
                color: '#ccfbf1',
                backgroundColor: 'rgba(20, 184, 166, 0.28)',
                border: '1px solid rgba(45, 212, 191, 0.5)',
                padding: '1px 6px',
                borderRadius: '999px',
                whiteSpace: 'nowrap',
                transform: 'scaleX(-1)'
              }}>
                ◀ Return
              </span>
              <svg width="36" height="24" viewBox="0 0 36 24" fill="none">
                <rect x="2" y="4" width="21" height="13" rx="2.5" fill="#10b981" />
                <path d="M23 8H29.5L33.5 12.5V17H23V8Z" fill="#34d399" />
                <path d="M25 9.5H28.8L31.5 12.5H25V9.5Z" fill="#1e293b" />
                <circle cx="9" cy="18.5" r="3" fill="#0f172a" stroke="#e2e8f0" strokeWidth="1.4" />
                <circle cx="27" cy="18.5" r="3" fill="#0f172a" stroke="#e2e8f0" strokeWidth="1.4" />
              </svg>
            </div>

            {/* Right Station Badge */}
            <span style={{
              position: 'relative',
              zIndex: 2,
              fontSize: '10.5px',
              fontWeight: 700,
              color: '#99f6e4',
              backgroundColor: 'rgba(15, 23, 42, 0.55)',
              border: '1px solid rgba(45, 212, 191, 0.35)',
              padding: '2px 9px',
              borderRadius: '999px',
              letterSpacing: '0.3px'
            }}>
              Floor / Return 🔄
            </span>
          </div>
        </div>
      </div>

      {/* Mode Selector Control — Executive Burgundy & Warm Taupe Segmented Bar */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '10px',
        backgroundColor: '#FFFFFF',
        border: '1px solid #E2D9CE',
        borderRadius: '14px',
        padding: '10px 14px',
        marginBottom: '18px',
        boxShadow: '0 2px 10px rgba(74, 24, 31, 0.05)'
      }}>
        <div style={{
          display: 'flex',
          flexWrap: 'wrap',
          alignItems: 'center',
          backgroundColor: '#F6F3EE',
          border: '1px solid #E2D9CE',
          borderRadius: '10px',
          padding: '4px',
          gap: '4px'
        }}>
          {[
            {
              key: 'automatic',
              label: 'Automatic RGP',
              icon: <Zap size={15} />,
              onClick: () => { setRgpMode("automatic"); setWizardStep(1); }
            },
            {
              key: 'manual',
              label: 'Manual RGP',
              icon: <PenLine size={15} />,
              onClick: () => { setRgpMode("manual"); }
            },
            {
              key: 'report',
              label: 'RGP Report',
              icon: <BarChart3 size={15} />,
              onClick: () => { setRgpMode("report"); fetchAllRgpHistory(); }
            },
            {
              key: 'without_bom',
              label: lockWithoutBomRgp ? 'Without BOM 🔒' : 'Without BOM',
              icon: <FilePlus2 size={15} />,
              onClick: () => {
                setRgpMode("without_bom");
                setWizardStep(1);
                setSearchLotNo("");
                setSearchedDesign(null);
                setSearchedMatrix(null);
                setSelectedBomItem(null);
                setSelectedMatrixRows(new Set());
              }
            },
            {
              key: 'redownload',
              label: 'Re-Download',
              icon: <Download size={15} />,
              onClick: () => navigate('/re-download?tab=rgp')
            }
          ].map((tab) => {
            const isActive = !showTrackerModal && rgpMode === tab.key;
            return (
              <button
                key={tab.key}
                type="button"
                onClick={() => { setShowTrackerModal(false); tab.onClick(); }}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  gap: '7px',
                  padding: '8px 15px',
                  borderRadius: '7px',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  border: '1px solid transparent',
                  transition: 'all 0.15s ease',
                  background: isActive ? 'linear-gradient(135deg, #1e40af 0%, #1d4ed8 100%)' : 'transparent',
                  color: isActive ? '#FFFFFF' : '#1e3a8a',
                  boxShadow: isActive ? '0 3px 10px rgba(30, 64, 175, 0.22)' : 'none'
                }}
              >
                <span style={{ display: 'inline-flex', color: isActive ? '#bfdbfe' : '#2563eb' }}>
                  {tab.icon}
                </span>
                <span>{tab.label}</span>
              </button>
            );
          })}
        </div>

        <button
          type="button"
          onClick={() => {
            const next = !showTrackerModal;
            setShowTrackerModal(next);
            if (next) fetchAllRgpHistory();
          }}
          style={{
            background: showTrackerModal
              ? 'linear-gradient(135deg, #1e40af 0%, #1d4ed8 100%)'
              : '#eff6ff',
            color: showTrackerModal ? '#FFFFFF' : '#1e40af',
            fontWeight: '700',
            fontSize: '12.5px',
            border: showTrackerModal ? '1px solid transparent' : '1.5px solid #bfdbfe',
            borderRadius: '9px',
            padding: '9px 16px',
            display: 'inline-flex',
            alignItems: 'center',
            gap: '7px',
            cursor: 'pointer',
            whiteSpace: 'nowrap',
            boxShadow: showTrackerModal ? '0 3px 10px rgba(30, 64, 175, 0.22)' : 'none'
          }}
        >
          <Search size={15} color={showTrackerModal ? '#bfdbfe' : '#2563eb'} />
          <span>Track RGP Status</span>
        </button>
      </div>

      {renderViewReportRgpModal()}
      {rgpColorLockPopup && (
        <div
          onClick={() => setRgpColorLockPopup(null)}
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10000,
            backgroundColor: 'rgba(15, 23, 42, 0.62)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: '520px',
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              overflow: 'hidden',
              boxShadow: '0 24px 60px rgba(15, 23, 42, 0.35)',
              border: rgpColorLockPopup.type === 'all_closed' ? '1.5px solid #fca5a5' : '1.5px solid #fcd34d'
            }}
          >
            <div style={{
              padding: '16px 20px',
              background: rgpColorLockPopup.type === 'all_closed'
                ? 'linear-gradient(135deg, #991b1b 0%, #dc2626 100%)'
                : 'linear-gradient(135deg, #0f172a 0%, #172554 55%, #1e3a8a 100%)',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '12px'
            }}>
              <div>
                <div style={{ fontSize: '11px', fontWeight: '700', letterSpacing: '0.07em', textTransform: 'uppercase', color: rgpColorLockPopup.type === 'all_closed' ? '#fecaca' : '#93c5fd' }}>
                  Lot #{rgpColorLockPopup.lotNo} • {rgpColorLockPopup.bomName}
                </div>
                <h3 style={{ margin: '4px 0 0 0', fontSize: '1.05rem', fontWeight: '800', color: '#ffffff' }}>
                  {rgpColorLockPopup.type === 'all_closed'
                    ? '🔒 All Colors Already Created'
                    : `⚠️ ${rgpColorLockPopup.closedColors.length} Color(s) Already Created`}
                </h3>
              </div>
              <button
                type="button"
                onClick={() => setRgpColorLockPopup(null)}
                style={{
                  padding: '6px 12px',
                  borderRadius: '8px',
                  border: '1px solid rgba(255,255,255,0.3)',
                  backgroundColor: 'rgba(255,255,255,0.14)',
                  color: '#ffffff',
                  fontWeight: '700',
                  fontSize: '12px',
                  cursor: 'pointer'
                }}
              >
                ✕ Close
              </button>
            </div>

            <div style={{ padding: '18px 20px', backgroundColor: '#f8fafc' }}>
              <p style={{ margin: '0 0 12px 0', fontSize: '13px', color: '#334155', lineHeight: '1.5' }}>
                {rgpColorLockPopup.type === 'all_closed'
                  ? 'All colors for this Lot & BOM item already have an active RGP. You cannot create another RGP unless the existing RGP is cancelled.'
                  : 'The following color(s) already have an active RGP and are now closed for creating RGP again:'}
              </p>

              <div style={{
                backgroundColor: '#ffffff',
                border: '1px solid #fecaca',
                borderRadius: '10px',
                padding: '10px 12px',
                marginBottom: '12px'
              }}>
                <div style={{ fontSize: '11px', fontWeight: '800', color: '#991b1b', textTransform: 'uppercase', marginBottom: '6px' }}>
                  🔒 Closed Colors ({rgpColorLockPopup.closedColors.length})
                </div>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                  {rgpColorLockPopup.closedColors.map((c, idx) => (
                    <span key={idx} style={{
                      padding: '4px 10px',
                      borderRadius: '999px',
                      fontSize: '11.5px',
                      fontWeight: '700',
                      backgroundColor: '#fef2f2',
                      color: '#b91c1c',
                      border: '1px solid #fca5a5'
                    }}>
                      {c.color} ({c.rgpNo})
                    </span>
                  ))}
                </div>
              </div>

              {rgpColorLockPopup.pendingColors.length > 0 && (
                <div style={{
                  backgroundColor: '#ffffff',
                  border: '1px solid #bbf7d0',
                  borderRadius: '10px',
                  padding: '10px 12px'
                }}>
                  <div style={{ fontSize: '11px', fontWeight: '800', color: '#166534', textTransform: 'uppercase', marginBottom: '6px' }}>
                    ✓ Pending Colors Available ({rgpColorLockPopup.pendingColors.length})
                  </div>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px' }}>
                    {rgpColorLockPopup.pendingColors.map((colorName, idx) => (
                      <span key={idx} style={{
                        padding: '4px 10px',
                        borderRadius: '999px',
                        fontSize: '11.5px',
                        fontWeight: '700',
                        backgroundColor: '#f0fdf4',
                        color: '#15803d',
                        border: '1px solid #86efac'
                      }}>
                        {colorName}
                      </span>
                    ))}
                  </div>
                </div>
              )}
            </div>

            <div style={{
              padding: '12px 20px',
              backgroundColor: '#ffffff',
              borderTop: '1px solid #e2e8f0',
              display: 'flex',
              justifyContent: 'flex-end'
            }}>
              <button
                type="button"
                onClick={() => setRgpColorLockPopup(null)}
                style={{
                  padding: '8px 18px',
                  borderRadius: '8px',
                  border: 'none',
                  background: 'linear-gradient(135deg, #0f172a 0%, #172554 55%, #1e3a8a 100%)',
                  color: '#ffffff',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  cursor: 'pointer'
                }}
              >
                {rgpColorLockPopup.type === 'all_closed' ? 'OK' : 'OK, Continue with Pending Colors'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Admin-Only Cancel RGP Modal */}
      {isAdmin && cancelModalRgp && (
        <div
          onClick={() => !isCancellingRgp && setCancelModalRgp(null)}
          style={{
            position: "fixed",
            inset: 0,
            backgroundColor: "rgba(15, 23, 42, 0.55)",
            backdropFilter: "blur(3px)",
            zIndex: 10000,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px"
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              width: "100%",
              maxWidth: "460px",
              background: "#ffffff",
              borderRadius: "16px",
              border: "1.5px solid #fca5a5",
              boxShadow: "0 20px 45px rgba(15, 23, 42, 0.25)",
              overflow: "hidden"
            }}
          >
            <div style={{
              background: "linear-gradient(135deg, #991b1b 0%, #dc2626 100%)",
              padding: "14px 18px",
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              color: "#ffffff"
            }}>
              <div style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: "800", fontSize: "15px" }}>
                <Ban size={18} />
                <span>Cancel RGP — {cancelModalRgp.rgpNo}</span>
              </div>
              <button
                type="button"
                onClick={() => !isCancellingRgp && setCancelModalRgp(null)}
                style={{
                  background: "rgba(255,255,255,0.18)",
                  border: "none",
                  borderRadius: "6px",
                  color: "#ffffff",
                  width: "28px",
                  height: "28px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  cursor: "pointer"
                }}
              >
                <X size={16} />
              </button>
            </div>

            <form onSubmit={handleConfirmCancelRgp} style={{ padding: "18px", display: "flex", flexDirection: "column", gap: "12px" }}>
              <div style={{
                padding: "10px 12px",
                borderRadius: "10px",
                background: "#fef2f2",
                border: "1px solid #fecaca",
                fontSize: "12.5px",
                color: "#7f1d1d",
                fontWeight: "600"
              }}>
                Vendor: <strong>{cancelModalRgp.supplierName || "—"}</strong> &bull; Qty: <strong>{cancelModalRgp.totalIssuedQty || 0}</strong>
              </div>

              {cancelRgpError && (
                <div style={{
                  padding: "8px 10px",
                  borderRadius: "8px",
                  background: "#fee2e2",
                  color: "#b91c1c",
                  fontSize: "12px",
                  fontWeight: "700"
                }}>
                  {cancelRgpError}
                </div>
              )}

              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: "800", color: "#0f172a", marginBottom: "5px" }}>
                  Cancellation Reason <span style={{ color: "#dc2626" }}>*</span>
                </label>
                <input
                  type="text"
                  required
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="e.g. Wrong vendor / Duplicate RGP / Order cancelled"
                  style={{
                    width: "100%",
                    padding: "9px 12px",
                    borderRadius: "8px",
                    border: "1.5px solid #cbd5e1",
                    fontSize: "13px",
                    boxSizing: "border-box"
                  }}
                />
              </div>

              <div>
                <label style={{ display: "block", fontSize: "12px", fontWeight: "700", color: "#475569", marginBottom: "5px" }}>
                  Remarks (Optional)
                </label>
                <textarea
                  rows={2}
                  value={cancelRemarks}
                  onChange={(e) => setCancelRemarks(e.target.value)}
                  placeholder="Additional notes..."
                  style={{
                    width: "100%",
                    padding: "8px 12px",
                    borderRadius: "8px",
                    border: "1.5px solid #cbd5e1",
                    fontSize: "13px",
                    boxSizing: "border-box",
                    resize: "vertical"
                  }}
                />
              </div>

              <div style={{ display: "flex", justifyContent: "flex-end", gap: "8px", marginTop: "4px" }}>
                <button
                  type="button"
                  disabled={isCancellingRgp}
                  onClick={() => setCancelModalRgp(null)}
                  style={{
                    padding: "8px 14px",
                    borderRadius: "8px",
                    border: "1px solid #cbd5e1",
                    background: "#ffffff",
                    color: "#334155",
                    fontWeight: "700",
                    fontSize: "12.5px",
                    cursor: "pointer"
                  }}
                >
                  Keep Active
                </button>
                <button
                  type="submit"
                  disabled={isCancellingRgp}
                  style={{
                    padding: "8px 16px",
                    borderRadius: "8px",
                    border: "none",
                    background: "#dc2626",
                    color: "#ffffff",
                    fontWeight: "800",
                    fontSize: "12.5px",
                    cursor: isCancellingRgp ? "wait" : "pointer",
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px"
                  }}
                >
                  <Ban size={14} />
                  <span>{isCancellingRgp ? "Cancelling..." : "Confirm Cancel RGP"}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
      {showTrackerModal ? (
        renderTrackerModal()
      ) : (
        <form onSubmit={handlePreview} style={styles.form}>
          {rgpMode === "report" ? (
            renderRgpEntriesReportView()
          ) : rgpMode === "manual" ? (
            /* MANUAL RGP MODE: Direct Entry Layout */
            <div>
              {renderTopRgpBanner()}
              {renderLotExistingRgpsBanner(manualLotExistingRgps, String(customItemLot || '').trim())}
              <div style={styles.formBody}>
                {/* Left Column - Details */}
                <div style={styles.leftColumn}>
                  {renderLeftColumnDetails()}
                </div>

                {/* Right Column - Items */}
                <div style={styles.rightColumn}>
                  {renderCustomItemCard()}
                  {renderGatePassItemsListCard()}
                </div>
              </div>
            </div>
          ) : (
            /* AUTOMATIC RGP MODE: Multi-step Wizard */
            <div>
              {renderWizardStepsIndicator()}

              {/* Step 1: Center-aligned lot search */}
              {wizardStep === 1 && (
                <div style={styles.wizardCenteredStepContainer}>
                  {renderLotSearchStepCard()}
                </div>
              )}

              {/* Step 2: Configure Matrix & Accessories */}
              {wizardStep === 2 && (
                <div>
                  {renderLotExistingRgpsBanner(lotExistingRgps, searchedDesign?.id || searchLotNo.trim())}
                  <div style={{ ...styles.formBody, gridTemplateColumns: '360px minmax(0, 1fr)' }}>
                  <div style={styles.leftColumn}>
                    {renderLotSummaryAndBomPillsCard()}
                  </div>
                  <div style={{ ...styles.rightColumn, minWidth: 0, overflowX: 'hidden' }}>
                    {selectedBomItem ? renderAccessoryConfigAndMatrixCard() : (
                      <div style={{ ...styles.section, textAlign: 'center', padding: '64px 32px', color: '#64748b' }}>
                        <Emoji size={48} mr={0}>👉</Emoji>
                        <h3 style={{ marginTop: '16px', color: '#0f2b3d' }}>Select BOM Pill</h3>
                        <p style={{ fontSize: '0.9rem', color: '#64748b', maxWidth: '280px', margin: '8px auto 0' }}>
                          Please select an accessory pill on the left panel to load the matrix configure details.
                        </p>
                      </div>
                    )}
                  </div>
                  </div>
                </div>
              )}

              {/* Step 3: Issue details & review */}
              {wizardStep === 3 && (
                <div>
                  {renderTopRgpBanner({ showBackToMatrix: true })}
                  <div style={styles.formBody}>
                    <div style={styles.leftColumn}>
                      {renderLeftColumnDetails()}
                    </div>
                    <div style={styles.rightColumn}>
                      {renderGatePassItemsListCard()}
                    </div>
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Action Bar: only active for manual mode or wizard step 3 */}
          {(rgpMode === "manual" || wizardStep === 3) && rgpMode !== "report" && (
            <div style={styles.actionBar}>
              <button type="button" onClick={handleReset} disabled={submitting || submissionComplete} style={styles.secondaryButton}>
                <Emoji size={16} mr={6}>↺</Emoji>
                Reset Form
              </button>
              <div style={styles.actionButtons}>
                <button type="submit" disabled={submitting || submissionComplete} style={styles.previewButton}>
                  <Emoji size={16} mr={6}>👁️</Emoji>
                  Preview Document
                </button>
                <button type="button" onClick={handleFinalSubmit} disabled={submitting || submissionComplete} style={styles.primaryButton}>
                  <Emoji size={16} mr={6}>{submitting ? "⏳" : "✓"}</Emoji>
                  {submitting ? "Processing..." : "Save & Create RGP"}
                </button>
              </div>
            </div>
          )}
        </form>
      )}

      {showPreview && (
        <PreviewModal
          payload={{
            ...form,
            rgpMode: rgpMode,
            isWithoutBom: rgpMode === "without_bom" || (form.entries || []).some(e => e.isWithoutBom),
            isManual: rgpMode === "manual" || !selectedBomItem || (form.entries || []).some(e => {
              const lot = String(e.lotNo || "").trim().toUpperCase();
              return !lot || lot === "N/A" || lot === "NA" || lot === "MANUAL" || e.isManual;
            }),
            rgpType: rgpMode === "automatic" && selectedBomItem ? selectedBomItem.name : form.rgpType
          }}
          onClose={() => setShowPreview(false)}
          onConfirm={handleFinalSubmit}
          loading={submitting}
        />
      )}
    </div>
  );
}

// Professional Modern Styles - Navy & White Theme with Enhanced Typography
const styles = {
  container: {
    maxWidth: "100%",
    margin: "0 auto",
    padding: "10px 14px 24px",
    fontFamily: "'Inter', 'Segoe UI', -apple-system, BlinkMacSystemFont, system-ui, sans-serif",
    backgroundColor: "#ffffff",
    minHeight: "100vh",
  },
  headerWrapper: {
    marginBottom: "16px",
  },
  header: {
    background: "linear-gradient(135deg, #1e40af 0%, #2563eb 100%)",
    borderRadius: "0px",
    padding: "18px 26px",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    flexWrap: "nowrap",
    gap: "16px",
  },
  headerLeft: {
    display: "flex",
    alignItems: "center",
    gap: "14px",
    flexShrink: 0,
  },
  backButton: {
    display: "inline-flex",
    alignItems: "center",
    backgroundColor: "rgba(255, 255, 255, 0.15)",
    color: "white",
    border: "1px solid rgba(255, 255, 255, 0.25)",
    padding: "10px 18px",
    borderRadius: "12px",
    cursor: "pointer",
    fontSize: "0.9rem",
    fontWeight: "600",
    transition: "all 0.2s ease",
    fontFamily: "inherit",
    whiteSpace: "nowrap",
    "&:hover": {
      backgroundColor: "rgba(255, 255, 255, 0.25)",
    },
  },
  logoContainer: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    backgroundColor: "rgba(255, 255, 255, 0.1)",
    padding: "8px 14px",
    borderRadius: "40px",
    whiteSpace: "nowrap",
  },
  logoIcon: {
    fontSize: "24px",
  },
  logoText: {
    fontSize: "0.95rem",
    fontWeight: "600",
    color: "white",
    letterSpacing: "0.5px",
  },
  headerCenter: {
    textAlign: "center",
    flex: "1 1 auto",
    minWidth: 0,
  },
  headerTitle: {
    margin: 0,
    fontSize: "clamp(1.35rem, 2.2vw, 2.15rem)",
    fontWeight: "700",
    color: "white",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    letterSpacing: "-0.3px",
    lineHeight: 1.2,
  },
  headerSubtitle: {
    margin: "6px 0 0 0",
    fontSize: "0.9rem",
    color: "rgba(255, 247, 247, 0.85)",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  rgpBadge: {
    backgroundColor: "rgba(255, 255, 255, 0.15)",
    padding: "10px 18px",
    borderRadius: "16px",
    textAlign: "center",
    minWidth: "135px",
    flexShrink: 0,
  },
  badgeLabel: {
    fontSize: "0.7rem",
    textTransform: "uppercase",
    letterSpacing: "1px",
    color: "rgba(255, 255, 255, 0.7)",
    marginBottom: "4px",
  },
  badgeValue: {
    fontSize: "1.1rem",
    fontWeight: "700",
    color: "white",
    fontFamily: "monospace",
  },
  form: {
    backgroundColor: "white",
    borderRadius: "20px",
    boxShadow: "0 4px 20px rgba(0, 0, 0, 0.08)",
    overflow: "hidden",
  },
  formBody: {
    display: "grid",
    gridTemplateColumns: "360px minmax(0, 1fr)",
    gap: "0",
    minWidth: 0,
    width: "100%",
    boxSizing: "border-box",
    "@media (max-width: 1200px)": {
      gridTemplateColumns: "1fr",
    },
  },
  leftColumn: {
    padding: "20px",
    borderRight: "1px solid #e2e8f0",
    backgroundColor: "#f8fafc",
    minWidth: 0,
    boxSizing: "border-box",
  },
  rightColumn: {
    padding: "20px",
    backgroundColor: "#f8fafc",
    minWidth: 0,
    width: "100%",
    boxSizing: "border-box",
    overflowX: "hidden",
  },
  section: {
    backgroundColor: "#ffffff",
    border: "1.5px solid #dbeafe",
    borderRadius: "14px",
    padding: "18px",
    marginBottom: "18px",
    boxShadow: "0 4px 14px rgba(15, 23, 42, 0.05)",
    boxSizing: "border-box",
  },
  sectionHeader: {
    display: "flex",
    alignItems: "center",
    marginBottom: "16px",
    paddingBottom: "10px",
    borderBottom: "1.5px solid #e2e8f0",
  },
  sectionTitle: {
    margin: 0,
    fontSize: "1.02rem",
    fontWeight: "800",
    color: "#1e3a8a",
    flex: 1,
  },
  requiredBadge: {
    backgroundColor: "#eff6ff",
    color: "#2563eb",
    border: "1px solid #bfdbfe",
    fontSize: "0.7rem",
    padding: "3px 10px",
    borderRadius: "20px",
    fontWeight: "700",
  },
  formGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))",
    gap: "12px 14px",
  },
  formGroup: {
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
  },
  label: {
    marginBottom: "6px",
    fontWeight: "700",
    color: "#475569",
    fontSize: "0.75rem",
    textTransform: "uppercase",
    letterSpacing: "0.35px",
    lineHeight: "1.2",
  },
  requiredStar: {
    color: "#dc2626",
    marginLeft: "4px",
  },
  input: {
    height: "42px",
    width: "100%",
    boxSizing: "border-box",
    padding: "0 12px",
    border: "1.5px solid #cbd5e1",
    borderRadius: "10px",
    fontSize: "0.875rem",
    transition: "all 0.2s ease",
    backgroundColor: "white",
    fontFamily: "inherit",
    outline: "none",
    color: "#0f172a",
    "&:focus": {
      borderColor: "#2563eb",
      boxShadow: "0 0 0 3px rgba(37, 99, 235, 0.12)",
    },
  },
  inputReadonly: {
    height: "42px",
    width: "100%",
    boxSizing: "border-box",
    padding: "0 12px",
    border: "1.5px solid #bfdbfe",
    borderRadius: "10px",
    fontSize: "0.875rem",
    backgroundColor: "#eff6ff",
    fontFamily: "monospace",
    fontWeight: "700",
    color: "#1e40af",
  },
  inputError: {
    height: "42px",
    width: "100%",
    boxSizing: "border-box",
    padding: "0 12px",
    border: "1.5px solid #dc2626",
    borderRadius: "10px",
    fontSize: "0.875rem",
    transition: "all 0.2s ease",
    backgroundColor: "#fef2f2",
    fontFamily: "inherit",
    outline: "none",
    color: "#0f172a",
    boxShadow: "0 0 0 3px rgba(220, 38, 38, 0.08)",
  },
  errorText: {
    color: "#dc2626",
    fontSize: "0.75rem",
    fontWeight: "600",
    marginTop: "5px",
  },
  textarea: {
    padding: "12px 14px",
    border: "1.5px solid #e2e8f0",
    borderRadius: "10px",
    fontSize: "0.9rem",
    resize: "vertical",
    fontFamily: "inherit",
    outline: "none",
    width: "100%",
    boxSizing: "border-box",
    "&:focus": {
      borderColor: "#1a4a6f",
      boxShadow: "0 0 0 3px rgba(26, 74, 111, 0.1)",
    },
  },
  addButton: {
    display: "inline-flex",
    alignItems: "center",
    backgroundColor: "#1a4a6f",
    color: "white",
    border: "none",
    padding: "8px 16px",
    borderRadius: "10px",
    fontSize: "0.8rem",
    fontWeight: "500",
    cursor: "pointer",
    transition: "all 0.2s ease",
    fontFamily: "inherit",
    "&:hover": {
      backgroundColor: "#0f2b3d",
    },
  },
  itemsContainer: {
    display: "flex",
    flexDirection: "column",
    gap: "10px",
    maxHeight: "520px",
    overflowY: "auto",
    paddingRight: "8px",
    paddingBottom: "8px",
  },
  itemCard: {
    backgroundColor: "white",
    borderRadius: "14px",
    padding: "20px",
    border: "1px solid #e2e8f0",
    boxShadow: "0 2px 8px rgba(0, 0, 0, 0.04)",
    transition: "box-shadow 0.2s ease",
    flexShrink: 0,
    "&:hover": {
      boxShadow: "0 4px 12px rgba(0, 0, 0, 0.08)",
    },
  },
  itemHeader: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "18px",
    paddingBottom: "12px",
    borderBottom: "1px dashed #cbd5e1",
  },
  itemNumber: {
    fontSize: "0.9rem",
    fontWeight: "700",
    color: "#1a4a6f",
    backgroundColor: "#eef2ff",
    padding: "4px 12px",
    borderRadius: "20px",
  },
  removeButton: {
    display: "inline-flex",
    alignItems: "center",
    gap: "6px",
    backgroundColor: "transparent",
    color: "#dc2626",
    border: "1px solid #fecaca",
    padding: "6px 12px",
    borderRadius: "8px",
    cursor: "pointer",
    fontSize: "0.75rem",
    fontWeight: "500",
    transition: "all 0.2s ease",
    fontFamily: "inherit",
    "&:hover": {
      backgroundColor: "#fef2f2",
    },
  },
  itemGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fill, minmax(200px, 1fr))",
    gap: "14px",
  },
  formGroupCompact: {
    display: "flex",
    flexDirection: "column",
    minWidth: 0,
  },
  labelCompact: {
    marginBottom: "6px",
    fontWeight: "700",
    color: "#475569",
    fontSize: "0.75rem",
    textTransform: "uppercase",
    letterSpacing: "0.35px",
    lineHeight: "1.2",
    whiteSpace: "nowrap",
    overflow: "hidden",
    textOverflow: "ellipsis",
    display: "block",
  },
  inputCompact: {
    height: "40px",
    width: "100%",
    boxSizing: "border-box",
    padding: "0 12px",
    border: "1.5px solid #cbd5e1",
    borderRadius: "8px",
    fontSize: "0.875rem",
    transition: "all 0.2s ease",
    backgroundColor: "white",
    fontFamily: "inherit",
    outline: "none",
    color: "#0f172a",
    "&:focus": {
      borderColor: "#2563eb",
      boxShadow: "0 0 0 2px rgba(37, 99, 235, 0.12)",
    },
  },
  inputCompactError: {
    borderColor: "#dc2626",
    backgroundColor: "#fef2f2",
  },
  errorCompact: {
    color: "#dc2626",
    fontSize: "0.65rem",
    marginTop: "4px",
  },
  summaryBar: {
    marginTop: "20px",
    padding: "18px 24px",
    background: "linear-gradient(135deg, #1e40af 0%, #2563eb 100%)",
    borderRadius: "16px",
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    boxShadow: "0 6px 20px rgba(30, 64, 175, 0.22)",
  },
  summaryItem: {
    display: "flex",
    flexDirection: "column",
    gap: "4px",
  },
  summaryLabel: {
    fontSize: "0.75rem",
    fontWeight: "700",
    color: "#bfdbfe",
    textTransform: "uppercase",
    letterSpacing: "0.5px",
  },
  summaryValue: {
    fontSize: "1.4rem",
    fontWeight: "800",
    color: "#ffffff",
  },
  summaryDivider: {
    color: "rgba(255, 255, 255, 0.28)",
    fontSize: "1.5rem",
    fontWeight: "300",
  },
  actionBar: {
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    flexWrap: "wrap",
    gap: "12px",
    padding: "16px 24px",
    backgroundColor: "#f8fafc",
    borderTop: "1.5px solid #dbeafe",
  },
  actionButtons: {
    display: "flex",
    gap: "12px",
    flexWrap: "wrap",
  },
  previewButton: {
    padding: "11px 22px",
    backgroundColor: "#ffffff",
    color: "#1e3a8a",
    border: "1.5px solid #bfdbfe",
    borderRadius: "10px",
    fontSize: "0.88rem",
    fontWeight: "800",
    cursor: "pointer",
    transition: "all 0.2s ease",
    display: "inline-flex",
    alignItems: "center",
    fontFamily: "inherit",
    boxShadow: "0 2px 8px rgba(15, 23, 42, 0.05)",
  },
  primaryButton: {
    padding: "11px 26px",
    background: "linear-gradient(135deg, #0f172a 0%, #172554 55%, #1e3a8a 100%)",
    color: "#ffffff",
    border: "none",
    borderRadius: "10px",
    fontSize: "0.88rem",
    fontWeight: "800",
    cursor: "pointer",
    transition: "all 0.2s ease",
    display: "inline-flex",
    alignItems: "center",
    fontFamily: "inherit",
    boxShadow: "0 4px 14px rgba(30, 58, 138, 0.3)",
  },
  secondaryButton: {
    padding: "12px 24px",
    backgroundColor: "white",
    color: "#475569",
    border: "1.5px solid #cbd5e1",
    borderRadius: "12px",
    fontSize: "0.9rem",
    fontWeight: "500",
    cursor: "pointer",
    transition: "all 0.2s ease",
    display: "inline-flex",
    alignItems: "center",
    fontFamily: "inherit",
    "&:hover": {
      backgroundColor: "#f8fafc",
      borderColor: "#94a3b8",
    },
  },
  searchButton: {
    padding: "12px 24px",
    background: "linear-gradient(135deg, #2563eb 0%, #1e40af 100%)",
    color: "white",
    border: "none",
    borderRadius: "12px",
    fontSize: "0.9rem",
    fontWeight: "700",
    cursor: "pointer",
    transition: "all 0.2s ease",
  },
  errorAlert: {
    padding: "12px 16px",
    backgroundColor: "#fef2f2",
    border: "1px solid #fecaca",
    borderRadius: "12px",
    color: "#dc2626",
    fontSize: "0.9rem",
    marginBottom: "16px",
    display: "flex",
    alignItems: "center",
  },
  designSummaryCard: {
    padding: "16px",
    backgroundColor: "#eff6ff",
    border: "1.5px solid #bfdbfe",
    borderRadius: "16px",
  },
  designSummaryHeader: {
    display: "flex",
    justifyContent: "space-between",
    flexWrap: "wrap",
    gap: "10px",
    fontSize: "0.95rem",
    color: "#0f2b3d",
  },
  bomPill: {
    padding: "8px 16px",
    backgroundColor: "white",
    color: "#1e40af",
    border: "1.5px solid #bfdbfe",
    borderRadius: "40px",
    fontSize: "0.85rem",
    fontWeight: "600",
    cursor: "pointer",
    transition: "all 0.2s ease",
  },
  bomPillActive: {
    background: "linear-gradient(135deg, #2563eb 0%, #1e40af 100%)",
    color: "white",
    borderColor: "#1e40af",
  },
  matrixFormGrid: {
    display: "grid",
    gridTemplateColumns: "repeat(auto-fit, minmax(145px, 1fr))",
    gap: "12px",
    alignItems: "end",
    marginBottom: "16px",
  },
  matrixTable: {
    width: "100%",
    borderCollapse: "collapse",
    fontSize: "0.85rem",
  },
  matrixTableHeaderRow: {
    background: "linear-gradient(135deg, #0f172a 0%, #172554 55%, #1e3a8a 100%)",
    color: "#ffffff",
    borderBottom: "2px solid #1e3a8a",
  },
  matrixTableRow: {
    borderBottom: "1px solid #bfdbfe",
  },
  addButtonInline: {
    padding: "11px 24px",
    background: "linear-gradient(135deg, #2563eb 0%, #1e40af 100%)",
    color: "white",
    border: "none",
    borderRadius: "10px",
    fontSize: "0.85rem",
    fontWeight: "700",
    cursor: "pointer",
    boxShadow: "0 4px 12px rgba(30, 64, 175, 0.3)",
    transition: "all 0.2s ease",
  },
  itemCardReview: {
    padding: "12px 16px",
    backgroundColor: "#ffffff",
    border: "1.5px solid #e2e8f0",
    borderRadius: "12px",
    display: "flex",
    justifyContent: "space-between",
    alignItems: "center",
    marginBottom: "4px",
    position: "relative",
    overflow: "hidden",
    flexShrink: 0,
    minHeight: "64px",
    boxShadow: "0 2px 6px rgba(0, 0, 0, 0.02)",
    transition: "all 0.2s ease",
    boxSizing: "border-box",
  },
  itemCardReviewAccent: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: "4px",
    backgroundColor: "#2563eb",
    borderRadius: "12px 0 0 12px",
  },
  itemCardReviewLeft: {
    display: "flex",
    flexDirection: "column",
    gap: "6px",
    flex: 1,
    minWidth: 0,
    paddingRight: "12px",
  },
  itemCardReviewTitle: {
    fontSize: "0.95rem",
    fontWeight: "700",
    color: "#0f172a",
    lineHeight: "1.3",
    wordBreak: "break-word",
  },
  itemCardReviewMeta: {
    display: "flex",
    flexWrap: "wrap",
    gap: "5px",
    alignItems: "center",
  },
  metaBadgeLot: {
    fontSize: "0.72rem",
    padding: "2px 7px",
    backgroundColor: "#eef2ff",
    color: "#4338ca",
    borderRadius: "6px",
    fontWeight: "600",
    lineHeight: "1.2",
    display: "inline-flex",
    alignItems: "center",
    whiteSpace: "nowrap",
  },
  metaBadgeDept: {
    fontSize: "0.72rem",
    padding: "2px 7px",
    backgroundColor: "#eff6ff",
    color: "#1e40af",
    borderRadius: "6px",
    fontWeight: "600",
    lineHeight: "1.2",
    display: "inline-flex",
    alignItems: "center",
    whiteSpace: "nowrap",
  },
  metaBadgePurpose: {
    fontSize: "0.72rem",
    padding: "2px 7px",
    backgroundColor: "#f1f5f9",
    color: "#334155",
    borderRadius: "6px",
    fontWeight: "600",
    lineHeight: "1.2",
    display: "inline-flex",
    alignItems: "center",
    whiteSpace: "nowrap",
  },
  itemCardReviewRight: {
    display: "flex",
    alignItems: "center",
    gap: "10px",
    flexShrink: 0,
  },
  itemCardReviewQtyBadge: {
    display: "inline-flex",
    flexDirection: "column",
    alignItems: "center",
    justifyContent: "center",
    padding: "6px 12px",
    backgroundColor: "#eff6ff",
    border: "1.5px solid #bfdbfe",
    borderRadius: "8px",
    minWidth: "65px",
    flexShrink: 0,
  },
  itemCardReviewQtyValue: {
    fontSize: "1rem",
    fontWeight: "800",
    color: "#1e40af",
    lineHeight: "1.1",
  },
  itemCardReviewQtyUom: {
    fontSize: "0.65rem",
    fontWeight: "700",
    color: "#2563eb",
    textTransform: "uppercase",
    marginTop: "2px",
  },
  itemCardReviewBags: {
    fontSize: "0.75rem",
    color: "#64748b",
    backgroundColor: "#f1f5f9",
    padding: "4px 8px",
    borderRadius: "6px",
    fontWeight: "500",
    whiteSpace: "nowrap",
  },
  removeButtonReview: {
    background: "#fef2f2",
    border: "1px solid #fecaca",
    cursor: "pointer",
    color: "#dc2626",
    padding: "8px",
    borderRadius: "8px",
    transition: "all 0.2s ease",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flexShrink: 0,
  },
  modeSelectorContainer: {
    display: "flex",
    gap: "12px",
    marginBottom: "28px",
    backgroundColor: "#f1f5f9",
    padding: "6px",
    borderRadius: "14px",
    width: "fit-content",
    border: "1.5px solid #e2e8f0",
  },
  modeTab: {
    padding: "12px 24px",
    backgroundColor: "transparent",
    color: "#475569",
    border: "none",
    borderRadius: "10px",
    fontSize: "0.95rem",
    fontWeight: "600",
    cursor: "pointer",
    transition: "all 0.2s ease-in-out",
    fontFamily: "inherit",
    display: "flex",
    alignItems: "center",
  },
  modeTabActive: {
    backgroundColor: "white",
    color: "#1e40af",
    boxShadow: "0 4px 10px rgba(30, 64, 175, 0.1)",
  },
  wizardIndicatorContainer: {
    display: "flex",
    alignItems: "center",
    justifyContent: "space-between",
    backgroundColor: "#eff6ff",
    padding: "20px 32px",
    borderRadius: "16px",
    border: "1.5px solid #bfdbfe",
    marginBottom: "28px",
    gap: "12px",
  },
  wizardStepNode: {
    display: "flex",
    alignItems: "center",
    gap: "12px",
    cursor: "pointer",
    padding: "8px 16px",
    borderRadius: "12px",
    transition: "all 0.2s ease",
  },
  wizardStepNodeActive: {
    backgroundColor: "rgba(37, 99, 235, 0.1)",
    color: "#1e40af",
    fontWeight: "700",
  },
  wizardStepNodeCompleted: {
    color: "#2563eb",
  },
  wizardStepNodeNum: {
    width: "28px",
    height: "28px",
    borderRadius: "50%",
    backgroundColor: "#cbd5e1",
    color: "white",
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    fontSize: "0.85rem",
    fontWeight: "700",
  },
  wizardStepNodeNumActive: {
    backgroundColor: "#1e40af",
  },
  wizardStepNodeNumCompleted: {
    backgroundColor: "#2563eb",
  },
  wizardStepNodeLabel: {
    fontSize: "0.95rem",
  },
  wizardStepLine: {
    flex: 1,
    height: "2.5px",
    backgroundColor: "#bfdbfe",
  },
  wizardStepLineCompleted: {
    backgroundColor: "#2563eb",
  },
  wizardCenteredStepContainer: {
    display: "flex",
    justifyContent: "center",
    alignItems: "center",
    padding: "60px 20px",
    width: "100%",
  },
  wizardSearchCard: {
    width: "100%",
    maxWidth: "580px",
    backgroundColor: "#ffffff",
    border: "1.5px solid #e2e8f0",
    borderRadius: "24px",
    padding: "40px",
    boxShadow: "0 15px 40px rgba(0, 0, 0, 0.04)",
  },
  wizardBackButton: {
    padding: "8px 16px",
    backgroundColor: "#f1f5f9",
    color: "#475569",
    border: "1px solid #cbd5e1",
    borderRadius: "8px",
    fontSize: "0.85rem",
    fontWeight: "600",
    cursor: "pointer",
    transition: "all 0.2s ease",
  },
  wizardForwardButton: {
    padding: "8px 16px",
    backgroundColor: "#1a4a6f",
    color: "white",
    border: "none",
    borderRadius: "8px",
    fontSize: "0.85rem",
    fontWeight: "600",
    cursor: "pointer",
    transition: "all 0.2s ease",
  },
};

// Add hover styles as CSS (since inline styles don't support :hover)
const styleSheet = document.createElement("style");
styleSheet.textContent = `
  button:hover {
    transform: translateY(-1px);
  }
  input:focus, select:focus, textarea:focus {
    outline: none;
    border-color: #1a4a6f !important;
    box-shadow: 0 0 0 3px rgba(26, 74, 111, 0.15) !important;
  }
  .matrixTable th {
    padding: 10px 8px;
    font-weight: 700;
    color: #475569;
    border-bottom: 2.5px solid #cbd5e1;
    font-size: 0.8rem;
    text-transform: uppercase;
    letter-spacing: 0.5px;
  }
  .matrixTable td {
    padding: 10px 8px;
    border-bottom: 1.5px solid #e2e8f0;
    color: #0f2b3d;
  }
  .bom-pill {
    transition: all 0.2s ease-in-out;
  }
  .bom-pill:hover {
    border-color: #1a4a6f !important;
    background-color: #f1f5f9 !important;
    transform: scale(1.02);
  }
  ::-webkit-scrollbar {
    width: 8px;
    height: 8px;
  }
  ::-webkit-scrollbar-track {
    background: #f1f5f9;
    border-radius: 10px;
  }
  ::-webkit-scrollbar-thumb {
    background: #cbd5e1;
    border-radius: 10px;
  }
  ::-webkit-scrollbar-thumb:hover {
    background: #94a3b8;
  }
`;
document.head.appendChild(styleSheet);