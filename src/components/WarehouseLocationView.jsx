import { getBackendUrl } from '../utils/api';
import { useState, useEffect, useMemo } from 'react';
import { createPortal } from 'react-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Database, Search, Clock, ArrowLeftRight,
  CheckCircle, AlertTriangle, Layers, X, Plus, ChevronDown,
  Warehouse, Box, LayoutGrid, List, Filter, RefreshCw, Package,
  ArrowRight, Grid, Send
} from 'lucide-react';
import SearchableWarehouseSlotSelect from './SearchableWarehouseSlotSelect';

// Helper to format unit of measure based on quantity (e.g. Roll, BEG, Box, Pcs)
export const formatItemUnit = (unitStr, qty = 1) => {
  if (!unitStr) return 'Pcs';
  const u = String(unitStr).trim();
  const upper = u.toUpperCase();
  if (upper === 'PCS' || upper === 'PIECE' || upper === 'PIECES' || upper === 'PC') {
    return 'Pcs';
  }
  if (upper === 'ROLL' || upper === 'ROLLS') {
    return Number(qty) === 1 ? 'Roll' : 'Rolls';
  }
  if (upper === 'BEG' || upper === 'BAG' || upper === 'BAGS') {
    return 'BEG';
  }
  if (upper === 'BOX' || upper === 'BOXES') {
    return Number(qty) === 1 ? 'Box' : 'Boxes';
  }
  if (upper === 'BUNDLE' || upper === 'BUNDLES') {
    return Number(qty) === 1 ? 'Bundle' : 'Bundles';
  }
  if (upper === 'MTR' || upper === 'METER' || upper === 'METERS') {
    return 'Mtr';
  }
  if (upper === 'YDS' || upper === 'YARDS' || upper === 'YARD') {
    return 'Yds';
  }
  if (upper === 'DOZEN' || upper === 'DZN') {
    return 'Dozen';
  }
  if (upper === 'PKT' || upper === 'PACKET' || upper === 'PACKETS') {
    return Number(qty) === 1 ? 'Pkt' : 'Pkts';
  }
  return u;
};

