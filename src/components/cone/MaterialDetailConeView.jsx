import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Layers, Search, RefreshCw, Download, Filter, ChevronLeft, ChevronRight,
  Eye, X, Disc, PackageCheck, Send, RotateCcw, AlertCircle, Calendar,
  Tag, Palette, Building2, DollarSign, Package, FileText
} from 'lucide-react';
import * as XLSX from 'xlsx';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { getBackendUrl } from '../../utils/api';

export default function MaterialDetailConeView({ currentUser }) {
  // Clean Yarn Name helper
  const cleanYarnName = (rawName) => {
    if (!rawName) return '—';
    let str = String(rawName).trim();
    str = str.replace(/\s*\((?:Shade:\s*)?[^)]+\)/gi, '');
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
    str = str.replace(/\b(\w+)\s+\1\b/gi, '$1');
    return str.replace(/\s+/g, ' ').trim() || '—';
  };

  // Extract Shade helper
  const extractShade = (d) => {
    if (!d) return '';
    if (d.shade && String(d.shade).trim()) return String(d.shade).trim();
    const m = (d.cone_material_name || '').match(/\(Shade:\s*([^)]+)\)/i);
    if (m && m[1]) return m[1].trim();
    return '';
  };

  // Extract Cone No helper
  const extractConeNo = (d) => {
    if (!d) return '';
    if (d.cone_no && String(d.cone_no).trim()) return String(d.cone_no).trim();
    const m = (d.cone_material_name || '').replace(/\(Shade:[^)]+\)/gi, '').match(/[-—–]\s*([a-zA-Z0-9.]+)/i);
    if (m && m[1]) return m[1].trim();
    return '';
  };

  // Distinct shade badge styling
  const getShadeBadgeStyle = (shadeName) => {
    const s = String(shadeName || '').toLowerCase().trim();
    if (!s) return { background: '#f1f5f9', color: '#64748b', border: '1px solid #e2e8f0' };
    if (s === 'white' || s === 'rfd' || s === 'off white') {
      return { background: '#ffffff', color: '#1e293b', border: '1.5px solid #cbd5e1', boxShadow: '0 1px 2px rgba(0,0,0,0.04)' };
    }
    if (s === 'black') {
      return { background: '#0f172a', color: '#ffffff', border: '1px solid #000000' };
    }
    if (s.includes('grey') || s.includes('gray')) {
      return { background: '#f1f5f9', color: '#334155', border: '1px solid #cbd5e1' };
    }
    if (s.includes('navy') || s.includes('blue')) {
      return { background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe' };
    }
    if (s.includes('red') || s.includes('maroon')) {
      return { background: '#fef2f2', color: '#b91c1c', border: '1px solid #fecaca' };
    }
    if (s.includes('green') || s.includes('olive')) {
      return { background: '#f0fdf4', color: '#15803d', border: '1px solid #bbf7d0' };
    }
    if (s.includes('yellow') || s.includes('amber') || s.includes('gold')) {
      return { background: '#fefce8', color: '#854d0e', border: '1px solid #fef08a' };
    }
    if (s.includes('begie') || s.includes('beige') || s.includes('cream')) {
      return { background: '#fdf8ee', color: '#78350f', border: '1px solid #fde68a' };
    }
    return { background: '#f5f3ff', color: '#6d28d9', border: '1px solid #ddd6fe' };
  };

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
      list = list.filter(d => {
        const shade = extractShade(d).toLowerCase();
        const coneNo = extractConeNo(d).toLowerCase();
        const cleanName = cleanYarnName(d.item_name || d.cone_material_name).toLowerCase();
        return (
          (d.cone_item_code || '').toLowerCase().includes(q) ||
          (d.cone_material_name || '').toLowerCase().includes(q) ||
          cleanName.includes(q) ||
          shade.includes(q) ||
          coneNo.includes(q) ||
          (d.supplier_name || '').toLowerCase().includes(q) ||
          (d.bill_no || '').toLowerCase().includes(q) ||
          (d.location || '').toLowerCase().includes(q)
        );
      });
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
      'Item Code': d.cone_item_code,
      'Material Name': cleanYarnName(d.item_name || d.cone_material_name),
      'Colour / Shade': extractShade(d) || '—',
      'Cone No': extractConeNo(d) || '—',
      'Unit': d.unit || 'CONE',
      'Location': d.location || '—',
      'Supplier Name': d.supplier_name || '—',
      'Bill Number': d.bill_no || '—',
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

  // Export styled Audit Report with #FFEEB3 & White Alternating Stripes
  const handleExportStyledStockAuditExcel = () => {
    try {
      if (!filteredDetails.length) return;

      const rowsHtml = filteredDetails.map((d, index) => `
        <tr style="background-color: ${index % 2 === 0 ? '#ffffff' : '#FFEEB3'};">
          <td style="text-align: center; border: 1px solid #d1d5db; padding: 6px;">${index + 1}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px; font-weight: bold; font-family: monospace; color: #0284c7;">${d.cone_item_code || ''}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px; font-weight: bold;">${cleanYarnName(d.item_name || d.cone_material_name)}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px; font-weight: bold; color: #78350f;">${extractShade(d) || '—'}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px; text-align: center;">${extractConeNo(d) || '—'}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px; text-align: center;">${d.unit || 'CONE'}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px;">${d.location || '—'}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px;">${d.supplier_name || '—'}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px;">${d.bill_no || '—'}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px; text-align: right;">₹ ${parseFloat(d.purchase_price || 0).toFixed(2)}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px; text-align: right; font-weight: bold; color: #0284c7;">${d.total_purchased_pcs || 0}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px; text-align: right; font-weight: bold; color: #ea580c;">${d.total_issued_pcs || 0}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px; text-align: right; font-weight: bold; color: #16a34a;">${d.total_returned_pcs || 0}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px; text-align: right; font-weight: bold; color: ${parseFloat(d.available_cone_pcs || 0) > 0 ? '#059669' : '#dc2626'};">${d.available_cone_pcs || 0}</td>
          <td style="border: 1px solid #d1d5db; padding: 6px; text-align: center;">${d.last_purchase_date ? String(d.last_purchase_date).slice(0, 10) : '—'}</td>
        </tr>
      `).join('');

      const excelHtml = `
        <html xmlns:o="urn:schemas-microsoft-com:office:office" xmlns:x="urn:schemas-microsoft-com:office:excel" xmlns="http://www.w3.org/TR/REC-html40">
        <head>
          <meta charset="utf-8">
          <!--[if gte mso 9]><xml><x:ExcelWorkbook><x:ExcelWorksheets><x:ExcelWorksheet><x:Name>Cone Stock Audit</x:Name><x:WorksheetOptions><x:DisplayGridlines/></x:WorksheetOptions></x:ExcelWorksheet></x:ExcelWorksheets></x:ExcelWorkbook></xml><![endif]-->
        </head>
        <body style="font-family: Arial, sans-serif;">
          <table style="border-collapse: collapse; width: 100%;">
            <tr>
              <th colspan="15" style="background-color: #ea580c; color: #ffffff; font-size: 16px; font-weight: bold; text-align: center; padding: 14px; border: 1px solid #c2410c;">
                CONE MATERIAL LIVE STOCK & AUDIT REPORT
              </th>
            </tr>
            <tr style="background-color: #f59e0b; color: #ffffff; font-size: 11px; font-weight: bold; text-align: left;">
              <th style="padding: 10px; border: 1px solid #d97706; text-align: center;">#</th>
              <th style="padding: 10px; border: 1px solid #d97706;">ITEM CODE</th>
              <th style="padding: 10px; border: 1px solid #d97706;">MATERIAL NAME</th>
              <th style="padding: 10px; border: 1px solid #d97706;">COLOUR / SHADE</th>
              <th style="padding: 10px; border: 1px solid #d97706; text-align: center;">CONE NO</th>
              <th style="padding: 10px; border: 1px solid #d97706; text-align: center;">UNIT</th>
              <th style="padding: 10px; border: 1px solid #d97706;">LOCATION</th>
              <th style="padding: 10px; border: 1px solid #d97706;">SUPPLIER</th>
              <th style="padding: 10px; border: 1px solid #d97706;">BILL NO</th>
              <th style="padding: 10px; border: 1px solid #d97706; text-align: right;">PRICE (₹)</th>
              <th style="padding: 10px; border: 1px solid #d97706; text-align: right;">PURCHASED</th>
              <th style="padding: 10px; border: 1px solid #d97706; text-align: right;">ISSUED</th>
              <th style="padding: 10px; border: 1px solid #d97706; text-align: right;">RETURNED</th>
              <th style="padding: 10px; border: 1px solid #d97706; text-align: right;">AVAILABLE STOCK</th>
              <th style="padding: 10px; border: 1px solid #d97706; text-align: center;">LAST PURCHASE</th>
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
      a.download = `Cone_Stock_Audit_Report_${new Date().toISOString().slice(0, 10)}.xls`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    } catch (err) {
      alert('Error exporting stock audit: ' + err.message);
    }
  };

  // Download Formatted Landscape PDF Stock Audit Report
  const handleDownloadPDFStockAudit = () => {
    try {
      if (!filteredDetails.length) {
        alert('No stock records available to download.');
        return;
      }

      const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });

      // Title & Header Information
      doc.setFont('helvetica', 'bold');
      doc.setFontSize(15);
      doc.setTextColor(180, 83, 9); // Amber-700
      doc.text('CONE MATERIAL LIVE STOCK & RECONCILIATION AUDIT REPORT', 25, 32);

      doc.setFont('helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(100, 116, 139);
      const generatedAt = new Date().toLocaleString('en-IN');
      doc.text(`Generated: ${generatedAt}  |  Total Materials: ${filteredDetails.length}  |  Unit: CONE`, 25, 46);

      // KPI Summary calculations
      const totalPurchased = filteredDetails.reduce((sum, d) => sum + (parseFloat(d.total_purchased_pcs) || 0), 0);
      const totalIssued = filteredDetails.reduce((sum, d) => sum + (parseFloat(d.total_issued_pcs) || 0), 0);
      const totalReturned = filteredDetails.reduce((sum, d) => sum + (parseFloat(d.total_returned_pcs) || 0), 0);
      const totalAvail = filteredDetails.reduce((sum, d) => sum + (parseFloat(d.available_cone_pcs) || 0), 0);

      doc.setFont('helvetica', 'bold');
      doc.setFontSize(9);
      doc.setTextColor(15, 23, 42);
      doc.text(
        `Total Purchased: ${totalPurchased} CONE   |   Total Issued: ${totalIssued} CONE   |   Total Returned: ${totalReturned} CONE   |   Available Stock: ${totalAvail} CONE`,
        25,
        60
      );

      // Table Headers
      const headers = [
        ['#', 'Item Code', 'Material Name', 'Colour / Shade', 'Cone No', 'Location', 'Purchased', 'Issued', 'Returned', 'Available Stock', 'Last Purchase']
      ];

      const bodyData = filteredDetails.map((d, index) => {
        const itemCode = d.cone_item_code || '—';
        const matName = cleanYarnName(d.item_name || d.cone_material_name);
        const shade = extractShade(d) || '—';
        const coneNo = extractConeNo(d) || '—';
        const loc = d.location || '—';
        const purchased = String(d.total_purchased_pcs || 0);
        const issued = String(d.total_issued_pcs || 0);
        const returned = String(d.total_returned_pcs || 0);
        const avail = `${d.available_cone_pcs || 0} ${d.unit || 'CONE'}`;
        const lastPur = d.last_purchase_date ? String(d.last_purchase_date).slice(0, 10) : '—';

        return [
          index + 1,
          itemCode,
          matName,
          shade,
          coneNo,
          loc,
          purchased,
          issued,
          returned,
          avail,
          lastPur
        ];
      });

      // AutoTable with #FFEEB3 alternating rows
      autoTable(doc, {
        head: headers,
        body: bodyData,
        startY: 72,
        margin: { left: 25, right: 25, bottom: 28, top: 25 },
        theme: 'plain',
        styles: {
          fontSize: 8.5,
          cellPadding: 4,
          textColor: [30, 41, 59],
          font: 'helvetica',
          lineWidth: 0.5,
          lineColor: [254, 215, 170]
        },
        headStyles: {
          fillColor: [245, 158, 11], // Amber-500
          textColor: [255, 255, 255],
          fontStyle: 'bold',
          fontSize: 8.5,
          lineWidth: 0.5,
          lineColor: [217, 119, 6]
        },
        alternateRowStyles: {
          fillColor: [255, 238, 179] // #FFEEB3
        },
        columnStyles: {
          0: { halign: 'center', cellWidth: 24 },
          1: { halign: 'center', cellWidth: 65, fontStyle: 'bold' },
          2: { cellWidth: 120, fontStyle: 'bold' },
          3: { cellWidth: 85, fontStyle: 'bold' },
          4: { halign: 'center', cellWidth: 65 },
          5: { cellWidth: 100 },
          6: { halign: 'right', cellWidth: 60, fontStyle: 'bold' },
          7: { halign: 'right', cellWidth: 55, fontStyle: 'bold' },
          8: { halign: 'right', cellWidth: 55, fontStyle: 'bold' },
          9: { halign: 'right', cellWidth: 90, fontStyle: 'bold' },
          10: { halign: 'center', cellWidth: 'auto' }
        },
        didDrawPage: (data) => {
          const pageCount = doc.internal.getNumberOfPages();
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(8);
          doc.setTextColor(100, 116, 139);
          doc.text(
            'Cone Material Live Stock Audit Report — Master System',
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

      doc.save(`Cone_Material_Stock_Audit_${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch (err) {
      alert('Failed to generate PDF: ' + err.message);
    }
  };

  return (
    <div className="yarn-tablet-container" style={{ maxWidth: '1440px', margin: '0 auto', color: 'var(--text-main, #0f172a)' }}>
      {/* ── HEADER ──────────────────────────────────────────────────────── */}
      <div className="yarn-tablet-header" style={{
        background: 'linear-gradient(135deg, rgba(79, 70, 229, 0.08) 0%, rgba(2, 132, 199, 0.06) 100%)',
        padding: '16px 20px',
        borderRadius: '16px',
        border: '1px solid rgba(79, 70, 229, 0.2)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
          <div className="yarn-header-icon-box" style={{
            background: 'linear-gradient(135deg, #4f46e5 0%, #0284c7 100%)',
            color: '#fff',
            boxShadow: '0 6px 14px rgba(79, 70, 229, 0.25)'
          }}>
            <Layers size={24} />
          </div>
          <div>
            <h1 className="yarn-header-title">
              Material Detail Yarn (Stock Statement & Audit)
            </h1>
          </div>
        </div>

        <div className="yarn-tablet-header-actions">
          <button
            onClick={fetchData}
            disabled={loading}
            className="yarn-touch-btn"
            style={{
              border: '1px solid #cbd5e1',
              background: '#fff',
              fontWeight: '600'
            }}
          >
            <RefreshCw size={14} className={loading ? 'spin-animation' : ''} />
            <span>Refresh</span>
          </button>

          <button
            onClick={handleDownloadPDFStockAudit}
            disabled={!filteredDetails.length}
            className="yarn-touch-btn"
            style={{
              border: '1.5px solid #dc2626',
              background: '#fef2f2',
              color: '#b91c1c',
              cursor: filteredDetails.length ? 'pointer' : 'not-allowed',
              opacity: filteredDetails.length ? 1 : 0.6,
              boxShadow: '0 1px 3px rgba(220, 38, 38, 0.1)'
            }}
            title="Download PDF Stock Audit Report"
          >
            <FileText size={14} />
            <span>PDF Download</span>
          </button>

          <button
            onClick={handleExportStyledStockAuditExcel}
            disabled={!filteredDetails.length}
            className="yarn-touch-btn"
            style={{
              border: '1.5px solid #d97706',
              background: '#fffbeb',
              color: '#b45309',
              cursor: filteredDetails.length ? 'pointer' : 'not-allowed',
              opacity: filteredDetails.length ? 1 : 0.6,
              boxShadow: '0 1px 3px rgba(217, 119, 6, 0.1)'
            }}
            title="Download formatted Excel report with #FFEEB3 & White color scheme"
          >
            <Download size={14} />
            <span>Export Stock Audit</span>
          </button>

          <button
            onClick={handleExportExcel}
            disabled={!filteredDetails.length}
            className="yarn-touch-btn"
            style={{
              border: '1px solid #059669',
              background: '#ecfdf5',
              color: '#059669'
            }}
          >
            <Download size={14} />
            <span>Excel Export</span>
          </button>
        </div>
      </div>

      {/* ── 5 SUMMARY CARDS ─────────────────────────────────────────────── */}
      <div className="yarn-tablet-kpis yarn-tablet-kpis-5cards" style={{ marginBottom: '20px' }}>
        {/* Card 1: Total Cone Materials */}
        <div className="yarn-kpi-card">
          <div className="yarn-kpi-icon" style={{ background: 'rgba(79, 70, 229, 0.1)', color: '#4f46e5' }}>
            <Disc size={20} />
          </div>
          <div className="yarn-kpi-content">
            <div className="yarn-kpi-label">Total Yarn Materials</div>
            <div className="yarn-kpi-value" style={{ color: '#0f172a' }}>
              {summary.total_cone_materials}
            </div>
          </div>
        </div>

        {/* Card 2: Total Purchased PCS */}
        <div className="yarn-kpi-card">
          <div className="yarn-kpi-icon" style={{ background: 'rgba(2, 132, 199, 0.1)', color: '#0284c7' }}>
            <PackageCheck size={20} />
          </div>
          <div className="yarn-kpi-content">
            <div className="yarn-kpi-label">Total Purchased PCS</div>
            <div className="yarn-kpi-value" style={{ color: '#0284c7' }}>
              {summary.total_purchased_pcs.toLocaleString()} CONE
            </div>
          </div>
        </div>

        {/* Card 3: Total Issued PCS */}
        <div className="yarn-kpi-card">
          <div className="yarn-kpi-icon" style={{ background: 'rgba(220, 38, 38, 0.1)', color: '#dc2626' }}>
            <Send size={20} />
          </div>
          <div className="yarn-kpi-content">
            <div className="yarn-kpi-label">Total Issued PCS</div>
            <div className="yarn-kpi-value" style={{ color: '#dc2626' }}>
              {summary.total_issued_pcs.toLocaleString()} CONE
            </div>
          </div>
        </div>

        {/* Card 4: Total Returned PCS */}
        <div className="yarn-kpi-card">
          <div className="yarn-kpi-icon" style={{ background: 'rgba(234, 88, 12, 0.1)', color: '#ea580c' }}>
            <RotateCcw size={20} />
          </div>
          <div className="yarn-kpi-content">
            <div className="yarn-kpi-label">Total Returned PCS</div>
            <div className="yarn-kpi-value" style={{ color: '#ea580c' }}>
              {summary.total_returned_pcs.toLocaleString()} CONE
            </div>
          </div>
        </div>

        {/* Card 5: Available Cone Stock */}
        <div className="yarn-kpi-card" style={{ background: 'linear-gradient(135deg, #f0fdf4 0%, #ecfdf5 100%)', border: '1.5px solid #a7f3d0' }}>
          <div className="yarn-kpi-icon" style={{ background: '#059669', color: '#fff', boxShadow: '0 3px 8px rgba(5, 150, 105, 0.25)' }}>
            <Disc size={20} />
          </div>
          <div className="yarn-kpi-content">
            <div className="yarn-kpi-label" style={{ color: '#065f46' }}>Available Yarn Stock</div>
            <div className="yarn-kpi-value" style={{ color: '#047857' }}>
              {summary.available_cone_pcs.toLocaleString()} CONE
            </div>
          </div>
        </div>
      </div>

      {/* ── SEARCH & FILTER BAR ─────────────────────────────────────────── */}
      <div className="yarn-tablet-card" style={{ padding: '16px 18px', marginBottom: '18px' }}>
        <div className="yarn-tablet-filters-bar" style={{ marginBottom: '14px' }}>
          {/* Search */}
          <div className="yarn-tablet-filters-search" style={{ position: 'relative' }}>
            <Search size={15} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
            <input
              type="text"
              placeholder="Search by Yarn Code, Material Name, Supplier, Bill..."
              value={searchQuery}
              onChange={(e) => { setSearchQuery(e.target.value); setCurrentPage(1); }}
              className="yarn-touch-input"
              style={{
                width: '100%',
                paddingLeft: '32px',
                paddingRight: '10px',
                borderRadius: '8px',
                border: '1.5px solid #cbd5e1'
              }}
            />
          </div>

          {/* Supplier Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
            <Filter size={13} color="#64748b" style={{ flexShrink: 0 }} />
            <select
              value={supplierFilter}
              onChange={(e) => { setSupplierFilter(e.target.value); setCurrentPage(1); }}
              className="yarn-touch-input"
              style={{
                width: '100%',
                padding: '0 8px',
                borderRadius: '8px',
                border: '1.5px solid #cbd5e1',
                background: '#fff',
                cursor: 'pointer'
              }}
            >
              <option value="all">All Suppliers ({uniqueSuppliers.length})</option>
              {uniqueSuppliers.map(s => (
                <option key={s} value={s}>{s}</option>
              ))}
            </select>
          </div>

          {/* Location Filter */}
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
            <Filter size={13} color="#64748b" style={{ flexShrink: 0 }} />
            <select
              value={locationFilter}
              onChange={(e) => { setLocationFilter(e.target.value); setCurrentPage(1); }}
              className="yarn-touch-input"
              style={{
                width: '100%',
                padding: '0 8px',
                borderRadius: '8px',
                border: '1.5px solid #cbd5e1',
                background: '#fff',
                cursor: 'pointer'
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
        <div className="yarn-tablet-table-wrapper" style={{ borderRadius: '10px', overflow: 'hidden', border: '1px solid #bfdbfe', boxShadow: '0 2px 10px rgba(37, 99, 235, 0.06)' }}>
          <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', tableLayout: 'auto', fontFamily: 'inherit', fontSize: '12.5px' }}>
            <thead>
              <tr style={{ background: 'linear-gradient(180deg, #eff6ff 0%, #dbeafe 100%)', borderBottom: '2px solid #93c5fd', color: '#1e3a8a', fontSize: '11px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                <th style={{ width: '32px', textAlign: 'center', whiteSpace: 'nowrap', borderRight: '1px solid #dbeafe', padding: '11px 8px' }}>#</th>
                <th style={{ width: '95px', whiteSpace: 'nowrap', borderRight: '1px solid #dbeafe', padding: '11px 10px' }}>Item Code</th>
                <th style={{ minWidth: '100px', whiteSpace: 'nowrap', borderRight: '1px solid #dbeafe', padding: '11px 12px' }}>Material Name</th>
                <th style={{ width: '100px', whiteSpace: 'nowrap', borderRight: '1px solid #dbeafe', padding: '11px 10px' }}>Colour / Shade</th>
                <th style={{ width: '75px', whiteSpace: 'nowrap', borderRight: '1px solid #dbeafe', padding: '11px 10px' }}>Cone No</th>
                <th style={{ width: '85px', whiteSpace: 'nowrap', borderRight: '1px solid #dbeafe', padding: '11px 10px' }}>Location</th>
                <th style={{ width: '65px', textAlign: 'right', whiteSpace: 'nowrap', borderRight: '1px solid #dbeafe', padding: '11px 8px' }}>Purchased</th>
                <th style={{ width: '55px', textAlign: 'right', whiteSpace: 'nowrap', borderRight: '1px solid #dbeafe', padding: '11px 8px' }}>Issued</th>
                <th style={{ width: '55px', textAlign: 'right', whiteSpace: 'nowrap', borderRight: '1px solid #dbeafe', padding: '11px 8px' }}>Returned</th>
                <th style={{ width: '85px', textAlign: 'right', whiteSpace: 'nowrap', borderRight: '1px solid #dbeafe', padding: '11px 8px' }}>Available Stock</th>
                <th style={{ width: '85px', textAlign: 'center', whiteSpace: 'nowrap', borderRight: '1px solid #dbeafe', padding: '11px 8px' }}>Last Purchase</th>
                <th style={{ width: '70px', textAlign: 'center', whiteSpace: 'nowrap', padding: '11px 8px' }}>Action</th>
              </tr>
            </thead>
            <tbody>
              {paginatedDetails.length > 0 ? (
                paginatedDetails.map((d, idx) => {
                  const globalIdx = (currentPage - 1) * pageSize + idx + 1;
                  const avail = parseFloat(d.available_cone_pcs) || 0;
                  const shade = extractShade(d);
                  const coneNo = extractConeNo(d);
                  const cleanName = cleanYarnName(d.item_name || d.cone_material_name);

                  return (
                    <tr
                      key={d.id || idx}
                      style={{
                        borderBottom: '1px solid #e0f2fe',
                        background: idx % 2 === 0 ? '#ffffff' : '#f0f9ff',
                        transition: 'background-color 0.15s ease'
                      }}
                      onMouseEnter={(e) => e.currentTarget.style.backgroundColor = '#e0f2fe'}
                      onMouseLeave={(e) => e.currentTarget.style.backgroundColor = idx % 2 === 0 ? '#ffffff' : '#f0f9ff'}
                    >
                      {/* 1. # */}
                      <td style={{ padding: '8px 8px', textAlign: 'center', color: '#64748b', fontSize: '11.5px', fontWeight: '700', whiteSpace: 'nowrap' }}>
                        {globalIdx}
                      </td>

                      {/* 2. Item Code */}
                      <td style={{ padding: '8px 10px', whiteSpace: 'nowrap' }}>
                        <div style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}>
                          <span style={{
                            fontWeight: '700',
                            color: '#0284c7',
                            background: '#e0f2fe',
                            border: '1px solid #bae6fd',
                            padding: '2px 7px',
                            borderRadius: '5px',
                            fontSize: '12px'
                          }}>
                            {d.cone_item_code}
                          </span>
                          <span style={{
                            fontSize: '10px',
                            fontWeight: '700',
                            color: '#0369a1',
                            background: '#f0f9ff',
                            border: '1px solid #e0f2fe',
                            padding: '1px 5px',
                            borderRadius: '4px'
                          }}>
                            {d.unit || 'CONE'}
                          </span>
                        </div>
                      </td>

                      {/* 3. Material Name */}
                      <td style={{ padding: '8px 12px', whiteSpace: 'nowrap' }}>
                        <div style={{ fontWeight: '700', color: '#0f172a', fontSize: '13px' }}>
                          {cleanName}
                        </div>
                      </td>

                      {/* 4. Colour / Shade */}
                      <td style={{ padding: '8px 10px', whiteSpace: 'nowrap' }}>
                        {(() => {
                          if (!shade) return <span style={{ color: '#94a3b8', fontSize: '12px' }}>—</span>;
                          const s = shade.toLowerCase();
                          const dotColor = (s === 'white' || s === 'rfd' || s === 'off white')
                            ? '#94a3b8'
                            : (s === 'black' ? '#0f172a' : (s.includes('blue') || s.includes('navy') ? '#2563eb' : (s.includes('grey') || s.includes('gray') ? '#64748b' : (s.includes('red') || s.includes('maroon') ? '#dc2626' : (s.includes('green') || s.includes('olive') ? '#16a34a' : (s.includes('beige') ? '#d97706' : (s.includes('yellow') ? '#eab308' : '#475569')))))));
                          return (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '6px', fontSize: '12.5px', fontWeight: '600', color: '#1e293b' }}>
                              <span style={{
                                width: '7px',
                                height: '7px',
                                borderRadius: '50%',
                                backgroundColor: dotColor,
                                border: (s === 'white' || s === 'off white' || s === 'rfd') ? '1px solid #cbd5e1' : 'none',
                                display: 'inline-block',
                                flexShrink: 0
                              }} />
                              <span>{shade}</span>
                            </span>
                          );
                        })()}
                      </td>

                      {/* 5. Cone No */}
                      <td style={{ padding: '8px 10px', whiteSpace: 'nowrap' }}>
                        {coneNo ? (
                          <span style={{
                            fontSize: '12px',
                            fontWeight: '600',
                            color: '#0f172a',
                            background: '#f8fafc',
                            border: '1px solid #cbd5e1',
                            padding: '2px 8px',
                            borderRadius: '5px'
                          }}>
                            {coneNo}
                          </span>
                        ) : (
                          <span style={{ color: '#94a3b8', fontSize: '12px' }}>—</span>
                        )}
                      </td>

                      {/* 6. Location */}
                      <td style={{ padding: '8px 10px', color: d.location ? '#334155' : '#94a3b8', fontSize: '12px', whiteSpace: 'nowrap', fontWeight: '500' }}>
                        {d.location || '—'}
                      </td>

                      {/* 7. Purchased */}
                      <td style={{ padding: '8px 8px', textAlign: 'right', fontWeight: '700', color: '#0284c7', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', fontSize: '13px' }}>
                        {d.total_purchased_pcs || 0}
                      </td>

                      {/* 8. Issued */}
                      <td style={{ padding: '8px 8px', textAlign: 'right', fontWeight: '700', color: '#dc2626', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', fontSize: '13px' }}>
                        {d.total_issued_pcs || 0}
                      </td>

                      {/* 9. Returned */}
                      <td style={{ padding: '8px 8px', textAlign: 'right', fontWeight: '700', color: '#16a34a', whiteSpace: 'nowrap', fontVariantNumeric: 'tabular-nums', fontSize: '13px' }}>
                        {d.total_returned_pcs || 0}
                      </td>

                      {/* 10. Available Stock */}
                      <td style={{ padding: '8px 10px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                        <span style={{
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          fontWeight: '700',
                          fontSize: '12px',
                          whiteSpace: 'nowrap',
                          color: avail > 0 ? '#15803d' : (avail < 0 ? '#b91c1c' : '#475569'),
                          background: avail > 0 ? '#dcfce7' : (avail < 0 ? '#fee2e2' : '#f1f5f9'),
                          border: avail > 0 ? '1px solid #bbf7d0' : (avail < 0 ? '1px solid #fecaca' : '1px solid #e2e8f0'),
                          padding: '2px 8px',
                          borderRadius: '6px'
                        }}>
                          {avail} CONE
                        </span>
                      </td>

                      {/* 11. Last Purchase */}
                      <td style={{ padding: '8px 8px', textAlign: 'center', fontSize: '11.5px', color: '#64748b', whiteSpace: 'nowrap' }}>
                        {d.last_purchase_date ? String(d.last_purchase_date).slice(0, 10) : '—'}
                      </td>

                      {/* 12. Action */}
                      <td style={{ padding: '6px 8px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                        <button
                          onClick={() => handleOpenDetails(d.cone_item_code)}
                          title="View Complete Specifications, Supplier, Price & History"
                          className="yarn-table-btn"
                        >
                          <Eye size={12} />
                          <span>Details</span>
                        </button>
                      </td>
                    </tr>
                  );
                })
              ) : (
                <tr>
                  <td colSpan="12" style={{ padding: '40px', textAlign: 'center', color: '#94a3b8' }}>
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
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <span style={{
                  background: '#0284c7',
                  color: '#ffffff',
                  fontSize: '13px',
                  fontWeight: '800',
                  padding: '4px 10px',
                  borderRadius: '6px',
                  fontFamily: 'monospace'
                }}>
                  {selectedItemCode}
                </span>
                <div>
                  <h3 style={{ margin: 0, fontSize: '1.15rem', fontWeight: '800', color: '#0f172a' }}>
                    {cleanYarnName(lifecycleData?.material?.item_name || lifecycleData?.material?.cone_material_name)}
                  </h3>
                  <div style={{ fontSize: '12px', color: '#64748b', marginTop: '1px' }}>
                    Full Item Specifications, Supplier Breakdown & Transaction History
                  </div>
                </div>
              </div>
              <button
                onClick={() => { setSelectedItemCode(null); setLifecycleData(null); }}
                style={{ background: 'none', border: 'none', cursor: 'pointer', color: '#94a3b8', padding: '4px' }}
              >
                <X size={22} />
              </button>
            </div>

            {/* Detailed Master Specifications & Supplier / Price Banner */}
            <div style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(180px, 1fr))',
              gap: '12px',
              padding: '16px 20px',
              background: '#ffffff',
              borderBottom: '1px solid #e2e8f0'
            }}>
              {/* Box 1: Supplier Name (Prominently displayed) */}
              <div style={{
                background: '#fffbeb',
                padding: '10px 14px',
                borderRadius: '8px',
                border: '1.5px solid #fde68a'
              }}>
                <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#b45309', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Registered Supplier
                </div>
                <div style={{ fontSize: '14px', fontWeight: '900', color: '#78350f', marginTop: '3px' }}>
                  {lifecycleData?.material?.supplier_name || lifecycleData?.purchases?.[0]?.supplier_name || '— No Supplier —'}
                </div>
              </div>

              {/* Box 2: Purchase Price (Prominently displayed) */}
              <div style={{
                background: '#f0fdf4',
                padding: '10px 14px',
                borderRadius: '8px',
                border: '1.5px solid #bbf7d0'
              }}>
                <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#15803d', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Purchase Price (₹)
                </div>
                <div style={{ fontSize: '15px', fontWeight: '900', color: '#16a34a', marginTop: '3px' }}>
                  ₹ {parseFloat(lifecycleData?.material?.purchase_price ?? lifecycleData?.purchases?.[0]?.price ?? 0).toFixed(2)}
                  <span style={{ fontSize: '11px', color: '#15803d', fontWeight: '600', marginLeft: '4px' }}>/ cone</span>
                </div>
              </div>

              {/* Box 3: Colour / Shade */}
              <div style={{
                background: '#f8fafc',
                padding: '10px 14px',
                borderRadius: '8px',
                border: '1px solid #e2e8f0'
              }}>
                <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Colour / Shade
                </div>
                <div style={{ fontSize: '13.5px', fontWeight: '800', color: '#0f172a', marginTop: '3px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                  {extractShade(lifecycleData?.material || {}) ? (
                    <span style={{
                      padding: '2px 8px',
                      borderRadius: '5px',
                      fontSize: '12px',
                      fontWeight: '800',
                      ...getShadeBadgeStyle(extractShade(lifecycleData?.material || {}))
                    }}>
                      {extractShade(lifecycleData?.material || {})}
                    </span>
                  ) : '— None —'}
                </div>
              </div>

              {/* Box 4: Latest Bill No */}
              <div style={{
                background: '#f8fafc',
                padding: '10px 14px',
                borderRadius: '8px',
                border: '1px solid #e2e8f0'
              }}>
                <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Latest Bill / Invoice
                </div>
                <div style={{ fontSize: '13px', fontWeight: '800', color: '#334155', marginTop: '3px', fontFamily: 'monospace' }}>
                  {lifecycleData?.material?.bill_no || lifecycleData?.purchases?.[0]?.bill_no || '—'}
                </div>
              </div>

              {/* Box 5: Location */}
              <div style={{
                background: '#f8fafc',
                padding: '10px 14px',
                borderRadius: '8px',
                border: '1px solid #e2e8f0'
              }}>
                <div style={{ fontSize: '10.5px', fontWeight: '800', color: '#64748b', textTransform: 'uppercase', letterSpacing: '0.5px' }}>
                  Storage Location
                </div>
                <div style={{ fontSize: '13px', fontWeight: '800', color: '#334155', marginTop: '3px' }}>
                  {lifecycleData?.material?.location || lifecycleData?.purchases?.[0]?.location || '—'}
                </div>
              </div>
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
