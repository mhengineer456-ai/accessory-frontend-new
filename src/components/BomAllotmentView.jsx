import React, { useState, useMemo } from 'react';
import { 
  Package, 
  Layers, 
  AlertTriangle, 
  CheckCircle2, 
  ShoppingCart, 
  Search, 
  Filter, 
  ArrowRight, 
  ExternalLink, 
  Printer, 
  Download, 
  RefreshCw, 
  Moon, 
  Sun,
  Boxes,
  TrendingDown,
  Info
} from 'lucide-react';
import { getCleanImageUrl } from '../utils/designHelpers';

const SEGMENT_COLORS = [
  '#10b981', // Emerald
  '#f59e0b', // Amber
  '#3b82f6', // Blue
  '#8b5cf6', // Purple
  '#ec4899', // Pink
  '#06b6d4', // Cyan
  '#eab308', // Yellow
  '#6366f1', // Indigo
  '#14b8a6', // Teal
  '#f97316'  // Orange
];

export default function BomAllotmentView({
  designs = [],
  materials = [],
  onNavigateToTab,
  setPrefilledPoData,
  onRefreshData
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [filterStatus, setFilterStatus] = useState('all'); // 'all' | 'shortage' | 'sufficient'
  const [selectedMaterialId, setSelectedMaterialId] = useState(null);
  const [isDarkMode, setIsDarkMode] = useState(true);

  // 1. Calculate BOM allotments for all materials across all designs
  const materialAllotments = useMemo(() => {
    if (!materials || materials.length === 0) return [];

    // Map: materialId -> array of { design, bomItem, requiredPieces }
    const materialUsageMap = new Map();

    designs.forEach(design => {
      // Parse design BOM if string
      let bom = design.bom;
      if (typeof bom === 'string') {
        try { bom = JSON.parse(bom); } catch (_) { bom = []; }
      }
      if (!Array.isArray(bom)) return;

      const lotQty = Number(design.quantity) || 100;

      bom.forEach(item => {
        if (String(item.status).toLowerCase() !== 'yes') return;
        if (!item.materialId) return;

        const matId = String(item.materialId);
        const perPieceDetail = parseFloat(item.detail) || 1;
        const requiredPieces = Math.round(lotQty * perPieceDetail);

        if (!materialUsageMap.has(matId)) {
          materialUsageMap.set(matId, []);
        }

        materialUsageMap.get(matId).push({
          designId: String(design.id),
          secondaryLot: design.lotNo2 || '—',
          garmentType: design.category || 'Garment',
          brand: design.brand || '—',
          designStatus: design.status || 'Active',
          componentName: item.name,
          componentDescription: item.description || '',
          detail: perPieceDetail,
          lotQuantity: lotQty,
          requiredPieces,
          createdAt: design.created_at || design.date || ''
        });
      });
    });

    // Build complete allotment object for each material
    const results = materials.map(mat => {
      const matId = String(mat.id);
      const usageList = materialUsageMap.get(matId) || [];

      // Sort by creation date or lot ID ascending (FIFO: First-In-First-Out)
      const sortedUsage = [...usageList].sort((a, b) => {
        const timeA = a.createdAt ? new Date(a.createdAt).getTime() : 0;
        const timeB = b.createdAt ? new Date(b.createdAt).getTime() : 0;
        if (timeA !== timeB) return timeA - timeB;
        return a.designId.localeCompare(b.designId, undefined, { numeric: true });
      });

      const physicalStock = Number(mat.stock) || 0;
      let runningStock = physicalStock;

      const bomBreakdown = sortedUsage.map(usage => {
        const allotted = Math.max(0, Math.min(usage.requiredPieces, runningStock));
        runningStock = Math.max(0, runningStock - allotted);
        const shortage = Math.max(0, usage.requiredPieces - allotted);
        return {
          ...usage,
          allotted,
          shortage
        };
      });

      const totalRequired = bomBreakdown.reduce((acc, curr) => acc + curr.requiredPieces, 0);
      const totalAllotted = bomBreakdown.reduce((acc, curr) => acc + curr.allotted, 0);
      const totalShortage = Math.max(0, totalRequired - physicalStock);
      const remainingFreeStock = Math.max(0, physicalStock - totalRequired);

      return {
        material: mat,
        materialId: mat.id,
        name: mat.name,
        itemCode: mat.itemCode || mat.stCode || '—',
        category: mat.category || 'Accessory',
        color: mat.color || 'Default',
        unit: mat.unit || 'pcs',
        location: mat.location || 'Main Store',
        imageUrl: mat.imageUrl || '',
        physicalStock,
        totalRequired,
        totalAllotted,
        totalShortage,
        remainingFreeStock,
        bomCount: bomBreakdown.length,
        bomBreakdown,
        hasShortage: totalShortage > 0,
        isInActiveBoms: bomBreakdown.length > 0
      };
    });

    // Filter to prioritize materials that are in active BOMs
    return results;
  }, [designs, materials]);

  // Unique categories for filter
  const categories = useMemo(() => {
    const set = new Set();
    materialAllotments.forEach(m => {
      if (m.isInActiveBoms && m.category) set.add(m.category);
    });
    return ['All', ...Array.from(set).sort()];
  }, [materialAllotments]);

  // Filtered list of materials
  const filteredMaterials = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();

    return materialAllotments.filter(item => {
      // Must be used in at least one BOM
      if (!item.isInActiveBoms) return false;

      // Category filter
      if (selectedCategory !== 'All' && item.category !== selectedCategory) return false;

      // Status filter
      if (filterStatus === 'shortage' && !item.hasShortage) return false;
      if (filterStatus === 'sufficient' && item.hasShortage) return false;

      // Search query
      if (!q) return true;
      const matchName = (item.name || '').toLowerCase().includes(q);
      const matchCode = (item.itemCode || '').toLowerCase().includes(q);
      const matchCat = (item.category || '').toLowerCase().includes(q);
      const matchBoms = item.bomBreakdown.some(b => 
        b.designId.toLowerCase().includes(q) || 
        b.componentName.toLowerCase().includes(q)
      );

      return matchName || matchCode || matchCat || matchBoms;
    });
  }, [materialAllotments, searchQuery, selectedCategory, filterStatus]);

  // Current active material for detailed display
  const activeItem = useMemo(() => {
    if (selectedMaterialId) {
      const found = materialAllotments.find(m => String(m.materialId) === String(selectedMaterialId));
      if (found) return found;
    }
    // Default to first filtered item with shortage, or first filtered item
    const shortageItem = filteredMaterials.find(m => m.hasShortage);
    if (shortageItem) return shortageItem;
    return filteredMaterials[0] || null;
  }, [materialAllotments, selectedMaterialId, filteredMaterials]);

  // KPI Summary Statistics
  const kpiStats = useMemo(() => {
    const activeMaterials = materialAllotments.filter(m => m.isInActiveBoms);
    const shortageMaterials = activeMaterials.filter(m => m.hasShortage);
    const totalRequiredPcs = activeMaterials.reduce((acc, m) => acc + m.totalRequired, 0);
    const totalAllottedPcs = activeMaterials.reduce((acc, m) => acc + m.totalAllotted, 0);
    const totalShortagePcs = activeMaterials.reduce((acc, m) => acc + m.totalShortage, 0);

    return {
      totalActiveCount: activeMaterials.length,
      shortageCount: shortageMaterials.length,
      totalRequiredPcs,
      totalAllottedPcs,
      totalShortagePcs
    };
  }, [materialAllotments]);

  // Action: Handoff to Create PO
  const handleCreatePoForMaterial = (item) => {
    if (!item) return;
    if (setPrefilledPoData) {
      setPrefilledPoData({
        materialId: item.materialId,
        materialName: item.name,
        itemCode: item.itemCode,
        category: item.category,
        quantity: item.totalShortage > 0 ? item.totalShortage : 100,
        unit: item.unit || 'pcs',
        notes: `Auto-generated from BOM Allotment Shortage for Material: ${item.name} (${item.itemCode}). Shortage: ${item.totalShortage} ${item.unit || 'pcs'}.`
      });
    }
    if (onNavigateToTab) {
      onNavigateToTab('generate_po');
    }
  };

  // Export CSV of Allotment Report
  const handleExportCsv = () => {
    const headers = ['Material Code', 'Material Name', 'Category', 'Physical Stock', 'Total Required', 'Total Allotted', 'Shortage', 'BOM Lots Included'];
    const rows = filteredMaterials.map(m => [
      `"${m.itemCode}"`,
      `"${m.name}"`,
      `"${m.category}"`,
      m.physicalStock,
      m.totalRequired,
      m.totalAllotted,
      m.totalShortage,
      `"${m.bomBreakdown.map(b => `#${b.designId} (${b.requiredPieces} pcs)`).join('; ')}"`
    ]);

    const csvContent = 'data:text/csv;charset=utf-8,' + [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const encodedUri = encodeURI(csvContent);
    const link = document.createElement('a');
    link.setAttribute('href', encodedUri);
    link.setAttribute('download', `BOM_Stock_Allotment_Report_${new Date().toISOString().slice(0, 10)}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Styles based on Dark / Light Mode
  const theme = {
    bg: isDarkMode ? '#090d16' : '#f8fafc',
    cardBg: isDarkMode ? '#0f172a' : '#ffffff',
    cardBorder: isDarkMode ? '#1e293b' : '#e2e8f0',
    tableBg: isDarkMode ? '#0a0f1d' : '#f1f5f9',
    textMain: isDarkMode ? '#f8fafc' : '#0f172a',
    textMuted: isDarkMode ? '#94a3b8' : '#64748b',
    border: isDarkMode ? '#334155' : '#cbd5e1',
    headerBg: isDarkMode ? '#1e293b' : '#e2e8f0'
  };

  return (
    <div style={{
      minHeight: '100vh',
      backgroundColor: theme.bg,
      color: theme.textMain,
      padding: '20px',
      fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      transition: 'all 0.2s ease'
    }}>
      {/* ───────────────────────────────────────────────────────────── */}
      {/* HEADER SECTION                                                */}
      {/* ───────────────────────────────────────────────────────────── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '16px',
        marginBottom: '20px',
        paddingBottom: '16px',
        borderBottom: `1px solid ${theme.cardBorder}`
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{
            width: '44px',
            height: '44px',
            borderRadius: '12px',
            backgroundColor: '#0284c7',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: '#ffffff',
            boxShadow: '0 4px 12px rgba(2, 132, 199, 0.35)'
          }}>
            <Boxes size={24} />
          </div>
          <div>
            <h1 style={{ margin: 0, fontSize: '22px', fontWeight: '800', letterSpacing: '-0.02em', color: theme.textMain }}>
              BOM Stock Allotment &amp; Requirement Engine
            </h1>
            <p style={{ margin: '4px 0 0 0', fontSize: '13px', color: theme.textMuted }}>
              Cross-checks total required inventory pieces against store physical stock for future planning, allocates stock FIFO per BOM, and flags PO purchase shortages.
            </p>
          </div>
        </div>

        {/* Action Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          {onRefreshData && (
            <button
              type="button"
              onClick={onRefreshData}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                padding: '8px 14px',
                borderRadius: '8px',
                border: `1px solid ${theme.border}`,
                backgroundColor: theme.cardBg,
                color: theme.textMain,
                fontSize: '12.5px',
                fontWeight: '600',
                cursor: 'pointer'
              }}
              title="Refresh stock and designs"
            >
              <RefreshCw size={14} />
              <span>Refresh</span>
            </button>
          )}

          <button
            type="button"
            onClick={handleExportCsv}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '8px',
              border: `1px solid ${theme.border}`,
              backgroundColor: theme.cardBg,
              color: theme.textMain,
              fontSize: '12.5px',
              fontWeight: '600',
              cursor: 'pointer'
            }}
          >
            <Download size={14} />
            <span>Export CSV</span>
          </button>

          <button
            type="button"
            onClick={() => window.print()}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '8px',
              border: `1px solid ${theme.border}`,
              backgroundColor: theme.cardBg,
              color: theme.textMain,
              fontSize: '12.5px',
              fontWeight: '600',
              cursor: 'pointer'
            }}
          >
            <Printer size={14} />
            <span>Print Report</span>
          </button>

          {/* Theme Switcher */}
          <button
            type="button"
            onClick={() => setIsDarkMode(!isDarkMode)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '8px',
              border: `1px solid ${theme.border}`,
              backgroundColor: theme.cardBg,
              color: theme.textMain,
              fontSize: '12.5px',
              fontWeight: '600',
              cursor: 'pointer'
            }}
            title="Toggle Dark / Light Theme"
          >
            {isDarkMode ? <Sun size={15} color="#f59e0b" /> : <Moon size={15} color="#6366f1" />}
            <span>{isDarkMode ? 'Light Mode' : 'Dark Mode'}</span>
          </button>
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* ZERO-DEDUCTION SAFETY NOTICE: FUTURE PLANNING & PO ENGINE     */}
      {/* ───────────────────────────────────────────────────────────── */}
      <div style={{
        marginBottom: '20px',
        padding: '12px 18px',
        borderRadius: '10px',
        backgroundColor: isDarkMode ? 'rgba(2, 132, 199, 0.12)' : '#f0f9ff',
        border: '1.5px solid #0284c7',
        display: 'flex',
        alignItems: 'center',
        gap: '12px',
        boxShadow: '0 2px 8px rgba(0,0,0,0.06)'
      }}>
        <div style={{
          width: '32px',
          height: '32px',
          borderRadius: '50%',
          backgroundColor: '#0284c7',
          color: '#ffffff',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          flexShrink: 0,
          fontWeight: '900',
          fontSize: '16px'
        }}>
          🛡️
        </div>
        <div style={{ fontSize: '13px', lineHeight: 1.45 }}>
          <strong style={{ color: '#0284c7' }}>Future Production Planning &amp; Purchase Forecasting Engine:</strong>{' '}
          <span style={{ color: theme.textMain }}>
            This component is designed strictly for <strong>future BOM planning and purchase forecasting</strong>. 
            <strong> Physical warehouse stock is NEVER deducted or modified here</strong>. Your inventory stock in store remains 100% untouched until actual material issuance is dispatched via Store Issue Challan.
          </span>
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* KPI METRIC CARDS                                              */}
      {/* ───────────────────────────────────────────────────────────── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
        gap: '14px',
        marginBottom: '20px'
      }}>
        {/* Card 1: Active BOM Materials */}
        <div style={{
          backgroundColor: theme.cardBg,
          border: `1px solid ${theme.cardBorder}`,
          borderRadius: '12px',
          padding: '14px 18px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
        }}>
          <div style={{ fontSize: '11.5px', fontWeight: '700', color: theme.textMuted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Active BOM Materials
          </div>
          <div style={{ fontSize: '24px', fontWeight: '900', color: theme.textMain, marginTop: '6px' }}>
            {kpiStats.totalActiveCount} Items
          </div>
          <div style={{ fontSize: '12px', color: theme.textMuted, marginTop: '4px' }}>
            Mapped across all active BOM designs
          </div>
        </div>

        {/* Card 2: Materials with Shortage */}
        <div style={{
          backgroundColor: theme.cardBg,
          border: kpiStats.shortageCount > 0 ? '1.5px solid #ef4444' : `1px solid ${theme.cardBorder}`,
          borderRadius: '12px',
          padding: '14px 18px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
        }}>
          <div style={{ fontSize: '11.5px', fontWeight: '700', color: kpiStats.shortageCount > 0 ? '#ef4444' : theme.textMuted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Materials with Shortage
          </div>
          <div style={{ fontSize: '24px', fontWeight: '900', color: kpiStats.shortageCount > 0 ? '#ef4444' : '#10b981', marginTop: '6px' }}>
            {kpiStats.shortageCount} Materials
          </div>
          <div style={{ fontSize: '12px', color: kpiStats.shortageCount > 0 ? '#f87171' : theme.textMuted, marginTop: '4px' }}>
            {kpiStats.shortageCount > 0 ? '⚠️ Immediate PO purchase required' : '✓ All materials fully covered'}
          </div>
        </div>

        {/* Card 3: Total Required Pieces */}
        <div style={{
          backgroundColor: theme.cardBg,
          border: `1px solid ${theme.cardBorder}`,
          borderRadius: '12px',
          padding: '14px 18px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
        }}>
          <div style={{ fontSize: '11.5px', fontWeight: '700', color: theme.textMuted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Total Pieces Required
          </div>
          <div style={{ fontSize: '24px', fontWeight: '900', color: theme.textMain, marginTop: '6px' }}>
            {kpiStats.totalRequiredPcs.toLocaleString()} Pcs
          </div>
          <div style={{ fontSize: '12px', color: theme.textMuted, marginTop: '4px' }}>
            Aggregated demand from all lots
          </div>
        </div>

        {/* Card 4: Total Shortage Quantity */}
        <div style={{
          backgroundColor: theme.cardBg,
          border: kpiStats.totalShortagePcs > 0 ? '1.5px solid #ef4444' : `1px solid ${theme.cardBorder}`,
          borderRadius: '12px',
          padding: '14px 18px',
          boxShadow: '0 2px 8px rgba(0,0,0,0.1)'
        }}>
          <div style={{ fontSize: '11.5px', fontWeight: '700', color: kpiStats.totalShortagePcs > 0 ? '#ef4444' : '#10b981', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
            Total Purchase Shortage
          </div>
          <div style={{ fontSize: '24px', fontWeight: '900', color: kpiStats.totalShortagePcs > 0 ? '#ef4444' : '#10b981', marginTop: '6px' }}>
            {kpiStats.totalShortagePcs.toLocaleString()} Pcs
          </div>
          <div style={{ fontSize: '12px', color: kpiStats.totalShortagePcs > 0 ? '#f87171' : '#10b981', marginTop: '4px' }}>
            {kpiStats.totalShortagePcs > 0 ? 'Deficit to be ordered' : '✓ 100% Stock Allotted'}
          </div>
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* FILTER BAR                                                    */}
      {/* ───────────────────────────────────────────────────────────── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '12px',
        marginBottom: '20px',
        backgroundColor: theme.cardBg,
        padding: '12px 16px',
        borderRadius: '12px',
        border: `1px solid ${theme.cardBorder}`
      }}>
        {/* Search Input */}
        <div style={{ position: 'relative', flex: 1, minWidth: '240px' }}>
          <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: theme.textMuted }} />
          <input
            type="text"
            placeholder="Search Material Name, Code (e.g. ST00079), BOM Lot #, or Component..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{
              width: '100%',
              padding: '9px 12px 9px 38px',
              borderRadius: '8px',
              border: `1px solid ${theme.border}`,
              backgroundColor: isDarkMode ? '#0a0f1d' : '#f8fafc',
              color: theme.textMain,
              fontSize: '13px',
              outline: 'none',
              boxSizing: 'border-box'
            }}
          />
        </div>

        {/* Category Pills */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
          <span style={{ fontSize: '12px', fontWeight: '700', color: theme.textMuted, marginRight: '4px' }}>
            Category:
          </span>
          {categories.map(cat => (
            <button
              key={cat}
              type="button"
              onClick={() => setSelectedCategory(cat)}
              style={{
                padding: '6px 12px',
                borderRadius: '6px',
                fontSize: '11.5px',
                fontWeight: '700',
                border: selectedCategory === cat ? '1px solid #0284c7' : `1px solid ${theme.border}`,
                backgroundColor: selectedCategory === cat ? '#0284c7' : isDarkMode ? '#1e293b' : '#f1f5f9',
                color: selectedCategory === cat ? '#ffffff' : theme.textMuted,
                cursor: 'pointer'
              }}
            >
              {cat}
            </button>
          ))}
        </div>

        {/* Shortage Filter Toggle */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
          <button
            type="button"
            onClick={() => setFilterStatus('all')}
            style={{
              padding: '6px 12px',
              borderRadius: '6px',
              fontSize: '11.5px',
              fontWeight: '700',
              border: filterStatus === 'all' ? '1px solid #6366f1' : `1px solid ${theme.border}`,
              backgroundColor: filterStatus === 'all' ? '#6366f1' : isDarkMode ? '#1e293b' : '#f1f5f9',
              color: filterStatus === 'all' ? '#ffffff' : theme.textMuted,
              cursor: 'pointer'
            }}
          >
            All ({filteredMaterials.length})
          </button>
          <button
            type="button"
            onClick={() => setFilterStatus('shortage')}
            style={{
              padding: '6px 12px',
              borderRadius: '6px',
              fontSize: '11.5px',
              fontWeight: '700',
              border: filterStatus === 'shortage' ? '1px solid #ef4444' : `1px solid ${theme.border}`,
              backgroundColor: filterStatus === 'shortage' ? '#ef4444' : isDarkMode ? '#1e293b' : '#f1f5f9',
              color: filterStatus === 'shortage' ? '#ffffff' : '#ef4444',
              cursor: 'pointer'
            }}
          >
            ⚠️ Shortages Only ({materialAllotments.filter(m => m.isInActiveBoms && m.hasShortage).length})
          </button>
          <button
            type="button"
            onClick={() => setFilterStatus('sufficient')}
            style={{
              padding: '6px 12px',
              borderRadius: '6px',
              fontSize: '11.5px',
              fontWeight: '700',
              border: filterStatus === 'sufficient' ? '1px solid #10b981' : `1px solid ${theme.border}`,
              backgroundColor: filterStatus === 'sufficient' ? '#10b981' : isDarkMode ? '#1e293b' : '#f1f5f9',
              color: filterStatus === 'sufficient' ? '#ffffff' : '#10b981',
              cursor: 'pointer'
            }}
          >
            ✓ Sufficient ({materialAllotments.filter(m => m.isInActiveBoms && !m.hasShortage).length})
          </button>
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* MAIN TWO-COLUMN SPLIT LAYOUT                                  */}
      {/* Left: Material Quick Selector Cards                           */}
      {/* Right: Detailed Allotment Card (Matches User's Reference UI)  */}
      {/* ───────────────────────────────────────────────────────────── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'minmax(300px, 360px) 1fr',
        gap: '20px',
        alignItems: 'start'
      }}>
        {/* LEFT COLUMN: LIST OF MATERIALS */}
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          gap: '10px',
          maxHeight: 'calc(100vh - 280px)',
          overflowY: 'auto',
          paddingRight: '4px'
        }}>
          {filteredMaterials.length === 0 ? (
            <div style={{
              backgroundColor: theme.cardBg,
              border: `1px dashed ${theme.border}`,
              borderRadius: '12px',
              padding: '30px 20px',
              textAlign: 'center',
              color: theme.textMuted
            }}>
              <AlertTriangle size={32} style={{ color: '#f59e0b', marginBottom: '8px' }} />
              <div style={{ fontWeight: '700', fontSize: '14px', color: theme.textMain }}>
                No Materials Found
              </div>
              <div style={{ fontSize: '12.5px', marginTop: '4px' }}>
                No active BOM materials match your search or filter.
              </div>
            </div>
          ) : (
            filteredMaterials.map(item => {
              const isSelected = activeItem && String(activeItem.materialId) === String(item.materialId);

              return (
                <div
                  key={item.materialId}
                  onClick={() => setSelectedMaterialId(item.materialId)}
                  style={{
                    backgroundColor: isSelected ? (isDarkMode ? '#1e293b' : '#e0f2fe') : theme.cardBg,
                    border: isSelected ? '2px solid #0284c7' : `1px solid ${theme.cardBorder}`,
                    borderRadius: '12px',
                    padding: '12px 14px',
                    cursor: 'pointer',
                    transition: 'all 0.15s ease',
                    boxShadow: isSelected ? '0 4px 12px rgba(2, 132, 199, 0.2)' : 'none',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '8px'
                  }}
                >
                  {/* Top line: Name + Status */}
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div style={{
                        fontSize: '13.5px',
                        fontWeight: '800',
                        color: theme.textMain,
                        whiteSpace: 'nowrap',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis'
                      }}>
                        {item.name} {item.color && item.color !== 'Default' ? `(${item.color})` : ''}
                      </div>
                      <div style={{ display: 'flex', gap: '6px', alignItems: 'center', marginTop: '2px' }}>
                        <span style={{
                          fontFamily: 'monospace',
                          fontSize: '10.5px',
                          fontWeight: '700',
                          color: '#6366f1',
                          backgroundColor: isDarkMode ? '#1e1b4b' : '#eef2ff',
                          padding: '1px 5px',
                          borderRadius: '4px',
                          border: '1px solid #c7d2fe'
                        }}>
                          {item.itemCode}
                        </span>
                        <span style={{ fontSize: '11px', color: theme.textMuted }}>
                          {item.category}
                        </span>
                      </div>
                    </div>

                    {/* Shortage Pill */}
                    {item.hasShortage ? (
                      <span style={{
                        fontSize: '11px',
                        fontWeight: '800',
                        color: '#ef4444',
                        backgroundColor: isDarkMode ? '#450a0a' : '#fee2e2',
                        border: '1px solid #f87171',
                        padding: '2px 8px',
                        borderRadius: '6px',
                        whiteSpace: 'nowrap'
                      }}>
                        -{item.totalShortage.toLocaleString()} Short
                      </span>
                    ) : (
                      <span style={{
                        fontSize: '11px',
                        fontWeight: '800',
                        color: '#10b981',
                        backgroundColor: isDarkMode ? '#064e3b' : '#dcfce7',
                        border: '1px solid #86efac',
                        padding: '2px 8px',
                        borderRadius: '6px',
                        whiteSpace: 'nowrap'
                      }}>
                        ✓ Covered
                      </span>
                    )}
                  </div>

                  {/* Stock vs Requirement numbers */}
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    fontSize: '11.5px',
                    backgroundColor: isDarkMode ? '#090d16' : '#f1f5f9',
                    padding: '6px 10px',
                    borderRadius: '6px'
                  }}>
                    <div>
                      <span style={{ color: theme.textMuted }}>Stock: </span>
                      <strong style={{ color: theme.textMain }}>{item.physicalStock.toLocaleString()}</strong>
                    </div>
                    <div>
                      <span style={{ color: theme.textMuted }}>Req: </span>
                      <strong style={{ color: item.hasShortage ? '#ef4444' : theme.textMain }}>{item.totalRequired.toLocaleString()}</strong>
                    </div>
                    <div>
                      <span style={{ color: theme.textMuted }}>BOMs: </span>
                      <strong style={{ color: '#0284c7' }}>{item.bomCount}</strong>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* RIGHT COLUMN: DETAILED ALLOTMENT CARD (Exact representation from user reference image) */}
        <div>
          {activeItem ? (
            <div style={{
              backgroundColor: theme.cardBg,
              border: `1.5px solid ${activeItem.hasShortage ? (isDarkMode ? '#7f1d1d' : '#fecaca') : theme.cardBorder}`,
              borderRadius: '16px',
              padding: '28px',
              boxShadow: '0 8px 30px rgba(0,0,0,0.2)',
              position: 'relative'
            }}>
              {/* Component Title & Quick Badges */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                flexWrap: 'wrap',
                gap: '12px',
                marginBottom: '24px'
              }}>
                <div>
                  <div style={{ fontSize: '13px', fontWeight: '700', color: theme.textMuted, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                    Component
                  </div>
                  <h2 style={{
                    margin: '4px 0 0 0',
                    fontSize: '26px',
                    fontWeight: '900',
                    color: theme.textMain,
                    display: 'flex',
                    alignItems: 'center',
                    gap: '12px'
                  }}>
                    <span>{activeItem.name} {activeItem.color && activeItem.color !== 'Default' ? `(${activeItem.color})` : ''}</span>
                    <span style={{
                      fontFamily: 'monospace',
                      fontSize: '13px',
                      fontWeight: '700',
                      padding: '2px 8px',
                      borderRadius: '6px',
                      backgroundColor: '#6366f1',
                      color: '#ffffff'
                    }}>
                      {activeItem.itemCode}
                    </span>
                  </h2>
                  <div style={{ fontSize: '13px', color: theme.textMuted, marginTop: '4px', display: 'flex', gap: '8px', alignItems: 'center' }}>
                    <span>📁 {activeItem.category}</span>
                    <span>•</span>
                    <span>📍 {activeItem.location}</span>
                  </div>
                </div>

                {/* Right Action: Create PO button */}
                {activeItem.hasShortage && (
                  <button
                    type="button"
                    onClick={() => handleCreatePoForMaterial(activeItem)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '10px 18px',
                      borderRadius: '10px',
                      backgroundColor: '#ef4444',
                      color: '#ffffff',
                      border: 'none',
                      fontSize: '13.5px',
                      fontWeight: '800',
                      cursor: 'pointer',
                      boxShadow: '0 4px 14px rgba(239, 68, 68, 0.4)'
                    }}
                  >
                    <ShoppingCart size={16} />
                    <span>Create Purchase Order (PO)</span>
                  </button>
                )}
              </div>

              {/* Physical Stock vs Total Requirement (Matches Reference Image) */}
              <div style={{
                display: 'grid',
                gridTemplateColumns: '1fr 1fr',
                gap: '24px',
                marginBottom: '28px',
                paddingBottom: '24px',
                borderBottom: `1px solid ${theme.border}`
              }}>
                <div>
                  <div style={{ fontSize: '14px', color: theme.textMuted, fontWeight: '500', display: 'flex', alignItems: 'center', gap: '6px' }}>
                    <span>Physical stock</span>
                    <span style={{ fontSize: '11px', backgroundColor: isDarkMode ? '#1e293b' : '#e2e8f0', color: '#10b981', padding: '1px 6px', borderRadius: '4px', fontWeight: '700' }}>
                      Untouched (Safe)
                    </span>
                  </div>
                  <div style={{ fontSize: '32px', fontWeight: '900', color: theme.textMain, marginTop: '6px' }}>
                    {activeItem.physicalStock.toLocaleString()}
                  </div>
                  <div style={{ fontSize: '12px', color: theme.textMuted, marginTop: '2px' }}>
                    Physical on-hand in warehouse (never deducted in planning)
                  </div>
                </div>

                <div>
                  <div style={{ fontSize: '14px', color: theme.textMuted, fontWeight: '500' }}>
                    Total planned requirement
                  </div>
                  <div style={{
                    fontSize: '32px',
                    fontWeight: '900',
                    color: activeItem.hasShortage ? '#ef4444' : theme.textMain,
                    marginTop: '6px'
                  }}>
                    {activeItem.totalRequired.toLocaleString()}
                  </div>
                  <div style={{ fontSize: '12px', color: theme.textMuted, marginTop: '2px' }}>
                    Required across {activeItem.bomCount} BOM design{activeItem.bomCount !== 1 ? 's' : ''} (future plan)
                  </div>
                </div>
              </div>

              {/* BOM-wise stock allotment Table (Matches Reference Image) */}
              <div style={{ marginBottom: '28px' }}>
                <h3 style={{
                  margin: '0 0 14px 0',
                  fontSize: '16px',
                  fontWeight: '800',
                  color: theme.textMain
                }}>
                  BOM-wise stock allotment
                </h3>

                <div style={{
                  overflowX: 'auto',
                  border: `1px solid ${theme.border}`,
                  borderRadius: '10px'
                }}>
                  <table style={{
                    width: '100%',
                    borderCollapse: 'collapse',
                    fontSize: '13.5px',
                    textAlign: 'left'
                  }}>
                    <thead>
                      <tr style={{
                        backgroundColor: theme.headerBg,
                        borderBottom: `1.5px solid ${theme.border}`,
                        color: theme.textMuted,
                        fontSize: '12px',
                        textTransform: 'uppercase',
                        letterSpacing: '0.04em'
                      }}>
                        <th style={{ padding: '10px 16px', fontWeight: '700' }}>BOM</th>
                        <th style={{ padding: '10px 16px', fontWeight: '700' }}>Component Spec</th>
                        <th style={{ padding: '10px 16px', fontWeight: '700', textAlign: 'right' }}>Planned Demand</th>
                        <th style={{ padding: '10px 16px', fontWeight: '700', textAlign: 'right' }}>Virtual Allotment</th>
                        <th style={{ padding: '10px 16px', fontWeight: '700', textAlign: 'right' }}>PO Shortage</th>
                      </tr>
                    </thead>
                    <tbody>
                      {activeItem.bomBreakdown.map((row, idx) => {
                        const segmentColor = SEGMENT_COLORS[idx % SEGMENT_COLORS.length];

                        return (
                          <tr
                            key={idx}
                            style={{
                              borderBottom: `1px solid ${theme.cardBorder}`,
                              backgroundColor: idx % 2 === 0 ? 'transparent' : (isDarkMode ? 'rgba(255,255,255,0.02)' : 'rgba(0,0,0,0.02)')
                            }}
                          >
                            <td style={{ padding: '12px 16px', fontWeight: '800', color: theme.textMain }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                <span style={{
                                  width: '10px',
                                  height: '10px',
                                  borderRadius: '50%',
                                  backgroundColor: segmentColor,
                                  display: 'inline-block'
                                }} />
                                <span>Lot #{row.designId}</span>
                                <span style={{ fontSize: '11px', color: theme.textMuted, fontWeight: 'normal' }}>
                                  ({row.garmentType})
                                </span>
                              </div>
                            </td>
                            <td style={{ padding: '12px 16px', color: theme.textMuted }}>
                              {row.componentName} {row.detail ? `(${row.detail}/pc)` : ''}
                            </td>
                            <td style={{ padding: '12px 16px', fontWeight: '700', color: theme.textMain, textAlign: 'right' }}>
                              {row.requiredPieces.toLocaleString()}
                            </td>
                            <td style={{ padding: '12px 16px', fontWeight: '800', color: '#10b981', textAlign: 'right' }}>
                              {row.allotted.toLocaleString()}
                            </td>
                            <td style={{
                              padding: '12px 16px',
                              fontWeight: '800',
                              color: row.shortage > 0 ? '#ef4444' : theme.textMuted,
                              textAlign: 'right'
                            }}>
                              {row.shortage > 0 ? `+${row.shortage.toLocaleString()}` : '0'}
                            </td>
                          </tr>
                        );
                      })}

                      {/* Total Row */}
                      <tr style={{
                        backgroundColor: isDarkMode ? '#1e293b' : '#e2e8f0',
                        fontWeight: '900',
                        borderTop: `2px solid ${theme.border}`,
                        fontSize: '14px'
                      }}>
                        <td style={{ padding: '12px 16px', color: theme.textMain }}>
                          Total
                        </td>
                        <td style={{ padding: '12px 16px', color: theme.textMuted }}>
                          {activeItem.bomCount} BOMs
                        </td>
                        <td style={{ padding: '12px 16px', textAlign: 'right', color: theme.textMain }}>
                          {activeItem.totalRequired.toLocaleString()}
                        </td>
                        <td style={{ padding: '12px 16px', textAlign: 'right', color: '#10b981' }}>
                          {activeItem.totalAllotted.toLocaleString()}
                        </td>
                        <td style={{
                          padding: '12px 16px',
                          textAlign: 'right',
                          color: activeItem.totalShortage > 0 ? '#ef4444' : '#10b981'
                        }}>
                          {activeItem.totalShortage > 0 ? activeItem.totalShortage.toLocaleString() : '0'}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Stock allocation Progress Bar (Matches Reference Image) */}
              <div style={{ marginBottom: '28px' }}>
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: '10px',
                  fontSize: '13.5px',
                  fontWeight: '700'
                }}>
                  <span style={{ color: theme.textMain }}>Stock allocation</span>
                  <span style={{ color: theme.textMuted }}>
                    {activeItem.totalAllotted.toLocaleString()} / {activeItem.physicalStock.toLocaleString()}
                  </span>
                </div>

                {/* Segmented Progress Bar */}
                <div style={{
                  width: '100%',
                  height: '14px',
                  backgroundColor: isDarkMode ? '#1e293b' : '#e2e8f0',
                  borderRadius: '10px',
                  overflow: 'hidden',
                  display: 'flex',
                  marginBottom: '10px'
                }}>
                  {activeItem.bomBreakdown.map((row, idx) => {
                    if (row.allotted <= 0) return null;
                    const segmentWidth = (row.allotted / Math.max(1, activeItem.physicalStock)) * 100;
                    const color = SEGMENT_COLORS[idx % SEGMENT_COLORS.length];

                    return (
                      <div
                        key={idx}
                        title={`BOM #${row.designId}: ${row.allotted.toLocaleString()} allotted`}
                        style={{
                          width: `${segmentWidth}%`,
                          backgroundColor: color,
                          height: '100%',
                          transition: 'width 0.3s ease'
                        }}
                      />
                    );
                  })}
                </div>

                {/* Progress Legend Labels */}
                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '16px',
                  flexWrap: 'wrap',
                  fontSize: '12px',
                  color: theme.textMuted
                }}>
                  {activeItem.bomBreakdown.map((row, idx) => {
                    const color = SEGMENT_COLORS[idx % SEGMENT_COLORS.length];
                    return (
                      <div key={idx} style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: color }} />
                        <span>{row.allotted.toLocaleString()} – BOM {row.designId}</span>
                      </div>
                    );
                  })}

                  {activeItem.remainingFreeStock > 0 && (
                    <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                      <span style={{ width: '8px', height: '8px', borderRadius: '50%', backgroundColor: isDarkMode ? '#475569' : '#cbd5e1' }} />
                      <span>{activeItem.remainingFreeStock.toLocaleString()} – Free Unallocated Stock</span>
                    </div>
                  )}
                </div>
              </div>

              {/* Bottom Callout: Shortage Alert OR Sufficient Stock */}
              {activeItem.hasShortage ? (
                <div style={{
                  padding: '20px 24px',
                  borderRadius: '12px',
                  backgroundColor: isDarkMode ? 'rgba(239, 68, 68, 0.08)' : '#fef2f2',
                  border: '1.5px solid #ef4444',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  flexWrap: 'wrap',
                  gap: '16px'
                }}>
                  <div>
                    <div style={{
                      fontSize: '32px',
                      fontWeight: '900',
                      color: '#ef4444',
                      lineHeight: 1
                    }}>
                      {activeItem.totalShortage.toLocaleString()} pieces
                    </div>
                    <div style={{
                      fontSize: '14.5px',
                      fontWeight: '700',
                      color: '#f87171',
                      marginTop: '6px'
                    }}>
                      Additional purchase required
                    </div>
                    <div style={{ fontSize: '12.5px', color: theme.textMuted, marginTop: '4px' }}>
                      Physical warehouse stock ({activeItem.physicalStock.toLocaleString()} {activeItem.unit}) is 100% safe &amp; untouched. All virtual planning capacity is committed; generate a PO for the {activeItem.totalShortage.toLocaleString()} {activeItem.unit} future deficit.
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleCreatePoForMaterial(activeItem)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '12px 22px',
                      backgroundColor: '#ef4444',
                      color: '#ffffff',
                      border: 'none',
                      borderRadius: '8px',
                      fontSize: '14px',
                      fontWeight: '800',
                      cursor: 'pointer',
                      boxShadow: '0 4px 14px rgba(239, 68, 68, 0.4)'
                    }}
                  >
                    <ShoppingCart size={18} />
                    <span>Generate PO for {activeItem.totalShortage.toLocaleString()} Pcs</span>
                  </button>
                </div>
              ) : (
                <div style={{
                  padding: '16px 20px',
                  borderRadius: '12px',
                  backgroundColor: isDarkMode ? 'rgba(16, 185, 129, 0.08)' : '#f0fdf4',
                  border: '1.5px solid #10b981',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '14px'
                }}>
                  <CheckCircle2 size={28} color="#10b981" />
                  <div>
                    <div style={{ fontSize: '15px', fontWeight: '800', color: '#10b981' }}>
                      Stock Sufficient — All BOM Requirements Fully Allotted
                    </div>
                    <div style={{ fontSize: '12.5px', color: theme.textMuted, marginTop: '2px' }}>
                      All {activeItem.totalRequired.toLocaleString()} required pieces are covered by current physical warehouse stock. {activeItem.remainingFreeStock.toLocaleString()} pieces remain available for new BOM orders.
                    </div>
                  </div>
                </div>
              )}
            </div>
          ) : (
            <div style={{
              backgroundColor: theme.cardBg,
              border: `1px dashed ${theme.border}`,
              borderRadius: '16px',
              padding: '60px 20px',
              textAlign: 'center',
              color: theme.textMuted
            }}>
              <Boxes size={48} style={{ color: '#6366f1', marginBottom: '14px' }} />
              <div style={{ fontSize: '18px', fontWeight: '800', color: theme.textMain }}>
                Select a Material from the List
              </div>
              <div style={{ fontSize: '13px', marginTop: '6px' }}>
                Click any mapped accessory on the left to view its detailed BOM-wise stock allotment breakdown and allocation bar.
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