export default function WarehouseLocationView({
  racks = [],
  materials = [],
  halls = [],
  onNavigate,
  currentUser,
  allowWarehouseAddRack = false,
  onUpdateMaterial
}) {
  const [localAllowAdd, setLocalAllowAdd] = useState(() => {
    if (allowWarehouseAddRack) return true;
    try {
      return localStorage.getItem('gpdms_allow_warehouse_add_rack') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    if (allowWarehouseAddRack !== undefined) {
      setLocalAllowAdd(Boolean(allowWarehouseAddRack));
    }
  }, [allowWarehouseAddRack]);

  // Fetch freshest settings on mount and listen to storage events
  useEffect(() => {
    const fetchLatestSetting = async () => {
      try {
        const res = await fetch(`${getBackendUrl()}/api/settings`);
        if (res.ok) {
          const data = await res.json();
          if (data.allowWarehouseAddRack !== undefined) {
            setLocalAllowAdd(Boolean(data.allowWarehouseAddRack));
            try {
              localStorage.setItem('gpdms_allow_warehouse_add_rack', Boolean(data.allowWarehouseAddRack).toString());
            } catch { /* ignore */ }
          }
        }
      } catch (err) {
        console.warn('Could not fetch settings in WarehouseLocationView:', err);
      }
    };

    fetchLatestSetting();

    const handleStorage = (e) => {
      if (e.key === 'gpdms_allow_warehouse_add_rack') {
        setLocalAllowAdd(e.newValue === 'true');
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  const canAddRacks = Boolean(
    allowWarehouseAddRack ||
    localAllowAdd ||
    (typeof localStorage !== 'undefined' && localStorage.getItem('gpdms_allow_warehouse_add_rack') === 'true')
  );

  const [selectedLocation, setSelectedLocation] = useState(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [dbLocations, setDbLocations] = useState(() => {
    try {
      const cached = localStorage.getItem('gpdms_cached_warehouse_locations');
      if (cached) {
        const parsed = JSON.parse(cached);
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch (_) { }
    return [];
  });
  const [dbMaterials, setDbMaterials] = useState(() => (Array.isArray(materials) ? materials : []));
  const [captures, setCaptures] = useState([]);
  const [loading, setLoading] = useState(true);

  // Sync props to state if props change
  useEffect(() => {
    if (Array.isArray(materials)) {
      setDbMaterials(materials);
    }
  }, [materials]);

  // View Mode: 'zone_layout' (by hall sections), 'grid' (flat matrix), 'table' (list view)
  const [viewMode, setViewMode] = useState('zone_layout');

  // Add Location Modal State
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [whName, setWhName] = useState('Hall 1');
  const [customWhName, setCustomWhName] = useState('');
  const [rackName, setRackName] = useState('');
  const [capacity, setCapacity] = useState(20);
  const [addError, setAddError] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Transfer Modal State
  const [isTransferModalOpen, setIsTransferModalOpen] = useState(false);
  const [transferSourceLoc, setTransferSourceLoc] = useState('');
  const [transferMaterial, setTransferMaterial] = useState(null);
  const [transferPkts, setTransferPkts] = useState(1);
  const [transferTargetLoc, setTransferTargetLoc] = useState('');
  const [transferError, setTransferError] = useState('');
  const [isTransferSubmitting, setIsTransferSubmitting] = useState(false);
  const [transferSuccess, setTransferSuccess] = useState('');
  const [previewImage, setPreviewImage] = useState(null);

  // Yarn & Cone Live Inventory & Partial Return Inward State
  const [coneMaterials, setConeMaterials] = useState([]);
  const [coneReturns, setConeReturns] = useState([]);

  // Search & Filters State
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedWarehouse, setSelectedWarehouse] = useState('All');
  const [selectedStatus, setSelectedStatus] = useState('All'); // 'All', 'Empty', 'Picking', 'Occupied', 'Overfilled'

  const fetchLiveLocations = async (isInitial = false) => {
    try {
      if (isInitial) setLoading(true);
      const [locRes, capRes, matRes, coneMatRes, coneRetRes] = await Promise.all([
        fetch(`${getBackendUrl()}/api/warehouse-locations`).catch(() => null),
        fetch(`${getBackendUrl()}/api/weight-capture?summary=true`).catch(() => null),
        fetch(`${getBackendUrl()}/api/materials`).catch(() => null),
        fetch(`${getBackendUrl()}/api/cone/materials`).catch(() => null),
        fetch(`${getBackendUrl()}/api/cone/return`).catch(() => null)
      ]);
      if (locRes && locRes.ok) {
        const lData = await locRes.json();
        const list = Array.isArray(lData) ? lData : (lData.data || []);
        setDbLocations(list);
        try {
          localStorage.setItem('gpdms_cached_warehouse_locations', JSON.stringify(list));
        } catch (_) { }
      }
      if (capRes && capRes.ok) {
        const cData = await capRes.json();
        setCaptures(cData.data || (Array.isArray(cData) ? cData : []));
      }
      if (matRes && matRes.ok) {
        const mData = await matRes.json();
        const mList = (Array.isArray(mData) ? mData : (mData.data || [])).filter(m => Number(m.stock) > 0);
        setDbMaterials(mList);
      }
      if (coneMatRes && coneMatRes.ok) {
        const cmData = await coneMatRes.json();
        const cmList = Array.isArray(cmData) ? cmData : (cmData.materials || cmData.data || []);
        setConeMaterials(cmList);
      }
      if (coneRetRes && coneRetRes.ok) {
        const crData = await coneRetRes.json();
        const crList = Array.isArray(crData) ? crData : (crData.returns || crData.data || []);
        setConeReturns(crList);
      }
    } catch (err) {
      console.warn("Could not fetch warehouse locations from DB:", err);
    } finally {
      if (isInitial) setLoading(false);
    }
  };

  useEffect(() => {
    fetchLiveLocations(true);
    const interval = setInterval(() => {
      if (typeof document !== 'undefined' && document.visibilityState === 'visible') {
        fetchLiveLocations(false);
      }
    }, 45000);
    return () => clearInterval(interval);
  }, []);

  /**
   * Robust Location Tokenizer & Matcher (Eliminates Rack 1 vs Rack 10 collisions)
   */
  const normalizeLoc = (str) => {
    if (!str) return '';
    return String(str)
      .toLowerCase()
      .replace(/\(\d+\s*pkts?\)/gi, '')
      .replace(/\s+/g, ' ')
      .trim();
  };

  const getLocTokens = (str) => {
    const norm = normalizeLoc(str);
    const hallMatch = norm.match(/(?:hall|warehouse|store|yarn|yarn store)\s*(\d+)?/i);
    const rackMatch = norm.match(/rack\s*(\d+[a-z]?|\w+)/i) || norm.match(/bay\s*(\d+[a-z]?|\w+)/i);

    const hall = hallMatch ? hallMatch[0].replace(/\s+/g, '') : '';
    const rack = rackMatch ? rackMatch[1].trim() : norm.replace(/^(?:hall|warehouse|store|yarn|yarn store)\s*\d*\s*[-–]?\s*/i, '').trim();

    return { hall, rack, full: norm };
  };

  const isLocMatch = (locA, locB) => {
    if (!locA || !locB) return false;
    const tA = getLocTokens(locA);
    const tB = getLocTokens(locB);

    if (tA.full === tB.full) return true;

    if (tA.rack && tB.rack && tA.rack === tB.rack) {
      if (tA.hall && tB.hall) {
        return tA.hall === tB.hall;
      }
      return true;
    }

    return false;
  };

  const normalizeWarehouse = (wh) => {
    if (!wh) return 'Main Store';
    const s = String(wh).trim();
    if (/^yarn(\s*store)?$/i.test(s)) return 'Yarn Store';
    if (/^main(\s*store)?$/i.test(s)) return 'Main Store';
    return s;
  };

  const canonicalizeLocation = (rawStr, defaultWarehouse = 'Main Store') => {
    if (!rawStr) return '';
    let str = String(rawStr).trim();
    if (!str || str.toLowerCase() === 'n/a' || str.toLowerCase() === 'null') return '';

    str = str.replace(/\(\d+\s*pkts?\)/gi, '').trim();

    let warehouse = normalizeWarehouse(defaultWarehouse || 'Main Store');
    if (/^([a-z0-9\s]+?)\s*[-–]\s*/i.test(str)) {
      const parts = str.split(/[-–]/);
      const potentialWh = parts[0].trim();
      if (potentialWh) {
        warehouse = normalizeWarehouse(potentialWh);
      }
    }

    let remainder = str;
    let prev = '';
    while (prev !== remainder) {
      prev = remainder;
      remainder = remainder
        .replace(new RegExp(`^${warehouse}\\s*[-–]?\\s*`, 'i'), '')
        .replace(/^yarn(?:\s*store)?\s*[-–]?\s*/i, '')
        .replace(/^main(?:\s*store)?\s*[-–]?\s*/i, '')
        .replace(/^rack\s*[-–]?\s*/i, '')
        .trim();
    }

    let rackPart = remainder || '1';
    if (/^\d+$/i.test(rackPart)) {
      rackPart = `RACK ${rackPart}`;
    } else if (!rackPart.toLowerCase().startsWith('rack') && !rackPart.toLowerCase().startsWith('hall') && !rackPart.toLowerCase().startsWith('shelf') && !rackPart.toLowerCase().startsWith('bin') && !rackPart.toLowerCase().startsWith('floor')) {
      rackPart = `RACK ${rackPart}`;
    }

    return `${warehouse} - ${rackPart}`;
  };

  const normalizeSlotCode = (rawStr) => {
    return canonicalizeLocation(rawStr);
  };

  /**
   * Construct locations array strictly from manually configured / DB entries
   * HIGH-PERFORMANCE PRE-INDEXED RESOLUTION FOR LARGE DATASETS
   * STRICT SEPARATION: Yarn Store ONLY stores Yarn. Main Store NEVER contains Yarn.
   */
  const locations = useMemo(() => {
    // If locations from DB are still loading and we have no cached locations, wait for live data
    if (loading && dbLocations.length === 0) {
      return [];
    }

    const rawMaterialsList = (dbMaterials && dbMaterials.length > 0) ? dbMaterials : materials;
    const activeMaterials = (rawMaterialsList || []).filter(m => Number(m.stock) > 0);

    const slotMap = new Map();

    // 1. Add official locations from warehouse_locations DB table
    dbLocations.forEach(d => {
      const rawCode = String(d.code || d.id || '').trim();
      const rawWh = normalizeWarehouse(d.warehouse);
      const cleanDisplay = canonicalizeLocation(rawCode, rawWh);
      if (!cleanDisplay) return;
      const codeKey = cleanDisplay.toUpperCase();
      const shortRack = cleanDisplay.includes(' - ') ? cleanDisplay.split(' - ').slice(1).join(' - ') : cleanDisplay;
      const wh = cleanDisplay.includes(' - ') ? normalizeWarehouse(cleanDisplay.split(' - ')[0]) : rawWh;

      if (!slotMap.has(codeKey)) {
        slotMap.set(codeKey, {
          id: d.id,
          code: cleanDisplay,
          rack: shortRack,
          warehouse: wh,
          capacity: Number(d.capacity) || (wh === 'Yarn Store' ? 54 : 20)
        });
      }
    });

    // 2. Add configured racks from settings if not already in DB
    (racks || []).forEach(r => {
      const rawCode = String(r.code || r.name || '').trim();
      const rawWh = normalizeWarehouse(r.warehouse);
      const cleanDisplay = canonicalizeLocation(rawCode, rawWh);
      if (!cleanDisplay) return;
      const codeKey = cleanDisplay.toUpperCase();
      const shortRack = cleanDisplay.includes(' - ') ? cleanDisplay.split(' - ').slice(1).join(' - ') : cleanDisplay;
      const wh = cleanDisplay.includes(' - ') ? normalizeWarehouse(cleanDisplay.split(' - ')[0]) : rawWh;

      if (!slotMap.has(codeKey)) {
        slotMap.set(codeKey, {
          id: r.id || codeKey.toLowerCase().replace(/\s+/g, '-'),
          code: cleanDisplay,
          rack: shortRack,
          warehouse: wh,
          capacity: Number(r.capacity) || (wh === 'Yarn Store' ? 54 : 20)
        });
      }
    });

    // 3. Add active storage locations referenced by general materials (Main Store & Halls ONLY, NEVER Yarn Store)
    (activeMaterials || []).forEach(m => {
      const locStr = String(m.location || '').trim();
      if (!locStr || locStr === 'N/A' || locStr === 'null') return;
      const parts = locStr.split(',');
      parts.forEach(p => {
        const cleanRaw = p.replace(/\(\d+\s*pkts?\)/i, '').trim();
        const cleanDisplay = canonicalizeLocation(cleanRaw, 'Main Store');
        if (!cleanDisplay) return;
        let wh = cleanDisplay.includes(' - ') ? normalizeWarehouse(cleanDisplay.split(' - ')[0]) : 'Main Store';
        if (wh === 'Yarn Store') wh = 'Main Store'; // General accessories are NEVER in Yarn Store
        const safeDisplay = `${wh} - ${cleanDisplay.split(' - ').slice(1).join(' - ')}`;
        const codeKey = safeDisplay.toUpperCase();
        const shortRack = safeDisplay.split(' - ').slice(1).join(' - ');

        if (!slotMap.has(codeKey)) {
          slotMap.set(codeKey, {
            id: codeKey.toLowerCase().replace(/\s+/g, '-'),
            code: safeDisplay,
            rack: shortRack,
            warehouse: wh,
            capacity: 20
          });
        }
      });
    });

    // 4. Add referenced locations from coneMaterials & coneReturns (YARN STORE ONLY)
    (coneMaterials || []).forEach(cm => {
      const locStr = String(cm.location || '').trim();
      if (!locStr || locStr === 'N/A' || locStr === 'null') return;
      const cleanDisplay = canonicalizeLocation(locStr, 'Yarn Store');
      if (!cleanDisplay) return;
      const shortRack = cleanDisplay.includes(' - ') ? cleanDisplay.split(' - ').slice(1).join(' - ') : cleanDisplay;
      const safeDisplay = `Yarn Store - ${shortRack}`;
      const codeKey = safeDisplay.toUpperCase();

      if (!slotMap.has(codeKey)) {
        slotMap.set(codeKey, {
          id: codeKey.toLowerCase().replace(/\s+/g, '-'),
          code: safeDisplay,
          rack: shortRack,
          warehouse: 'Yarn Store',
          capacity: 54
        });
      }
    });

    (coneReturns || []).forEach(cr => {
      const locStr = String(cr.return_location || '').trim();
      if (!locStr || locStr === 'N/A' || locStr === 'null') return;
      const cleanDisplay = canonicalizeLocation(locStr, 'Yarn Store');
      if (!cleanDisplay) return;
      const shortRack = cleanDisplay.includes(' - ') ? cleanDisplay.split(' - ').slice(1).join(' - ') : cleanDisplay;
      const safeDisplay = `Yarn Store - ${shortRack}`;
      const codeKey = safeDisplay.toUpperCase();

      if (!slotMap.has(codeKey)) {
        slotMap.set(codeKey, {
          id: codeKey.toLowerCase().replace(/\s+/g, '-'),
          code: safeDisplay,
          rack: shortRack,
          warehouse: 'Yarn Store',
          capacity: 54
        });
      }
    });

    // ── Pre-Index 1: General Accessories Index (Main Store & Halls ONLY) ──
    const generalMaterialIndex = new Map();
    (activeMaterials || []).forEach(m => {
      const locStr = String(m.location || '').trim();
      if (!locStr) return;
      const totalPkts = Math.max(1, Number(m.packets) || 1);
      const parts = locStr.split(',');

      parts.forEach(part => {
        const cleanPart = part.trim();
        const pureLoc = cleanPart.replace(/\(\d+\s*pkts?\)/i, '').trim();
        const pktMatch = cleanPart.match(/\((\d+)\s*pkt/);
        const pktsCount = pktMatch ? (parseInt(pktMatch[1], 10) || 1) : totalPkts;

        const cleanDisplay = canonicalizeLocation(pureLoc, 'Main Store');
        let matWh = normalizeWarehouse(cleanDisplay.split(' - ')[0] || 'Main Store');
        if (matWh === 'Yarn Store') matWh = 'Main Store';

        const rackPart = cleanDisplay.includes(' - ') ? cleanDisplay.split(' - ').slice(1).join(' - ').trim() : cleanDisplay;
        const rackClean = rackPart.toLowerCase().replace(/^rack\s*/i, '').trim();

        // STRICT WAREHOUSE-PREFIXED KEYS (prevents Rack 1 in Main Store matching Rack 1 in Yarn Store)
        const k1 = cleanDisplay.toLowerCase();
        const k2 = `${matWh.toLowerCase()}::${rackPart.toLowerCase()}`;
        const k3 = `${matWh.toLowerCase()}::${rackClean}`;

        [k1, k2, k3].filter(Boolean).forEach(k => {
          if (!generalMaterialIndex.has(k)) generalMaterialIndex.set(k, []);
          generalMaterialIndex.get(k).push({
            material: m,
            effectivePkts: pktsCount,
            totalPkts
          });
        });
      });
    });

    // ── Pre-Index 2: Yarn Cones Index (Yarn Store ONLY) ──
    const yarnMaterialIndex = new Map();
    (coneMaterials || []).forEach(cm => {
      const availStock = Number(cm.available_cone_pcs) || 0;
      if (availStock <= 0 && (!cm.total_purchased_pcs || cm.total_purchased_pcs <= 0)) return;
      const locStr = String(cm.location || 'Yarn Store - RACK 1').trim();
      const cleanDisplay = canonicalizeLocation(locStr, 'Yarn Store');
      const rackPart = cleanDisplay.includes(' - ') ? cleanDisplay.split(' - ').slice(1).join(' - ').trim() : cleanDisplay;
      const rackClean = rackPart.toLowerCase().replace(/^rack\s*/i, '').trim();
      const totalPkts = Math.max(1, Math.min(54, availStock));

      const synthMat = {
        id: `cone-${cm.cone_item_code}`,
        itemCode: cm.cone_item_code,
        name: cm.cone_material_name || cm.item_name || 'Yarn Cone Material',
        rawName: cm.cone_material_name || cm.item_name,
        category: 'YARN',
        brand: cm.supplier_name || cm.brand || 'Yarn Store',
        color: cm.shade || '',
        packets: totalPkts,
        stock: availStock,
        unit: 'CONE',
        poNumber: cm.cone_item_code,
        isYarn: true,
        coneDetails: cm
      };

      const k1 = `yarn store - ${rackPart}`.toLowerCase();
      const k2 = `yarn store::${rackPart.toLowerCase()}`;
      const k3 = `yarn store::${rackClean}`;

      [k1, k2, k3].filter(Boolean).forEach(k => {
        if (!yarnMaterialIndex.has(k)) yarnMaterialIndex.set(k, []);
        yarnMaterialIndex.get(k).push({
          material: synthMat,
          effectivePkts: totalPkts,
          totalPkts
        });
      });
    });

    // ── Pre-Index 3: Partial Cone Returns Index (Yarn Store ONLY) ──
    const partialConesIndex = new Map();
    (coneReturns || []).forEach(cr => {
      const pQty = Number(cr.partial_cone_pcs) || 0;
      if (pQty <= 0) return;
      const locStr = String(cr.return_location || 'Yarn Store - RACK 1').trim();
      const cleanDisplay = canonicalizeLocation(locStr, 'Yarn Store');
      const rackPart = cleanDisplay.includes(' - ') ? cleanDisplay.split(' - ').slice(1).join(' - ').trim() : cleanDisplay;
      const rackClean = rackPart.toLowerCase().replace(/^rack\s*/i, '').trim();

      const k1 = `yarn store - ${rackPart}`.toLowerCase();
      const k2 = `yarn store::${rackPart.toLowerCase()}`;
      const k3 = `yarn store::${rackClean}`;

      [k1, k2, k3].filter(Boolean).forEach(k => {
        if (!partialConesIndex.has(k)) partialConesIndex.set(k, []);
        partialConesIndex.get(k).push(cr);
      });
    });

    // ── Pre-Index 4: General Inward Captures Index (Main Store & Halls ONLY) ──
    const captureIndex = new Map();
    (captures || []).forEach(c => {
      const cLoc = String(c.storeLocation || '').trim();
      if (!cLoc) return;
      const cleanDisplay = canonicalizeLocation(cLoc, 'Main Store');
      let matWh = normalizeWarehouse(cleanDisplay.split(' - ')[0] || 'Main Store');
      if (matWh === 'Yarn Store') matWh = 'Main Store';
      const rackPart = cleanDisplay.includes(' - ') ? cleanDisplay.split(' - ').slice(1).join(' - ').trim() : cleanDisplay;
      const rackClean = rackPart.toLowerCase().replace(/^rack\s*/i, '').trim();

      const k1 = cleanDisplay.toLowerCase();
      const k2 = `${matWh.toLowerCase()}::${rackPart.toLowerCase()}`;
      const k3 = `${matWh.toLowerCase()}::${rackClean}`;

      [k1, k2, k3].filter(Boolean).forEach(k => {
        if (!captureIndex.has(k)) captureIndex.set(k, []);
        captureIndex.get(k).push(c);
      });
    });

    // O(1) Strict Per-Warehouse Resolution Per Slot
    const result = [];
    slotMap.forEach((slot, codeKey) => {
      const code = slot.code || codeKey;
      const warehouse = normalizeWarehouse(slot.warehouse);
      const isYarnSlot = warehouse === 'Yarn Store';
      const capacity = slot.capacity || (isYarnSlot ? 54 : 20);

      const shortRack = slot.rack || (code.includes(' - ') ? code.split(' - ').slice(1).join(' - ').trim() : code);
      const rackClean = shortRack.toLowerCase().replace(/^rack\s*/i, '').trim();

      const searchKeys = [
        code.toLowerCase(),
        `${warehouse.toLowerCase()}::${shortRack.toLowerCase()}`,
        `${warehouse.toLowerCase()}::${rackClean}`
      ];

      const seenMatIds = new Set();
      const matchedMaterialsEntries = [];
      const seenCapIds = new Set();
      const matchedCaptures = [];
      const seenReturnIds = new Set();
      const matchedPartialReturns = [];

      if (isYarnSlot) {
        // STRICT: ONLY YARN MATERIALS IN YARN STORE (NO ACCESSORIES EVER)
        searchKeys.forEach(k => {
          const list = yarnMaterialIndex.get(k) || [];
          list.forEach(item => {
            if (!seenMatIds.has(item.material.id)) {
              seenMatIds.add(item.material.id);
              matchedMaterialsEntries.push(item);
            }
          });

          const retList = partialConesIndex.get(k) || [];
          retList.forEach(ret => {
            const retId = ret.id || ret.return_no;
            if (!seenReturnIds.has(retId)) {
              seenReturnIds.add(retId);
              matchedPartialReturns.push(ret);
            }
          });
        });
      } else {
        // STRICT: ONLY GENERAL ACCESSORIES IN MAIN STORE / OTHER HALLS (NO YARN EVER)
        searchKeys.forEach(k => {
          const list = generalMaterialIndex.get(k) || [];
          list.forEach(item => {
            if (!seenMatIds.has(item.material.id)) {
              seenMatIds.add(item.material.id);
              matchedMaterialsEntries.push(item);
            }
          });

          const capList = captureIndex.get(k) || [];
          capList.forEach(c => {
            const capId = c.id || c.barcodeId || (c.materialCode + c.capturedAt);
            if (!seenCapIds.has(capId)) {
              seenCapIds.add(capId);
              matchedCaptures.push(c);
            }
          });
        });
      }

      const partialConesCount = matchedPartialReturns.reduce((sum, r) => sum + (Number(r.partial_cone_pcs) || 0), 0);

      let currentPackets = 0;
      let totalQty = 0;
      let totalWeightKg = 0;
      let unit = isYarnSlot ? 'CONE' : 'Pcs';
      let materialDetailsList = [];
      let poNumbers = [];
      let lotNumbers = [];
      let storeIncharges = [];
      let lastUpdated = '';

      matchedMaterialsEntries.forEach(({ material: m, effectivePkts, totalPkts }) => {
        currentPackets += effectivePkts;
        const safeTotalPkts = Math.max(1, totalPkts || 1);
        const itemSlotQty = Math.round((Number(m.stock || 0) / safeTotalPkts) * Math.max(1, effectivePkts));
        totalQty += itemSlotQty;
        unit = m.unit || (isYarnSlot ? 'CONE' : 'Pcs');
        const matLabel = m.color && m.color !== 'Default' ? `${m.name} (${m.color})` : m.name;
        const capMatch = matchedCaptures.find(c => String(c.materialCode) === String(m.id) || String(c.barcodeId) === String(m.id) || (m.itemCode && String(c.itemCode) === String(m.itemCode)));
        const resolvedImage = m.imageUrl || capMatch?.imageUrl || '';

        materialDetailsList.push({
          id: m.id,
          itemCode: m.itemCode || m.id,
          name: matLabel,
          rawName: m.name,
          category: m.category || (isYarnSlot ? 'YARN' : ''),
          brand: m.brand || (isYarnSlot ? 'Yarn Store' : ''),
          color: m.color,
          packets: effectivePkts,
          stock: m.stock,
          quantity: itemSlotQty > 0 ? itemSlotQty : (Number(m.stock) || 0),
          unit: m.unit || (isYarnSlot ? 'CONE' : 'Pcs'),
          poNumber: m.poNumber,
          imageUrl: resolvedImage,
          fullMaterial: m,
          isYarn: Boolean(m.isYarn)
        });
        if (m.poNumber && m.poNumber !== 'N/A') poNumbers.push(m.poNumber);
        lotNumbers.push(isYarnSlot ? `${m.itemCode || m.id}` : `Lot #${m.itemCode || m.id}`);
      });

      matchedCaptures.forEach(c => {
        totalWeightKg += Number(c.netWeightKg) || 0;
        if (c.storeIncharge && !storeIncharges.includes(c.storeIncharge)) {
          storeIncharges.push(c.storeIncharge);
        }
        if (c.capturedAt) {
          lastUpdated = new Date(c.capturedAt).toLocaleString('en-GB');
        }
      });

      if (partialConesCount > 0) {
        if (totalQty === 0) {
          totalQty = partialConesCount;
          unit = 'CONE';
        }
        if (currentPackets === 0) {
          currentPackets = Math.min(capacity, partialConesCount);
        }
      }

      let status = 'Empty';
      if (currentPackets >= capacity && capacity > 0) {
        status = 'Occupied';
      } else if (currentPackets > 0 || partialConesCount > 0) {
        status = 'Picking';
      } else {
        status = 'Empty';
      }

      result.push({
        id: slot.id || codeKey,
        code,
        rack: shortRack || code,
        warehouse,
        capacity,
        currentPackets,
        status,
        qty: totalQty,
        unit,
        imageUrl: materialDetailsList[0]?.imageUrl || '',
        materialName: materialDetailsList.map(m => m.name).join(', ') || (partialConesCount > 0 ? `${partialConesCount} Partial Cones (Ware In)` : 'Empty Slot'),
        materialDetailsList,
        matchedMaterials: matchedMaterialsEntries.map(e => e.material),
        partialConesList: matchedPartialReturns,
        partialConesCount,
        hasPartialCones: partialConesCount > 0,
        poNumber: poNumbers[0] || (matchedMaterialsEntries[0]?.material?.poNumber || (matchedPartialReturns[0]?.return_no || 'N/A')),
        lotNumber: lotNumbers[0] || (matchedPartialReturns[0]?.cone_item_code || 'N/A'),
        weight: totalWeightKg > 0 ? `${totalWeightKg.toFixed(1)} kg` : (totalQty > 0 ? `${totalQty} ${formatItemUnit(unit, totalQty)}` : '0 kg'),
        storeIncharge: storeIncharges[0] || 'Store Team',
        lastUpdated: lastUpdated || (matchedPartialReturns[0] ? 'Recent Return' : 'Active')
      });
    });

    return result.sort((a, b) =>
      (a.warehouse || '').localeCompare(b.warehouse || '', undefined, { numeric: true, sensitivity: 'base' }) ||
      (a.code || '').localeCompare(b.code || '', undefined, { numeric: true, sensitivity: 'base' })
    );
  }, [racks, dbLocations, dbMaterials, materials, captures, coneMaterials, coneReturns]);

  // Extract unique warehouses
  const warehouses = useMemo(() => {
    const list = [...new Set(locations.map(r => r.warehouse).filter(Boolean))];
    if (list.length === 0) return ['All'];
    return ['All', ...list];
  }, [locations]);

  // Stats Card Calculations
  const stats = useMemo(() => {
    const total = locations.length;
    const occupied = locations.filter(loc => loc.status === 'Occupied').length;
    const empty = locations.filter(loc => loc.status === 'Empty').length;
    const picking = locations.filter(loc => loc.status === 'Picking').length;
    const totalPackets = locations.reduce((sum, l) => sum + l.currentPackets, 0);
    const totalCapacity = locations.reduce((sum, l) => sum + l.capacity, 0);
    const totalPieces = locations.reduce((sum, l) => sum + l.qty, 0);
    const overallPct = totalCapacity > 0 ? Math.round((totalPackets / totalCapacity) * 100) : 0;

    return {
      total,
      occupied,
      empty,
      picking,
      totalPackets,
      totalCapacity,
      totalPieces,
      overallPct
    };
  }, [locations]);

  const handleCardClick = (loc) => {
    setSelectedLocation(loc);
    setIsDrawerOpen(true);
  };

  const handleResetFilters = () => {
    setSearchQuery('');
    setSelectedWarehouse('All');
    setSelectedStatus('All');
  };

  // Open Add modal prefilled for a specific hall
  const handleOpenAddModal = (presetHall = '') => {
    setAddError('');
    if (presetHall && presetHall !== 'All') {
      setWhName(presetHall);
    } else if (warehouses.length > 1 && warehouses[1] !== 'All') {
      setWhName(warehouses[1]);
    } else {
      setWhName(warehouses.find(w => w !== 'All') || 'Main Store');
    }
    setCustomWhName('');
    setRackName('');
    setCapacity(20);
    setIsAddModalOpen(true);
  };

  // Helper to deduplicate repeated labels (e.g. "rfd — rfd (Shade: white) (white) (white)")
  const cleanMaterialTitle = (rawName, color = '') => {
    if (!rawName) return '';
    let str = String(rawName).trim();
    // 1. Remove duplicate symmetric prefix across dash: e.g. "rfd — rfd (Shade: white)" -> "rfd (Shade: white)"
    str = str.replace(/^([a-zA-Z0-9_\s]+)\s*[-—–]\s*\1\b/i, '$1');
    const dashParts = str.split(/\s*[-—–]\s*/);
    if (dashParts.length === 2 && dashParts[0].trim().toLowerCase() === dashParts[1].trim().toLowerCase()) {
      str = dashParts[0].trim();
    }
    // 2. Remove consecutive duplicate parenthesized expressions: e.g. "(white) (white)" -> "(white)"
    str = str.replace(/(\([^)]+\))\s*(?:\1\s*)+/gi, '$1 ');
    // 3. If "(Shade: <val>)" is present, remove redundant "(<val>)"
    const shadeMatch = str.match(/\(Shade:\s*([^)]+)\)/i);
    if (shadeMatch) {
      const shadeVal = shadeMatch[1].trim();
      const duplicateParen = new RegExp(`\\(${shadeVal}\\)`, 'gi');
      str = str.replace(duplicateParen, '');
    }
    // 4. Handle color parameter
    if (color && color !== 'Default') {
      const colorRegex = new RegExp(`\\(${color}\\)`, 'gi');
      const matches = str.match(colorRegex) || [];
      if (matches.length > 1) {
        str = str.replace(colorRegex, '').trim();
        str = `${str} (${color})`;
      } else if (matches.length === 0 && !new RegExp(`shade:\\s*${color}`, 'i').test(str)) {
        str = `${str} (${color})`;
      }
    }
    return str.replace(/\s+/g, ' ').trim();
  };

  // Open Transfer Modal
  const handleOpenTransferModal = (location = null, specificMaterial = null) => {
    setTransferError('');
    setTransferSuccess('');

    let srcCode = location ? location.code : '';
    let targetLocObj = location;

    if (!srcCode) {
      const firstWithMats = locations.find(l => l.materialDetailsList && l.materialDetailsList.length > 0);
      srcCode = firstWithMats ? firstWithMats.code : (locations[0]?.code || '');
      targetLocObj = firstWithMats || locations[0] || null;
    }

    setTransferSourceLoc(srcCode);

    const mat = specificMaterial || (targetLocObj && targetLocObj.materialDetailsList && targetLocObj.materialDetailsList[0]) || null;
    setTransferMaterial(mat);
    setTransferPkts(mat ? (Number(mat.packets) || 1) : 1);

    // Pick first different location in the SAME warehouse category (Yarn Store vs Main Store/Halls)
    const isYarn = Boolean(mat?.isYarn || mat?.category === 'YARN' || (srcCode && srcCode.toLowerCase().includes('yarn')));
    const compatibleLocs = locations.filter(l => isYarn ? l.warehouse === 'Yarn Store' : l.warehouse !== 'Yarn Store');
    const otherLoc = compatibleLocs.find(l => l.code !== srcCode) || locations.find(l => l.code !== srcCode);
    setTransferTargetLoc(otherLoc ? otherLoc.code : '');
    setIsDrawerOpen(false);
    setIsTransferModalOpen(true);
  };

  // Handle Changing Source Location inside Transfer Modal
  const handleTransferSourceChange = (newSourceCode) => {
    setTransferSourceLoc(newSourceCode);
    setTransferError('');
    const locObj = locations.find(l => l.code === newSourceCode) ||
      locations.find(l => l.code.toLowerCase().trim() === (newSourceCode || '').toLowerCase().trim()) ||
      locations.find(l => isLocMatch(l.code, newSourceCode));

    const firstMat = locObj && locObj.materialDetailsList && locObj.materialDetailsList.length > 0 ? locObj.materialDetailsList[0] : null;
    setTransferMaterial(firstMat);
    setTransferPkts(firstMat ? (Number(firstMat.packets) || 1) : 1);

    const isYarn = Boolean(firstMat?.isYarn || firstMat?.category === 'YARN' || (newSourceCode && newSourceCode.toLowerCase().includes('yarn')));
    const compatibleLocs = locations.filter(l => isYarn ? l.warehouse === 'Yarn Store' : l.warehouse !== 'Yarn Store');

    const isCurrentTargetCompatible = compatibleLocs.some(l => l.code.toLowerCase().trim() === (transferTargetLoc || '').toLowerCase().trim());
    if (!isCurrentTargetCompatible || transferTargetLoc.toLowerCase().trim() === (newSourceCode || '').toLowerCase().trim()) {
      const other = compatibleLocs.find(l => l.code.toLowerCase().trim() !== (newSourceCode || '').toLowerCase().trim());
      setTransferTargetLoc(other ? other.code : '');
    }
  };

  // Robust Quick Transfer Submission
  const handleQuickTransferSubmit = async (e) => {
    e.preventDefault();
    setTransferError('');
    setTransferSuccess('');

    if (!transferSourceLoc) {
      setTransferError('Please select a source warehouse location.');
      return;
    }
    if (!transferTargetLoc) {
      setTransferError('Please select a destination warehouse rack.');
      return;
    }
    if (transferTargetLoc.toLowerCase().trim() === transferSourceLoc.toLowerCase().trim()) {
      setTransferError('Destination rack must be different from source rack.');
      return;
    }
    const qtyToMove = parseInt(transferPkts, 10) || 1;
    if (qtyToMove <= 0) {
      setTransferError('Please enter a valid quantity.');
      return;
    }

    // Resolve target material object from live materials
    const allMats = (dbMaterials && dbMaterials.length > 0) ? dbMaterials : materials;
    const currentSourceObj = locations.find(l => l.code === transferSourceLoc) ||
      locations.find(l => l.code.toLowerCase().trim() === (transferSourceLoc || '').toLowerCase().trim()) ||
      locations.find(l => isLocMatch(l.code, transferSourceLoc));
    const sourceMaterials = currentSourceObj?.materialDetailsList || [];
    const activeMat = (transferMaterial && sourceMaterials.some(m => String(m.id) === String(transferMaterial.id)))
      ? transferMaterial
      : (sourceMaterials[0] || transferMaterial);

    if (!activeMat) {
      setTransferError('No material selected for transfer.');
      return;
    }

    const isYarn = Boolean(activeMat?.isYarn || activeMat?.category === 'YARN' || (transferSourceLoc && transferSourceLoc.toLowerCase().includes('yarn')));

    // ── Dedicated Yarn Store Transfer ──
    if (isYarn) {
      try {
        setIsTransferSubmitting(true);
        setTransferError('');
        const coneCode = activeMat.itemCode || String(activeMat.id || '').replace(/^cone-/, '');
        const targetCanon = canonicalizeLocation(transferTargetLoc.trim(), 'Yarn Store');

        const coneRes = await fetch(`${getBackendUrl()}/api/cone/transfer`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            cone_item_code: coneCode,
            from_location: canonicalizeLocation(transferSourceLoc, 'Yarn Store'),
            to_location: targetCanon,
            quantity: qtyToMove,
            material_name: activeMat.name,
            operator: currentUser?.name || 'Warehouse Store Team'
          })
        });

        const coneData = await coneRes.json();
        if (!coneRes.ok || !coneData.success) {
          throw new Error(coneData.error || 'Failed to transfer yarn material');
        }

        setTransferSuccess(`Successfully transferred ${qtyToMove} Cones of ${cleanMaterialTitle(activeMat.name, activeMat.color)} to ${targetCanon}!`);
        await fetchLiveLocations(false);
        setTimeout(() => {
          setIsTransferModalOpen(false);
          setTransferSuccess('');
        }, 1500);
      } catch (err) {
        setTransferError(err.message || 'Error transferring yarn material');
      } finally {
        setIsTransferSubmitting(false);
      }
      return;
    }

    // ── General Accessories Transfer ──
    const targetMatId = activeMat ? (activeMat.id || activeMat.materialCode) : null;
    let matObj = allMats.find(m => String(m.id).toLowerCase() === String(targetMatId).toLowerCase()) || (activeMat && activeMat.fullMaterial);

    if (!matObj && activeMat?.name) {
      matObj = allMats.find(m => m.name.toLowerCase() === activeMat.name.toLowerCase());
    }

    if (!matObj) {
      setTransferError('Selected material could not be resolved from database.');
      return;
    }

    try {
      setIsTransferSubmitting(true);
      setTransferError('');

      const currentLocStr = String(matObj.location || '').trim();
      const totalPkts = Math.max(1, Number(matObj.packets) || 1);

      // 1. Parse current allocations into normalized groups
      const parts = currentLocStr ? currentLocStr.split(',') : [transferSourceLoc];
      let groups = [];

      parts.forEach(part => {
        const trimmed = part.trim();
        if (!trimmed) return;
        const match = trimmed.match(/^(.+?)\s*\(\s*(\d+)\s*pkts?\s*\)$/i);
        if (match) {
          groups.push({
            location: canonicalizeLocation(match[1].trim(), 'Main Store'),
            count: parseInt(match[2], 10) || 1
          });
        } else {
          groups.push({
            location: canonicalizeLocation(trimmed, 'Main Store'),
            count: totalPkts
          });
        }
      });

      if (groups.length === 0) {
        groups.push({ location: canonicalizeLocation(transferSourceLoc, 'Main Store'), count: totalPkts });
      }

      // Deduplicate groups by canonical match if previously duplicated
      const mergedGroups = [];
      groups.forEach(g => {
        const existing = mergedGroups.find(m => isLocMatch(m.location, g.location));
        if (existing) {
          existing.count += g.count;
        } else {
          mergedGroups.push({ ...g });
        }
      });
      groups = mergedGroups;

      // 2. Deduct from source group
      let sourceIndex = groups.findIndex(g => isLocMatch(g.location, transferSourceLoc));
      if (sourceIndex === -1 && groups.length === 1) {
        sourceIndex = 0;
      }

      if (sourceIndex !== -1) {
        const availableAtSource = groups[sourceIndex].count;
        const deduct = Math.min(availableAtSource, qtyToMove);
        groups[sourceIndex].count -= deduct;
      }

      // Filter out 0 count groups - removes source rack completely when emptied!
      groups = groups.filter(g => g.count > 0);

      // 3. Add to destination group
      const targetCanon = canonicalizeLocation(transferTargetLoc.trim(), 'Main Store');
      const destIndex = groups.findIndex(g => isLocMatch(g.location, targetCanon));
      if (destIndex !== -1) {
        groups[destIndex].count += qtyToMove;
      } else {
        groups.push({ location: targetCanon, count: qtyToMove });
      }

      // If only 1 group remains, ensure count equals material's total packets
      if (groups.length === 1) {
        groups[0].count = totalPkts;
      }

      // 4. Serialize back
      let newLocationSummary = 'Main Store';
      if (groups.length === 1) {
        newLocationSummary = groups[0].count === 1 ? groups[0].location : `${groups[0].location} (${groups[0].count} Pkts)`;
      } else if (groups.length > 1) {
        newLocationSummary = groups.map(g => `${g.location} (${g.count} Pkts)`).join(', ');
      }

      // 5. Send PUT request to update material's location in backend
      const updatedMaterial = {
        ...matObj,
        location: newLocationSummary
      };

      const putRes = await fetch(`${getBackendUrl()}/api/materials/${matObj.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedMaterial)
      });

      if (!putRes.ok) {
        const errData = await putRes.json().catch(() => ({}));
        throw new Error(errData.error || 'Failed to update material location on server');
      }

      // 6. Post transfer log to API
      await fetch(`${getBackendUrl()}/api/transfers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          materialCode: matObj.id,
          materialName: matObj.name,
          fromLocation: canonicalizeLocation(transferSourceLoc, 'Main Store'),
          toLocation: targetCanon,
          quantity: qtyToMove,
          transferType: 'packet',
          operator: currentUser?.name || 'Warehouse Store Team'
        })
      }).catch(err => console.warn('Transfer log error:', err));

      // 7. Update parent & local state immediately & refetch live data
      if (typeof onUpdateMaterial === 'function') {
        onUpdateMaterial(updatedMaterial);
      }

      setDbMaterials(prev => {
        return (prev || []).map(m => String(m.id) === String(matObj.id) ? updatedMaterial : m);
      });

      setSelectedLocation(prev => {
        if (!prev) return null;
        const updatedList = (prev.materialDetailsList || [])
          .map(m => {
            if (String(m.id) === String(matObj.id)) {
              const rem = (m.packets || 1) - qtyToMove;
              return rem > 0 ? { ...m, packets: rem } : null;
            }
            return m;
          })
          .filter(Boolean);
        return {
          ...prev,
          materialDetailsList: updatedList,
          currentPackets: Math.max(0, prev.currentPackets - qtyToMove)
        };
      });

      setTransferSuccess(`Successfully transferred ${qtyToMove} Pkts of ${matObj.name} to ${targetCanon}!`);
      await fetchLiveLocations(false);
      setTimeout(() => {
        setIsTransferModalOpen(false);
        setIsDrawerOpen(false);
        setSelectedLocation(null);
        setTransferSuccess('');
      }, 1500);
    } catch (err) {
      setTransferError(err.message || 'Transfer failed');
    } finally {
      setIsTransferSubmitting(false);
    }
  };

  // Add Location Submit Handler
  const handleAddLocationSubmit = async (e) => {
    e.preventDefault();
    const targetWh = whName === '__CUSTOM__' ? customWhName.trim() : whName.trim();
    const finalWh = targetWh || 'Hall 1';

    const cleanRack = rackName.trim();
    if (!cleanRack) {
      setAddError('Please enter a Rack / Shelf / Bin name (e.g. "Rack 1", "Section A").');
      return;
    }

    const capNum = parseInt(capacity, 10) > 0 ? parseInt(capacity, 10) : 20;
    const fullCode = cleanRack.toLowerCase().includes(finalWh.toLowerCase())
      ? cleanRack
      : `${finalWh} - ${cleanRack}`;

    if (locations.some(l => l.code.toLowerCase() === fullCode.toLowerCase())) {
      setAddError(`Location "${fullCode}" already exists in the warehouse layout!`);
      return;
    }

    try {
      setIsSubmitting(true);
      setAddError('');
      const res = await fetch(`${getBackendUrl()}/api/warehouse-locations`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          warehouse: finalWh,
          code: fullCode,
          capacity: capNum
        })
      });

      if (res.ok) {
        await fetchLiveLocations();
        setIsAddModalOpen(false);
        setRackName('');
        setCustomWhName('');
      } else {
        const errData = await res.json();
        setAddError(errData.error || 'Failed to save warehouse location');
      }
    } catch (err) {
      setAddError('Server connection error: ' + err.message);
    } finally {
      setIsSubmitting(false);
    }
  };

  const filteredLocations = useMemo(() => {
    const query = searchQuery ? searchQuery.trim().toLowerCase() : '';
    const isWhAll = selectedWarehouse === 'All';
    const isStatusAll = selectedStatus === 'All';

    if (!query && isWhAll && isStatusAll) {
      return locations;
    }

    return locations.filter(loc => {
      if (!isWhAll && loc.warehouse !== selectedWarehouse) return false;
      if (!isStatusAll && loc.status !== selectedStatus) return false;
      if (!query) return true;

      return (
        (loc.code && loc.code.toLowerCase().includes(query)) ||
        (loc.rack && loc.rack.toLowerCase().includes(query)) ||
        (loc.materialName && loc.materialName.toLowerCase().includes(query)) ||
        (loc.warehouse && loc.warehouse.toLowerCase().includes(query)) ||
        (loc.status && loc.status.toLowerCase().includes(query)) ||
        (loc.poNumber && loc.poNumber.toLowerCase().includes(query)) ||
        (loc.lotNumber && loc.lotNumber.toLowerCase().includes(query)) ||
        (Array.isArray(loc.materialDetailsList) && loc.materialDetailsList.some(item =>
          (item.name && item.name.toLowerCase().includes(query)) ||
          (item.category && item.category.toLowerCase().includes(query)) ||
          (item.poNumber && item.poNumber.toLowerCase().includes(query)) ||
          (item.itemCode && String(item.itemCode).toLowerCase().includes(query)) ||
          (item.id && String(item.id).toLowerCase().includes(query))
        ))
      );
    });
  }, [locations, searchQuery, selectedWarehouse, selectedStatus]);

  // Group filtered locations by Warehouse / Hall
  const groupedByWarehouse = useMemo(() => {
    const groups = {};
    filteredLocations.forEach(loc => {
      const wh = loc.warehouse || 'Main Store';
      if (!groups[wh]) groups[wh] = [];
      groups[wh].push(loc);
    });
    return groups;
  }, [filteredLocations]);

  const getStatusColor = (status) => {
    switch (status) {
      case 'Empty': return '#10B981'; // Emerald Green
      case 'Occupied': return '#6366F1'; // Indigo
      case 'Picking': return '#8B5CF6'; // Violet / Purple
      case 'Reserved': return '#F59E0B'; // Amber
      default: return '#64748B';
    }
  };

  const getStatusBadge = (status, currentPackets, capacity) => {
    const pct = capacity > 0 ? Math.round((currentPackets / capacity) * 100) : 0;
    switch (status) {
      case 'Empty':
        return {
          label: 'Free (0%)',
          bg: '#ecfdf5',
          color: '#059669',
          border: '#a7f3d0',
          dot: '#10b981',
          accentGradient: 'linear-gradient(135deg, #10b981, #059669)'
        };
      case 'Occupied':
        return {
          label: `Full (${pct}%)`,
          bg: '#eef2ff',
          color: '#4338ca',
          border: '#c7d2fe',
          dot: '#6366f1',
          accentGradient: 'linear-gradient(135deg, #6366f1, #4f46e5)'
        };
      case 'Picking':
        return {
          label: `In Use (${pct}%)`,
          bg: '#f5f3ff',
          color: '#7c3aed',
          border: '#ddd6fe',
          dot: '#8b5cf6',
          accentGradient: 'linear-gradient(135deg, #8b5cf6, #6d28d9)'
        };
      default:
        return {
          label: status,
          bg: '#f1f5f9',
          color: '#475569',
          border: '#cbd5e1',
          dot: '#64748b',
          accentGradient: 'linear-gradient(135deg, #64748b, #475569)'
        };
    }
  };

  const availableHallsList = useMemo(() => {
    const existing = [...new Set([...(halls || []), ...warehouses.filter(w => w !== 'All')])];
    return existing.length > 0 ? existing : (halls && halls.length > 0 ? halls : ['Main Store']);
  }, [halls, warehouses]);

  return (
    <div className="animate-fade" style={{ paddingBottom: '80px', fontFamily: "'Outfit', 'Inter', sans-serif" }}>

      {/* ── Top Header & Hero Command Bar ───────────────────────────────── */}
      <div style={{
        background: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 60%, #0f172a 100%)',
        borderRadius: '20px',
        padding: '24px 28px',
        color: '#ffffff',
        marginBottom: '24px',
        boxShadow: '0 12px 32px -4px rgba(15, 23, 42, 0.35)',
        position: 'relative',
        overflow: 'hidden',
        border: '1px solid rgba(255, 255, 255, 0.1)'
      }}>
        {/* Subtle decorative glow orb */}
        <div style={{
          position: 'absolute',
          top: '-60px',
          right: '-40px',
          width: '280px',
          height: '280px',
          borderRadius: '50%',
          background: 'radial-gradient(circle, rgba(99, 102, 241, 0.25) 0%, rgba(99, 102, 241, 0) 70%)',
          pointerEvents: 'none'
        }} />

        <div style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '20px',
          position: 'relative',
          zIndex: 1
        }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px' }}>
              <span style={{
                backgroundColor: 'rgba(99, 102, 241, 0.25)',
                color: '#a5b4fc',
                padding: '4px 12px',
                borderRadius: '20px',
                fontSize: '11px',
                fontWeight: '700',
                textTransform: 'uppercase',
                letterSpacing: '0.08em',
                display: 'inline-flex',
                alignItems: 'center',
                gap: '6px',
                border: '1px solid rgba(165, 180, 252, 0.3)'
              }}>
                <Warehouse size={13} />
                Live WMS Floor Matrix
              </span>
              <span style={{ fontSize: '13px', color: '#94a3b8', fontWeight: '500' }}>
                • {warehouses.filter(w => w !== 'All').length} Active Halls & Zones
              </span>
            </div>

            <h2 style={{
              fontSize: '26px',
              fontWeight: '800',
              margin: '0 0 6px 0',
              letterSpacing: '-0.02em',
              color: '#ffffff',
              display: 'flex',
              alignItems: 'center',
              gap: '10px'
            }}>
              Warehouse Storage & Rack Matrix
            </h2>
            <p style={{ margin: 0, fontSize: '13px', color: '#94a3b8', maxWidth: '560px' }}>
              Visual multi-hall rack layout, storage allocation, and real-time inventory tracking.
            </p>
          </div>

          {/* Quick Hero Actions & Stock Summary */}
          <div style={{ display: 'flex', gap: '12px', alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{
              display: 'flex',
              alignItems: 'center',
              gap: '12px',
              backgroundColor: 'rgba(255, 255, 255, 0.08)',
              backdropFilter: 'blur(10px)',
              padding: '9px 16px',
              borderRadius: '12px',
              border: '1px solid rgba(255, 255, 255, 0.12)'
            }}>
              <Box size={18} color="#a5b4fc" />
              <div>
                <div style={{ fontSize: '10px', textTransform: 'uppercase', color: '#94a3b8', fontWeight: '700', letterSpacing: '0.5px' }}>Total Active Stock</div>
                <div style={{ fontSize: '15px', fontWeight: '800', color: '#ffffff' }}>
                  {stats.totalPackets} <span style={{ fontSize: '12px', color: '#cbd5e1', fontWeight: '600' }}>Pkts</span> <span style={{ fontSize: '11px', color: '#94a3b8', fontWeight: '500' }}>({stats.totalPieces.toLocaleString()} Pcs)</span>
                </div>
              </div>
            </div>

            <button
              onClick={() => handleOpenTransferModal()}
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.12)',
                color: '#ffffff',
                border: '1px solid rgba(255, 255, 255, 0.2)',
                padding: '10px 16px',
                borderRadius: '12px',
                fontSize: '13px',
                fontWeight: '700',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                transition: 'all 0.2s'
              }}
              title="Quickly transfer material between racks"
              onMouseEnter={(e) => {
                e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.2)';
              }}
              onMouseLeave={(e) => {
                e.currentTarget.style.backgroundColor = 'rgba(255, 255, 255, 0.12)';
              }}
            >
              <ArrowLeftRight size={15} />
              Stock Transfer
            </button>

            {canAddRacks && (
              <button
                onClick={() => handleOpenAddModal()}
                style={{
                  backgroundColor: '#4f46e5',
                  backgroundImage: 'linear-gradient(135deg, #6366f1 0%, #4f46e5 100%)',
                  color: '#ffffff',
                  border: 'none',
                  padding: '10px 18px',
                  borderRadius: '12px',
                  fontSize: '13px',
                  fontWeight: '700',
                  cursor: 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '8px',
                  boxShadow: '0 4px 14px rgba(99, 102, 241, 0.4)',
                  transition: 'all 0.2s cubic-bezier(0.4, 0, 0.2, 1)'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'translateY(-2px)';
                  e.currentTarget.style.boxShadow = '0 6px 20px rgba(99, 102, 241, 0.55)';
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'translateY(0)';
                  e.currentTarget.style.boxShadow = '0 4px 14px rgba(99, 102, 241, 0.4)';
                }}
              >
                <Plus size={16} strokeWidth={2.5} />
                Add Warehouse Rack / Hall
              </button>
            )}

            <button
              onClick={() => fetchLiveLocations(true)}
              style={{
                backgroundColor: 'rgba(255, 255, 255, 0.08)',
                color: '#ffffff',
                border: '1px solid rgba(255, 255, 255, 0.15)',
                width: '38px',
                height: '38px',
                borderRadius: '12px',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                cursor: 'pointer',
                transition: 'all 0.2s'
              }}
              title="Refresh warehouse data"
            >
              <RefreshCw size={15} className={loading ? 'animate-spin' : ''} />
            </button>
          </div>
        </div>
      </div>

      {/* ── Metric Snapshot KPI Cards ───────────────────────────────────── */}
      <div style={{
        display: 'grid',
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
        gap: '16px',
        marginBottom: '24px'
      }}>
        {/* Total Racks */}
        <div
          onClick={() => setSelectedStatus('All')}
          className="panel"
          style={{
            padding: '18px 20px',
            margin: 0,
            cursor: 'pointer',
            border: selectedStatus === 'All' ? '2px solid #6366f1' : '1.5px solid var(--border-color)',
            background: selectedStatus === 'All' ? 'rgba(99, 102, 241, 0.04)' : 'var(--bg-secondary)',
            borderRadius: '16px',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.03)',
            transition: 'all 0.2s ease'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Total Configured Racks
              </div>
              <div style={{ fontSize: '28px', fontWeight: '800', color: 'var(--text-main)', marginTop: '4px' }}>
                {stats.total}
              </div>
            </div>
            <div style={{ padding: '10px', backgroundColor: '#e0e7ff', color: '#4f46e5', borderRadius: '12px' }}>
              <Database size={20} />
            </div>
          </div>
          <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '10px', display: 'flex', alignItems: 'center', gap: '6px' }}>
            <span>Capacity: <strong>{stats.totalCapacity} Pkts</strong></span>
            <span>•</span>
            <span><strong>{stats.totalPieces.toLocaleString()} Pcs</strong></span>
          </div>
        </div>

        {/* Available / Free */}
        <div
          onClick={() => setSelectedStatus('Empty')}
          className="panel"
          style={{
            padding: '18px 20px',
            margin: 0,
            cursor: 'pointer',
            border: selectedStatus === 'Empty' ? '2px solid #10b981' : '1.5px solid var(--border-color)',
            background: selectedStatus === 'Empty' ? 'rgba(16, 185, 129, 0.04)' : 'var(--bg-secondary)',
            borderRadius: '16px',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.03)',
            transition: 'all 0.2s ease'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Available Free Slots
              </div>
              <div style={{ fontSize: '28px', fontWeight: '800', color: '#10b981', marginTop: '4px' }}>
                {stats.empty}
              </div>
            </div>
            <div style={{ padding: '10px', backgroundColor: '#ecfdf5', color: '#10b981', borderRadius: '12px' }}>
              <CheckCircle size={20} />
            </div>
          </div>
          <div style={{ fontSize: '11px', color: '#10b981', marginTop: '10px', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#10b981' }}></span>
            Ready for incoming stock
          </div>
        </div>

        {/* In Use / Picking */}
        <div
          onClick={() => setSelectedStatus('Picking')}
          className="panel"
          style={{
            padding: '18px 20px',
            margin: 0,
            cursor: 'pointer',
            border: selectedStatus === 'Picking' ? '2px solid #8b5cf6' : '1.5px solid var(--border-color)',
            background: selectedStatus === 'Picking' ? 'rgba(139, 92, 246, 0.04)' : 'var(--bg-secondary)',
            borderRadius: '16px',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.03)',
            transition: 'all 0.2s ease'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                In-Use / Partial
              </div>
              <div style={{ fontSize: '28px', fontWeight: '800', color: '#8b5cf6', marginTop: '4px' }}>
                {stats.picking}
              </div>
            </div>
            <div style={{ padding: '10px', backgroundColor: '#f5f3ff', color: '#8b5cf6', borderRadius: '12px' }}>
              <Package size={20} />
            </div>
          </div>
          <div style={{ fontSize: '11px', color: '#8b5cf6', marginTop: '10px', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#8b5cf6' }}></span>
            Active storage bays
          </div>
        </div>

        {/* Full Occupied */}
        <div
          onClick={() => setSelectedStatus('Occupied')}
          className="panel"
          style={{
            padding: '18px 20px',
            margin: 0,
            cursor: 'pointer',
            border: selectedStatus === 'Occupied' ? '2px solid #6366f1' : '1.5px solid var(--border-color)',
            background: selectedStatus === 'Occupied' ? 'rgba(99, 102, 241, 0.04)' : 'var(--bg-secondary)',
            borderRadius: '16px',
            boxShadow: '0 4px 12px rgba(0, 0, 0, 0.03)',
            transition: 'all 0.2s ease'
          }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
            <div>
              <div style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-muted)', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Fully Occupied
              </div>
              <div style={{ fontSize: '28px', fontWeight: '800', color: '#4f46e5', marginTop: '4px' }}>
                {stats.occupied}
              </div>
            </div>
            <div style={{ padding: '10px', backgroundColor: '#e0e7ff', color: '#4f46e5', borderRadius: '12px' }}>
              <Layers size={20} />
            </div>
          </div>
          <div style={{ fontSize: '11px', color: '#6366f1', marginTop: '10px', fontWeight: '600', display: 'flex', alignItems: 'center', gap: '4px' }}>
            <span style={{ width: '6px', height: '6px', borderRadius: '50%', backgroundColor: '#6366f1' }}></span>
            Occupied storage slots
          </div>
        </div>
      </div>

      {/* ── Filters & View Switcher Bar ─────────────────────────────────── */}
      <div className="panel" style={{ marginBottom: '24px', padding: '14px 20px', borderRadius: '16px' }}>
        <div style={{ display: 'flex', gap: '16px', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'space-between' }}>

          {/* Search and Filters */}
          <div style={{ display: 'flex', gap: '12px', flexWrap: 'wrap', alignItems: 'center', flex: 1, minWidth: '320px' }}>

            {/* Search Input */}
            <div style={{ position: 'relative', width: '280px' }}>
              <Search size={16} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: '#94a3b8' }} />
              <input
                type="text"
                placeholder="Search location code, rack, material..."
                className="form-input"
                style={{ paddingLeft: '38px', height: '40px', fontSize: '13px', borderRadius: '10px' }}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              {searchQuery && (
                <button
                  onClick={() => setSearchQuery('')}
                  style={{ position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)', background: 'transparent', border: 'none', color: '#94a3b8', cursor: 'pointer' }}
                >
                  <X size={14} />
                </button>
              )}
            </div>

            {/* Warehouse Filter */}
            <div style={{ position: 'relative' }}>
              <select
                className="form-input"
                style={{ height: '40px', paddingRight: '34px', fontSize: '13px', minWidth: '170px', cursor: 'pointer', borderRadius: '10px', fontWeight: '600' }}
                value={selectedWarehouse}
                onChange={(e) => setSelectedWarehouse(e.target.value)}
              >
                {warehouses.map(w => (
                  <option key={w} value={w}>{w === 'All' ? '🏢 All Warehouses & Halls' : `🏢 ${w}`}</option>
                ))}
              </select>
              <ChevronDown size={14} style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: '#64748b' }} />
            </div>

            {/* Status Filter */}
            <div style={{ position: 'relative' }}>
              <select
                className="form-input"
                style={{ height: '40px', paddingRight: '34px', fontSize: '13px', minWidth: '160px', cursor: 'pointer', borderRadius: '10px', fontWeight: '600' }}
                value={selectedStatus}
                onChange={(e) => setSelectedStatus(e.target.value)}
              >
                <option value="All">All Statuses ({stats.total})</option>
                <option value="Empty">🟢 Free Available ({stats.empty})</option>
                <option value="Picking">🟣 In-Use / Picking ({stats.picking})</option>
                <option value="Occupied">🔵 Fully Occupied ({stats.occupied})</option>
              </select>
              <ChevronDown size={14} style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)', pointerEvents: 'none', color: '#64748b' }} />
            </div>

            {(searchQuery || selectedWarehouse !== 'All' || selectedStatus !== 'All') && (
              <button
                onClick={handleResetFilters}
                className="btn btn-secondary"
                style={{ height: '40px', padding: '0 14px', fontSize: '12px', display: 'flex', alignItems: 'center', gap: '6px', borderRadius: '10px', fontWeight: '600' }}
              >
                <RefreshCw size={13} />
                Reset
              </button>
            )}
          </div>

          {/* View Mode Toggle Buttons */}
          <div style={{
            display: 'flex',
            backgroundColor: 'var(--bg-secondary)',
            padding: '4px',
            borderRadius: '12px',
            border: '1.5px solid var(--border-color)',
            gap: '4px'
          }}>
            <button
              onClick={() => setViewMode('zone_layout')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 14px',
                borderRadius: '8px',
                border: 'none',
                fontSize: '12px',
                fontWeight: '700',
                cursor: 'pointer',
                backgroundColor: viewMode === 'zone_layout' ? '#4f46e5' : 'transparent',
                color: viewMode === 'zone_layout' ? '#ffffff' : 'var(--text-muted)',
                boxShadow: viewMode === 'zone_layout' ? '0 2px 8px rgba(79, 70, 229, 0.35)' : 'none',
                transition: 'all 0.15s ease'
              }}
            >
              <Warehouse size={14} />
              Hall Zones
            </button>

            <button
              onClick={() => setViewMode('grid')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 14px',
                borderRadius: '8px',
                border: 'none',
                fontSize: '12px',
                fontWeight: '700',
                cursor: 'pointer',
                backgroundColor: viewMode === 'grid' ? '#4f46e5' : 'transparent',
                color: viewMode === 'grid' ? '#ffffff' : 'var(--text-muted)',
                boxShadow: viewMode === 'grid' ? '0 2px 8px rgba(79, 70, 229, 0.35)' : 'none',
                transition: 'all 0.15s ease'
              }}
            >
              <LayoutGrid size={14} />
              Matrix Grid
            </button>

            <button
              onClick={() => setViewMode('table')}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '6px',
                padding: '7px 14px',
                borderRadius: '8px',
                border: 'none',
                fontSize: '12px',
                fontWeight: '700',
                cursor: 'pointer',
                backgroundColor: viewMode === 'table' ? '#4f46e5' : 'transparent',
                color: viewMode === 'table' ? '#ffffff' : 'var(--text-muted)',
                boxShadow: viewMode === 'table' ? '0 2px 8px rgba(79, 70, 229, 0.35)' : 'none',
                transition: 'all 0.15s ease'
              }}
            >
              <List size={14} />
              Table View
            </button>
          </div>

        </div>
      </div>

      {/* ── Main Layout Visualization Content ────────────────────────────── */}
      {filteredLocations.length > 0 ? (
        <>
          {/* VIEW 1: Hall Sections View (Grouped by Hall with Visual Header & 3D Rack Cards) */}
          {viewMode === 'zone_layout' && (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '30px' }}>
              {Object.entries(groupedByWarehouse).map(([whNameKey, whLocations]) => {
                const totalWhCapacity = whLocations.reduce((s, l) => s + l.capacity, 0);
                const totalWhPackets = whLocations.reduce((s, l) => s + l.currentPackets, 0);
                const totalWhPieces = whLocations.reduce((s, l) => s + l.qty, 0);
                const whUtilPct = totalWhCapacity > 0 ? Math.round((totalWhPackets / totalWhCapacity) * 100) : 0;
                const isHallOverloaded = whUtilPct > 100;
                const overfillCount = Math.max(0, totalWhPackets - totalWhCapacity);

                return (
                  <div
                    key={whNameKey}
                    className="panel"
                    style={{
                      borderRadius: '20px',
                      padding: '24px 26px',
                      border: isHallOverloaded ? '1.5px solid rgba(225, 29, 72, 0.35)' : '1.5px solid var(--border-color)',
                      boxShadow: '0 8px 24px rgba(0, 0, 0, 0.04)',
                      background: 'var(--bg-secondary)',
                      position: 'relative'
                    }}
                  >
                    {/* Hall Section Header */}
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      flexWrap: 'wrap',
                      gap: '16px',
                      paddingBottom: '20px',
                      borderBottom: '1px solid var(--border-color)',
                      marginBottom: '22px'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
                        <div style={{
                          width: '48px',
                          height: '48px',
                          borderRadius: '14px',
                          background: isHallOverloaded
                            ? 'linear-gradient(135deg, #ffe4e6 0%, #fecdd3 100%)'
                            : 'linear-gradient(135deg, #e0e7ff 0%, #ede9fe 100%)',
                          color: isHallOverloaded ? '#e11d48' : '#4f46e5',
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          boxShadow: '0 4px 10px rgba(0,0,0,0.05)'
                        }}>
                          <Warehouse size={24} />
                        </div>
                        <div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                            <h3 style={{ fontSize: '20px', fontWeight: '800', margin: 0, color: 'var(--text-main)', letterSpacing: '-0.01em' }}>
                              {whNameKey}
                            </h3>
                            <span style={{
                              fontSize: '11px',
                              fontWeight: '700',
                              padding: '3px 10px',
                              borderRadius: '20px',
                              backgroundColor: 'rgba(99, 102, 241, 0.1)',
                              color: '#4f46e5',
                              border: '1px solid rgba(99, 102, 241, 0.2)'
                            }}>
                              {whLocations.length} Racks
                            </span>
                            {isHallOverloaded && (
                              <span style={{
                                fontSize: '11px',
                                fontWeight: '700',
                                padding: '3px 10px',
                                borderRadius: '20px',
                                backgroundColor: '#fff1f2',
                                color: '#e11d48',
                                border: '1px solid #fecdd3',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px'
                              }}>
                                <AlertTriangle size={12} />
                                Over capacity (+{overfillCount} Pkts)
                              </span>
                            )}
                          </div>

                          <div style={{ fontSize: '13px', color: 'var(--text-muted)', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span>Storage Load: <strong>{totalWhPackets} / {totalWhCapacity} {whNameKey === 'Yarn Store' ? 'Cones' : 'Packets'}</strong> ({whUtilPct}%)</span>
                            <span>•</span>
                            <span><strong>{totalWhPieces.toLocaleString()}</strong> {whNameKey === 'Yarn Store' ? 'Total Cones' : 'Total Pieces'}</span>
                          </div>
                        </div>
                      </div>

                      {/* Right Hall Actions & Load Gauge */}
                      <div style={{ display: 'flex', alignItems: 'center', gap: '16px', flexWrap: 'wrap' }}>
                        {/* Smooth Progress Bar for Hall */}
                        <div style={{ width: '180px', display: 'flex', flexDirection: 'column', gap: '5px' }}>
                          <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', fontWeight: '700', color: 'var(--text-muted)' }}>
                            <span>Total Load</span>
                            <span style={{ color: isHallOverloaded ? '#e11d48' : whUtilPct > 80 ? '#f59e0b' : '#10b981', fontWeight: '800' }}>
                              {whUtilPct}%
                            </span>
                          </div>
                          <div style={{ width: '100%', height: '8px', backgroundColor: '#e2e8f0', borderRadius: '4px', overflow: 'hidden' }}>
                            <div style={{
                              width: `${Math.min(100, whUtilPct)}%`,
                              height: '100%',
                              background: isHallOverloaded
                                ? 'linear-gradient(90deg, #f43f5e, #be123c)'
                                : whUtilPct > 80
                                  ? 'linear-gradient(90deg, #f59e0b, #d97706)'
                                  : 'linear-gradient(90deg, #10b981, #059669)',
                              borderRadius: '4px',
                              transition: 'width 0.5s cubic-bezier(0.4, 0, 0.2, 1)'
                            }} />
                          </div>
                        </div>

                        {canAddRacks && (
                          <button
                            onClick={() => handleOpenAddModal(whNameKey)}
                            style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: '6px',
                              fontSize: '12px',
                              fontWeight: '700',
                              padding: '8px 14px',
                              borderRadius: '10px',
                              border: '1.5px solid #4f46e5',
                              backgroundColor: 'rgba(79, 70, 229, 0.06)',
                              color: '#4f46e5',
                              cursor: 'pointer',
                              transition: 'all 0.15s ease'
                            }}
                            onMouseEnter={(e) => {
                              e.currentTarget.style.backgroundColor = '#4f46e5';
                              e.currentTarget.style.color = '#ffffff';
                            }}
                            onMouseLeave={(e) => {
                              e.currentTarget.style.backgroundColor = 'rgba(79, 70, 229, 0.06)';
                              e.currentTarget.style.color = '#4f46e5';
                            }}
                          >
                            <Plus size={15} />
                            Add Rack to {whNameKey}
                          </button>
                        )}
                      </div>
                    </div>

                    {/* Cards Grid for this Hall */}
                    <div style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))',
                      gap: '18px'
                    }}>
                      {whLocations.map((loc) => {
                        const badge = getStatusBadge(loc.status, loc.currentPackets, loc.capacity);
                        const utilPct = loc.capacity > 0 ? Math.round((loc.currentPackets / loc.capacity) * 100) : 0;

                        return (
                          <div
                            key={loc.code}
                            className="warehouse-rack-card"
                            onClick={() => handleCardClick(loc)}
                            style={{
                              backgroundColor: 'var(--bg-secondary)',
                              border: loc.status === 'Picking'
                                ? '1.5px solid rgba(139, 92, 246, 0.35)'
                                : '1.5px solid var(--border-color)',
                              borderRadius: '16px',
                              padding: '18px',
                              cursor: 'pointer',
                              position: 'relative',
                              display: 'flex',
                              flexDirection: 'column',
                              gap: '12px',
                              boxShadow: '0 2px 8px rgba(0,0,0,0.03)',
                              overflow: 'hidden'
                            }}
                          >
                            {/* Top Accent Strip */}
                            <div style={{
                              position: 'absolute',
                              top: 0,
                              left: 0,
                              right: 0,
                              height: '4px',
                              background: badge.accentGradient
                            }} />

                            {/* Card Top Row: Title & Status Badge */}
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', paddingTop: '2px' }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                <div style={{
                                  width: '36px',
                                  height: '36px',
                                  borderRadius: '10px',
                                  backgroundColor: loc.status === 'Empty' ? '#ecfdf5' : '#f5f3ff',
                                  color: loc.status === 'Empty' ? '#10b981' : '#7c3aed',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  fontWeight: '800'
                                }}>
                                  <Grid size={18} />
                                </div>
                                <div>
                                  <div style={{ fontSize: '17px', fontWeight: '800', color: 'var(--text-main)', letterSpacing: '-0.01em' }}>
                                    {loc.rack}
                                  </div>
                                  <div style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: '600' }}>
                                    {loc.code}
                                  </div>
                                </div>
                              </div>

                              <span style={{
                                fontSize: '11px',
                                fontWeight: '700',
                                padding: '3px 9px',
                                borderRadius: '20px',
                                backgroundColor: badge.bg,
                                color: badge.color,
                                border: `1px solid ${badge.border}`,
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '5px'
                              }}>
                                <span style={{
                                  width: '6px',
                                  height: '6px',
                                  borderRadius: '50%',
                                  backgroundColor: badge.dot
                                }} />
                                {badge.label}
                              </span>
                            </div>

                            {/* Visual Multi-Shelf Level Preview (Simulated 4-Tier Rack Shelf) */}
                            <div style={{
                              display: 'grid',
                              gridTemplateColumns: 'repeat(4, 1fr)',
                              gap: '4px',
                              padding: '6px',
                              backgroundColor: 'rgba(0, 0, 0, 0.03)',
                              borderRadius: '8px',
                              border: '1px solid var(--border-color)'
                            }} title={`Visual Rack Bay Slots (Stored ${loc.currentPackets} of ${loc.capacity} Pkts)`}>
                              {[0, 1, 2, 3].map((slotIdx) => {
                                const slotCapacityQuarter = loc.capacity / 4;
                                const filledInSlot = Math.min(slotCapacityQuarter, Math.max(0, loc.currentPackets - (slotIdx * slotCapacityQuarter)));
                                const slotFillRatio = slotCapacityQuarter > 0 ? (filledInSlot / slotCapacityQuarter) : 0;

                                return (
                                  <div
                                    key={slotIdx}
                                    style={{
                                      height: '8px',
                                      borderRadius: '4px',
                                      backgroundColor: slotFillRatio > 0
                                        ? (loc.status === 'Picking' ? '#8b5cf6' : '#6366f1')
                                        : '#e2e8f0',
                                      opacity: slotFillRatio > 0 ? (0.6 + (slotFillRatio * 0.4)) : 0.4,
                                      transition: 'all 0.3s ease'
                                    }}
                                  />
                                );
                              })}
                            </div>

                            {/* Stored Content Preview Section */}
                            <div style={{
                              backgroundColor: 'var(--bg-primary)',
                              padding: '12px 14px',
                              borderRadius: '12px',
                              minHeight: '54px',
                              display: 'flex',
                              flexDirection: 'column',
                              justifyContent: 'center',
                              border: '1px solid var(--border-color)'
                            }}>
                              {loc.status !== 'Empty' ? (
                                <div>
                                  <div style={{ fontSize: '14px', fontWeight: '800', color: 'var(--text-main)', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                    <Box size={16} style={{ color: '#4f46e5' }} />
                                    <span>{loc.qty.toLocaleString()} {formatItemUnit(loc.unit, loc.qty)}</span>
                                    {loc.weight && loc.weight !== '0 kg' && (
                                      <span style={{ fontSize: '11px', color: 'var(--text-muted)', fontWeight: '600', marginLeft: 'auto' }}>
                                        ⚖️ {loc.weight}
                                      </span>
                                    )}
                                  </div>
                                  <div style={{
                                    fontSize: '11px',
                                    color: 'var(--text-muted)',
                                    marginTop: '4px',
                                    whiteSpace: 'nowrap',
                                    overflow: 'hidden',
                                    textOverflow: 'ellipsis',
                                    fontWeight: '500'
                                  }}>
                                    {loc.materialName}
                                  </div>
                                  {loc.hasPartialCones && (
                                    <div style={{
                                      marginTop: '6px',
                                      display: 'inline-flex',
                                      alignItems: 'center',
                                      gap: '5px',
                                      padding: '3px 8px',
                                      borderRadius: '6px',
                                      backgroundColor: '#fffbeb',
                                      border: '1px solid #fde68a',
                                      color: '#b45309',
                                      fontSize: '11px',
                                      fontWeight: '800'
                                    }}>
                                      <span>🟡</span>
                                      <span>Partial Cone: {loc.partialConesCount} Pcs (Ware In)</span>
                                    </div>
                                  )}
                                </div>
                              ) : (
                                <div style={{ fontSize: '12px', color: '#10b981', fontWeight: '700', display: 'flex', alignItems: 'center', gap: '6px' }}>
                                  <CheckCircle size={15} />
                                  <span>Slot Free • Ready for Putaway</span>
                                </div>
                              )}
                            </div>

                            {/* Bottom Utilization Progress Bar */}
                            <div style={{ marginTop: 'auto', paddingTop: '2px' }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--text-muted)', marginBottom: '5px', fontWeight: '700' }}>
                                <span>Utilization</span>
                                <span>
                                  <strong style={{ color: 'var(--text-main)', fontSize: '12px' }}>{loc.currentPackets}</strong>
                                  <span style={{ color: 'var(--text-muted)' }}> / {loc.capacity} Pkts</span>
                                </span>
                              </div>
                              <div style={{ width: '100%', height: '8px', backgroundColor: '#e2e8f0', borderRadius: '4px', overflow: 'hidden' }}>
                                <div style={{
                                  width: `${Math.min(100, utilPct)}%`,
                                  height: '100%',
                                  background: badge.accentGradient,
                                  borderRadius: '4px',
                                  transition: 'width 0.4s ease'
                                }} />
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>
          )}

          {/* VIEW 2: Flat Compact Grid Matrix View */}
          {viewMode === 'grid' && (
            <div className="panel" style={{ borderRadius: '20px', padding: '24px' }}>
              <div style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(230px, 1fr))',
                gap: '16px'
              }}>
                {filteredLocations.map((loc) => {
                  const badge = getStatusBadge(loc.status, loc.currentPackets, loc.capacity);
                  const utilPct = loc.capacity > 0 ? Math.round((loc.currentPackets / loc.capacity) * 100) : 0;

                  return (
                    <div
                      key={loc.code}
                      className="warehouse-matrix-card"
                      onClick={() => handleCardClick(loc)}
                      style={{
                        backgroundColor: 'var(--bg-secondary)',
                        border: '1.5px solid var(--border-color)',
                        borderRadius: '14px',
                        padding: '16px',
                        cursor: 'pointer',
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '10px',
                        position: 'relative',
                        overflow: 'hidden'
                      }}
                    >
                      <div style={{
                        position: 'absolute',
                        top: 0,
                        left: 0,
                        right: 0,
                        height: '3px',
                        background: badge.accentGradient
                      }} />

                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start' }}>
                        <div>
                          <div style={{ fontSize: '10px', fontWeight: '800', color: '#4f46e5', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                            {loc.warehouse}
                          </div>
                          <div style={{ fontSize: '16px', fontWeight: '800', color: 'var(--text-main)', marginTop: '2px' }}>
                            {loc.rack}
                          </div>
                        </div>
                        <span style={{
                          fontSize: '10px',
                          fontWeight: '700',
                          padding: '2px 7px',
                          borderRadius: '12px',
                          backgroundColor: badge.bg,
                          color: badge.color,
                          border: `1px solid ${badge.border}`
                        }}>
                          {badge.label}
                        </span>
                      </div>

                      <div style={{ fontSize: '12px', color: 'var(--text-muted)', fontWeight: '600', minHeight: '20px' }}>
                        {loc.status !== 'Empty' ? (
                          <div>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '6px', color: 'var(--text-main)', fontWeight: '700' }}>
                              <Box size={14} color="#4f46e5" />
                              <span>{loc.qty.toLocaleString()} {formatItemUnit(loc.unit, loc.qty)}</span>
                            </div>
                            {loc.hasPartialCones && (
                              <div style={{
                                marginTop: '4px',
                                display: 'inline-flex',
                                alignItems: 'center',
                                gap: '4px',
                                padding: '2px 6px',
                                borderRadius: '4px',
                                backgroundColor: '#fffbeb',
                                border: '1px solid #fde68a',
                                color: '#b45309',
                                fontSize: '10.5px',
                                fontWeight: '800'
                              }}>
                                <span>🟡 Partial: {loc.partialConesCount} Pcs</span>
                              </div>
                            )}
                          </div>
                        ) : (
                          <span style={{ color: '#10b981' }}>Free Slot</span>
                        )}
                      </div>

                      <div style={{ marginTop: 'auto', paddingTop: '2px' }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: 'var(--text-muted)', marginBottom: '4px', fontWeight: '700' }}>
                          <span>{loc.currentPackets} / {loc.capacity} Pkts</span>
                          <span style={{ color: badge.color }}>{utilPct}%</span>
                        </div>
                        <div style={{ width: '100%', height: '6px', backgroundColor: '#e2e8f0', borderRadius: '3px', overflow: 'hidden' }}>
                          <div style={{ width: `${Math.min(100, utilPct)}%`, height: '100%', background: badge.accentGradient, borderRadius: '3px' }} />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          {/* VIEW 3: Table List View */}
          {viewMode === 'table' && (
            <div className="panel" style={{ borderRadius: '20px', padding: 0, overflow: 'hidden' }}>
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse', textAlign: 'left', fontSize: '13px' }}>
                  <thead>
                    <tr style={{ backgroundColor: 'var(--bg-primary)', borderBottom: '1px solid var(--border-color)', color: 'var(--text-muted)', fontWeight: '700', fontSize: '11px', textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                      <th style={{ padding: '16px 22px' }}>Location Code</th>
                      <th style={{ padding: '16px 18px' }}>Warehouse / Hall</th>
                      <th style={{ padding: '16px 18px' }}>Status</th>
                      <th style={{ padding: '16px 18px' }}>Stored Material</th>
                      <th style={{ padding: '16px 18px' }}>Quantity</th>
                      <th style={{ padding: '16px 18px' }}>Packet Capacity</th>
                      <th style={{ padding: '16px 22px', textAlign: 'right' }}>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredLocations.map((loc) => {
                      const badge = getStatusBadge(loc.status, loc.currentPackets, loc.capacity);
                      return (
                        <tr
                          key={loc.code}
                          onClick={() => handleCardClick(loc)}
                          style={{ borderBottom: '1px solid var(--border-color)', cursor: 'pointer', transition: 'background-color 0.15s' }}
                          onMouseEnter={(e) => e.currentTarget.style.backgroundColor = 'var(--bg-primary)'}
                          onMouseLeave={(e) => e.currentTarget.style.backgroundColor = 'transparent'}
                        >
                          <td style={{ padding: '15px 22px', fontWeight: '800', color: 'var(--text-main)' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                              <Grid size={15} color="#4f46e5" />
                              <span>{loc.code}</span>
                            </div>
                          </td>
                          <td style={{ padding: '15px 18px', color: 'var(--text-muted)', fontWeight: '600' }}>
                            {loc.warehouse}
                          </td>
                          <td style={{ padding: '15px 18px' }}>
                            <span style={{
                              fontSize: '11px',
                              fontWeight: '700',
                              padding: '3px 9px',
                              borderRadius: '12px',
                              backgroundColor: badge.bg,
                              color: badge.color,
                              border: `1px solid ${badge.border}`
                            }}>
                              {badge.label}
                            </span>
                          </td>
                          <td style={{ padding: '15px 18px', color: 'var(--text-main)', fontWeight: '500', maxWidth: '260px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                            <div>{loc.materialName}</div>
                            {loc.hasPartialCones && (
                              <span style={{ display: 'inline-block', marginTop: '3px', fontSize: '10.5px', color: '#b45309', backgroundColor: '#fffbeb', border: '1px solid #fde68a', padding: '1px 6px', borderRadius: '4px', fontWeight: '800' }}>
                                🟡 {loc.partialConesCount} Partial Cones (Ware In)
                              </span>
                            )}
                          </td>
                          <td style={{ padding: '15px 18px', fontWeight: '800', color: 'var(--text-main)' }}>
                            {loc.qty > 0 ? `${loc.qty.toLocaleString()} ${formatItemUnit(loc.unit, loc.qty)}` : '-'}
                          </td>
                          <td style={{ padding: '15px 18px' }}>
                            <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                              <span><strong>{loc.currentPackets}</strong> / {loc.capacity} Pkts</span>
                              <div style={{ width: '70px', height: '6px', backgroundColor: '#e2e8f0', borderRadius: '3px', overflow: 'hidden' }}>
                                <div style={{
                                  width: `${Math.min(100, Math.round((loc.currentPackets / loc.capacity) * 100))}%`,
                                  height: '100%',
                                  background: badge.accentGradient
                                }} />
                              </div>
                            </div>
                          </td>
                          <td style={{ padding: '15px 22px', textAlign: 'right' }}>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                handleCardClick(loc);
                              }}
                              className="btn btn-secondary btn-sm"
                              style={{ padding: '5px 12px', fontSize: '12px', fontWeight: '700', borderRadius: '8px' }}
                            >
                              Inspect
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </div>
          )}
        </>
      ) : (
        /* Empty State */
        <div style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          justifyContent: 'center',
          padding: '70px 20px',
          color: 'var(--text-muted)',
          textAlign: 'center',
          backgroundColor: 'var(--bg-secondary)',
          borderRadius: '20px',
          border: '2px dashed var(--border-color)',
          boxShadow: '0 4px 16px rgba(0,0,0,0.02)'
        }}>
          {loading && locations.length === 0 ? (
            <>
              <div style={{
                width: '72px',
                height: '72px',
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #e0e7ff 0%, #ede9fe 100%)',
                color: '#4f46e5',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                margin: '0 auto 18px'
              }}>
                <RefreshCw size={32} className="animate-spin" />
              </div>
              <h4 style={{ fontSize: '19px', fontWeight: '800', color: 'var(--text-main)', margin: '0 0 8px 0' }}>
                Loading Warehouse Locations...
              </h4>
              <p style={{ fontSize: '13px', color: 'var(--text-muted)', margin: 0 }}>
                Fetching live rack slots and accessory inventory from database...
              </p>
            </>
          ) : (
            <>
              <div style={{
                width: '80px',
                height: '80px',
                borderRadius: '50%',
                background: 'linear-gradient(135deg, #e0e7ff 0%, #ede9fe 100%)',
                color: '#4f46e5',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                marginBottom: '18px'
              }}>
                <Warehouse size={40} />
              </div>
              <h4 style={{ fontSize: '20px', fontWeight: '800', color: 'var(--text-main)', margin: '0 0 8px 0' }}>
                {locations.length === 0 ? 'No Warehouse Locations Added' : 'No Locations Found Matching Filter'}
              </h4>
              <p style={{ fontSize: '13px', color: 'var(--text-muted)', maxWidth: '460px', margin: '0 0 24px 0', lineHeight: 1.6 }}>
                {locations.length === 0
                  ? 'Organize your physical inventory across halls and aisles. Add single racks or use the bulk rack generator.'
                  : 'Try clearing your search query or reset filters to see all available storage slots.'}
              </p>
              {locations.length === 0 ? (
                <button
                  onClick={() => handleOpenAddModal()}
                  style={{
                    backgroundColor: '#4f46e5',
                    color: '#ffffff',
                    border: 'none',
                    padding: '12px 26px',
                    fontSize: '14px',
                    fontWeight: '700',
                    borderRadius: '12px',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '8px',
                    cursor: 'pointer',
                    boxShadow: '0 4px 14px rgba(79, 70, 229, 0.4)'
                  }}
                >
                  <Plus size={18} />
                  Add Your First Warehouse Location
                </button>
              ) : (
                <button
                  onClick={handleResetFilters}
                  className="btn btn-secondary"
                  style={{ padding: '10px 24px', fontSize: '13px', borderRadius: '10px', fontWeight: '700' }}
                >
                  Reset Filters
                </button>
              )}
            </>
          )}
        </div>
      )}

      {/* ── Add Location Modal (Single / Bulk Generator) ──────────────────── */}
      <AnimatePresence>
        {isAddModalOpen && (
          <div
            className="modal-overlay"
            style={{
              zIndex: 20000,
              backgroundColor: 'rgba(15, 23, 42, 0.75)',
              backdropFilter: 'blur(6px)',
              WebkitBackdropFilter: 'blur(6px)',
              position: 'fixed',
              top: 0,
              left: 0,
              right: 0,
              bottom: 0,
              overflowY: 'auto',
              display: 'flex',
              alignItems: 'flex-start',
              justifyContent: 'center',
              padding: '24px 16px'
            }}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.95, y: 15 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.95, y: 15 }}
              className="modal-content"
              style={{
                maxWidth: '540px',
                width: '100%',
                margin: 'auto',
                borderRadius: '20px',
                padding: '28px',
                backgroundColor: '#ffffff',
                color: '#0f172a',
                boxShadow: '0 25px 60px -10px rgba(0,0,0,0.5)',
                border: '1px solid #e2e8f0',
                position: 'relative',
                zIndex: 20001
              }}
            >
              {/* Modal Header */}
              <div className="modal-header" style={{ paddingBottom: '16px', borderBottom: '1px solid #e2e8f0', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <h3 className="modal-title" style={{ fontSize: '20px', fontWeight: '800', display: 'flex', alignItems: 'center', gap: '8px', color: '#0f172a', margin: 0 }}>
                    <Plus size={22} color="#4f46e5" />
                    Configure Warehouse Locations
                  </h3>
                  <div style={{ fontSize: '12px', color: '#64748b', marginTop: '3px' }}>
                    Add a new rack / storage bay to the warehouse layout.
                  </div>
                </div>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => setIsAddModalOpen(false)}
                  style={{ borderRadius: '50%', width: '32px', height: '32px', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                >
                  <X size={16} />
                </button>
              </div>

              <form onSubmit={handleAddLocationSubmit} style={{ marginTop: '18px' }}>
                {addError && (
                  <div style={{
                    padding: '10px 14px',
                    backgroundColor: '#fee2e2',
                    color: '#b91c1c',
                    borderRadius: '10px',
                    fontSize: '13px',
                    marginBottom: '16px',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '8px'
                  }}>
                    <AlertTriangle size={16} />
                    <span>{addError}</span>
                  </div>
                )}

                {/* Warehouse / Hall Selection */}
                <div className="form-group" style={{ marginBottom: '16px' }}>
                  <label className="form-label" style={{ fontWeight: '700', fontSize: '13px', display: 'flex', justifyContent: 'space-between', marginBottom: '8px', color: '#0f172a' }}>
                    <span>Target Warehouse / Hall *</span>
                    <span style={{ fontSize: '11px', color: '#64748b' }}>Location grouping</span>
                  </label>

                  {/* Preset Quick Chips */}
                  <div style={{ display: 'flex', gap: '8px', flexWrap: 'wrap', marginBottom: '8px' }}>
                    {availableHallsList.map(h => (
                      <button
                        key={h}
                        type="button"
                        onClick={() => setWhName(h)}
                        style={{
                          padding: '5px 12px',
                          borderRadius: '8px',
                          fontSize: '12px',
                          fontWeight: '700',
                          border: whName === h ? '1.5px solid #4f46e5' : '1px solid #cbd5e1',
                          backgroundColor: whName === h ? 'rgba(79, 70, 229, 0.1)' : '#f8fafc',
                          color: whName === h ? '#4f46e5' : '#334155',
                          cursor: 'pointer',
                          transition: 'all 0.15s'
                        }}
                      >
                        {h}
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={() => setWhName('__CUSTOM__')}
                      style={{
                        padding: '5px 12px',
                        borderRadius: '8px',
                        fontSize: '12px',
                        fontWeight: '700',
                        border: whName === '__CUSTOM__' ? '1.5px solid #4f46e5' : '1px dashed #cbd5e1',
                        backgroundColor: whName === '__CUSTOM__' ? 'rgba(79, 70, 229, 0.1)' : 'transparent',
                        color: whName === '__CUSTOM__' ? '#4f46e5' : '#64748b',
                        cursor: 'pointer'
                      }}
                    >
                      + Custom Hall
                    </button>
                  </div>

                  {whName === '__CUSTOM__' && (
                    <input
                      type="text"
                      className="form-input"
                      placeholder="e.g. Building B, Main Godown, Section 2"
                      value={customWhName}
                      onChange={(e) => setCustomWhName(e.target.value)}
                      required
                      autoFocus
                      style={{ marginTop: '8px', borderRadius: '10px', backgroundColor: '#ffffff', color: '#0f172a', border: '1.5px solid #cbd5e1' }}
                    />
                  )}
                </div>

                {/* Rack / Shelf Name */}
                <div className="form-group" style={{ marginBottom: '16px' }}>
                  <label className="form-label" style={{ fontWeight: '700', fontSize: '13px', marginBottom: '6px', color: '#0f172a' }}>
                    Rack / Shelf / Bin Name *
                  </label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. Rack 1, Shelf A, Bin 101, Row 3"
                    value={rackName}
                    onChange={(e) => setRackName(e.target.value)}
                    required
                    style={{ borderRadius: '10px', backgroundColor: '#ffffff', color: '#0f172a', border: '1.5px solid #cbd5e1' }}
                  />

                  {/* Common Quick Fill Helper */}
                  <div style={{ display: 'flex', gap: '6px', marginTop: '8px', alignItems: 'center' }}>
                    <span style={{ fontSize: '11px', color: '#64748b' }}>Quick picks:</span>
                    {['Rack 1', 'Rack 2', 'Shelf A', 'Shelf B', 'Bin 101'].map(tag => (
                      <span
                        key={tag}
                        onClick={() => setRackName(tag)}
                        style={{
                          fontSize: '11px',
                          backgroundColor: '#f1f5f9',
                          color: '#475569',
                          padding: '3px 8px',
                          borderRadius: '6px',
                          cursor: 'pointer',
                          border: '1px solid #cbd5e1',
                          fontWeight: '600'
                        }}
                      >
                        {tag}
                      </span>
                    ))}
                  </div>
                </div>

                {/* Storage Capacity */}
                <div className="form-group" style={{ marginBottom: '20px' }}>
                  <label className="form-label" style={{ fontWeight: '700', fontSize: '13px', display: 'flex', justifyContent: 'space-between', marginBottom: '6px', color: '#0f172a' }}>
                    <span>Default Storage Capacity (Packets)</span>
                    <span style={{ color: '#4f46e5', fontWeight: '800' }}>{capacity} Packets</span>
                  </label>

                  <div style={{ display: 'flex', gap: '12px', alignItems: 'center' }}>
                    <input
                      type="range"
                      min="1"
                      max="100"
                      value={capacity}
                      onChange={(e) => setCapacity(Number(e.target.value) || 20)}
                      style={{ flex: 1, cursor: 'pointer' }}
                    />
                    <input
                      type="number"
                      min="1"
                      max="500"
                      className="form-input"
                      style={{ width: '85px', textAlign: 'center', fontWeight: '800', borderRadius: '10px', backgroundColor: '#ffffff', color: '#0f172a', border: '1.5px solid #cbd5e1' }}
                      value={capacity}
                      onChange={(e) => setCapacity(Number(e.target.value) || 20)}
                      required
                    />
                  </div>
                </div>

                {/* Live Location Code Preview */}
                <div style={{
                  padding: '12px 16px',
                  backgroundColor: '#f8fafc',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  marginBottom: '22px'
                }}>
                  <div style={{ fontSize: '10px', color: '#64748b', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.05em' }}>LIVE LOCATION IDENTIFIER</div>
                  <div style={{ fontSize: '15px', fontWeight: '800', color: '#4f46e5', marginTop: '2px' }}>
                    {whName === '__CUSTOM__' ? (customWhName || 'Warehouse') : whName} - {rackName || 'Rack Name'}
                  </div>
                </div>

                <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', borderTop: '1px solid #e2e8f0', paddingTop: '18px' }}>
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => setIsAddModalOpen(false)}
                    style={{ padding: '9px 18px', borderRadius: '10px', fontWeight: '600' }}
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px',
                      padding: '9px 22px',
                      borderRadius: '10px',
                      fontWeight: '700',
                      backgroundColor: '#4f46e5',
                      color: '#ffffff',
                      border: 'none',
                      cursor: 'pointer',
                      boxShadow: '0 4px 12px rgba(79, 70, 229, 0.35)'
                    }}
                  >
                    <Plus size={16} />
                    {isSubmitting ? 'Saving...' : 'Save Location'}
                  </button>
                </div>
              </form>
            </motion.div>
          </div>
        )}
      </AnimatePresence>

      {/* ── Quick Stock Transfer Modal (High z-index 20000) ────────────────── */}
      {isTransferModalOpen && (() => {
          const currentSourceObj = locations.find(l => l.code === transferSourceLoc) ||
            locations.find(l => l.code.toLowerCase().trim() === (transferSourceLoc || '').toLowerCase().trim()) ||
            locations.find(l => isLocMatch(l.code, transferSourceLoc));
          const sourceMaterials = currentSourceObj?.materialDetailsList || [];
          const activeMaterial = (transferMaterial && sourceMaterials.some(m => String(m.id) === String(transferMaterial.id)))
            ? transferMaterial
            : (sourceMaterials[0] || null);

          const isYarn = Boolean(
            activeMaterial?.isYarn ||
            activeMaterial?.category === 'YARN' ||
            (transferSourceLoc && transferSourceLoc.toLowerCase().includes('yarn'))
          );

          // Units & bounds
          const maxQty = activeMaterial ? (Number(activeMaterial.packets || activeMaterial.stock) || 1) : 1;
          const currentQty = Math.min(Math.max(1, Number(transferPkts) || 1), maxQty);
          const remainingAfter = Math.max(0, maxQty - currentQty);

          const unitSingular = isYarn ? 'Cone' : 'Packet';
          const unitPlural = isYarn ? 'Cones' : 'Packets';
          const unitShort = isYarn ? 'Cone' : 'Pkt';
          const unitShortPlural = isYarn ? 'Cones' : 'Pkts';

          // Strictly separate Yarn Store destinations from Main Store / Hall destinations
          const destinationSlots = locations.filter(l => isYarn ? l.warehouse === 'Yarn Store' : l.warehouse !== 'Yarn Store');

          return createPortal(
            <div
              onClick={(e) => {
                if (e.target === e.currentTarget) setIsTransferModalOpen(false);
              }}
              style={{
                zIndex: 999999,
                backgroundColor: 'rgba(15, 23, 42, 0.72)',
                backdropFilter: 'blur(6px)',
                WebkitBackdropFilter: 'blur(6px)',
                position: 'fixed',
                inset: 0,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '16px'
              }}
            >
              <motion.div
                initial={{ opacity: 0, scale: 0.96, y: 12 }}
                animate={{ opacity: 1, scale: 1, y: 0 }}
                exit={{ opacity: 0, scale: 0.96, y: 12 }}
                style={{
                  maxWidth: '560px',
                  width: '100%',
                  maxHeight: 'calc(100vh - 32px)',
                  display: 'flex',
                  flexDirection: 'column',
                  overflow: 'hidden',
                  borderRadius: '18px',
                  backgroundColor: '#ffffff',
                  color: '#0f172a',
                  boxShadow: '0 25px 60px -10px rgba(0,0,0,0.5)',
                  border: '1px solid #e2e8f0',
                  position: 'relative'
                }}
              >
                {/* Sticky Modal Header */}
                <div style={{
                  flexShrink: 0,
                  padding: '16px 22px',
                  borderBottom: '1px solid #e2e8f0',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  backgroundColor: '#ffffff'
                }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                    <div style={{
                      width: '36px',
                      height: '36px',
                      borderRadius: '10px',
                      background: 'linear-gradient(135deg, #4f46e5, #7c3aed)',
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      boxShadow: '0 4px 10px rgba(79, 70, 229, 0.25)',
                      flexShrink: 0
                    }}>
                      <ArrowLeftRight size={18} color="#ffffff" />
                    </div>
                    <div>
                      <h3 style={{ fontSize: '17px', fontWeight: '800', color: '#0f172a', margin: 0, letterSpacing: '-0.02em' }}>
                        Transfer Material Stock
                      </h3>
                      <div style={{ fontSize: '11px', color: '#64748b', marginTop: '1px' }}>
                        Relocate inventory across warehouse racks seamlessly.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    className="btn btn-secondary btn-sm"
                    onClick={() => setIsTransferModalOpen(false)}
                    style={{ borderRadius: '50%', width: '30px', height: '30px', padding: 0, display: 'flex', alignItems: 'center', justifyContent: 'center' }}
                  >
                    <X size={15} />
                  </button>
                </div>

                <form
                  onSubmit={handleQuickTransferSubmit}
                  style={{
                    display: 'flex',
                    flexDirection: 'column',
                    flex: '1 1 auto',
                    minHeight: 0,
                    overflow: 'hidden'
                  }}
                >
                  <div style={{
                    flex: '1 1 auto',
                    overflowY: 'auto',
                    padding: '16px 22px',
                    WebkitOverflowScrolling: 'touch'
                  }}>
                  {transferError && (
                    <div style={{
                      padding: '8px 12px',
                      backgroundColor: '#fee2e2',
                      color: '#b91c1c',
                      borderRadius: '8px',
                      fontSize: '12px',
                      marginBottom: '10px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px'
                    }}>
                      <AlertTriangle size={15} />
                      <span>{transferError}</span>
                    </div>
                  )}

                  {transferSuccess && (
                    <div style={{
                      padding: '8px 12px',
                      backgroundColor: '#ecfdf5',
                      color: '#059669',
                      borderRadius: '8px',
                      fontSize: '12px',
                      marginBottom: '10px',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '8px'
                    }}>
                      <CheckCircle size={15} />
                      <span>{transferSuccess}</span>
                    </div>
                  )}

                  {/* Visual Movement Route Indicator Card */}
                  <div style={{
                    padding: '8px 12px',
                    background: 'linear-gradient(135deg, rgba(238, 242, 255, 0.9), rgba(243, 232, 255, 0.9))',
                    border: '1.5px solid #c7d2fe',
                    borderRadius: '12px',
                    marginBottom: '10px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '10px'
                  }}>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                        <span style={{ fontSize: '9px', color: '#6366f1', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                          SOURCE RACK
                        </span>
                        {isYarn && (
                          <span style={{ fontSize: '9px', fontWeight: '800', background: '#e0e7ff', color: '#4338ca', padding: '1px 5px', borderRadius: '4px' }}>
                            YARN STORE
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '13px', fontWeight: '800', color: '#1e1b4b', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: '1px' }}>
                        {transferSourceLoc || 'Select Source'}
                      </div>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', padding: '0 4px' }}>
                      <div style={{
                        fontSize: '10px',
                        fontWeight: '800',
                        color: '#4f46e5',
                        backgroundColor: '#ffffff',
                        padding: '2px 8px',
                        borderRadius: '20px',
                        boxShadow: '0 2px 4px rgba(79, 70, 229, 0.12)',
                        border: '1px solid rgba(79, 70, 229, 0.25)',
                        whiteSpace: 'nowrap'
                      }}>
                        {currentQty} {currentQty === 1 ? unitShort : unitShortPlural}
                      </div>
                      <ArrowRight size={14} color="#4f46e5" style={{ marginTop: '1px' }} />
                    </div>

                    <div style={{ flex: 1, minWidth: 0, textAlign: 'right' }}>
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'flex-end', gap: '6px' }}>
                        <span style={{ fontSize: '9px', color: '#6366f1', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                          DESTINATION
                        </span>
                        {isYarn && (
                          <span style={{ fontSize: '9px', fontWeight: '800', background: '#dbeafe', color: '#1d4ed8', padding: '1px 5px', borderRadius: '4px' }}>
                            YARN ONLY
                          </span>
                        )}
                      </div>
                      <div style={{ fontSize: '13px', fontWeight: '800', color: transferTargetLoc ? '#4338ca' : '#94a3b8', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap', marginTop: '1px' }}>
                        {transferTargetLoc || 'Select Destination'}
                      </div>
                    </div>
                  </div>

                  {/* 1. Source Location Selector */}
                  <div className="form-group" style={{ marginBottom: '10px' }}>
                    <label className="form-label" style={{ fontWeight: '700', fontSize: '11px', marginBottom: '4px', color: '#0f172a' }}>
                      Source Warehouse Rack *
                    </label>
                    <SearchableWarehouseSlotSelect
                      slots={locations}
                      value={transferSourceLoc}
                      onChange={handleTransferSourceChange}
                      placeholder="— Select Source Warehouse Rack —"
                      isSource={true}
                      required
                    />
                  </div>

                  {/* 2. Material Selection at Source */}
                  <div className="form-group" style={{ marginBottom: '10px' }}>
                    <label className="form-label" style={{ fontWeight: '700', fontSize: '11px', marginBottom: '4px', color: '#0f172a' }}>
                      Select Material to Relocate *
                    </label>
                    <select
                      className="form-input"
                      style={{ borderRadius: '8px', fontWeight: '600', backgroundColor: '#ffffff', color: '#0f172a', border: '1.5px solid #cbd5e1', fontSize: '12px', padding: '7px 10px' }}
                      value={activeMaterial ? activeMaterial.id : ''}
                      onChange={(e) => {
                        const m = sourceMaterials.find(item => String(item.id) === String(e.target.value));
                        if (m) {
                          setTransferMaterial(m);
                          setTransferPkts(Number(m.packets || m.stock) || 1);
                          const isMatYarn = Boolean(m.isYarn || m.category === 'YARN' || (transferSourceLoc && transferSourceLoc.toLowerCase().includes('yarn')));
                          const compLocs = locations.filter(l => isMatYarn ? l.warehouse === 'Yarn Store' : l.warehouse !== 'Yarn Store');
                          const isTargetValid = compLocs.some(l => l.code === transferTargetLoc && l.code !== transferSourceLoc);
                          if (!isTargetValid) {
                            const fallbackTarget = compLocs.find(l => l.code !== transferSourceLoc);
                            setTransferTargetLoc(fallbackTarget ? fallbackTarget.code : '');
                          }
                        }
                      }}
                      required
                    >
                      {sourceMaterials.length > 0 ? (
                        sourceMaterials.map((m) => {
                          const cat = m.category || m.fullMaterial?.category;
                          const mQty = Number(m.quantity !== undefined ? m.quantity : m.stock) || 0;
                          const isItemYarn = Boolean(m.isYarn || cat === 'YARN');
                          const mUnit = isItemYarn ? 'Cones' : formatItemUnit(m.unit || m.fullMaterial?.unit || 'Pcs', mQty);
                          const cleanedTitle = cleanMaterialTitle(m.name, m.color);
                          const availLabel = isItemYarn
                            ? `${m.packets || mQty} Cones Available`
                            : (mQty > 0 ? `${mQty.toLocaleString()} ${mUnit} (${m.packets || 1} Pkts)` : `${m.packets} Pkts Available`);
                          return (
                            <option key={m.id} value={m.id}>
                              {cat ? `[${cat.toUpperCase()}] ` : ''}{cleanedTitle} — {m.itemCode || m.id} {m.poNumber && m.poNumber !== 'N/A' ? `• PO: ${m.poNumber} ` : ''}• ({availLabel})
                            </option>
                          );
                        })
                      ) : (
                        <option value="">No materials found in {transferSourceLoc}</option>
                      )}
                    </select>

                    {/* Visual Material Identification Card with Photo */}
                    {activeMaterial && (
                      <div style={{
                        marginTop: '6px',
                        padding: '8px 12px',
                        borderRadius: '10px',
                        backgroundColor: '#f8fafc',
                        border: '1.5px solid #e2e8f0',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '10px'
                      }}>
                        {/* Material Photo Thumbnail or Category Icon */}
                        <div
                          onClick={() => {
                            const img = activeMaterial.imageUrl || activeMaterial.fullMaterial?.imageUrl;
                            if (img) setPreviewImage({ url: img, title: activeMaterial.name });
                          }}
                          style={{
                            width: '44px',
                            height: '44px',
                            borderRadius: '8px',
                            backgroundColor: '#ffffff',
                            border: '1.5px solid #cbd5e1',
                            overflow: 'hidden',
                            flexShrink: 0,
                            display: 'flex',
                            alignItems: 'center',
                            justifyContent: 'center',
                            cursor: (activeMaterial.imageUrl || activeMaterial.fullMaterial?.imageUrl) ? 'pointer' : 'default',
                            position: 'relative',
                            boxShadow: '0 1px 4px rgba(0,0,0,0.06)'
                          }}
                          title={(activeMaterial.imageUrl || activeMaterial.fullMaterial?.imageUrl) ? "Click to enlarge photo" : "No photo uploaded"}
                        >
                          {(activeMaterial.imageUrl || activeMaterial.fullMaterial?.imageUrl) ? (
                            <>
                              <img
                                src={activeMaterial.imageUrl || activeMaterial.fullMaterial?.imageUrl}
                                alt={activeMaterial.name}
                                style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                              />
                              <div style={{
                                position: 'absolute',
                                bottom: '1px',
                                right: '1px',
                                backgroundColor: 'rgba(0,0,0,0.65)',
                                color: '#ffffff',
                                borderRadius: '3px',
                                padding: '1px 3px',
                                fontSize: '7px',
                                fontWeight: '700'
                              }}>
                                🔍
                              </div>
                            </>
                          ) : (
                            <div style={{
                              width: '100%',
                              height: '100%',
                              display: 'flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              background: isYarn ? '#eff6ff' : '#f1f5f9'
                            }}>
                              {isYarn ? (
                                <span style={{ fontSize: '18px' }}>🧶</span>
                              ) : (
                                <Package size={20} color="#64748b" />
                              )}
                            </div>
                          )}
                        </div>

                        {/* Material Identity Details */}
                        <div style={{ flex: 1, minWidth: 0 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                            <span style={{ fontSize: '13px', fontWeight: '800', color: '#0f172a' }}>
                              {cleanMaterialTitle(activeMaterial.name, activeMaterial.color)}
                            </span>
                            {(activeMaterial.category || activeMaterial.fullMaterial?.category) && (
                              <span style={{
                                fontSize: '9px', fontWeight: '800', padding: '1px 5px', borderRadius: '4px',
                                backgroundColor: isYarn ? '#dbeafe' : '#e0e7ff',
                                color: isYarn ? '#1e40af' : '#4338ca',
                                border: `1px solid ${isYarn ? '#bfdbfe' : '#c7d2fe'}`,
                                textTransform: 'uppercase'
                              }}>
                                {activeMaterial.category || activeMaterial.fullMaterial?.category}
                              </span>
                            )}
                          </div>

                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginTop: '2px', flexWrap: 'wrap', fontSize: '11px', color: '#64748b' }}>
                            <span>Item Code: <strong style={{ color: '#0f172a', fontFamily: 'monospace' }}>#{activeMaterial.itemCode || activeMaterial.id}</strong></span>
                            {activeMaterial.poNumber && activeMaterial.poNumber !== 'N/A' && (
                              <span>PO: <strong style={{ color: '#0f172a' }}>{activeMaterial.poNumber}</strong></span>
                            )}
                            <span>Available: <strong style={{ color: '#059669', fontWeight: '800' }}>{Number(activeMaterial.stock || activeMaterial.packets || 0).toLocaleString()} {isYarn ? 'CONES' : (activeMaterial.unit || 'Pcs')}</strong></span>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* 3. Quantity to Relocate Section */}
                  <div className="form-group" style={{ marginBottom: '10px' }}>
                    <div style={{
                      padding: '10px 14px',
                      borderRadius: '10px',
                      backgroundColor: '#f8fafc',
                      border: '1.5px solid #e2e8f0',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px'
                    }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <label className="form-label" style={{ fontWeight: '800', fontSize: '11px', color: '#475569', margin: 0, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                          Quantity to Relocate
                        </label>
                        <span style={{ color: '#64748b', fontWeight: '700', fontSize: '11px' }}>
                          Available: <strong style={{ color: '#0f172a' }}>{maxQty} {maxQty === 1 ? unitShort : unitShortPlural}</strong>
                        </span>
                      </div>

                      {/* Number Input & Dynamic Readout */}
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '10px' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                          <input
                            type="number"
                            min="1"
                            max={maxQty}
                            value={transferPkts}
                            onChange={(e) => {
                              const val = parseInt(e.target.value, 10);
                              if (isNaN(val)) {
                                setTransferPkts('');
                              } else {
                                setTransferPkts(Math.min(Math.max(1, val), maxQty));
                              }
                            }}
                            onBlur={() => {
                              if (!transferPkts || transferPkts < 1) setTransferPkts(1);
                              else if (transferPkts > maxQty) setTransferPkts(maxQty);
                            }}
                            style={{
                              width: '72px',
                              padding: '4px 8px',
                              fontSize: '15px',
                              fontWeight: '800',
                              color: '#4f46e5',
                              borderRadius: '6px',
                              border: '1.5px solid #c7d2fe',
                              backgroundColor: '#ffffff',
                              textAlign: 'center',
                              outline: 'none'
                            }}
                          />
                          <span style={{ fontSize: '13px', fontWeight: '700', color: '#0f172a' }}>
                            {currentQty === 1 ? unitSingular : unitPlural}
                          </span>
                        </div>

                        <span style={{
                          fontSize: '11px',
                          fontWeight: '700',
                          padding: '2px 7px',
                          borderRadius: '6px',
                          backgroundColor: remainingAfter > 0 ? 'rgba(16, 185, 129, 0.1)' : 'rgba(245, 158, 11, 0.1)',
                          color: remainingAfter > 0 ? '#059669' : '#d97706',
                          border: `1px solid ${remainingAfter > 0 ? 'rgba(16, 185, 129, 0.2)' : 'rgba(245, 158, 11, 0.2)'}`
                        }}>
                          Remaining: {remainingAfter} {remainingAfter === 1 ? unitShort : unitShortPlural}
                        </span>
                      </div>

                      {/* Range Slider */}
                      <div style={{ position: 'relative', width: '100%' }}>
                        <input
                          type="range"
                          min="1"
                          max={Math.max(1, maxQty)}
                          value={currentQty}
                          disabled={!activeMaterial || maxQty <= 1}
                          onChange={(e) => setTransferPkts(Number(e.target.value) || 1)}
                          style={{
                            width: '100%',
                            height: '6px',
                            accentColor: '#4f46e5',
                            cursor: maxQty > 1 ? 'pointer' : 'default',
                            display: 'block'
                          }}
                        />

                        {/* Presets & Move All */}
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginTop: '6px', gap: '6px', flexWrap: 'wrap' }}>
                          <div style={{ display: 'flex', gap: '4px' }}>
                            <button
                              type="button"
                              onClick={() => setTransferPkts(1)}
                              style={{
                                padding: '2px 7px',
                                borderRadius: '4px',
                                border: '1px solid #cbd5e1',
                                backgroundColor: currentQty === 1 ? '#4f46e5' : '#ffffff',
                                color: currentQty === 1 ? '#ffffff' : '#64748b',
                                fontSize: '10px',
                                fontWeight: '700',
                                cursor: 'pointer'
                              }}
                            >
                              1 {unitShort}
                            </button>
                            {maxQty >= 5 && (
                              <button
                                type="button"
                                onClick={() => setTransferPkts(5)}
                                style={{
                                  padding: '2px 7px',
                                  borderRadius: '4px',
                                  border: '1px solid #cbd5e1',
                                  backgroundColor: currentQty === 5 ? '#4f46e5' : '#ffffff',
                                  color: currentQty === 5 ? '#ffffff' : '#64748b',
                                  fontSize: '10px',
                                  fontWeight: '700',
                                  cursor: 'pointer'
                                }}
                              >
                                5 {unitShortPlural}
                              </button>
                            )}
                            {maxQty >= 10 && (
                              <button
                                type="button"
                                onClick={() => setTransferPkts(10)}
                                style={{
                                  padding: '2px 7px',
                                  borderRadius: '4px',
                                  border: '1px solid #cbd5e1',
                                  backgroundColor: currentQty === 10 ? '#4f46e5' : '#ffffff',
                                  color: currentQty === 10 ? '#ffffff' : '#64748b',
                                  fontSize: '10px',
                                  fontWeight: '700',
                                  cursor: 'pointer'
                                }}
                              >
                                10 {unitShortPlural}
                              </button>
                            )}
                          </div>

                          {maxQty > 1 && (
                            <button
                              type="button"
                              onClick={() => setTransferPkts(maxQty)}
                              style={{
                                padding: '2px 8px',
                                borderRadius: '4px',
                                border: '1px solid #4f46e5',
                                backgroundColor: currentQty === maxQty ? '#4f46e5' : 'rgba(79, 70, 229, 0.08)',
                                color: currentQty === maxQty ? '#ffffff' : '#4f46e5',
                                fontSize: '10px',
                                fontWeight: '700',
                                cursor: 'pointer'
                              }}
                            >
                              Move All ({maxQty} {unitShortPlural})
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>

                  {/* 4. Target Destination Location */}
                  <div className="form-group" style={{ marginBottom: '14px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '4px' }}>
                      <label className="form-label" style={{ fontWeight: '700', fontSize: '11px', margin: 0, color: '#0f172a' }}>
                        Destination Warehouse Rack / Bay *
                      </label>
                      <span style={{
                        fontSize: '10px',
                        fontWeight: '700',
                        color: isYarn ? '#1d4ed8' : '#059669',
                        backgroundColor: isYarn ? '#eff6ff' : '#ecfdf5',
                        padding: '1px 6px',
                        borderRadius: '4px',
                        border: `1px solid ${isYarn ? '#bfdbfe' : '#a7f3d0'}`
                      }}>
                        {isYarn ? '🧶 Filtered: Yarn Store racks only' : '📦 Filtered: Main Store & Halls'}
                      </span>
                    </div>
                    <SearchableWarehouseSlotSelect
                      slots={destinationSlots}
                      value={transferTargetLoc}
                      onChange={setTransferTargetLoc}
                      placeholder={isYarn ? "— Select Yarn Store Rack (e.g. Yarn Store - RACK 1) —" : "— Select Target Destination Rack —"}
                      excludeSlotCode={transferSourceLoc}
                      isSource={false}
                      required
                    />
                  </div>
                  </div>

                  {/* Pinned Modal Footer */}
                  <div style={{
                    flexShrink: 0,
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    borderTop: '1px solid #e2e8f0',
                    padding: '12px 22px',
                    backgroundColor: '#f8fafc'
                  }}>
                    <button
                      type="button"
                      onClick={() => {
                        setIsTransferModalOpen(false);
                        if (onNavigate) onNavigate('material_transfer');
                      }}
                      style={{
                        background: 'transparent',
                        border: 'none',
                        color: '#4f46e5',
                        fontSize: '11px',
                        fontWeight: '700',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '3px'
                      }}
                    >
                      Open Full Transfer Module <ArrowRight size={12} />
                    </button>

                    <div style={{ display: 'flex', gap: '8px' }}>
                      <button
                        type="button"
                        className="btn btn-secondary"
                        onClick={() => setIsTransferModalOpen(false)}
                        style={{ padding: '7px 16px', borderRadius: '8px', fontWeight: '600', fontSize: '12px' }}
                      >
                        Cancel
                      </button>
                      <button
                        type="submit"
                        disabled={isTransferSubmitting || sourceMaterials.length === 0}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '6px',
                          padding: '7px 18px',
                          borderRadius: '8px',
                          fontWeight: '700',
                          fontSize: '12px',
                          backgroundColor: '#4f46e5',
                          color: '#ffffff',
                          border: 'none',
                          cursor: (isTransferSubmitting || sourceMaterials.length === 0) ? 'not-allowed' : 'pointer',
                          boxShadow: '0 4px 10px rgba(79, 70, 229, 0.3)',
                          opacity: sourceMaterials.length === 0 ? 0.6 : 1
                        }}
                      >
                        <ArrowLeftRight size={14} />
                        {isTransferSubmitting ? 'Transferring...' : 'Confirm Transfer'}
                      </button>
                    </div>
                  </div>
                </form>
              </motion.div>
            </div>,
            document.body
          );
        })()}

      {/* ── High-Tech Side Action Drawer ─────────────────────────────────── */}
      <AnimatePresence>
        {isDrawerOpen && selectedLocation && (
          <>
            {/* Solid Dark Backdrop overlay with Blur */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setIsDrawerOpen(false)}
              style={{
                position: 'fixed',
                top: 0,
                left: 0,
                right: 0,
                bottom: 0,
                backgroundColor: 'rgba(15, 23, 42, 0.65)',
                backdropFilter: 'blur(4px)',
                WebkitBackdropFilter: 'blur(4px)',
                zIndex: 9999
              }}
            />

            {/* Right Drawer (Solid, Opaque Background) */}
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', damping: 28, stiffness: 300 }}
              style={{
                position: 'fixed',
                top: 0,
                right: 0,
                bottom: 0,
                width: '470px',
                maxWidth: '92%',
                backgroundColor: '#ffffff',
                boxShadow: '-12px 0 40px rgba(0,0,0,0.3)',
                zIndex: 10000,
                display: 'flex',
                flexDirection: 'column',
                boxSizing: 'border-box',
                borderLeft: '1px solid var(--border-color)'
              }}
            >
              {/* Drawer Header */}
              <div style={{
                padding: '22px 24px',
                borderBottom: '1px solid var(--border-color)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                backgroundColor: '#f8fafc'
              }}>
                <div>
                  <div style={{ fontSize: '11px', color: '#4f46e5', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                    {selectedLocation.warehouse}
                  </div>
                  <h3 style={{ fontSize: '20px', fontWeight: '800', margin: '3px 0 0 0', display: 'flex', alignItems: 'center', gap: '8px', color: '#0f172a' }}>
                    <Grid size={18} color="#4f46e5" />
                    {selectedLocation.code}
                  </h3>
                </div>
                <button
                  onClick={() => setIsDrawerOpen(false)}
                  style={{
                    border: '1px solid var(--border-color)',
                    background: '#ffffff',
                    borderRadius: '50%',
                    width: '34px',
                    height: '34px',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    cursor: 'pointer',
                    color: '#0f172a'
                  }}
                >
                  <X size={16} />
                </button>
              </div>

              {/* Drawer Scrollable Content */}
              <div style={{ flex: 1, overflowY: 'auto', padding: '24px', backgroundColor: '#ffffff' }}>

                {/* Physical Position Specs & Capacity */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', marginBottom: '22px' }}>
                  <div style={{ border: '1px solid var(--border-color)', padding: '14px', borderRadius: '12px', textAlign: 'center', backgroundColor: '#f8fafc' }}>
                    <div style={{ fontSize: '10px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase' }}>Rack / Shelf</div>
                    <div style={{ fontSize: '17px', fontWeight: '800', marginTop: '4px', color: '#0f172a' }}>{selectedLocation.rack}</div>
                  </div>
                  <div style={{ border: '1px solid var(--border-color)', padding: '14px', borderRadius: '12px', textAlign: 'center', backgroundColor: '#f8fafc' }}>
                    <div style={{ fontSize: '10px', color: '#64748b', fontWeight: '700', textTransform: 'uppercase' }}>Configured Capacity</div>
                    <div style={{ fontSize: '17px', fontWeight: '800', marginTop: '4px', color: '#4f46e5' }}>{selectedLocation.capacity} Pkts</div>
                  </div>
                </div>

                {/* Storage Status Overview */}
                <div style={{
                  padding: '16px',
                  borderRadius: '14px',
                  backgroundColor: `${getStatusColor(selectedLocation.status)}12`,
                  borderLeft: `4px solid ${getStatusColor(selectedLocation.status)}`,
                  marginBottom: '24px'
                }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <span style={{ fontSize: '13px', fontWeight: '800', color: getStatusColor(selectedLocation.status) }}>
                      Status: {selectedLocation.status}
                    </span>
                    <span style={{ fontSize: '15px', fontWeight: '800', color: '#0f172a' }}>
                      {selectedLocation.qty.toLocaleString()} {formatItemUnit(selectedLocation.unit, selectedLocation.qty)}
                    </span>
                  </div>

                  {/* Utilization gauge in drawer */}
                  <div style={{ marginTop: '8px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11px', color: '#64748b', marginBottom: '4px', fontWeight: '600' }}>
                      <span>Space Utilization:</span>
                      <span><strong>{selectedLocation.currentPackets}</strong> / {selectedLocation.capacity} Packets ({Math.round((selectedLocation.currentPackets / selectedLocation.capacity) * 100)}%)</span>
                    </div>
                    <div style={{ width: '100%', height: '8px', backgroundColor: '#e2e8f0', borderRadius: '4px', overflow: 'hidden' }}>
                      <div style={{
                        width: `${Math.min(100, Math.round((selectedLocation.currentPackets / selectedLocation.capacity) * 100))}%`,
                        height: '100%',
                        backgroundColor: getStatusColor(selectedLocation.status),
                        borderRadius: '4px'
                      }} />
                    </div>
                  </div>
                </div>

                {/* Material Details Block */}
                {selectedLocation.status !== 'Empty' ? (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', borderBottom: '1px solid var(--border-color)', paddingBottom: '6px' }}>
                      <h4 style={{ fontSize: '11px', color: '#64748b', fontWeight: '800', margin: 0, textTransform: 'uppercase', letterSpacing: '0.06em' }}>
                        STORED MATERIAL INVENTORY
                      </h4>
                      <span style={{ fontSize: '11px', color: '#4f46e5', fontWeight: '700' }}>
                        {selectedLocation.materialDetailsList.length} Items
                      </span>
                    </div>

                    {selectedLocation.materialDetailsList && selectedLocation.materialDetailsList.length > 0 ? (
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                        {selectedLocation.materialDetailsList.map((item, idx) => (
                          <div key={idx} style={{
                            padding: '12px 14px',
                            backgroundColor: '#f8fafc',
                            borderRadius: '12px',
                            border: '1px solid var(--border-color)',
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            gap: '12px'
                          }}>
                            {/* Material Photo Thumbnail */}
                            <div
                              onClick={() => {
                                const img = item.imageUrl || item.fullMaterial?.imageUrl;
                                if (img) setPreviewImage({ url: img, title: item.name });
                              }}
                              style={{
                                width: '50px',
                                height: '50px',
                                borderRadius: '10px',
                                backgroundColor: '#ffffff',
                                border: '1.5px solid #cbd5e1',
                                overflow: 'hidden',
                                flexShrink: 0,
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                cursor: (item.imageUrl || item.fullMaterial?.imageUrl) ? 'pointer' : 'default',
                                position: 'relative',
                                boxShadow: '0 2px 5px rgba(0,0,0,0.05)'
                              }}
                              title={(item.imageUrl || item.fullMaterial?.imageUrl) ? "Click to view full photo" : "No photo uploaded"}
                            >
                              {(item.imageUrl || item.fullMaterial?.imageUrl) ? (
                                <>
                                  <img
                                    src={item.imageUrl || item.fullMaterial?.imageUrl}
                                    alt={item.name}
                                    style={{ width: '100%', height: '100%', objectFit: 'cover' }}
                                  />
                                  <div style={{
                                    position: 'absolute',
                                    bottom: '2px',
                                    right: '2px',
                                    backgroundColor: 'rgba(0,0,0,0.6)',
                                    color: '#ffffff',
                                    borderRadius: '3px',
                                    padding: '0 3px',
                                    fontSize: '8px',
                                    fontWeight: '800'
                                  }}>
                                    🔍
                                  </div>
                                </>
                              ) : (
                                <Package size={22} color="#94a3b8" />
                              )}
                            </div>

                            <div style={{ flex: 1, minWidth: 0 }}>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '6px', flexWrap: 'wrap' }}>
                                <span style={{ fontSize: '14px', fontWeight: '700', color: '#0f172a' }}>
                                  {item.name}
                                </span>
                                {(item.category || item.fullMaterial?.category) && (
                                  <span style={{
                                    fontSize: '10.5px',
                                    fontWeight: '700',
                                    padding: '2px 7px',
                                    borderRadius: '6px',
                                    backgroundColor: '#e0e7ff',
                                    color: '#4338ca',
                                    border: '1px solid #c7d2fe',
                                    textTransform: 'uppercase',
                                    letterSpacing: '0.03em',
                                    display: 'inline-flex',
                                    alignItems: 'center'
                                  }}>
                                    {item.category || item.fullMaterial?.category}
                                  </span>
                                )}
                              </div>
                              <div style={{ display: 'flex', alignItems: 'center', gap: '10px', marginTop: '3px', flexWrap: 'wrap' }}>
                                {item.poNumber && (
                                  <div style={{ fontSize: '11px', color: '#64748b' }}>
                                    PO: <strong style={{ color: '#334155' }}>{item.poNumber}</strong>
                                  </div>
                                )}
                                {(item.itemCode || item.fullMaterial?.itemCode || item.id || item.fullMaterial?.id) && (
                                  <div style={{ fontSize: '10.5px', color: '#64748b', fontFamily: 'monospace', backgroundColor: '#f1f5f9', padding: '1px 5px', borderRadius: '4px', border: '1px solid #e2e8f0' }}>
                                    #{item.itemCode || item.fullMaterial?.itemCode || item.id || item.fullMaterial?.id}
                                  </div>
                                )}
                              </div>
                            </div>
                            {(() => {
                              const itemQty = Number(item.quantity !== undefined ? item.quantity : item.stock) || 0;
                              const rawUnit = item.unit || item.fullMaterial?.unit || 'Pcs';
                              const formattedUnit = formatItemUnit(rawUnit, itemQty);
                              const isPktUnit = ['PKT', 'PACKET', 'PACKETS'].includes(String(rawUnit).trim().toUpperCase());
                              const hasSeparatePkts = item.packets > 0 && !isPktUnit && item.packets !== itemQty;
                              return (
                                <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
                                  <div style={{ textAlign: 'right' }}>
                                    <div style={{ fontSize: '13.5px', fontWeight: '800', color: '#4f46e5', whiteSpace: 'nowrap' }}>
                                      {itemQty.toLocaleString()} {formattedUnit}
                                    </div>
                                    {hasSeparatePkts && (
                                      <div style={{ fontSize: '10.5px', color: '#64748b', fontWeight: '600', marginTop: '1px' }}>
                                        {item.packets} Pkt{item.packets > 1 ? 's' : ''}
                                      </div>
                                    )}
                                  </div>
                                  {/* Quick Transfer Item Button */}
                                  <button
                                    onClick={() => handleOpenTransferModal(selectedLocation, item)}
                                    style={{
                                      padding: '5px 9px',
                                      borderRadius: '8px',
                                      border: '1px solid #4f46e5',
                                      backgroundColor: 'rgba(79, 70, 229, 0.08)',
                                      color: '#4f46e5',
                                      fontSize: '11px',
                                      fontWeight: '700',
                                      cursor: 'pointer',
                                      display: 'flex',
                                      alignItems: 'center',
                                      gap: '4px'
                                    }}
                                    title="Transfer this material to another rack"
                                  >
                                    <ArrowLeftRight size={12} />
                                    Move
                                  </button>
                                </div>
                              );
                            })()}
                          </div>
                        ))}
                      </div>
                    ) : (
                      <div>
                        <label style={{ fontSize: '11px', color: '#64748b', fontWeight: '600', display: 'block', marginBottom: '2px' }}>Material Name</label>
                        <div style={{ fontSize: '14px', fontWeight: '700' }}>{selectedLocation.materialName}</div>
                      </div>
                    )}

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                      <div>
                        <label style={{ fontSize: '11px', color: '#64748b', fontWeight: '600', display: 'block', marginBottom: '2px' }}>PO Number</label>
                        <div style={{ fontSize: '13px', fontWeight: '700', fontFamily: 'monospace' }}>{selectedLocation.poNumber}</div>
                      </div>
                      <div>
                        <label style={{ fontSize: '11px', color: '#64748b', fontWeight: '600', display: 'block', marginBottom: '2px' }}>Lot Number</label>
                        <div style={{ fontSize: '13px', fontWeight: '700', fontFamily: 'monospace' }}>{selectedLocation.lotNumber}</div>
                      </div>
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '14px' }}>
                      <div>
                        <label style={{ fontSize: '11px', color: '#64748b', fontWeight: '600', display: 'block', marginBottom: '2px' }}>Stored Weight</label>
                        <div style={{ fontSize: '13px', fontWeight: '700' }}>{selectedLocation.weight}</div>
                      </div>
                      <div>
                        <label style={{ fontSize: '11px', color: '#64748b', fontWeight: '600', display: 'block', marginBottom: '2px' }}>Store In-Charge</label>
                        <div style={{ fontSize: '13px', fontWeight: '700', textTransform: 'capitalize' }}>{selectedLocation.storeIncharge}</div>
                      </div>
                    </div>

                    <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '14px', marginTop: '4px', display: 'flex', alignItems: 'center', gap: '6px', fontSize: '11px', color: '#64748b' }}>
                      <Clock size={13} />
                      <span>Status: {selectedLocation.lastUpdated}</span>
                    </div>

                    {/* Dedicated Partial Cone Returns (Ware In) Section */}
                    {selectedLocation.partialConesList && selectedLocation.partialConesList.length > 0 && (
                      <div style={{
                        marginTop: '18px',
                        padding: '16px',
                        backgroundColor: '#fffbeb',
                        borderRadius: '14px',
                        border: '1.5px solid #fde68a'
                      }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '10px' }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                            <span style={{ fontSize: '18px' }}>🟡</span>
                            <div>
                              <h4 style={{ fontSize: '12px', fontWeight: '800', color: '#92400e', margin: 0, textTransform: 'uppercase', letterSpacing: '0.04em' }}>
                                PARTIAL CONE RETURNS (WARE IN)
                              </h4>
                              <span style={{ fontSize: '11px', color: '#b45309' }}>
                                Returned partial cones warehoused inward in this rack
                              </span>
                            </div>
                          </div>
                          <span style={{
                            fontSize: '11px',
                            fontWeight: '800',
                            padding: '3px 10px',
                            borderRadius: '9999px',
                            backgroundColor: '#fef3c7',
                            color: '#92400e',
                            border: '1px solid #fcd34d'
                          }}>
                            {selectedLocation.partialConesCount} Partial Cones
                          </span>
                        </div>

                        <div style={{ display: 'flex', flexDirection: 'column', gap: '10px', marginTop: '10px' }}>
                          {selectedLocation.partialConesList.map((ret, rIdx) => (
                            <div key={rIdx} style={{
                              backgroundColor: '#ffffff',
                              padding: '12px 14px',
                              borderRadius: '10px',
                              border: '1px solid #fde68a',
                              boxShadow: '0 1px 3px rgba(0,0,0,0.04)'
                            }}>
                              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: '6px' }}>
                                <div>
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                                    <span style={{ fontFamily: 'monospace', fontWeight: '800', fontSize: '12.5px', color: '#b45309' }}>
                                      {ret.return_no}
                                    </span>
                                    {ret.issue_no && (
                                      <span style={{ fontSize: '11px', color: '#64748b', fontFamily: 'monospace' }}>
                                        (Ref: {ret.issue_no})
                                      </span>
                                    )}
                                  </div>
                                  <div style={{ fontSize: '12.5px', fontWeight: '700', color: '#0f172a', marginTop: '3px' }}>
                                    {ret.cone_item_code} — {ret.cone_material_name || 'Yarn Cone Material'}
                                  </div>
                                </div>
                                <span style={{
                                  fontSize: '13px',
                                  fontWeight: '800',
                                  color: '#d97706',
                                  backgroundColor: '#fef3c7',
                                  padding: '3px 8px',
                                  borderRadius: '6px'
                                }}>
                                  {ret.partial_cone_pcs} CONE
                                </span>
                              </div>

                              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(130px, 1fr))', gap: '6px', fontSize: '11px', color: '#64748b', marginTop: '6px', borderTop: '1px solid #fef3c7', paddingTop: '6px' }}>
                                <div>Returned By: <b style={{ color: '#334155' }}>{ret.returned_by || ret.receiver_name || 'Floor'}</b></div>
                                <div>Received By: <b style={{ color: '#334155' }}>{ret.received_by || 'Store'}</b></div>
                                <div>Date: <b style={{ color: '#334155' }}>{ret.return_date ? new Date(ret.return_date).toLocaleDateString('en-GB') : '-'}</b></div>
                                {ret.material_condition && <div>Condition: <b style={{ color: '#334155' }}>{ret.material_condition}</b></div>}
                              </div>
                              {ret.remarks && (
                                <div style={{ fontSize: '11px', color: '#78350f', marginTop: '4px', fontStyle: 'italic' }}>
                                  Note: {ret.remarks}
                                </div>
                              )}
                            </div>
                          ))}
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div style={{ textAlign: 'center', padding: '36px 16px', border: '1.5px dashed var(--border-color)', borderRadius: '14px', color: '#64748b' }}>
                    <Layers size={40} strokeWidth={1} style={{ marginBottom: '10px', color: '#94a3b8' }} />
                    <div style={{ fontSize: '14px', fontWeight: '700', color: '#0f172a' }}>No Material Stored</div>
                    <div style={{ fontSize: '12px', marginTop: '4px', maxWidth: '280px', margin: '4px auto 0' }}>This warehouse slot is currently free and ready to receive incoming stock.</div>
                  </div>
                )}
              </div>

              {/* Drawer Footer Actions (Issue, Transfer, Receive) */}
              <div style={{
                padding: '18px 24px',
                borderTop: '1px solid var(--border-color)',
                display: 'flex',
                flexDirection: 'column',
                gap: '10px',
                backgroundColor: '#f8fafc'
              }}>
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '8px' }}>
                  {/* Issue Stock */}
                  <button
                    onClick={() => {
                      if (onNavigate) onNavigate('material_issue');
                    }}
                    className="btn btn-secondary btn-sm"
                    style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: '5px', padding: '10px 8px', borderRadius: '10px', fontWeight: '700', fontSize: '12px' }}
                  >
                    <Box size={14} />
                    Issue
                  </button>

                  {/* Transfer Stock */}
                  <button
                    type="button"
                    onClick={() => handleOpenTransferModal(selectedLocation)}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '5px',
                      padding: '10px 8px',
                      borderRadius: '10px',
                      fontWeight: '700',
                      fontSize: '12px',
                      backgroundColor: 'rgba(79, 70, 229, 0.12)',
                      color: '#4f46e5',
                      border: '1.5px solid #4f46e5',
                      cursor: 'pointer',
                      transition: 'all 0.15s ease'
                    }}
                    title="Transfer stock to another rack"
                  >
                    <ArrowLeftRight size={14} />
                    Transfer
                  </button>

                  {/* Receive Stock */}
                  <button
                    onClick={() => {
                      if (onNavigate) onNavigate('weight_capture');
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      gap: '5px',
                      padding: '10px 8px',
                      borderRadius: '10px',
                      fontWeight: '700',
                      fontSize: '12px',
                      backgroundColor: '#4f46e5',
                      color: '#ffffff',
                      border: 'none',
                      cursor: 'pointer',
                      boxShadow: '0 4px 12px rgba(79, 70, 229, 0.3)'
                    }}
                  >
                    <Plus size={15} />
                    Receive
                  </button>
                </div>
              </div>
            </motion.div>
          </>
        )}
      </AnimatePresence>

      {/* Photo Preview Lightbox Modal */}
      {previewImage && (
        <div
          onClick={() => setPreviewImage(null)}
          style={{
            position: 'fixed',
            inset: 0,
            backgroundColor: 'rgba(15, 23, 42, 0.75)',
            backdropFilter: 'blur(4px)',
            zIndex: 999999,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '20px'
          }}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            style={{
              backgroundColor: '#ffffff',
              borderRadius: '16px',
              padding: '16px',
              maxWidth: '460px',
              width: '100%',
              boxShadow: '0 25px 50px -12px rgba(0,0,0,0.25)',
              display: 'flex',
              flexDirection: 'column',
              gap: '12px',
              position: 'relative'
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <div style={{ fontSize: '15px', fontWeight: '800', color: '#0f172a', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis', paddingRight: '8px' }}>
                {previewImage.title || 'Material Photo'}
              </div>
              <button
                type="button"
                onClick={() => setPreviewImage(null)}
                style={{
                  background: '#f1f5f9', border: 'none', borderRadius: '8px',
                  width: '32px', height: '32px', display: 'flex', alignItems: 'center',
                  justifyContent: 'center', cursor: 'pointer', color: '#64748b'
                }}
              >
                <X size={18} />
              </button>
            </div>
            <div style={{
              width: '100%',
              height: '320px',
              borderRadius: '12px',
              overflow: 'hidden',
              backgroundColor: '#f8fafc',
              border: '1.5px solid #e2e8f0',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <img
                src={previewImage.url}
                alt={previewImage.title}
                style={{ width: '100%', height: '100%', objectFit: 'contain' }}
              />
            </div>
            <div style={{ fontSize: '11.5px', color: '#64748b', textAlign: 'center', fontWeight: '600' }}>
              Accessory Warehouse Visual Verification Photo
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
