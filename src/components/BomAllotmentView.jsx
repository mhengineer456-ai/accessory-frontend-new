import React, { useState, useMemo, useEffect, useCallback } from 'react';
import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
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
  Boxes,
  TrendingDown,
  Info,
  Plus,
  Trash2,
  Sparkles,
  Eye,
  X
} from 'lucide-react';
import { getCleanImageUrl } from '../utils/designHelpers';
import { getBackendUrl } from '../utils/api';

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
  issueLogs = [],
  onNavigateToTab,
  setPrefilledPoData,
  onRefreshData
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('All');
  const [filterStatus, setFilterStatus] = useState('all'); // 'all' | 'shortage' | 'sufficient'
  const [selectedMaterialId, setSelectedMaterialId] = useState(null);
  const [zoomPhoto, setZoomPhoto] = useState(null);
  const [itemCodesList, setItemCodesList] = useState(() => {
    try {
      const raw = localStorage.getItem('po_saved_item_codes');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [elasticIssueLogs, setElasticIssueLogs] = useState([]);
  const [extraIssueLogs, setExtraIssueLogs] = useState([]);
  const [allPOs, setAllPOs] = useState([]);
  const [lotIssueModalId, setLotIssueModalId] = useState(null);
  const [itemPoModalData, setItemPoModalData] = useState(null);
  const [viewMode, setViewMode] = useState('materials'); // 'materials' | 'special_lot'
  const [specialLotName, setSpecialLotName] = useState('Special Lot #01');
  const [specialLotPieces, setSpecialLotPieces] = useState('500');
  const [specialLotItems, setSpecialLotItems] = useState([]);
  const [addMatId, setAddMatId] = useState('');
  const [addQtyPerPc, setAddQtyPerPc] = useState('1');
  const [lotSearchInput, setLotSearchInput] = useState('');
  const [selectedSourceDesignId, setSelectedSourceDesignId] = useState('');
  const [expandedOtherLots, setExpandedOtherLots] = useState({});
  const [savedSpecialLots, setSavedSpecialLots] = useState(() => {
    try {
      const raw = localStorage.getItem('bom_special_lot_plans');
      const parsed = raw ? JSON.parse(raw) : [];
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  });
  const [isDarkMode, setIsDarkMode] = useState(() =>
    typeof document !== 'undefined' && document.body.classList.contains('dark-theme')
  );

  useEffect(() => {
    if (typeof document === 'undefined') return undefined;
    const syncDark = () => setIsDarkMode(document.body.classList.contains('dark-theme'));
    syncDark();
    const observer = new MutationObserver(syncDark);
    observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  const fetchAuxiliaryIssues = useCallback(() => {
    const base = getBackendUrl();
    fetch(`${base}/api/elastic-issues`)
      .then(r => r.json())
      .then(d => setElasticIssueLogs(Array.isArray(d) ? d : []))
      .catch(() => { });
    fetch(`${base}/api/extra-material-issues`)
      .then(r => r.json())
      .then(d => setExtraIssueLogs(Array.isArray(d) ? d : []))
      .catch(() => { });
    fetch(`${base}/api/pos`)
      .then(r => r.json())
      .then(d => setAllPOs(Array.isArray(d) ? d : []))
      .catch(() => { });
  }, []);

  useEffect(() => {
    fetchAuxiliaryIssues();
    fetch(`${getBackendUrl()}/api/item-codes`)
      .then(r => r.json())
      .then(d => {
        const list = Array.isArray(d?.data) ? d.data : (Array.isArray(d?.itemCodes) ? d.itemCodes : []);
        if (list.length > 0) setItemCodesList(list);
      })
      .catch(() => { });
  }, [fetchAuxiliaryIssues]);

  // Build lookup of already-issued (lotNo + materialId/itemCode/name) pairs so issued BOM items are excluded
  const issuedLotMaterialKeys = useMemo(() => {
    const issuedKeys = new Set();
    const normLot = (v) => String(v || '').trim().replace(/^(lot\s*#?|#)/i, '').trim().toLowerCase();
    const normToken = (v) => String(v || '').trim().replace(/\s+/g, ' ').toLowerCase();
    const normCat = (v) => {
      const s = normToken(v);
      if (!s) return '';
      return s.endsWith('s') && s.length > 3 ? s.slice(0, -1) : s;
    };

    const addIssuedPair = (lotVal, matIdVal, codeVal, nameVal, catVal = '') => {
      const lotKey = normLot(lotVal);
      if (!lotKey) return;
      [matIdVal, codeVal, nameVal].forEach(tok => {
        const clean = normToken(tok);
        if (clean) issuedKeys.add(`${lotKey}||${clean}`);
      });
      const catClean = normCat(catVal);
      if (catClean) issuedKeys.add(`${lotKey}||cat:${catClean}`);
    };

    (Array.isArray(issueLogs) ? issueLogs : []).forEach(log => {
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
          m.category || log.category || m.bomItemName
        );
      });
    });

    (Array.isArray(elasticIssueLogs) ? elasticIssueLogs : []).forEach(el => {
      if (!el) return;
      addIssuedPair(
        el.lotNo || el.lotId,
        el.materialId || el.selectedElasticMaterialId,
        el.itemCode || el.materialCode,
        el.elasticMaterialName || el.tapeMaterialName || el.boneMaterialName || el.otherMaterialName || el.materialName
      );
    });

    (Array.isArray(extraIssueLogs) ? extraIssueLogs : []).forEach(ex => {
      if (!ex) return;
      addIssuedPair(
        ex.lot_no || ex.lotNo || ex.lotId || ex.lot_id,
        ex.material_id || ex.materialId,
        ex.item_code || ex.itemCode,
        ex.material_name || ex.materialName
      );
    });

    return issuedKeys;
  }, [issueLogs, elasticIssueLogs, extraIssueLogs]);

  // 1. Calculate BOM allotments for all materials across all designs
  const materialAllotments = useMemo(() => {
    if (!materials || materials.length === 0) return [];

    const matLookupById = new Map(materials.map(m => [String(m.id), m]));
    const normLot = (v) => String(v || '').trim().replace(/^(lot\s*#?|#)/i, '').trim().toLowerCase();
    const normToken = (v) => String(v || '').trim().replace(/\s+/g, ' ').toLowerCase();

    // Map: materialId -> array of { design, bomItem, requiredPieces }
    const materialUsageMap = new Map();

    designs.forEach(design => {
      // Show only Approved design lots in BOM Stock Allotment
      if (String(design.status || '').trim().toLowerCase() !== 'approved') return;

      // Parse design BOM if string
      let bom = design.bom;
      if (typeof bom === 'string') {
        try { bom = JSON.parse(bom); } catch (_) { bom = []; }
      }
      if (!Array.isArray(bom)) return;

      const lotQty = Number(design.quantity) || 100;
      const designLotKeys = [normLot(design.id), normLot(design.lotNo2)].filter(Boolean);

      bom.forEach(item => {
        if (String(item.status).toLowerCase() !== 'yes') return;
        if (!item.materialId) return;

        const matId = String(item.materialId);
        const matchedMat = matLookupById.get(matId);
        const candidateMatTokens = [
          matId,
          matchedMat?.itemCode,
          matchedMat?.stCode,
          matchedMat?.name,
          item.description,
          item.name
        ].map(normToken).filter(Boolean);

        const candidateCatTokens = [
          item.name,
          matchedMat?.category
        ].map(v => {
          const s = String(v || '').trim().replace(/\s+/g, ' ').toLowerCase();
          return s.endsWith('s') && s.length > 3 ? s.slice(0, -1) : s;
        }).filter(Boolean).map(c => `cat:${c}`);

        const isAlreadyIssued = designLotKeys.some(lk =>
          candidateMatTokens.some(mt => issuedLotMaterialKeys.has(`${lk}||${mt}`)) ||
          candidateCatTokens.some(ct => issuedLotMaterialKeys.has(`${lk}||${ct}`))
        );
        if (isAlreadyIssued) return;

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

      const codeUpper = String(mat.itemCode || mat.stCode || '').trim().toUpperCase();
      const nameLower = String(mat.name || '').trim().toLowerCase();
      const matchedIc = (itemCodesList || []).find(ic =>
        (codeUpper && String(ic?.item_code || '').trim().toUpperCase() === codeUpper) ||
        (nameLower && String(ic?.item_name || '').trim().toLowerCase() === nameLower)
      );
      const rawImg = mat.imageUrl || mat.image_url || mat.photo_url || matchedIc?.photo_url || matchedIc?.imageUrl || '';

      return {
        material: mat,
        materialId: mat.id,
        name: mat.name,
        itemCode: mat.itemCode || mat.stCode || '—',
        category: mat.category || 'Accessory',
        color: mat.color || 'Default',
        unit: mat.unit || 'pcs',
        location: mat.location || 'Main Store',
        imageUrl: getCleanImageUrl(rawImg),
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
  }, [designs, materials, issuedLotMaterialKeys, itemCodesList]);

  // Unique categories for filter (case-insensitive deduplication)
  const categories = useMemo(() => {
    const map = new Map();
    materialAllotments.forEach(m => {
      if (m.isInActiveBoms && m.category) {
        const raw = String(m.category).trim();
        if (!raw) return;
        const key = raw.toLowerCase();
        if (!map.has(key)) {
          const formatted = raw.charAt(0).toUpperCase() + raw.slice(1).toLowerCase();
          map.set(key, formatted);
        }
      }
    });
    return ['All', ...Array.from(map.values()).sort()];
  }, [materialAllotments]);

  // Materials matching active BOMs + Category + Search (used for accurate status pill counts)
  const baseFilteredMaterials = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const selCatLower = selectedCategory.toLowerCase();

    return materialAllotments.filter(item => {
      if (!item.isInActiveBoms) return false;
      if (selectedCategory !== 'All' && String(item.category || '').trim().toLowerCase() !== selCatLower) {
        return false;
      }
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
  }, [materialAllotments, searchQuery, selectedCategory]);

  // Filtered list of materials (Category + Search + Status)
  const filteredMaterials = useMemo(() => {
    return baseFilteredMaterials.filter(item => {
      if (filterStatus === 'shortage' && !item.hasShortage) return false;
      if (filterStatus === 'sufficient' && item.hasShortage) return false;
      return true;
    });
  }, [baseFilteredMaterials, filterStatus]);

  // Current active material for detailed display (always stays within filteredMaterials)
  const activeItem = useMemo(() => {
    if (selectedMaterialId) {
      const found = filteredMaterials.find(m => String(m.materialId) === String(selectedMaterialId));
      if (found) return found;
    }
    const shortageItem = filteredMaterials.find(m => m.hasShortage);
    if (shortageItem) return shortageItem;
    return filteredMaterials[0] || null;
  }, [selectedMaterialId, filteredMaterials]);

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

  // Helper: safely extract active BOM components from design.bom (or fallback to design.components)
  const getDesignBomComponents = useCallback((design) => {
    if (!design) return [];
    let bom = design.bom;
    if (typeof bom === 'string') {
      try { bom = JSON.parse(bom); } catch (_) { bom = []; }
    }
    if (Array.isArray(bom) && bom.length > 0) {
      return bom.filter(item => item && String(item.status || 'yes').trim().toLowerCase() === 'yes');
    }
    if (Array.isArray(design.components) && design.components.length > 0) {
      return design.components;
    }
    return [];
  }, []);

  const filteredDesignLots = useMemo(() => {
    const q = lotSearchInput.trim().toLowerCase();
    const list = Array.isArray(designs) ? designs : [];
    if (!q) return list;
    return list.filter(d => {
      const idStr = String(d.id || '').toLowerCase();
      const lot2Str = String(d.lotNo2 || '').toLowerCase();
      const styleStr = String(d.style || '').toLowerCase();
      const catStr = String(d.category || '').toLowerCase();
      const brandStr = String(d.brand || '').toLowerCase();
      return idStr.includes(q) || lot2Str.includes(q) || styleStr.includes(q) || catStr.includes(q) || brandStr.includes(q);
    });
  }, [designs, lotSearchInput]);

  const selectedSourceDesign = useMemo(() => {
    if (!selectedSourceDesignId) return null;
    return (designs || []).find(d => String(d.id) === String(selectedSourceDesignId)) || null;
  }, [designs, selectedSourceDesignId]);

  // Load ALL BOM components from a searched/selected design lot into Special Lot Planner
  const handleCopyBomFromDesign = async (designId) => {
    if (!designId) {
      setSelectedSourceDesignId('');
      return;
    }
    const d = (designs || []).find(item => String(item.id) === String(designId));
    if (!d) return;

    setSelectedSourceDesignId(String(d.id));
    setSpecialLotName(`Lot #${d.id}${d.style ? ` — ${d.style}` : (d.category ? ` — ${d.category}` : '')}`);
    const comps = getDesignBomComponents(d);
    const mapped = [];

    comps.forEach((comp, cIdx) => {
      let mat = null;
      if (comp.materialId) {
        mat = materials.find(m => String(m.id) === String(comp.materialId));
      }
      if (!mat && comp.materialCode) {
        mat = materials.find(m => String(m.itemCode || m.stCode || '').toLowerCase() === String(comp.materialCode).toLowerCase());
      }
      if (!mat && (comp.materialName || comp.description || comp.name)) {
        const targetN = String(comp.materialName || comp.description || comp.name).trim().toLowerCase();
        mat = materials.find(m => String(m.name || '').trim().toLowerCase() === targetN);
      }

      const qtyVal = parseFloat(comp.detail ?? comp.quantity ?? comp.qtyPerPiece ?? 1) || 1;
      const compLabel = comp.name || comp.componentName || `Component ${cIdx + 1}`;
      if (mat) {
        mapped.push({
          rowKey: `${d.id}-${cIdx}-${mat.id}`,
          materialId: String(mat.id),
          componentName: compLabel,
          qtyPerPc: qtyVal,
          isUnmapped: false
        });
      } else {
        mapped.push({
          rowKey: `unmapped-${d.id}-${cIdx}`,
          materialId: `unmapped-${d.id}-${cIdx}`,
          componentName: compLabel,
          materialName: comp.description || comp.materialName || compLabel || 'Unmapped Material',
          unit: comp.unit || 'pcs',
          qtyPerPc: qtyVal,
          isUnmapped: true
        });
      }
    });

    setSpecialLotItems(mapped);

    let pcs = Number(d.quantity || d.targetPieces || d.cuttingQty || 0);
    if (!pcs || pcs <= 0) {
      try {
        const res = await fetch(`${getBackendUrl()}/api/cutting/${encodeURIComponent(d.id)}`);
        if (res.ok) {
          const cData = await res.json();
          const cQty = Number(cData?.header?.Cutting_Qty || cData?.totalPcs || 0);
          if (cQty > 0) pcs = cQty;
        }
      } catch { /* ignore */ }
    }
    if (pcs > 0) {
      setSpecialLotPieces(String(pcs));
    }
  };

  const handleAddMaterialToSpecialLot = () => {
    if (!addMatId) return;
    const qty = Math.max(0.01, Number(addQtyPerPc) || 1);
    setSpecialLotItems(prev => {
      if (prev.some(x => String(x.materialId) === String(addMatId) && !x.componentName)) {
        return prev.map(x => (String(x.materialId) === String(addMatId) && !x.componentName) ? { ...x, qtyPerPc: qty } : x);
      }
      return [...prev, { rowKey: `manual-${addMatId}-${Date.now()}`, materialId: String(addMatId), qtyPerPc: qty }];
    });
    setAddMatId('');
    setAddQtyPerPc('1');
  };

  const handleSaveSpecialLotPlan = () => {
    if (!specialLotName.trim() || specialLotItems.length === 0) return;
    const plan = {
      id: Date.now(),
      name: specialLotName.trim(),
      pieces: Number(specialLotPieces) || 0,
      items: specialLotItems,
      savedAt: new Date().toLocaleDateString('en-GB')
    };
    const updated = [plan, ...savedSpecialLots.filter(p => p.name.toLowerCase() !== plan.name.toLowerCase())].slice(0, 15);
    setSavedSpecialLots(updated);
    try {
      localStorage.setItem('bom_special_lot_plans', JSON.stringify(updated));
    } catch { /* ignore */ }
  };

  // Live Cross-Lot & Future Readiness Calculation for Special Lot
  const specialLotAnalysis = useMemo(() => {
    const targetPcs = Math.max(0, Number(specialLotPieces) || 0);
    return specialLotItems.map((entry, idx) => {
      const rowKey = entry.rowKey || `${entry.materialId}-${idx}`;
      if (entry.isUnmapped) {
        const specialNeed = Math.ceil(targetPcs * (Number(entry.qtyPerPc) || 1));
        return {
          rowKey,
          materialId: entry.materialId,
          qtyPerPc: entry.qtyPerPc,
          name: entry.materialName || entry.componentName || 'Unmapped Material',
          componentName: entry.componentName || '',
          itemCode: 'UNMAPPED',
          category: 'Not in Stock',
          unit: entry.unit || 'pcs',
          physicalStock: 0,
          existingBomDemand: 0,
          otherLots: [],
          freeStockAfterExisting: 0,
          specialNeed,
          futureShortage: specialNeed,
          futureSurplus: 0,
          isReady: false,
          isUnmapped: true,
          allotObj: {
            materialId: entry.materialId,
            name: entry.materialName || entry.componentName,
            itemCode: 'UNMAPPED',
            category: 'Unmapped',
            unit: entry.unit || 'pcs',
            totalShortage: specialNeed
          }
        };
      }

      const allot = materialAllotments.find(m => String(m.materialId) === String(entry.materialId));
      const rawMat = materials.find(m => String(m.id) === String(entry.materialId));
      const name = allot?.name || rawMat?.name || 'Material';
      const itemCode = allot?.itemCode || rawMat?.itemCode || '-';
      const category = allot?.category || rawMat?.category || '-';
      const unit = allot?.unit || rawMat?.unit || 'pcs';
      const physicalStock = allot ? allot.physicalStock : (Number(rawMat?.stock) || 0);
      const rawOtherLots = allot ? allot.bomBreakdown : [];
      const otherLots = selectedSourceDesignId
        ? rawOtherLots.filter(ol => String(ol.designId) !== String(selectedSourceDesignId))
        : rawOtherLots;
      const otherLotsDemand = otherLots.reduce((sum, ol) => sum + (Number(ol.requiredPieces) || 0), 0);
      const freeStockAfterExisting = Math.max(0, physicalStock - otherLotsDemand);
      const specialNeed = Math.ceil(targetPcs * (Number(entry.qtyPerPc) || 1));
      const futureShortage = Math.max(0, specialNeed - freeStockAfterExisting);
      const futureSurplus = Math.max(0, freeStockAfterExisting - specialNeed);

      return {
        rowKey,
        materialId: entry.materialId,
        qtyPerPc: entry.qtyPerPc,
        name,
        componentName: entry.componentName || '',
        itemCode,
        category,
        unit,
        physicalStock,
        existingBomDemand: otherLotsDemand,
        otherLots,
        freeStockAfterExisting,
        specialNeed,
        futureShortage,
        futureSurplus,
        isReady: futureShortage <= 0,
        isUnmapped: false,
        allotObj: allot || {
          materialId: entry.materialId,
          name,
          itemCode,
          category,
          unit,
          totalShortage: futureShortage
        }
      };
    });
  }, [specialLotItems, specialLotPieces, materialAllotments, materials, selectedSourceDesignId]);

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

  // Download Full Item & Lot-wise Allotment PDF Report (Ready to Print)
  const handleDownloadFullPdfReport = () => {
    try {
      const list = filteredMaterials || [];
      if (list.length === 0) {
        alert('No BOM allotment items match the current filters.');
        return;
      }
      const doc = new jsPDF({ orientation: 'landscape', unit: 'pt', format: 'a4' });
      const pageW = doc.internal.pageSize.getWidth();
      const nowStr = new Date().toLocaleString('en-IN');

      // Top Navy Banner
      doc.setFillColor(15, 23, 42);
      doc.rect(32, 24, pageW - 64, 42, 'F');
      doc.setTextColor(255, 255, 255);
      doc.setFont('Helvetica', 'bold');
      doc.setFontSize(14);
      doc.text('BOM STOCK ALLOTMENT - ITEM & LOT-WISE FULL REPORT', 44, 44);
      doc.setFont('Helvetica', 'normal');
      doc.setFontSize(8.5);
      doc.setTextColor(203, 213, 225);
      doc.text(
        `Generated: ${nowStr}   |   Category: ${selectedCategory}   |   Status: ${filterStatus.toUpperCase()}   |   Items: ${list.length}`,
        44,
        58
      );

      // Build flat rows: one row per Item + Lot
      const tableBody = [];
      let totalDemandAll = 0;
      let totalAllottedAll = 0;
      let totalShortageAll = 0;

      list.forEach((m, idx) => {
        totalDemandAll += Number(m.totalRequired) || 0;
        totalAllottedAll += Number(m.totalAllotted) || 0;
        totalShortageAll += Number(m.totalShortage) || 0;

        const breakdown = Array.isArray(m.bomBreakdown) && m.bomBreakdown.length > 0 ? m.bomBreakdown : [null];
        breakdown.forEach((b, bIdx) => {
          tableBody.push([
            bIdx === 0 ? String(idx + 1) : '',
            bIdx === 0 ? (m.itemCode || '-') : '',
            bIdx === 0 ? (m.name || '-') : '',
            bIdx === 0 ? (m.category || '-') : '',
            bIdx === 0 ? Number(m.physicalStock || 0).toLocaleString('en-IN') : '',
            b ? `Lot #${b.designId} (${b.garmentType || 'Garment'})` : '—',
            b ? `${b.componentName || ''}${b.detail ? ` (${b.detail}/pc)` : ''}` : '—',
            b ? Number(b.requiredPieces || 0).toLocaleString('en-IN') : '0',
            b ? Number(b.allotted || 0).toLocaleString('en-IN') : '0',
            b ? (b.shortage > 0 ? `+${Number(b.shortage).toLocaleString('en-IN')}` : '0') : '0',
            bIdx === 0 ? (m.hasShortage ? `SHORT (${Number(m.totalShortage).toLocaleString('en-IN')})` : 'COVERED') : ''
          ]);
        });
      });

      // Summary row
      tableBody.push([
        '',
        'TOTAL',
        `${list.length} Materials`,
        '',
        '',
        'ALL LOTS',
        '',
        totalDemandAll.toLocaleString('en-IN'),
        totalAllottedAll.toLocaleString('en-IN'),
        totalShortageAll > 0 ? `+${totalShortageAll.toLocaleString('en-IN')}` : '0',
        totalShortageAll > 0 ? 'SHORTAGE' : 'OK'
      ]);

      autoTable(doc, {
        startY: 76,
        margin: { left: 32, right: 32, bottom: 32 },
        head: [[
          '#', 'ST Code', 'Material Name', 'Category', 'In Stock',
          'BOM Lot #', 'Component Spec', 'Planned Qty', 'Virtual Allot', 'PO Shortage', 'Item Status'
        ]],
        body: tableBody,
        theme: 'grid',
        styles: { fontSize: 8, cellPadding: 4, textColor: [15, 23, 42], lineColor: [203, 213, 225], lineWidth: 0.5 },
        headStyles: { fillColor: [30, 58, 138], textColor: [255, 255, 255], fontStyle: 'bold', fontSize: 8 },
        columnStyles: {
          0: { halign: 'center', cellWidth: 24 },
          1: { fontStyle: 'bold', cellWidth: 56 },
          2: { fontStyle: 'bold', cellWidth: 115 },
          3: { cellWidth: 62 },
          4: { halign: 'right', cellWidth: 54 },
          5: { cellWidth: 105 },
          6: { cellWidth: 98 },
          7: { halign: 'right', cellWidth: 58 },
          8: { halign: 'right', cellWidth: 58, textColor: [5, 150, 105], fontStyle: 'bold' },
          9: { halign: 'right', cellWidth: 58, textColor: [220, 38, 38], fontStyle: 'bold' },
          10: { halign: 'center', cellWidth: 72, fontStyle: 'bold' }
        },
        didParseCell: (data) => {
          if (data.row.index === tableBody.length - 1) {
            data.cell.styles.fillColor = [241, 245, 249];
            data.cell.styles.fontStyle = 'bold';
          }
        },
        didDrawPage: (data) => {
          doc.setFontSize(8);
          doc.setTextColor(100, 116, 139);
          doc.text(
            `Page ${doc.internal.getNumberOfPages()}`,
            pageW - 32,
            doc.internal.pageSize.getHeight() - 16,
            { align: 'right' }
          );
        }
      });

      doc.save(`BOM_Item_Lot_Allotment_Report_${new Date().toISOString().slice(0, 10)}.pdf`);
    } catch (err) {
      console.error('Failed to generate BOM Allotment PDF:', err);
      alert('Failed to generate PDF report: ' + (err?.message || err));
    }
  };

  // Styles based on Dark / Light Mode
  const theme = {
    bg: isDarkMode ? 'transparent' : '#f4f8ff',
    cardBg: isDarkMode ? '#081419' : '#ffffff',
    cardBorder: isDarkMode ? 'rgba(45, 212, 191, 0.22)' : '#bfdbfe',
    tableBg: isDarkMode ? '#071217' : '#f4f8ff',
    textMain: isDarkMode ? '#f8fafc' : '#0f172a',
    textMuted: isDarkMode ? '#94a3b8' : '#475569',
    border: isDarkMode ? 'rgba(45, 212, 191, 0.25)' : '#93c5fd',
    headerBg: isDarkMode ? '#0b2229' : '#1e3a8a'
  };

  return (
    <div className="bom-allotment-root" style={{
      minHeight: '100vh',
      backgroundColor: theme.bg,
      color: theme.textMain,
      padding: '20px',
      fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
      transition: 'all 0.2s ease'
    }}>
      {isDarkMode && (
        <style>{`
          .bom-allotment-root input,
          .bom-allotment-root select {
            background-color: #0b1d24 !important;
            color: #f8fafc !important;
            border-color: rgba(45, 212, 191, 0.28) !important;
          }
          .bom-allotment-root input::placeholder {
            color: #64748b !important;
          }
          .bom-allotment-root table thead tr {
            background: linear-gradient(135deg, #0f2a33 0%, #091b22 100%) !important;
            color: #5eead4 !important;
          }
          .bom-allotment-root table tbody tr {
            background-color: #071217 !important;
            border-bottom-color: rgba(45, 212, 191, 0.12) !important;
          }
          .bom-allotment-root table tbody tr:nth-child(even) {
            background-color: #0a191f !important;
          }
          .bom-allotment-root table tbody tr:hover {
            background-color: rgba(20, 225, 210, 0.08) !important;
          }
        `}</style>
      )}
      {/* ───────────────────────────────────────────────────────────── */}
      {/* HEADER SECTION                                                */}
      {/* ───────────────────────────────────────────────────────────── */}
      <div style={{
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '12px',
        marginBottom: '12px',
        padding: '14px 20px',
        borderRadius: '14px',
        background: isDarkMode ? 'linear-gradient(135deg, #0b2229 0%, #07151a 100%)' : 'linear-gradient(135deg, #071330 0%, #0b1d51 55%, #1e3a8a 100%)',
        border: isDarkMode ? `1.5px solid ${theme.border}` : '1px solid rgba(255, 255, 255, 0.14)',
        boxShadow: isDarkMode ? '0 8px 24px rgba(0, 0, 0, 0.45), inset 0 1px 0 rgba(45, 212, 191, 0.15)' : '0 8px 24px rgba(7, 19, 48, 0.16)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <style>{`
            @keyframes bomCubeSpin3d {
              0%   { transform: rotateX(-24deg) rotateY(0deg); }
              50%  { transform: rotateX(24deg) rotateY(180deg); }
              100% { transform: rotateX(-24deg) rotateY(360deg); }
            }
            .bom-cube-scene {
              width: 22px;
              height: 22px;
              perspective: 120px;
              display: flex;
              align-items: center;
              justify-content: center;
            }
            .bom-cube-3d {
              width: 18px;
              height: 18px;
              position: relative;
              transform-style: preserve-3d;
              animation: bomCubeSpin3d 6s linear infinite;
            }
            .bom-cube-face {
              position: absolute;
              width: 18px;
              height: 18px;
              border: 1.5px solid #0f2942;
              border-radius: 2px;
              backface-visibility: visible;
            }
          `}</style>
          <div style={{
            width: '48px',
            height: '48px',
            borderRadius: '12px',
            backgroundColor: isDarkMode ? '#0d2229' : '#ffffff',
            border: `1.5px solid ${theme.border}`,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: isDarkMode ? '0 4px 12px rgba(20, 225, 210, 0.15)' : '0 4px 12px rgba(15, 41, 66, 0.10)'
          }}>
            <div className="bom-cube-scene">
              <div className="bom-cube-3d">
                <div className="bom-cube-face" style={{ transform: 'translateZ(9px)', backgroundColor: 'rgba(189, 221, 252, 0.92)' }} />
                <div className="bom-cube-face" style={{ transform: 'rotateY(180deg) translateZ(9px)', backgroundColor: 'rgba(136, 189, 242, 0.92)' }} />
                <div className="bom-cube-face" style={{ transform: 'rotateY(90deg) translateZ(9px)', backgroundColor: 'rgba(136, 189, 242, 0.88)' }} />
                <div className="bom-cube-face" style={{ transform: 'rotateY(-90deg) translateZ(9px)', backgroundColor: 'rgba(189, 221, 252, 0.88)' }} />
                <div className="bom-cube-face" style={{ transform: 'rotateX(90deg) translateZ(9px)', backgroundColor: '#BDDDFC' }} />
                <div className="bom-cube-face" style={{ transform: 'rotateX(-90deg) translateZ(9px)', backgroundColor: '#88BDF2' }} />
              </div>
            </div>
          </div>
          <div>
              <h1 style={{ margin: 0, fontSize: '19px', fontWeight: '800', letterSpacing: '-0.02em', color: '#ffffff' }}>
                BOM Stock Allotment &amp; Requirement Engine
              </h1>
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '4px', flexWrap: 'wrap' }}>
                <span style={{
                  fontSize: '11.5px',
                  fontWeight: '700',
                  color: '#dbeafe',
                  background: 'rgba(255, 255, 255, 0.12)',
                  border: '1px solid rgba(255, 255, 255, 0.2)',
                  padding: '2px 9px',
                  borderRadius: '999px'
                }}>
                  {kpiStats.totalActiveCount} Active Materials
                </span>
                <span style={{
                  fontSize: '11.5px',
                  fontWeight: '800',
                  color: kpiStats.shortageCount > 0 ? '#fecaca' : '#a7f3d0',
                  background: kpiStats.shortageCount > 0 ? 'rgba(239, 68, 68, 0.22)' : 'rgba(16, 185, 129, 0.22)',
                  border: kpiStats.shortageCount > 0 ? '1px solid rgba(252, 165, 165, 0.45)' : '1px solid rgba(110, 231, 183, 0.45)',
                  padding: '2px 9px',
                  borderRadius: '999px'
                }}>
                  {kpiStats.shortageCount > 0 ? `⚠ ${kpiStats.shortageCount} Shortages` : '✓ All Stock Sufficient'}
                </span>
              </div>
          </div>
        </div>

        {/* Action Controls */}
        <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
          <div style={{
            display: 'inline-flex',
            backgroundColor: isDarkMode ? '#1e293b' : '#ffffff',
            borderRadius: '10px',
            padding: '3px',
            border: `1px solid ${theme.border}`
          }}>
            <button
              type="button"
              onClick={() => setViewMode('materials')}
              style={{
                padding: '6px 12px',
                borderRadius: '7px',
                border: 'none',
                cursor: 'pointer',
                fontSize: '12px',
                fontWeight: '700',
                background: viewMode === 'materials' ? '#1e3a8a' : 'transparent',
                color: viewMode === 'materials' ? '#ffffff' : theme.textMuted
              }}
            >
              Material Allotment
            </button>
            <button
              type="button"
              onClick={() => setViewMode('special_lot')}
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                padding: '6px 12px',
                borderRadius: '7px',
                border: 'none',
                cursor: 'pointer',
                fontSize: '12px',
                fontWeight: '700',
                background: viewMode === 'special_lot' ? '#1e3a8a' : 'transparent',
                color: viewMode === 'special_lot' ? '#ffffff' : theme.textMuted
              }}
            >
              <Sparkles size={13} />
              Plan Special / Future Lot
            </button>
          </div>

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
            onClick={handleDownloadFullPdfReport}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '8px 14px',
              borderRadius: '8px',
              border: 'none',
              background: 'linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%)',
              color: '#ffffff',
              fontSize: '12.5px',
              fontWeight: '700',
              cursor: 'pointer',
              boxShadow: '0 2px 8px rgba(37, 99, 235, 0.25)'
            }}
            title="Download full Item & Lot-wise BOM Allotment PDF for printing"
          >
            <Download size={14} />
            <span>Download Full PDF</span>
          </button>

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
        </div>
      </div>

      {/* ───────────────────────────────────────────────────────────── */}
      {/* SPECIAL / FUTURE LOT PLANNER MODE                             */}
      {/* ───────────────────────────────────────────────────────────── */}
      {viewMode === 'special_lot' ? (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
          {/* Plan Setup Card */}
          <div style={{
            backgroundColor: theme.cardBg,
            border: `1.5px solid ${theme.border}`,
            borderRadius: '16px',
            padding: '20px 22px',
            boxShadow: '0 6px 20px rgba(136, 189, 242, 0.16)'
          }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
              <div>
                <h2 style={{ margin: 0, fontSize: '17px', fontWeight: '800', color: theme.textMain }}>
                  Search &amp; Check Lot BOM Detail &amp; Stock Availability
                </h2>
                <div style={{ fontSize: '12px', color: theme.textMuted, marginTop: '2px' }}>
                  Search and select any lot to inspect all mapped BOM components, required pieces, current stock, and other lots covering that stock
                </div>
              </div>
              {specialLotItems.length > 0 && (
                <button
                  type="button"
                  onClick={handleSaveSpecialLotPlan}
                  style={{
                    padding: '8px 16px',
                    borderRadius: '9px',
                    border: '1px solid #88BDF2',
                    background: 'linear-gradient(135deg, #BDDDFC 0%, #88BDF2 100%)',
                    color: '#0f2942',
                    fontSize: '12.5px',
                    fontWeight: '800',
                    cursor: 'pointer'
                  }}
                >
                  Save Future Plan
                </button>
              )}
            </div>

            {/* Step 1: Single Search Bar + Selective Lot */}
            <div style={{ display: 'grid', gridTemplateColumns: 'minmax(260px, 1.4fr) minmax(240px, 1fr) 160px', gap: '12px', marginBottom: '12px', alignItems: 'end' }}>
              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: '700', color: theme.textMuted, marginBottom: '5px' }}>
                  1. Search Lot No., Style, or Category
                </label>
                <div style={{ position: 'relative' }}>
                  <Search size={15} style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)', color: theme.textMuted }} />
                  <input
                    type="text"
                    value={lotSearchInput}
                    onChange={(e) => setLotSearchInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' && filteredDesignLots.length > 0) {
                        e.preventDefault();
                        handleCopyBomFromDesign(filteredDesignLots[0].id);
                      }
                    }}
                    placeholder="Type Lot No (e.g. 62115, 61353), Style, or Category..."
                    style={{ width: '100%', padding: '9px 12px 9px 34px', borderRadius: '10px', border: `1.5px solid ${theme.border}`, backgroundColor: '#f4f9ff', color: theme.textMain, fontSize: '13px', fontWeight: '700', boxSizing: 'border-box', outline: 'none' }}
                  />
                </div>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: '700', color: theme.textMuted, marginBottom: '5px' }}>
                  2. Select Lot from List ({filteredDesignLots.length})
                </label>
                <select
                  value={selectedSourceDesignId}
                  onChange={(e) => handleCopyBomFromDesign(e.target.value)}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '10px', border: `1.5px solid ${theme.border}`, backgroundColor: '#ffffff', color: theme.textMain, fontSize: '13px', fontWeight: '600', boxSizing: 'border-box', outline: 'none' }}
                >
                  <option value="">
                    {lotSearchInput.trim()
                      ? `-- Select from ${filteredDesignLots.length} matching lot(s) --`
                      : '-- Choose Any Lot to Check Detail --'}
                  </option>
                  {filteredDesignLots.map(d => {
                    const compCount = getDesignBomComponents(d).length;
                    const pcsCount = Number(d.quantity || 0);
                    return (
                      <option key={d.id} value={d.id}>
                        Lot #{d.id} — {d.style || d.category || d.name} ({compCount} comps{pcsCount > 0 ? ` • ${pcsCount} pcs` : ''})
                      </option>
                    );
                  })}
                </select>
              </div>

              <div>
                <label style={{ display: 'block', fontSize: '11.5px', fontWeight: '700', color: theme.textMuted, marginBottom: '5px' }}>
                  Lot Pieces (Qty)
                </label>
                <input
                  type="number"
                  min="1"
                  value={specialLotPieces}
                  onChange={(e) => setSpecialLotPieces(e.target.value)}
                  placeholder="e.g. 500"
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '10px', border: `1.5px solid ${theme.border}`, backgroundColor: '#f4f9ff', color: theme.textMain, fontSize: '13px', fontWeight: '800', boxSizing: 'border-box', outline: 'none' }}
                />
              </div>
            </div>

            {/* Matching Lot Clickable Pills when searching */}
            {lotSearchInput.trim() && (
              <div style={{
                padding: '10px 12px',
                borderRadius: '10px',
                backgroundColor: '#f4f9ff',
                border: '1px solid #BDDDFC',
                marginBottom: '12px'
              }}>
                {filteredDesignLots.length === 0 ? (
                  <div style={{ fontSize: '12px', fontWeight: '700', color: '#dc2626' }}>
                    No lot found matching &ldquo;{lotSearchInput.trim()}&rdquo;.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: '6px', alignItems: 'center' }}>
                    <span style={{ fontSize: '11.5px', fontWeight: '700', color: theme.textMuted, marginRight: '4px' }}>
                      Click lot to view detail:
                    </span>
                    {filteredDesignLots.slice(0, 12).map(d => {
                      const compCount = getDesignBomComponents(d).length;
                      const pcsCount = Number(d.quantity || 0);
                      const isSelected = String(selectedSourceDesignId) === String(d.id);
                      return (
                        <button
                          key={d.id}
                          type="button"
                          onClick={() => handleCopyBomFromDesign(d.id)}
                          style={{
                            padding: '5px 11px',
                            borderRadius: '999px',
                            border: isSelected ? '1.5px solid #0f2942' : '1px solid #88BDF2',
                            backgroundColor: isSelected ? '#0f2942' : '#ffffff',
                            color: isSelected ? '#ffffff' : '#0f2942',
                            fontSize: '11.5px',
                            fontWeight: '700',
                            cursor: 'pointer'
                          }}
                        >
                          Lot #{d.id} • {d.style || d.category || 'Design'} ({compCount} comps{pcsCount > 0 ? ` • ${pcsCount} pcs` : ''})
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            )}

            {/* Add Individual Material Row */}
            <div style={{
              display: 'flex',
              flexWrap: 'wrap',
              gap: '10px',
              alignItems: 'flex-end',
              padding: '12px 14px',
              borderRadius: '12px',
              backgroundColor: '#f4f9ff',
              border: '1px solid #BDDDFC'
            }}>
              <div style={{ flex: '1 1 280px' }}>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: theme.textMuted, marginBottom: '4px' }}>
                  Add Material to Check
                </label>
                <select
                  value={addMatId}
                  onChange={(e) => setAddMatId(e.target.value)}
                  style={{ width: '100%', padding: '9px 12px', borderRadius: '8px', border: `1px solid ${theme.border}`, backgroundColor: '#ffffff', color: theme.textMain, fontSize: '13px', fontWeight: '600' }}
                >
                  <option value="">-- Select Material from Inventory --</option>
                  {(materials || []).map(m => (
                    <option key={m.id} value={m.id}>
                      {m.name} [{m.itemCode || m.id}] ({m.category || 'Material'}) — Stock: {Number(m.stock || 0).toLocaleString()}
                    </option>
                  ))}
                </select>
              </div>

              <div style={{ width: '130px' }}>
                <label style={{ display: 'block', fontSize: '11px', fontWeight: '700', color: theme.textMuted, marginBottom: '4px' }}>
                  Qty Per Piece
                </label>
                <input
                  type="number"
                  min="0.01"
                  step="any"
                  value={addQtyPerPc}
                  onChange={(e) => setAddQtyPerPc(e.target.value)}
                  style={{ width: '100%', padding: '9px 10px', borderRadius: '8px', border: `1px solid ${theme.border}`, backgroundColor: '#ffffff', color: theme.textMain, fontSize: '13px', fontWeight: '700', boxSizing: 'border-box' }}
                />
              </div>

              <button
                type="button"
                onClick={handleAddMaterialToSpecialLot}
                disabled={!addMatId}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '9px 16px',
                  borderRadius: '9px',
                  border: '1px solid #0f2942',
                  backgroundColor: addMatId ? '#0f2942' : '#94a3b8',
                  color: '#ffffff',
                  fontSize: '12.5px',
                  fontWeight: '700',
                  cursor: addMatId ? 'pointer' : 'not-allowed'
                }}
              >
                <Plus size={15} />
                Add Material
              </button>
            </div>

            {/* Saved Special Lot Plans Pills */}
            {savedSpecialLots.length > 0 && (
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '8px', alignItems: 'center', marginTop: '12px' }}>
                <span style={{ fontSize: '11.5px', fontWeight: '700', color: theme.textMuted }}>Saved Future Plans:</span>
                {savedSpecialLots.map(plan => (
                  <button
                    key={plan.id}
                    type="button"
                    onClick={() => {
                      setSpecialLotName(plan.name);
                      setSpecialLotPieces(String(plan.pieces || 0));
                      setSpecialLotItems(plan.items || []);
                    }}
                    style={{
                      padding: '4px 10px',
                      borderRadius: '999px',
                      border: '1px solid #88BDF2',
                      backgroundColor: '#eef6ff',
                      color: '#0f2942',
                      fontSize: '11.5px',
                      fontWeight: '700',
                      cursor: 'pointer'
                    }}
                  >
                    {plan.name} ({plan.pieces} Pcs • {plan.items?.length || 0} mats)
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Cross-Lot Material Usage & Future Readiness Table */}
          <div style={{
            backgroundColor: theme.cardBg,
            border: `1.5px solid ${theme.border}`,
            borderRadius: '18px',
            padding: '20px 22px',
            boxShadow: '0 8px 24px rgba(136, 189, 242, 0.16)'
          }}>
            <style>{`
              .lot-check-row { transition: background-color 0.15s ease; }
              .lot-check-row:hover { background-color: #eef6ff !important; }
            `}</style>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '10px', marginBottom: '14px' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                <div style={{
                  width: '36px',
                  height: '36px',
                  borderRadius: '10px',
                  background: 'linear-gradient(135deg, #BDDDFC 0%, #88BDF2 100%)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#0f2942',
                  border: '1px solid #88BDF2'
                }}>
                  <Layers size={18} />
                </div>
                <div>
                  <div style={{ fontSize: '15.5px', fontWeight: '800', color: theme.textMain }}>
                    Lot BOM Detail &amp; Stock Comparison — &ldquo;{specialLotName}&rdquo;
                  </div>
                  <div style={{ fontSize: '12px', color: theme.textMuted }}>
                    Target Quantity: <strong style={{ color: '#0f2942' }}>{Number(specialLotPieces || 0).toLocaleString()} PCS</strong>
                  </div>
                </div>
              </div>
              {specialLotAnalysis.length > 0 && (
                <div style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '6px',
                  padding: '6px 12px',
                  borderRadius: '999px',
                  fontSize: '12px',
                  fontWeight: '800',
                  backgroundColor: specialLotAnalysis.some(x => !x.isReady) ? '#fef2f2' : '#ecfdf5',
                  color: specialLotAnalysis.some(x => !x.isReady) ? '#dc2626' : '#047857',
                  border: specialLotAnalysis.some(x => !x.isReady) ? '1px solid #fecaca' : '1px solid #a7f3d0'
                }}>
                  {specialLotAnalysis.filter(x => !x.isReady).length === 0 ? (
                    <><CheckCircle2 size={14} /> All Materials Ready for Production</>
                  ) : (
                    <><AlertTriangle size={14} /> {specialLotAnalysis.filter(x => !x.isReady).length} Material(s) Need PO Before Production</>
                  )}
                </div>
              )}
            </div>

            {selectedSourceDesign && (() => {
              const totalComps = specialLotAnalysis.length;
              const readyComps = specialLotAnalysis.filter(x => x.isReady).length;
              const shortComps = specialLotAnalysis.filter(x => !x.isReady && !x.isUnmapped).length;
              const unmappedComps = specialLotAnalysis.filter(x => x.isUnmapped).length;
              const readyPct = totalComps > 0 ? Math.round((readyComps / totalComps) * 100) : 0;
              return (
                <div style={{
                  padding: '14px 16px',
                  marginBottom: '16px',
                  borderRadius: '14px',
                  background: 'linear-gradient(135deg, #f4f9ff 0%, #e8f3ff 100%)',
                  border: '1.5px solid #BDDDFC'
                }}>
                  <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between', gap: '10px', marginBottom: '12px' }}>
                    <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '8px', fontSize: '12.5px', color: theme.textMain }}>
                      <span style={{ padding: '3px 10px', borderRadius: '8px', backgroundColor: '#0f2942', color: '#ffffff', fontWeight: '800', fontSize: '12px' }}>
                        Lot #{selectedSourceDesign.id}
                      </span>
                      {selectedSourceDesign.lotNo2 && (
                        <span style={{ padding: '3px 8px', borderRadius: '8px', backgroundColor: '#ffffff', border: '1px solid #BDDDFC', color: theme.textMuted, fontWeight: '700', fontSize: '11.5px' }}>
                          {selectedSourceDesign.lotNo2}
                        </span>
                      )}
                      <span style={{ fontWeight: '800', color: '#0f2942' }}>
                        {selectedSourceDesign.style || selectedSourceDesign.category || 'Garment'}
                      </span>
                      {selectedSourceDesign.brand && (
                        <span style={{ color: theme.textMuted, fontWeight: '600' }}>• {selectedSourceDesign.brand}</span>
                      )}
                      <span style={{
                        padding: '2px 9px',
                        borderRadius: '999px',
                        fontSize: '11px',
                        fontWeight: '800',
                        backgroundColor: String(selectedSourceDesign.status || '').toLowerCase() === 'approved' ? '#ecfdf5' : '#fffbeb',
                        color: String(selectedSourceDesign.status || '').toLowerCase() === 'approved' ? '#047857' : '#b45309',
                        border: String(selectedSourceDesign.status || '').toLowerCase() === 'approved' ? '1px solid #a7f3d0' : '1px solid #fde68a'
                      }}>
                        {selectedSourceDesign.status || 'Pending'}
                      </span>
                    </div>
                    <div style={{ fontSize: '11.5px', fontWeight: '800', color: '#0f2942' }}>
                      Readiness: {readyPct}% ({readyComps}/{totalComps} Ready)
                    </div>
                  </div>

                  {/* 4 Mini KPI Stat Cards */}
                  <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))', gap: '10px', marginBottom: '10px' }}>
                    <div style={{ backgroundColor: '#ffffff', border: '1px solid #BDDDFC', borderRadius: '10px', padding: '8px 12px' }}>
                      <div style={{ fontSize: '10.5px', fontWeight: '700', color: theme.textMuted, textTransform: 'uppercase' }}>Total Components</div>
                      <div style={{ fontSize: '18px', fontWeight: '900', color: '#0f2942', marginTop: '2px' }}>{totalComps}</div>
                    </div>
                    <div style={{ backgroundColor: '#ffffff', border: '1px solid #a7f3d0', borderRadius: '10px', padding: '8px 12px' }}>
                      <div style={{ fontSize: '10.5px', fontWeight: '700', color: '#047857', textTransform: 'uppercase' }}>Available Stock</div>
                      <div style={{ fontSize: '18px', fontWeight: '900', color: '#047857', marginTop: '2px' }}>{readyComps}</div>
                    </div>
                    <div style={{ backgroundColor: '#ffffff', border: shortComps > 0 ? '1px solid #fecaca' : '1px solid #BDDDFC', borderRadius: '10px', padding: '8px 12px' }}>
                      <div style={{ fontSize: '10.5px', fontWeight: '700', color: shortComps > 0 ? '#dc2626' : theme.textMuted, textTransform: 'uppercase' }}>Stock Short</div>
                      <div style={{ fontSize: '18px', fontWeight: '900', color: shortComps > 0 ? '#dc2626' : '#0f2942', marginTop: '2px' }}>{shortComps}</div>
                    </div>
                    <div style={{ backgroundColor: '#ffffff', border: unmappedComps > 0 ? '1px solid #fde68a' : '1px solid #BDDDFC', borderRadius: '10px', padding: '8px 12px' }}>
                      <div style={{ fontSize: '10.5px', fontWeight: '700', color: unmappedComps > 0 ? '#b45309' : theme.textMuted, textTransform: 'uppercase' }}>Not Mapped</div>
                      <div style={{ fontSize: '18px', fontWeight: '900', color: unmappedComps > 0 ? '#b45309' : '#0f2942', marginTop: '2px' }}>{unmappedComps}</div>
                    </div>
                  </div>

                  {/* Readiness Progress Bar */}
                  <div style={{ height: '6px', borderRadius: '999px', backgroundColor: '#dbeafe', overflow: 'hidden' }}>
                    <div style={{
                      width: `${readyPct}%`,
                      height: '100%',
                      borderRadius: '999px',
                      background: readyPct === 100 ? 'linear-gradient(90deg, #10b981, #059669)' : 'linear-gradient(90deg, #3b82f6, #1d4ed8)',
                      transition: 'width 0.3s ease'
                    }} />
                  </div>
                </div>
              );
            })()}

            {specialLotAnalysis.length === 0 ? (
              <div style={{ padding: '36px 20px', textAlign: 'center', color: theme.textMuted, border: '1.5px dashed #BDDDFC', borderRadius: '12px', backgroundColor: '#f8fbff' }}>
                Search and select a lot above (or add materials manually) to compare all mapped BOM components, stock, and shared lots.
              </div>
            ) : (
              <div style={{ overflowX: 'auto', borderRadius: '12px', border: '1.5px solid #BDDDFC' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', textAlign: 'left' }}>
                  <thead>
                    <tr style={{ background: 'linear-gradient(135deg, #BDDDFC 0%, #88BDF2 100%)', color: '#0f2942', fontSize: '11px', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.03em' }}>
                      <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Component / Mapped Material</th>
                      <th style={{ padding: '12px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>In Stock</th>
                      <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Other Lots Covering Stock</th>
                      <th style={{ padding: '12px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>Free Stock Left</th>
                      <th style={{ padding: '12px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>Pieces Required</th>
                      <th style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>Availability</th>
                      <th style={{ padding: '12px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {specialLotAnalysis.map((row, idx) => {
                      const isExpanded = !!expandedOtherLots[row.rowKey];
                      const visibleOtherLots = isExpanded ? row.otherLots : row.otherLots.slice(0, 4);
                      const hiddenCount = Math.max(0, row.otherLots.length - visibleOtherLots.length);
                      const unitUpper = String(row.unit || 'PCS').toUpperCase();
                      const coverPct = row.specialNeed > 0
                        ? Math.min(100, Math.round((row.freeStockAfterExisting / row.specialNeed) * 100))
                        : 100;
                      return (
                      <tr key={row.rowKey} className="lot-check-row" style={{ borderBottom: '1px solid #e2e8f0', backgroundColor: row.isUnmapped ? '#fffdf5' : (idx % 2 === 0 ? '#ffffff' : '#f8fbff') }}>
                        <td style={{ padding: '12px 14px', minWidth: '220px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '4px' }}>
                            {row.componentName && (
                              <span style={{ padding: '2px 8px', borderRadius: '6px', backgroundColor: '#dbeafe', border: '1px solid #88BDF2', color: '#0f2942', fontSize: '10.5px', fontWeight: '800', whiteSpace: 'nowrap', textTransform: 'uppercase' }}>
                                {row.componentName}
                              </span>
                            )}
                            <span style={{ padding: '2px 7px', borderRadius: '6px', backgroundColor: row.isUnmapped ? '#fef3c7' : '#f1f5f9', border: row.isUnmapped ? '1px solid #fde68a' : '1px solid #cbd5e1', color: row.isUnmapped ? '#b45309' : '#334155', fontSize: '10.5px', fontWeight: '700', whiteSpace: 'nowrap' }}>
                              {row.itemCode}
                            </span>
                            <span style={{ fontSize: '10.5px', fontWeight: '700', color: theme.textMuted, whiteSpace: 'nowrap' }}>
                              {row.qtyPerPc}/pc
                            </span>
                          </div>
                          <div style={{ fontWeight: '800', color: theme.textMain, fontSize: '13px' }}>{row.name}</div>
                          <div style={{ fontSize: '11px', color: theme.textMuted, marginTop: '1px' }}>{row.category}</div>
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: '700', whiteSpace: 'nowrap', color: theme.textMain }}>
                          {row.physicalStock.toLocaleString()} {unitUpper}
                        </td>
                        <td style={{ padding: '12px 14px', minWidth: '240px' }}>
                          {row.otherLots.length === 0 ? (
                            <span style={{ fontSize: '12px', color: '#047857', fontWeight: '600', whiteSpace: 'nowrap' }}>0 {unitUpper} (No other pending lot)</span>
                          ) : (
                            <div style={{ display: 'flex', flexDirection: 'column', gap: '5px' }}>
                              <span style={{ fontSize: '12px', fontWeight: '800', color: '#b45309' }}>
                                {row.existingBomDemand.toLocaleString()} {unitUpper} covered by {row.otherLots.length} lot(s)
                              </span>
                              <div style={{ display: 'flex', flexWrap: 'wrap', gap: '5px', alignItems: 'center' }}>
                                {visibleOtherLots.map((ol, i) => (
                                  <span key={i} style={{ padding: '2px 8px', borderRadius: '6px', backgroundColor: '#eef6ff', border: '1px solid #BDDDFC', fontSize: '11px', fontWeight: '700', color: '#0f2942', whiteSpace: 'nowrap' }}>
                                    Lot #{ol.designId} ({ol.requiredPieces.toLocaleString()})
                                  </span>
                                ))}
                                {hiddenCount > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setExpandedOtherLots(prev => ({ ...prev, [row.rowKey]: true }))}
                                    style={{ padding: '2px 8px', borderRadius: '6px', backgroundColor: '#BDDDFC', border: '1px solid #88BDF2', fontSize: '11px', fontWeight: '800', color: '#0f2942', cursor: 'pointer', whiteSpace: 'nowrap' }}
                                  >
                                    +{hiddenCount} more
                                  </button>
                                )}
                                {isExpanded && row.otherLots.length > 4 && (
                                  <button
                                    type="button"
                                    onClick={() => setExpandedOtherLots(prev => ({ ...prev, [row.rowKey]: false }))}
                                    style={{ padding: '2px 8px', borderRadius: '6px', backgroundColor: '#f1f5f9', border: '1px solid #cbd5e1', fontSize: '11px', fontWeight: '700', color: '#475569', cursor: 'pointer', whiteSpace: 'nowrap' }}
                                  >
                                    Show less
                                  </button>
                                )}
                              </div>
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'right', whiteSpace: 'nowrap' }}>
                          <div style={{ fontWeight: '800', color: row.freeStockAfterExisting > 0 ? '#1d4ed8' : '#64748b' }}>
                            {row.freeStockAfterExisting.toLocaleString()} {unitUpper}
                          </div>
                          {!row.isUnmapped && (
                            <div style={{ width: '74px', height: '4px', borderRadius: '999px', backgroundColor: '#e2e8f0', marginLeft: 'auto', marginTop: '4px', overflow: 'hidden' }}>
                              <div style={{
                                width: `${coverPct}%`,
                                height: '100%',
                                backgroundColor: row.isReady ? '#10b981' : (coverPct > 0 ? '#f59e0b' : '#ef4444')
                              }} />
                            </div>
                          )}
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'right', fontWeight: '800', color: theme.textMain, whiteSpace: 'nowrap' }}>
                          {row.specialNeed.toLocaleString()} {unitUpper}
                        </td>
                        <td style={{ padding: '12px 14px', whiteSpace: 'nowrap' }}>
                          {row.isUnmapped ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 10px', borderRadius: '999px', backgroundColor: '#fffbeb', color: '#b45309', border: '1px solid #fde68a', fontSize: '11.5px', fontWeight: '800', whiteSpace: 'nowrap' }}>
                              ⚠ Not Mapped
                            </span>
                          ) : row.isReady ? (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 10px', borderRadius: '999px', backgroundColor: '#ecfdf5', color: '#047857', border: '1px solid #a7f3d0', fontSize: '11.5px', fontWeight: '800', whiteSpace: 'nowrap' }}>
                              ✓ Available (+{row.futureSurplus.toLocaleString()} {unitUpper})
                            </span>
                          ) : (
                            <span style={{ display: 'inline-flex', alignItems: 'center', gap: '4px', padding: '4px 10px', borderRadius: '999px', backgroundColor: '#fef2f2', color: '#dc2626', border: '1px solid #fecaca', fontSize: '11.5px', fontWeight: '800', whiteSpace: 'nowrap' }}>
                              ⚠ Short (-{row.futureShortage.toLocaleString()} {unitUpper})
                            </span>
                          )}
                        </td>
                        <td style={{ padding: '12px 14px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                          {!row.isReady && (
                            <button
                              type="button"
                              onClick={() => handleCreatePoForMaterial({ ...row.allotObj, totalShortage: row.futureShortage })}
                              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px', padding: '6px 11px', marginRight: '6px', borderRadius: '8px', border: 'none', background: 'linear-gradient(135deg, #ef4444 0%, #dc2626 100%)', color: '#ffffff', fontSize: '11.5px', fontWeight: '700', cursor: 'pointer', boxShadow: '0 2px 6px rgba(239, 68, 68, 0.25)' }}
                            >
                              <ShoppingCart size={12} />
                              Create PO
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => setSpecialLotItems(prev => prev.filter(x => (x.rowKey || x.materialId) !== (row.rowKey || row.materialId)))}
                            style={{ padding: '6px 8px', borderRadius: '8px', border: '1px solid #fecaca', backgroundColor: '#fef2f2', color: '#dc2626', cursor: 'pointer', verticalAlign: 'middle' }}
                            title="Remove material"
                          >
                            <Trash2 size={13} />
                          </button>
                        </td>
                      </tr>
                    );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      ) : (
        <>
          {/* ───────────────────────────────────────────────────────────── */}
          {/* COMPACT FILTER BAR                                            */}
          {/* ───────────────────────────────────────────────────────────── */}
          <div style={{
            display: 'flex',
            flexDirection: 'column',
            gap: '10px',
            marginBottom: '12px',
            backgroundColor: theme.cardBg,
            padding: '10px 14px',
            borderRadius: '12px',
            border: `1px solid ${theme.cardBorder}`,
            boxShadow: isDarkMode ? '0 4px 14px rgba(0,0,0,0.2)' : '0 2px 10px rgba(11, 29, 81, 0.05)'
          }}>
            {/* Top Row: Spacious Search Input + Segmented Status Filter */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '12px'
            }}>
              {/* Search Input */}
              <div style={{ position: 'relative', flex: '1 1 320px', minWidth: '260px' }}>
                <Search size={16} style={{ position: 'absolute', left: '13px', top: '50%', transform: 'translateY(-50%)', color: '#2563eb' }} />
                <input
                  type="text"
                  placeholder="Search Material Name, ST Code (e.g. ST00665), BOM Lot #, or Component..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{
                    width: '100%',
                    height: '40px',
                    padding: searchQuery ? '0 36px 0 40px' : '0 14px 0 40px',
                    borderRadius: '10px',
                    border: `1.5px solid ${searchQuery ? '#2563eb' : theme.border}`,
                    backgroundColor: isDarkMode ? '#0a0f1d' : '#f8fafc',
                    color: theme.textMain,
                    fontSize: '13px',
                    fontWeight: '500',
                    outline: 'none',
                    boxSizing: 'border-box',
                    transition: 'border-color 0.15s ease'
                  }}
                />
                {searchQuery && (
                  <button
                    type="button"
                    onClick={() => setSearchQuery('')}
                    title="Clear search"
                    style={{
                      position: 'absolute',
                      right: '10px',
                      top: '50%',
                      transform: 'translateY(-50%)',
                      background: isDarkMode ? '#1e293b' : '#e2e8f0',
                      border: 'none',
                      borderRadius: '50%',
                      width: '20px',
                      height: '20px',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      cursor: 'pointer',
                      color: theme.textMain
                    }}
                  >
                    <X size={12} />
                  </button>
                )}
              </div>

              {/* Segmented Status Filter + Reset */}
              <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                <div style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: '4px',
                  padding: '4px',
                  borderRadius: '10px',
                  backgroundColor: isDarkMode ? '#0a0f1d' : '#f1f5f9',
                  border: `1px solid ${theme.cardBorder}`
                }}>
                  <button
                    type="button"
                    onClick={() => setFilterStatus('all')}
                    style={{
                      padding: '6px 13px',
                      borderRadius: '7px',
                      fontSize: '12px',
                      fontWeight: '700',
                      border: 'none',
                      background: filterStatus === 'all' ? '#1e3a8a' : 'transparent',
                      color: filterStatus === 'all' ? '#ffffff' : theme.textMuted,
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    All ({baseFilteredMaterials.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterStatus('shortage')}
                    style={{
                      padding: '6px 13px',
                      borderRadius: '7px',
                      fontSize: '12px',
                      fontWeight: '700',
                      border: 'none',
                      backgroundColor: filterStatus === 'shortage' ? '#dc2626' : 'transparent',
                      color: filterStatus === 'shortage' ? '#ffffff' : '#dc2626',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    ⚠ Shortages Only ({baseFilteredMaterials.filter(m => m.hasShortage).length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setFilterStatus('sufficient')}
                    style={{
                      padding: '6px 13px',
                      borderRadius: '7px',
                      fontSize: '12px',
                      fontWeight: '700',
                      border: 'none',
                      backgroundColor: filterStatus === 'sufficient' ? '#059669' : 'transparent',
                      color: filterStatus === 'sufficient' ? '#ffffff' : '#059669',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    ✓ Sufficient ({baseFilteredMaterials.filter(m => !m.hasShortage).length})
                  </button>
                </div>

                {(searchQuery || selectedCategory !== 'All' || filterStatus !== 'all') && (
                  <button
                    type="button"
                    onClick={() => {
                      setSearchQuery('');
                      setSelectedCategory('All');
                      setFilterStatus('all');
                    }}
                    style={{
                      padding: '7px 12px',
                      borderRadius: '8px',
                      fontSize: '12px',
                      fontWeight: '700',
                      border: `1px solid ${theme.border}`,
                      backgroundColor: isDarkMode ? '#1e293b' : '#ffffff',
                      color: theme.textMain,
                      cursor: 'pointer',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '5px'
                    }}
                  >
                    <RefreshCw size={12} /> Reset
                  </button>
                )}
              </div>
            </div>

            {/* Bottom Row: Category Filter Chips */}
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '7px',
              flexWrap: 'wrap',
              paddingTop: '10px',
              borderTop: `1px dashed ${theme.cardBorder}`
            }}>
              <span style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '5px',
                fontSize: '11px',
                fontWeight: '800',
                color: theme.textMuted,
                textTransform: 'uppercase',
                letterSpacing: '0.05em',
                marginRight: '4px'
              }}>
                <Filter size={12} /> Category:
              </span>
              {categories.map(cat => {
                const isActive = selectedCategory === cat;
                return (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setSelectedCategory(cat)}
                    style={{
                      padding: '5px 13px',
                      borderRadius: '999px',
                      fontSize: '12px',
                      fontWeight: '700',
                      border: isActive ? '1.5px solid #1e3a8a' : `1px solid ${theme.cardBorder}`,
                      background: isActive
                        ? 'linear-gradient(135deg, #1e3a8a 0%, #2563eb 100%)'
                        : (isDarkMode ? '#1e293b' : '#f8fafc'),
                      color: isActive ? '#ffffff' : theme.textMain,
                      boxShadow: isActive ? '0 2px 8px rgba(37, 99, 235, 0.25)' : 'none',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                  >
                    {cat}
                  </button>
                );
              })}
            </div>
          </div>

          {/* ───────────────────────────────────────────────────────────── */}
          {/* MAIN TWO-COLUMN SPLIT LAYOUT                                  */}
          {/* Left: Material Quick Selector Cards                           */}
          {/* Right: Detailed Allotment Card (Matches User's Reference UI)  */}
          {/* ───────────────────────────────────────────────────────────── */}
          <div style={{
            display: 'grid',
            gridTemplateColumns: 'minmax(270px, 315px) 1fr',
            gap: '14px',
            alignItems: 'start',
            width: '100%'
          }}>
            {/* LEFT COLUMN: LIST OF MATERIALS */}
            <div style={{
              display: 'flex',
              flexDirection: 'column',
              gap: '10px',
              maxHeight: 'calc(100vh - 235px)',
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
                        background: isSelected
                          ? (isDarkMode ? '#1e293b' : '#eff6ff')
                          : theme.cardBg,
                        border: isSelected ? '2px solid #1e3a8a' : `1px solid ${theme.cardBorder}`,
                        borderRadius: '12px',
                        padding: '12px 14px',
                        cursor: 'pointer',
                        transition: 'all 0.15s ease',
                        boxShadow: isSelected ? '0 4px 14px rgba(30, 58, 138, 0.18)' : '0 2px 6px rgba(30, 58, 138, 0.05)',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '8px'
                      }}
                    >
                      {/* Top line: Name + Status */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
                        {item.imageUrl ? (
                          <img
                            src={item.imageUrl}
                            alt={item.name}
                            style={{
                              width: '38px',
                              height: '38px',
                              borderRadius: '8px',
                              objectFit: 'cover',
                              border: `1px solid ${theme.border}`,
                              flexShrink: 0,
                              background: '#fff'
                            }}
                          />
                        ) : (
                          <div style={{
                            width: '38px',
                            height: '38px',
                            borderRadius: '8px',
                            border: `1px dashed ${theme.border}`,
                            background: isDarkMode ? '#0f172a' : '#f8fafc',
                            color: theme.textMuted,
                            fontSize: '9px',
                            fontWeight: '700',
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            flexShrink: 0
                          }}>
                            No Img
                          </div>
                        )}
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
                              color: isDarkMode ? '#93c5fd' : '#ffffff',
                              backgroundColor: isDarkMode ? '#1e293b' : '#1e3a8a',
                              padding: '1px 6px',
                              borderRadius: '4px',
                              border: '1px solid #1e3a8a'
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

            {/* RIGHT COLUMN: DETAILED ALLOTMENT CARD */}
            <div style={{ minWidth: 0, width: '100%' }}>
              {activeItem ? (
                <div style={{
                  backgroundColor: theme.cardBg,
                  border: `1.5px solid ${activeItem.hasShortage ? (isDarkMode ? '#7f1d1d' : '#fecaca') : '#dbeafe'}`,
                  borderRadius: '14px',
                  padding: '18px 20px',
                  minHeight: 'calc(100vh - 235px)',
                  boxShadow: isDarkMode ? '0 8px 30px rgba(0,0,0,0.2)' : '0 4px 18px rgba(11, 29, 81, 0.06)',
                  position: 'relative',
                  boxSizing: 'border-box'
                }}>
                  {/* Component Title & Quick Badges */}
                  <div style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    flexWrap: 'wrap',
                    gap: '12px',
                    marginBottom: '14px',
                    paddingBottom: '14px',
                    borderBottom: `1px solid ${theme.border}`
                  }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
                      {activeItem.imageUrl ? (
                        <button
                          type="button"
                          onClick={() => setZoomPhoto({ url: activeItem.imageUrl, itemCode: activeItem.itemCode, name: activeItem.name })}
                          title="Click to zoom photo"
                          style={{
                            padding: 0,
                            border: '2px solid #93c5fd',
                            borderRadius: '12px',
                            overflow: 'hidden',
                            width: '68px',
                            height: '68px',
                            cursor: 'pointer',
                            background: '#fff',
                            flexShrink: 0,
                            boxShadow: '0 4px 12px rgba(30, 58, 138, 0.14)'
                          }}
                        >
                          <img
                            src={activeItem.imageUrl}
                            alt={activeItem.name}
                            style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }}
                          />
                        </button>
                      ) : (
                        <div style={{
                          width: '68px',
                          height: '68px',
                          borderRadius: '12px',
                          border: `1.5px dashed ${theme.border}`,
                          background: isDarkMode ? '#0f172a' : '#f8fafc',
                          color: theme.textMuted,
                          fontSize: '11px',
                          fontWeight: '700',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          flexShrink: 0
                        }}>
                          No Img
                        </div>
                      )}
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
                          gap: '12px',
                          flexWrap: 'wrap'
                        }}>
                          <span>{activeItem.name} {activeItem.color && activeItem.color !== 'Default' ? `(${activeItem.color})` : ''}</span>
                          <span style={{
                            fontFamily: 'monospace',
                            fontSize: '13px',
                            fontWeight: '800',
                            padding: '3px 10px',
                            borderRadius: '6px',
                            background: isDarkMode ? '#1e293b' : '#1e3a8a',
                            color: isDarkMode ? '#93c5fd' : '#ffffff',
                            border: '1px solid #1e3a8a'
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
                    </div>

                    {/* Right Action: Already Ordered badge + Eye + Create PO button */}
                    {(() => {
                      const activeCode = String(activeItem.itemCode || '').trim().toUpperCase();
                      const activeName = String(activeItem.name || '').trim().toLowerCase();
                      const activeItemPos = [];
                      (Array.isArray(allPOs) ? allPOs : []).forEach(po => {
                        if (!po) return;
                        const st = String(po.status || '').trim().toLowerCase();
                        if (st === 'cancelled' || st === 'rejected') return;
                        let items = [];
                        try { items = typeof po.items === 'string' ? JSON.parse(po.items) : (po.items || []); } catch (_) { }
                        if (!Array.isArray(items)) return;
                        const matchedItems = items.filter(it => {
                          const itCode = String(it?.itemCode || it?.stCode || it?.stId || '').trim().toUpperCase();
                          const itName = String(it?.mappedItemName || it?.name || it?.description || '').trim().toLowerCase();
                          return (activeCode && itCode === activeCode) || (activeName && (itName === activeName || itName.includes(activeName)));
                        });
                        if (matchedItems.length > 0) {
                          const orderedQtyForItem = matchedItems.reduce((s, it) => s + (parseFloat(it.qty || it.quantity || 0) || 0), 0);
                          activeItemPos.push({
                            po,
                            matchedItems,
                            orderedQtyForItem,
                            uom: matchedItems[0]?.uom || matchedItems[0]?.unit || activeItem.unit || 'Pcs'
                          });
                        }
                      });
                      const totalOrderedForItem = activeItemPos.reduce((s, entry) => s + entry.orderedQtyForItem, 0);

                      return (
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '8px' }}>
                          {activeItemPos.length > 0 && (
                            <div style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '8px',
                              padding: '6px 12px',
                              borderRadius: '9px',
                              background: '#ecfdf5',
                              border: '1.5px solid #6ee7b7',
                              color: '#065f46',
                              fontSize: '12px',
                              fontWeight: '800'
                            }}>
                              <span>
                                ✓ Already Ordered ({activeItemPos.length} PO{activeItemPos.length > 1 ? 's' : ''} • {totalOrderedForItem.toLocaleString('en-IN')} {activeItem.unit || 'Pcs'})
                              </span>
                              <button
                                type="button"
                                onClick={() => setItemPoModalData({ item: activeItem, pos: activeItemPos })}
                                title="View PO Date, PO No, Qty & Details"
                                style={{
                                  display: 'inline-flex',
                                  alignItems: 'center',
                                  gap: '4px',
                                  padding: '3px 8px',
                                  borderRadius: '6px',
                                  border: '1px solid #10b981',
                                  background: '#ffffff',
                                  color: '#047857',
                                  fontSize: '11px',
                                  fontWeight: '800',
                                  cursor: 'pointer'
                                }}
                              >
                                <Eye size={13} /> View
                              </button>
                            </div>
                          )}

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
                      );
                    })()}
                  </div>

                  {/* Compact 3-Column KPI Strip: Physical Stock, Planned Requirement, Balance */}
                  <div style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                    gap: '12px',
                    marginBottom: '16px'
                  }}>
                    <div style={{
                      background: isDarkMode ? '#0f172a' : '#f8fafc',
                      border: `1px solid ${theme.border}`,
                      borderRadius: '10px',
                      padding: '12px 14px'
                    }}>
                      <div style={{ fontSize: '11px', color: theme.textMuted, fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.04em', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px' }}>
                        <span>Physical Stock</span>
                        <span style={{ fontSize: '10px', backgroundColor: isDarkMode ? '#1e293b' : '#ecfdf5', color: '#059669', border: '1px solid #a7f3d0', padding: '1px 6px', borderRadius: '999px', fontWeight: '800' }}>
                          Safe
                        </span>
                      </div>
                      <div style={{ fontSize: '24px', fontWeight: '900', color: theme.textMain, marginTop: '4px' }}>
                        {activeItem.physicalStock.toLocaleString()} <span style={{ fontSize: '12px', fontWeight: '700', color: theme.textMuted }}>{activeItem.unit || 'Pcs'}</span>
                      </div>
                    </div>

                    <div style={{
                      background: isDarkMode ? '#0f172a' : '#f8fafc',
                      border: `1px solid ${theme.border}`,
                      borderRadius: '10px',
                      padding: '12px 14px'
                    }}>
                      <div style={{ fontSize: '11px', color: theme.textMuted, fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        Planned Requirement
                      </div>
                      <div style={{
                        fontSize: '24px',
                        fontWeight: '900',
                        color: activeItem.hasShortage ? '#dc2626' : '#0b1d51',
                        marginTop: '4px'
                      }}>
                        {activeItem.totalRequired.toLocaleString()} <span style={{ fontSize: '12px', fontWeight: '700', color: theme.textMuted }}>({activeItem.bomCount} BOM{activeItem.bomCount !== 1 ? 's' : ''})</span>
                      </div>
                    </div>

                    <div style={{
                      background: activeItem.hasShortage ? (isDarkMode ? '#450a0a' : '#fef2f2') : (isDarkMode ? '#064e3b' : '#eff6ff'),
                      border: activeItem.hasShortage ? '1px solid #fca5a5' : '1px solid #bfdbfe',
                      borderRadius: '10px',
                      padding: '12px 14px'
                    }}>
                      <div style={{ fontSize: '11px', color: activeItem.hasShortage ? '#dc2626' : '#1e3a8a', fontWeight: '700', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                        {activeItem.hasShortage ? 'Net Shortage' : 'Free Unallocated'}
                      </div>
                      <div style={{
                        fontSize: '24px',
                        fontWeight: '900',
                        color: activeItem.hasShortage ? '#dc2626' : '#059669',
                        marginTop: '4px'
                      }}>
                        {activeItem.hasShortage
                          ? `-${Math.max(0, activeItem.totalRequired - activeItem.physicalStock).toLocaleString()}`
                          : Math.max(0, activeItem.physicalStock - activeItem.totalRequired).toLocaleString()}
                      </div>
                    </div>
                  </div>

                  {/* BOM-wise stock allotment Table */}
                  <div style={{ marginBottom: '16px' }}>
                    <h3 style={{
                      margin: '0 0 10px 0',
                      fontSize: '14.5px',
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
                            background: isDarkMode ? '#1e293b' : '#0b1d51',
                            borderBottom: `1.5px solid ${theme.border}`,
                            color: '#ffffff',
                            fontSize: '11.5px',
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
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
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
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        setLotIssueModalId(String(row.designId));
                                      }}
                                      title={`View all issued materials for Lot #${row.designId}`}
                                      style={{
                                        display: 'inline-flex',
                                        alignItems: 'center',
                                        gap: '4px',
                                        padding: '3px 8px',
                                        borderRadius: '6px',
                                        border: '1px solid #bfdbfe',
                                        background: '#eff6ff',
                                        color: '#1d4ed8',
                                        fontSize: '11px',
                                        fontWeight: '700',
                                        cursor: 'pointer'
                                      }}
                                    >
                                      <Eye size={13} />
                                      <span>Issued</span>
                                    </button>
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
        </>
      )}
      {zoomPhoto && (
        <div
          onClick={() => setZoomPhoto(null)}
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
              background: theme.cardBg,
              borderRadius: '14px',
              padding: '16px',
              maxWidth: '460px',
              width: '100%',
              boxShadow: '0 24px 60px rgba(0, 0, 0, 0.35)',
              border: `1.5px solid ${theme.border}`
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px' }}>
              <div>
                {zoomPhoto.itemCode && (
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
                    {zoomPhoto.itemCode}
                  </span>
                )}
                <span style={{ fontWeight: '800', fontSize: '14px', color: theme.textMain }}>
                  {zoomPhoto.name || 'Material Photo'}
                </span>
              </div>
              <button
                type="button"
                onClick={() => setZoomPhoto(null)}
                style={{ background: isDarkMode ? '#1e293b' : '#f1f5f9', border: 'none', borderRadius: '8px', padding: '6px 10px', cursor: 'pointer', color: theme.textMain, fontWeight: '700' }}
              >
                ✕
              </button>
            </div>
            <div style={{ borderRadius: '10px', overflow: 'hidden', border: `1px solid ${theme.border}`, background: '#f8fafc', textAlign: 'center' }}>
              <img
                src={zoomPhoto.url}
                alt={zoomPhoto.name || zoomPhoto.itemCode}
                style={{ maxWidth: '100%', maxHeight: '360px', objectFit: 'contain', display: 'block', margin: '0 auto' }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Lot Issued Materials Modal (Eye button on BOM-wise stock allotment) */}
      {lotIssueModalId && (() => {
        const normLot = (v) => String(v || '').trim().replace(/^(lot\s*#?|#)/i, '').trim().toLowerCase();
        const targetLotKey = normLot(lotIssueModalId);
        const rowsForLot = [];

        const resolveMatInfo = (matId, code, name, rawCat, logCat) => {
          const codeKey = String(code || '').trim().toUpperCase();
          const nameKey = String(name || '').trim().toLowerCase();
          const matMatch = (materials || []).find(mt =>
            (matId && String(mt.id) === String(matId)) ||
            (codeKey && (String(mt.itemCode || '').trim().toUpperCase() === codeKey || String(mt.stCode || '').trim().toUpperCase() === codeKey)) ||
            (nameKey && String(mt.name || '').trim().toLowerCase() === nameKey)
          );
          const icMatch = (itemCodesList || []).find(ic =>
            (codeKey && String(ic.item_code || '').trim().toUpperCase() === codeKey) ||
            (nameKey && String(ic.item_name || '').trim().toLowerCase() === nameKey)
          );
          const resolvedCat = (
            rawCat ||
            matMatch?.category ||
            icMatch?.category ||
            logCat ||
            'Accessory'
          );
          const resolvedCode = codeKey || String(matMatch?.itemCode || matMatch?.stCode || icMatch?.item_code || '').trim().toUpperCase();
          const resolvedPhoto = getCleanImageUrl(matMatch?.imageUrl || matMatch?.photoUrl || icMatch?.photo_url || icMatch?.image_url || '');
          return {
            category: String(resolvedCat || 'ACCESSORY').trim().toUpperCase(),
            itemCode: resolvedCode,
            photoUrl: resolvedPhoto
          };
        };

        (Array.isArray(issueLogs) ? issueLogs : []).forEach(log => {
          if (!log || log.isReturn) return;
          if (normLot(log.lotId || log.lot_no || log.lotNo) !== targetLotKey) return;
          let mats = log.materials;
          if (typeof mats === 'string') {
            try { mats = JSON.parse(mats); } catch (_) { mats = []; }
          }
          if (!Array.isArray(mats)) return;
          const isWoBom = String(log.id || '').toLowerCase().includes('w/o') || String(log.category || '').toLowerCase().includes('without');
          mats.forEach(m => {
            if (!m) return;
            const info = resolveMatInfo(
              m.materialId || m.id,
              m.itemCode || m.stCode || m.materialCode,
              m.name || m.materialName || m.bomItemName,
              m.category || m.bomItemName,
              log.category
            );
            rowsForLot.push({
              challan: log.id || 'N/A',
              date: log.date || '—',
              type: isWoBom ? 'Without BOM' : 'With BOM',
              category: info.category,
              itemCode: info.itemCode,
              photoUrl: info.photoUrl,
              materialName: m.name || m.materialName || m.bomItemName || 'Material',
              qty: Number(m.qty ?? m.quantity ?? m.issuedQty ?? 0) || 0,
              unit: m.unit || m.uom || 'Pcs',
              issuedBy: log.personName || '—',
              receivedBy: log.receiverName || '—'
            });
          });
        });

        (Array.isArray(elasticIssueLogs) ? elasticIssueLogs : []).forEach(el => {
          if (!el) return;
          if (normLot(el.lotNo || el.lotId) !== targetLotKey) return;
          const matName = el.elasticMaterialName || el.tapeMaterialName || el.boneMaterialName || el.otherMaterialName || el.materialName || 'Elastic/Tape';
          const info = resolveMatInfo(
            el.materialId || el.selectedElasticMaterialId,
            el.itemCode || el.materialCode,
            matName,
            el.category,
            'ELASTIC'
          );
          rowsForLot.push({
            challan: el.challanNo || el.workOrderNo || `EL-${el.id || ''}`,
            date: el.date || el.issueDate || '—',
            type: 'Elastic / Tape',
            category: info.category,
            itemCode: info.itemCode,
            photoUrl: info.photoUrl,
            materialName: matName,
            qty: Number(el.issuedQty ?? el.qty ?? el.quantity ?? el.rolls ?? 0) || 0,
            unit: el.unit || (el.rolls ? 'Roll' : 'Pcs'),
            issuedBy: el.issuedBy || el.personName || '—',
            receivedBy: el.receiverName || '—'
          });
        });

        (Array.isArray(extraIssueLogs) ? extraIssueLogs : []).forEach(ex => {
          if (!ex) return;
          if (normLot(ex.lot_no || ex.lotNo || ex.lotId || ex.lot_id) !== targetLotKey) return;
          const matName = ex.material_name || ex.materialName || 'Extra Material';
          const info = resolveMatInfo(
            ex.material_id || ex.materialId,
            ex.item_code || ex.itemCode,
            matName,
            ex.material_category || ex.materialCategory,
            ex.category
          );
          rowsForLot.push({
            challan: ex.challan_no || ex.challanNo || `EX-${ex.id || ''}`,
            date: ex.date || ex.created_at || '—',
            type: 'Extra Issue',
            category: info.category,
            itemCode: info.itemCode,
            photoUrl: info.photoUrl,
            materialName: matName,
            qty: Number(ex.qty ?? ex.quantity ?? ex.issued_qty ?? ex.issuedQty ?? ex.pcs ?? ex.total_pcs ?? ex.requested_qty ?? 0) || 0,
            unit: ex.unit || 'Pcs',
            issuedBy: ex.issued_by || ex.issuedBy || '—',
            receivedBy: ex.receiver_name || ex.receiverName || '—'
          });
        });

        return (
          <div
            onClick={() => setLotIssueModalId(null)}
            style={{
              position: 'fixed',
              inset: 0,
              background: 'rgba(15, 23, 42, 0.55)',
              backdropFilter: 'blur(3px)',
              zIndex: 9999,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              padding: '20px'
            }}
          >
            <div
              onClick={(e) => e.stopPropagation()}
              style={{
                background: isDarkMode ? '#0f172a' : '#ffffff',
                borderRadius: '14px',
                padding: '20px 24px',
                maxWidth: '880px',
                width: '100%',
                maxHeight: '85vh',
                overflowY: 'auto',
                boxShadow: '0 25px 50px rgba(0, 0, 0, 0.3)',
                border: `1.5px solid ${theme.border}`
              }}
            >
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', paddingBottom: '12px', borderBottom: `1px solid ${theme.border}` }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                  <Eye size={19} style={{ color: '#2563eb' }} />
                  <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: theme.textMain }}>
                    Issued Materials Against Lot #{lotIssueModalId}
                  </h3>
                  <span style={{ padding: '2px 10px', borderRadius: '999px', fontSize: '11.5px', fontWeight: '800', background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe' }}>
                    {rowsForLot.length} Item{rowsForLot.length === 1 ? '' : 's'}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => setLotIssueModalId(null)}
                  style={{ background: isDarkMode ? '#1e293b' : '#f1f5f9', border: 'none', borderRadius: '8px', padding: '6px 10px', cursor: 'pointer', color: theme.textMain, display: 'inline-flex', alignItems: 'center' }}
                >
                  <X size={16} />
                </button>
              </div>

              {rowsForLot.length === 0 ? (
                <div style={{ padding: '32px', textAlign: 'center', color: theme.textMuted, background: isDarkMode ? '#1e293b' : '#f8fafc', borderRadius: '10px', border: `1px dashed ${theme.border}` }}>
                  <div style={{ fontWeight: '700', fontSize: '14px', color: theme.textMain, marginBottom: '4px' }}>
                    No materials issued yet for Lot #{lotIssueModalId}
                  </div>
                  <div style={{ fontSize: '12px' }}>
                    With-BOM, Without-BOM, Elastic/Tape, and Extra material issues for this lot will appear here.
                  </div>
                </div>
              ) : (
                <div style={{ overflowX: 'auto', border: `1px solid ${theme.border}`, borderRadius: '10px' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', textAlign: 'left' }}>
                    <thead>
                      <tr style={{ background: '#0f172a', color: '#ffffff', fontSize: '11px', textTransform: 'uppercase' }}>
                        <th style={{ padding: '10px 12px' }}>Challan #</th>
                        <th style={{ padding: '10px 12px' }}>Date</th>
                        <th style={{ padding: '10px 12px' }}>Type</th>
                        <th style={{ padding: '10px 12px' }}>Category &amp; Material</th>
                        <th style={{ padding: '10px 12px', textAlign: 'right' }}>Issued Qty</th>
                        <th style={{ padding: '10px 12px' }}>Issued / Received</th>
                      </tr>
                    </thead>
                    <tbody>
                      {rowsForLot.map((item, idx) => (
                        <tr key={idx} style={{ borderBottom: `1px solid ${theme.cardBorder}`, background: idx % 2 === 1 ? (isDarkMode ? 'rgba(255,255,255,0.02)' : '#f8fafc') : 'transparent' }}>
                          <td style={{ padding: '10px 12px', fontWeight: '800', fontFamily: 'monospace', color: '#1d4ed8', whiteSpace: 'nowrap' }}>
                            {item.challan}
                          </td>
                          <td style={{ padding: '10px 12px', whiteSpace: 'nowrap', color: theme.textMain }}>
                            {item.date}
                          </td>
                          <td style={{ padding: '10px 12px', whiteSpace: 'nowrap' }}>
                            <span style={{ padding: '2px 8px', borderRadius: '999px', fontSize: '10.5px', fontWeight: '700', background: item.type === 'Without BOM' ? '#fef3c7' : '#eff6ff', color: item.type === 'Without BOM' ? '#b45309' : '#1d4ed8' }}>
                              {item.type}
                            </span>
                          </td>
                          <td style={{ padding: '10px 12px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                              {item.photoUrl ? (
                                <img
                                  src={item.photoUrl}
                                  alt={item.materialName}
                                  style={{ width: '32px', height: '32px', borderRadius: '6px', objectFit: 'cover', border: '1px solid #cbd5e1', flexShrink: 0, background: '#fff' }}
                                />
                              ) : (
                                <div style={{ width: '32px', height: '32px', borderRadius: '6px', border: '1px dashed #cbd5e1', background: isDarkMode ? '#1e293b' : '#f8fafc', display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '9px', color: theme.textMuted, flexShrink: 0 }}>
                                  No Img
                                </div>
                              )}
                              <div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap', marginBottom: '2px' }}>
                                  <span style={{ padding: '2px 7px', borderRadius: '5px', background: isDarkMode ? '#1e293b' : '#f1f5f9', border: '1px solid #cbd5e1', color: theme.textMain, fontSize: '10px', fontWeight: '800', letterSpacing: '0.03em' }}>
                                    {item.category}
                                  </span>
                                  {item.itemCode && (
                                    <span style={{ padding: '1px 6px', borderRadius: '4px', background: '#eff6ff', color: '#1d4ed8', fontFamily: 'monospace', fontSize: '10.5px', fontWeight: '800' }}>
                                      {item.itemCode}
                                    </span>
                                  )}
                                </div>
                                <div style={{ fontWeight: '700', color: theme.textMain, fontSize: '12.5px' }}>
                                  {item.materialName}
                                </div>
                              </div>
                            </div>
                          </td>
                          <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '800', color: '#15803d', whiteSpace: 'nowrap' }}>
                            {item.qty.toLocaleString('en-IN')} {item.unit}
                          </td>
                          <td style={{ padding: '10px 12px', fontSize: '11.5px', color: theme.textMuted }}>
                            {item.issuedBy} → <strong style={{ color: theme.textMain }}>{item.receivedBy}</strong>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        );
      })()}

      {/* Existing PO Orders Modal for Selected ST ID / Material (Eye button above Create PO) */}
      {itemPoModalData && (
        <div
          onClick={() => setItemPoModalData(null)}
          style={{
            position: 'fixed',
            inset: 0,
            background: 'rgba(15, 23, 42, 0.55)',
            backdropFilter: 'blur(3px)',
            zIndex: 9999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              background: isDarkMode ? '#0f172a' : '#ffffff',
              borderRadius: '14px',
              padding: '20px 24px',
              maxWidth: '880px',
              width: '100%',
              maxHeight: '85vh',
              overflowY: 'auto',
              boxShadow: '0 25px 50px rgba(0, 0, 0, 0.3)',
              border: `1.5px solid ${theme.border}`
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '14px', paddingBottom: '12px', borderBottom: `1px solid ${theme.border}` }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
                <ShoppingCart size={19} style={{ color: '#059669' }} />
                <h3 style={{ margin: 0, fontSize: '16px', fontWeight: '800', color: theme.textMain }}>
                  Already Ordered POs — {itemPoModalData.item?.name}
                </h3>
                {itemPoModalData.item?.itemCode && (
                  <span style={{ padding: '2px 10px', borderRadius: '999px', fontSize: '11.5px', fontWeight: '800', background: '#eff6ff', color: '#1d4ed8', border: '1px solid #bfdbfe', fontFamily: 'monospace' }}>
                    {itemPoModalData.item.itemCode}
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={() => setItemPoModalData(null)}
                style={{ background: isDarkMode ? '#1e293b' : '#f1f5f9', border: 'none', borderRadius: '8px', padding: '6px 10px', cursor: 'pointer', color: theme.textMain, display: 'inline-flex', alignItems: 'center' }}
              >
                <X size={16} />
              </button>
            </div>

            <div style={{ overflowX: 'auto', border: `1px solid ${theme.border}`, borderRadius: '10px' }}>
              <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: '12.5px', textAlign: 'left' }}>
                <thead>
                  <tr style={{ background: '#0f172a', color: '#ffffff', fontSize: '11px', textTransform: 'uppercase' }}>
                    <th style={{ padding: '10px 12px' }}>PO No</th>
                    <th style={{ padding: '10px 12px' }}>Date</th>
                    <th style={{ padding: '10px 12px' }}>Vendor</th>
                    <th style={{ padding: '10px 12px' }}>Lot / Description</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Order Pcs</th>
                    <th style={{ padding: '10px 12px', textAlign: 'right' }}>Received</th>
                    <th style={{ padding: '10px 12px', textAlign: 'center' }}>Status</th>
                  </tr>
                </thead>
                <tbody>
                  {itemPoModalData.pos.map((entry, idx) => {
                    const po = entry.po;
                    const recQty = Number(po.totalReceived || 0);
                    return (
                      <tr key={po.id || po.poNumber || idx} style={{ borderBottom: `1px solid ${theme.cardBorder}`, background: idx % 2 === 1 ? (isDarkMode ? 'rgba(255,255,255,0.02)' : '#f8fafc') : 'transparent' }}>
                        <td style={{ padding: '10px 12px', fontWeight: '800', fontFamily: 'monospace', color: '#1d4ed8', whiteSpace: 'nowrap' }}>
                          {po.poNumber}
                        </td>
                        <td style={{ padding: '10px 12px', whiteSpace: 'nowrap', color: theme.textMain }}>
                          <div>{po.date || '—'}</div>
                          {po.deliveryDate && <div style={{ fontSize: '11px', color: theme.textMuted }}>Exp: {po.deliveryDate}</div>}
                        </td>
                        <td style={{ padding: '10px 12px', fontWeight: '700', color: theme.textMain }}>
                          {po.vendorName || 'N/A'}
                        </td>
                        <td style={{ padding: '10px 12px', color: theme.textMain }}>
                          {entry.matchedItems.map((it, mIdx) => (
                            <div key={mIdx} style={{ fontSize: '12px' }}>
                              {it.description || it.name || itemPoModalData.item?.name}
                              {it.lotNo ? ` (Lot #${it.lotNo})` : (po.lotNo ? ` (Lot #${po.lotNo})` : '')}
                            </div>
                          ))}
                        </td>
                        <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '800', color: '#1e3a8a', whiteSpace: 'nowrap' }}>
                          {entry.orderedQtyForItem.toLocaleString('en-IN')} {entry.uom}
                        </td>
                        <td style={{ padding: '10px 12px', textAlign: 'right', fontWeight: '700', color: recQty > 0 ? '#059669' : '#b45309', whiteSpace: 'nowrap' }}>
                          {recQty.toLocaleString('en-IN')}
                        </td>
                        <td style={{ padding: '10px 12px', textAlign: 'center', whiteSpace: 'nowrap' }}>
                          <span style={{ padding: '3px 9px', borderRadius: '999px', fontSize: '11px', fontWeight: '800', background: recQty > 0 ? '#dcfce7' : '#fef3c7', color: recQty > 0 ? '#15803d' : '#b45309' }}>
                            {po.status || (recQty > 0 ? 'Received' : 'Pending Receiving')}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
        </div>
        );
}
