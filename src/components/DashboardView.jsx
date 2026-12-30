import { useState, useEffect, useMemo } from 'react';
import { getBackendUrl } from '../utils/api';
import {
  Layers, TrendingUp, PieChart as PieChartIcon, Search, Printer,
  Scale, Package, Award, AlertTriangle, CheckCircle2, Activity,
  BarChart3, ArrowUpRight, Clock, ShieldCheck, Download, RefreshCw,
  CheckSquare, Sparkles
} from 'lucide-react';

function parseFlexDateMs(dateStr) {
  if (!dateStr) return 0;
  const raw = String(dateStr).trim();
  const dmyMatch = raw.match(/^(\d{1,2})[\/\-](\d{1,2})[\/\-](\d{4})(?:\s+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/);
  if (dmyMatch) {
    const day = Number(dmyMatch[1]);
    const month = Number(dmyMatch[2]) - 1;
    const year = Number(dmyMatch[3]);
    const hour = Number(dmyMatch[4] || 0);
    const min = Number(dmyMatch[5] || 0);
    const sec = Number(dmyMatch[6] || 0);
    const dt = new Date(year, month, day, hour, min, sec);
    return isNaN(dt.getTime()) ? 0 : dt.getTime();
  }
  const parsed = new Date(raw).getTime();
  return isNaN(parsed) ? 0 : parsed;
}

function applyDateFilter(dateStr, filter) {
  if (filter === 'all') return true;
  const ms = parseFlexDateMs(dateStr);
  if (!ms) return true;
  const d = new Date(ms);
  const now = new Date();
  if (filter === 'today') return d.toDateString() === now.toDateString();
  if (filter === 'week') {
    const weekAgo = new Date();
    weekAgo.setDate(now.getDate() - 7);
    return d >= weekAgo;
  }
  if (filter === 'month') {
    const monthAgo = new Date();
    monthAgo.setDate(now.getDate() - 30);
    return d >= monthAgo;
  }
  return true;
}

function sortByDate(arr, dateField, order) {
  return [...arr].sort((a, b) => {
    const da = parseFlexDateMs(a[dateField]);
    const db = parseFlexDateMs(b[dateField]);
    if (db !== da) return order === 'latest' ? db - da : da - db;
    const idA = Number(String(a.id || '').replace(/\D+/g, '')) || 0;
    const idB = Number(String(b.id || '').replace(/\D+/g, '')) || 0;
    return order === 'latest' ? idB - idA : idA - idB;
  });
}

function formatDayKey(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export default function DashboardView({
  stats = {},
  transactions = [],
  designs = [],
  materials = [],
  issueLogs = [],
  onNavigate
}) {
  const [searchQuery, setSearchQuery] = useState('');
  const [txTypeFilter, setTxTypeFilter] = useState('Product Design');
  const [txStatusFilter, setTxStatusFilter] = useState('all');
  const [txDateFilter, setTxDateFilter] = useState('all');
  const [txSort, setTxSort] = useState('latest');
  const [txPage, setTxPage] = useState(5);

  const [weightTransactions, setWeightTransactions] = useState([]);
  const [wcSearchQuery, setWcSearchQuery] = useState('');
  const [wcStatusFilter, setWcStatusFilter] = useState('all');
  const [wcDateFilter, setWcDateFilter] = useState('all');
  const [wcSort, setWcSort] = useState('latest');
  const [wcPage, setWcPage] = useState(10);

  const [fetchedIssueLogs, setFetchedIssueLogs] = useState([]);
  const [issueViewTab, setIssueViewTab] = useState('today'); // 'today' | 'recent'
  const [issuePage, setIssuePage] = useState(5);

  // Interactive chart & dashboard states
  const [trendRange, setTrendRange] = useState(7); // 7 | 14 | 30
  const [trendSeries, setTrendSeries] = useState('both'); // 'both' | 'issued' | 'added'
  const [hoveredTrendIdx, setHoveredTrendIdx] = useState(null);
  const [hoveredSliceIdx, setHoveredSliceIdx] = useState(null);
  const [refreshTick, setRefreshTick] = useState(0);
  const [isRefreshing, setIsRefreshing] = useState(false);

  useEffect(() => {
    let active = true;
    const loadDashboardFeeds = async () => {
      try {
        const wcRes = await fetch(`${getBackendUrl()}/api/weight-capture`);
        const wcData = wcRes.ok ? await wcRes.json() : { success: false, data: [] };
        if (active && wcData.success && Array.isArray(wcData.data)) {
          setWeightTransactions(wcData.data);
        }
      } catch (err) {
        console.error('Dashboard weight capture fetch error:', err);
      }

      if (!issueLogs || issueLogs.length === 0 || refreshTick > 0) {
        try {
          const issRes = await fetch(`${getBackendUrl()}/api/issues?limit=150`);
          const issData = issRes.ok ? await issRes.json() : [];
          if (active && Array.isArray(issData)) {
            setFetchedIssueLogs(issData);
          }
        } catch {
          // ignore silent refresh error
        }
      }
      if (active) setIsRefreshing(false);
    };

    loadDashboardFeeds();
    return () => {
      active = false;
    };
  }, [issueLogs, refreshTick]);

  const handleManualRefresh = () => {
    setIsRefreshing(true);
    setRefreshTick(t => t + 1);
  };

  const txTypes = [...new Set(transactions.map(t => t.type))].filter(Boolean);
  const txStatuses = [...new Set(transactions.map(t => t.status))].filter(Boolean);
  const wcStatuses = [...new Set(weightTransactions.map(w => w.status || 'Captured'))].filter(Boolean);

  const filteredTransactions = useMemo(
    () =>
      sortByDate(
        transactions.filter(t => {
          const query = searchQuery.toLowerCase().trim();
          const matchesSearch =
            !query ||
            String(t.id || '').toLowerCase().includes(query) ||
            String(t.itemName || '').toLowerCase().includes(query) ||
            String(t.type || '').toLowerCase().includes(query) ||
            String(t.status || '').toLowerCase().includes(query);
          const matchesType =
            txTypeFilter === 'all' || String(t.type || '').toLowerCase() === txTypeFilter.toLowerCase();
          const matchesStatus =
            txStatusFilter === 'all' || String(t.status || '').toLowerCase() === txStatusFilter.toLowerCase();
          const matchesDate = applyDateFilter(t.date, txDateFilter);
          return matchesSearch && matchesType && matchesStatus && matchesDate;
        }),
        'date',
        txSort
      ),
    [transactions, searchQuery, txTypeFilter, txStatusFilter, txDateFilter, txSort]
  );

  const filteredWcTransactions = useMemo(
    () =>
      sortByDate(
        weightTransactions.filter(w => {
          const q = wcSearchQuery.toLowerCase().trim();
          const matchesSearch =
            !q ||
            (w.itemCode || '').toLowerCase().includes(q) ||
            (w.materialName || '').toLowerCase().includes(q) ||
            (w.materialCode || '').toLowerCase().includes(q) ||
            (w.lotNo || '').toLowerCase().includes(q) ||
            (w.supplier || '').toLowerCase().includes(q) ||
            (w.status || '').toLowerCase().includes(q) ||
            (w.storeLocation || '').toLowerCase().includes(q);
          const matchesStatus =
            wcStatusFilter === 'all' || (w.status || 'Captured').toLowerCase() === wcStatusFilter.toLowerCase();
          const matchesDate = applyDateFilter(w.capturedAt, wcDateFilter);
          return matchesSearch && matchesStatus && matchesDate;
        }),
        'capturedAt',
        wcSort
      ),
    [weightTransactions, wcSearchQuery, wcStatusFilter, wcDateFilter, wcSort]
  );

  const handlePrint = () => {
    document.body.classList.add('print-transactions-mode');
    window.print();
  };

  const handleExportTransactionsCsv = () => {
    const headers = ['ID', 'Item Name', 'Type', 'Date', 'Status'];
    const rows = filteredTransactions.map(t => [
      `"${String(t.id ?? '').replace(/"/g, '""')}"`,
      `"${String(t.itemName ?? '').replace(/"/g, '""')}"`,
      `"${String(t.type === 'Product Design' ? 'BOM / Design' : t.type ?? '').replace(/"/g, '""')}"`,
      `"${String(t.date ?? '').replace(/"/g, '""')}"`,
      `"${String(t.status ?? '').replace(/"/g, '""')}"`
    ]);
    const csv = [headers.join(','), ...rows.map(r => r.join(','))].join('\n');
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `dashboard-transactions-${formatDayKey(new Date())}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  // Material Issue Analytics
  const materialIssueAnalytics = useMemo(() => {
    const activeLogs = (issueLogs && issueLogs.length > 0 ? issueLogs : fetchedIssueLogs).filter(
      l => l && !l.isReturn
    );

    const matById = new Map();
    const matByCode = new Map();
    const matByName = new Map();
    (materials || []).forEach(mat => {
      if (!mat) return;
      if (mat.id != null) matById.set(String(mat.id), mat);
      const codeKey = String(mat.itemCode || mat.stCode || '').trim().toLowerCase();
      if (codeKey) matByCode.set(codeKey, mat);
      const nameKey = String(mat.name || '').trim().toLowerCase();
      if (nameKey) matByName.set(nameKey, mat);
    });

    const todayStr = new Date().toDateString();
    let todaySlips = 0;
    let todayTotalQty = 0;
    const todayItems = [];
    const recentItems = [];
    const itemStatsMap = {};
    const lotStatsMap = {};
    const dailyIssuedMap = {};

    activeLogs.forEach(log => {
      const rawDate = log.savedAt || log.created_at || log.date || log.timestamp || '';
      const ms = parseFlexDateMs(rawDate);
      const isToday = ms > 0 && new Date(ms).toDateString() === todayStr;
      if (isToday) todaySlips += 1;

      const dayKey = ms > 0 ? formatDayKey(new Date(ms)) : null;

      let mats = log.materials;
      if (typeof mats === 'string') {
        try {
          mats = JSON.parse(mats);
        } catch {
          mats = [];
        }
      }
      if (!Array.isArray(mats)) return;

      const lotId = String(log.lotId || log.lot_no || log.lotNo || 'Direct').trim();
      const receiver = log.receiver || log.receiverName || '—';
      const dept = log.department || log.dept || '—';

      mats.forEach(m => {
        if (!m) return;
        const name = String(m.name || m.materialName || m.bomItemName || 'Material').trim();
        const code = String(m.itemCode || m.stCode || m.materialCode || '—').trim();
        const qty = Number(m.qty ?? m.quantity ?? m.issuedQty ?? m.issueQty ?? 0) || 0;
        const unit = m.unit || 'pcs';
        if (qty <= 0) return;

        if (dayKey) {
          dailyIssuedMap[dayKey] = (dailyIssuedMap[dayKey] || 0) + qty;
        }

        const matchedMat =
          matById.get(String(m.materialId || m.id || '')) ||
          matByCode.get(code.toLowerCase()) ||
          matByName.get(name.toLowerCase());
        const category = String(
          m.category || m.componentName || m.bomItemName || matchedMat?.category || 'Accessory'
        ).trim();

        const rowObj = {
          name,
          code,
          category,
          lotId,
          qty,
          unit,
          receiver,
          dept,
          date: log.date || (ms ? new Date(ms).toLocaleDateString('en-IN') : '—'),
          ms
        };

        recentItems.push(rowObj);
        if (isToday) {
          todayTotalQty += qty;
          todayItems.push(rowObj);
        }

        const itemKey = `${code}||${name.toLowerCase()}`;
        if (!itemStatsMap[itemKey]) {
          itemStatsMap[itemKey] = { name, code, category, unit, totalQty: 0, issueCount: 0 };
        }
        itemStatsMap[itemKey].totalQty += qty;
        itemStatsMap[itemKey].issueCount += 1;

        const isRealLot = lotId && !/^(direct|w\/o\s*lot|without\s*lot|na|n\/a|-|—)$/i.test(lotId);
        if (isRealLot) {
          if (!lotStatsMap[lotId]) {
            const matchedDesign = (designs || []).find(d => String(d.id) === lotId);
            lotStatsMap[lotId] = {
              lotId,
              style: matchedDesign?.style || matchedDesign?.category || '',
              totalQty: 0,
              itemCount: 0
            };
          }
          lotStatsMap[lotId].totalQty += qty;
          lotStatsMap[lotId].itemCount += 1;
        }
      });
    });

    todayItems.sort((a, b) => b.ms - a.ms);
    recentItems.sort((a, b) => b.ms - a.ms);

    const topItems = Object.values(itemStatsMap)
      .sort((a, b) => b.totalQty - a.totalQty || b.issueCount - a.issueCount)
      .slice(0, 6);

    const topLots = Object.values(lotStatsMap)
      .sort((a, b) => b.totalQty - a.totalQty || b.itemCount - a.itemCount)
      .slice(0, 5);

    return {
      todaySlips,
      todayItemCount: todayItems.length,
      todayTotalQty: Math.round(todayTotalQty * 100) / 100,
      todayItems,
      recentItems: recentItems.slice(0, 20),
      topItems,
      topLots,
      dailyIssuedMap
    };
  }, [issueLogs, fetchedIssueLogs, designs, materials]);

  // Daily Intake + Material Issue Trend
  const trendData = useMemo(() => {
    const dailyAddedMap = {};
    weightTransactions.forEach(w => {
      const ms = parseFlexDateMs(w.capturedAt);
      if (!ms) return;
      const key = formatDayKey(new Date(ms));
      const pieces = Number(w.pieces ?? 0) || 0;
      dailyAddedMap[key] = (dailyAddedMap[key] || 0) + (pieces > 0 ? pieces : 1);
    });

    const days = [];
    const now = new Date();
    for (let i = trendRange - 1; i >= 0; i--) {
      const d = new Date(now);
      d.setDate(now.getDate() - i);
      const key = formatDayKey(d);
      days.push({
        key,
        label: d.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' }),
        shortLabel: d.toLocaleDateString('en-IN', { day: 'numeric', month: 'numeric' }),
        issued: Math.round((materialIssueAnalytics.dailyIssuedMap[key] || 0) * 100) / 100,
        added: Math.round((dailyAddedMap[key] || 0) * 100) / 100
      });
    }
    return days;
  }, [trendRange, materialIssueAnalytics.dailyIssuedMap, weightTransactions]);

  // Design Category Distribution (Vibrant multi-color palette)
  const categoryData = useMemo(() => {
    const categoryCounts = {};
    (designs || []).forEach(d => {
      if (d.category) {
        categoryCounts[d.category] = (categoryCounts[d.category] || 0) + 1;
      }
    });
    const total = designs.length || 1;
    const palette = ['#0f2557', '#1d4ed8', '#10b981', '#f59e0b', '#ec4899', '#8b5cf6', '#06b6d4', '#f43f5e'];
    const list = Object.keys(categoryCounts)
      .sort((a, b) => categoryCounts[b] - categoryCounts[a])
      .map((name, idx) => ({
        name,
        count: categoryCounts[name],
        value: Math.round((categoryCounts[name] / total) * 100),
        color: palette[idx % palette.length]
      }));

    if (list.length === 0) {
      list.push({ name: 'No Designs', count: 0, value: 100, color: '#0f2557' });
    }
    return list;
  }, [designs]);

  // Inventory Stock Health & Low Stock Watchlist
  const inventoryHealth = useMemo(() => {
    let healthy = 0;
    let low = 0;
    let outOfStock = 0;
    const categoryStock = {};
    const criticalItems = [];

    (materials || []).forEach(m => {
      const stock = Number(m.stock || 0);
      const threshold = Number(m.threshold || 0);
      if (stock <= 0) {
        outOfStock += 1;
        criticalItems.push({ ...m, stock, threshold, severity: 'out' });
      } else if (stock <= threshold) {
        low += 1;
        criticalItems.push({ ...m, stock, threshold, severity: 'low' });
      } else {
        healthy += 1;
      }

      const cat = String(m.category || 'General').trim();
      categoryStock[cat] = (categoryStock[cat] || 0) + stock;
    });

    criticalItems.sort((a, b) => a.stock - b.stock);

    const totalSkus = materials.length || 1;
    const topStockCategories = Object.entries(categoryStock)
      .map(([name, qty]) => ({ name, qty: Math.round(qty * 100) / 100 }))
      .sort((a, b) => b.qty - a.qty)
      .slice(0, 4);

    return {
      totalSkus: materials.length,
      healthy,
      low,
      outOfStock,
      healthyPct: Math.round((healthy / totalSkus) * 100),
      lowPct: Math.round((low / totalSkus) * 100),
      outPct: Math.round((outOfStock / totalSkus) * 100),
      topStockCategories,
      criticalItems: criticalItems.slice(0, 5)
    };
  }, [materials]);

  const designStatusStats = useMemo(() => {
    const total = designs.length || 1;
    const approved = (designs || []).filter(d => /approved|completed|active/i.test(d.status || '')).length;
    const inVerification = (designs || []).filter(d => /verification|pending|review/i.test(d.status || '')).length;
    const draft = Math.max(0, (designs || []).length - approved - inVerification);
    return {
      approved,
      inVerification,
      draft,
      approvedPct: Math.round((approved / total) * 100),
      verificationPct: Math.round((inVerification / total) * 100),
      draftPct: Math.round((draft / total) * 100)
    };
  }, [designs]);

  const selectStyle = {
    height: '32px',
    fontSize: '12px',
    border: '1px solid #cbd9f5',
    borderRadius: '8px',
    background: 'var(--bg-secondary)',
    color: 'var(--text-main)',
    padding: '0 10px',
    cursor: 'pointer'
  };

  // Trend Chart SVG Geometry
  const chartW = 640;
  const chartH = 225;
  const padL = 42;
  const padR = 16;
  const padT = 18;
  const padB = 30;
  const innerW = chartW - padL - padR;
  const innerH = chartH - padT - padB;
  const maxTrendVal = Math.max(
    10,
    ...trendData.map(d => {
      if (trendSeries === 'issued') return d.issued;
      if (trendSeries === 'added') return d.added;
      return Math.max(d.issued, d.added);
    })
  );

  const trendPoints = trendData.map((d, i) => {
    const x = trendData.length > 1 ? padL + (i / (trendData.length - 1)) * innerW : padL + innerW / 2;
    const yIssued = padT + innerH - (d.issued / maxTrendVal) * innerH;
    const yAdded = padT + innerH - (d.added / maxTrendVal) * innerH;
    return { ...d, x, yIssued, yAdded };
  });

  const buildSmoothPath = (pts, key) => {
    if (pts.length === 0) return '';
    if (pts.length === 1) return `M ${pts[0].x.toFixed(1)} ${pts[0][key].toFixed(1)}`;
    let d = `M ${pts[0].x.toFixed(1)} ${pts[0][key].toFixed(1)}`;
    for (let i = 0; i < pts.length - 1; i++) {
      const p0 = pts[i];
      const p1 = pts[i + 1];
      const cx = ((p0.x + p1.x) / 2).toFixed(1);
      d += ` C ${cx} ${p0[key].toFixed(1)}, ${cx} ${p1[key].toFixed(1)}, ${p1.x.toFixed(1)} ${p1[key].toFixed(1)}`;
    }
    return d;
  };

  const buildAreaPath = (pts, key) => {
    if (pts.length === 0) return '';
    const line = buildSmoothPath(pts, key);
    const last = pts[pts.length - 1];
    const first = pts[0];
    return `${line} L ${last.x.toFixed(1)} ${(padT + innerH).toFixed(1)} L ${first.x.toFixed(1)} ${(padT + innerH).toFixed(1)} Z`;
  };

  const issuedLinePath = buildSmoothPath(trendPoints, 'yIssued');
  const issuedAreaPath = buildAreaPath(trendPoints, 'yIssued');
  const addedLinePath = buildSmoothPath(trendPoints, 'yAdded');
  const addedAreaPath = buildAreaPath(trendPoints, 'yAdded');

  // Donut Chart Geometry
  const donutSlices = useMemo(() => {
    const getCoordinatesForPercent = (percent) => [
      Math.cos(2 * Math.PI * percent),
      Math.sin(2 * Math.PI * percent)
    ];

    return categoryData.reduce(
      (acc, cat) => {
        const percent = cat.value / 100;
        const startPercent = acc.total;
        const endPercent = startPercent + percent;
        const [startX, startY] = getCoordinatesForPercent(startPercent);
        const [endX, endY] = getCoordinatesForPercent(endPercent);
        const largeArcFlag = percent > 0.5 ? 1 : 0;
        const pathData =
          percent >= 0.999
            ? 'M 1 0 A 1 1 0 1 1 -1 0 A 1 1 0 1 1 1 0 Z'
            : [`M ${startX} ${startY}`, `A 1 1 0 ${largeArcFlag} 1 ${endX} ${endY}`, 'L 0 0', 'Z'].join(' ');
        acc.slices.push({ ...cat, pathData });
        acc.total = endPercent;
        return acc;
      },
      { slices: [], total: 0 }
    ).slices;
  }, [categoryData]);

  const activeSlice = hoveredSliceIdx != null ? donutSlices[hoveredSliceIdx] : null;
  const pendingVerificationCount = stats.pendingVerification ?? designStatusStats.inVerification;
  const lowStockCount = stats.criticalAlerts ?? inventoryHealth.low + inventoryHealth.outOfStock;

  return (
    <div className="animate-fade dash-navy-root">
      <style>{`
        .dash-navy-root {
          display: flex;
          flex-direction: column;
          gap: 20px;
        }
        @keyframes dashSlideUp {
          0% { opacity: 0; transform: translateY(12px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes dashLineDraw {
          0% { stroke-dashoffset: 1600; }
          100% { stroke-dashoffset: 0; }
        }
        @keyframes dashFlowDash {
          0% { stroke-dashoffset: 36; }
          100% { stroke-dashoffset: 0; }
        }
        @keyframes dashBarShimmer {
          0% { transform: translateX(-100%); }
          100% { transform: translateX(220%); }
        }
        @keyframes dashLivePulse {
          0%, 100% { transform: scale(1); opacity: 0.95; }
          50% { transform: scale(1.45); opacity: 0.35; }
        }
        @keyframes dashDonutOrbit {
          0% { transform: rotate(-90deg); }
          100% { transform: rotate(270deg); }
        }
        @keyframes dashSpinSlow {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
        .dash-spin {
          animation: dashSpinSlow 0.8s linear infinite;
        }
        .dash-navy-banner {
          background: linear-gradient(125deg, #071330 0%, #0f2557 52%, #1b3b82 100%);
          border-radius: 16px;
          padding: 20px 24px;
          color: #ffffff;
          display: flex;
          align-items: center;
          justify-content: space-between;
          flex-wrap: wrap;
          gap: 16px;
          box-shadow: 0 12px 28px rgba(11, 29, 81, 0.28);
          border: 1px solid rgba(255, 255, 255, 0.14);
          animation: dashSlideUp 0.35s ease both;
        }
        .dash-quick-actions {
          display: flex;
          align-items: center;
          gap: 8px;
          flex-wrap: wrap;
        }
        .dash-quick-btn {
          display: inline-flex;
          align-items: center;
          gap: 6px;
          padding: 7px 13px;
          border-radius: 9px;
          border: 1px solid rgba(255, 255, 255, 0.24);
          background: rgba(255, 255, 255, 0.12);
          color: #ffffff;
          font-size: 12px;
          font-weight: 700;
          cursor: pointer;
          transition: background 0.18s ease, transform 0.18s ease, border-color 0.18s ease;
          backdrop-filter: blur(6px);
        }
        .dash-quick-btn:hover {
          background: #ffffff;
          color: #0b1d51;
          border-color: #ffffff;
          transform: translateY(-1px);
        }
        .dash-live-badge {
          display: inline-flex;
          align-items: center;
          gap: 7px;
          padding: 5px 12px;
          border-radius: 999px;
          background: rgba(255, 255, 255, 0.14);
          border: 1px solid rgba(255, 255, 255, 0.25);
          font-size: 11px;
          font-weight: 700;
          letter-spacing: 0.04em;
        }
        .dash-live-dot {
          width: 8px;
          height: 8px;
          border-radius: 999px;
          background: #34d399;
          box-shadow: 0 0 0 3px rgba(52, 211, 153, 0.35);
          animation: dashLivePulse 1.8s ease-in-out infinite;
        }
        .dash-kpi-grid {
          display: grid;
          grid-template-columns: repeat(4, minmax(0, 1fr));
          gap: 16px;
        }
        @media (max-width: 1120px) {
          .dash-kpi-grid { grid-template-columns: repeat(2, minmax(0, 1fr)); }
        }
        @media (max-width: 580px) {
          .dash-kpi-grid { grid-template-columns: 1fr; }
        }
        .dash-kpi-card {
          position: relative;
          background: #ffffff;
          border: 1px solid #d5e1f7;
          border-top: 4px solid var(--kpi-accent, #0f2557);
          border-radius: 14px;
          padding: 18px 20px;
          box-shadow: 0 6px 20px rgba(11, 29, 81, 0.07);
          display: flex;
          flex-direction: column;
          justify-content: space-between;
          gap: 12px;
          cursor: pointer;
          transition: transform 0.22s ease, box-shadow 0.22s ease, border-color 0.22s ease;
          animation: dashSlideUp 0.4s ease both;
          overflow: hidden;
        }
        .dash-kpi-card:hover {
          transform: translateY(-3px);
          box-shadow: 0 14px 28px rgba(11, 29, 81, 0.14);
          border-color: #93b4f0;
        }
        .dash-kpi-top {
          display: flex;
          align-items: flex-start;
          justify-content: space-between;
          gap: 12px;
        }
        .dash-kpi-label {
          font-size: 11.5px;
          font-weight: 700;
          color: #475569;
          text-transform: uppercase;
          letter-spacing: 0.05em;
        }
        .dash-kpi-value {
          font-size: 29px;
          font-weight: 800;
          color: #0b1d51;
          line-height: 1.15;
          font-family: var(--font-family-title);
          margin-top: 4px;
        }
        .dash-kpi-icon {
          width: 44px;
          height: 44px;
          border-radius: 12px;
          display: flex;
          align-items: center;
          justify-content: center;
          color: #ffffff;
          flex-shrink: 0;
          box-shadow: 0 6px 14px rgba(11, 29, 81, 0.2);
        }
        .dash-kpi-footer {
          display: flex;
          align-items: center;
          justify-content: space-between;
          font-size: 12px;
          font-weight: 600;
          color: #0f2557;
          padding-top: 10px;
          border-top: 1px solid #eef3fc;
        }
        .dash-charts-grid {
          display: grid;
          grid-template-columns: minmax(0, 1.55fr) minmax(320px, 1fr);
          gap: 20px;
        }
        @media (max-width: 1024px) {
          .dash-charts-grid { grid-template-columns: 1fr; }
        }
        .dash-navy-card {
          background: #ffffff;
          border: 1px solid #d5e1f7;
          border-radius: 16px;
          padding: 20px;
          box-shadow: 0 8px 24px rgba(11, 29, 81, 0.06);
          animation: dashSlideUp 0.45s ease both;
        }
        .dash-card-header {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 12px;
          flex-wrap: wrap;
          margin-bottom: 16px;
        }
        .dash-card-title {
          display: flex;
          align-items: center;
          gap: 9px;
          font-size: 15.5px;
          font-weight: 800;
          color: #0b1d51;
          margin: 0;
          font-family: var(--font-family-title);
        }
        .dash-card-subtitle {
          font-size: 12px;
          color: #64748b;
          margin-top: 2px;
        }
        .dash-seg-toggle {
          display: inline-flex;
          padding: 3px;
          border-radius: 10px;
          background: #eef3fc;
          border: 1px solid #cbd9f5;
          gap: 3px;
        }
        .dash-seg-btn {
          border: none;
          background: transparent;
          color: #0f2557;
          font-size: 11.5px;
          font-weight: 700;
          padding: 5px 10px;
          border-radius: 7px;
          cursor: pointer;
          transition: background 0.18s ease, color 0.18s ease;
        }
        .dash-seg-btn.active {
          background: linear-gradient(135deg, #0b1d51 0%, #1b3b82 100%);
          color: #ffffff;
          box-shadow: 0 2px 8px rgba(11, 29, 81, 0.3);
        }
        .dash-line-draw {
          stroke-dasharray: 1600;
          animation: dashLineDraw 1.3s cubic-bezier(0.22, 1, 0.36, 1) forwards;
        }
        .dash-line-flow {
          stroke-dasharray: 8 10;
          animation: dashFlowDash 1.4s linear infinite;
        }
        .dash-donut-spin {
          animation: dashDonutOrbit 26s linear infinite;
          transform-origin: center center;
        }
        .dash-donut-stage:hover .dash-donut-spin {
          animation-play-state: paused;
        }
        .dash-donut-slice {
          transition: transform 0.2s ease, opacity 0.2s ease;
          transform-origin: 0 0;
          cursor: pointer;
        }
        .dash-donut-slice:hover,
        .dash-donut-slice.is-active {
          transform: scale(1.055);
        }
        .dash-legend-pill {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 8px;
          padding: 7px 10px;
          border-radius: 10px;
          border: 1px solid #d5e1f7;
          background: #f8faff;
          font-size: 12px;
          cursor: pointer;
          transition: border-color 0.15s ease, transform 0.15s ease, background 0.15s ease;
        }
        .dash-legend-pill:hover,
        .dash-legend-pill.is-active {
          border-color: #1b3b82;
          background: #eef3fc;
          transform: translateY(-1px);
        }
        .dash-running-track {
          position: relative;
          height: 9px;
          border-radius: 999px;
          background: #e2e8f0;
          overflow: hidden;
        }
        .dash-running-fill {
          position: relative;
          height: 100%;
          border-radius: 999px;
          overflow: hidden;
          transition: width 0.55s cubic-bezier(0.22, 1, 0.36, 1);
        }
        .dash-running-fill::after {
          content: '';
          position: absolute;
          top: 0;
          left: 0;
          width: 45%;
          height: 100%;
          background: linear-gradient(90deg, rgba(255,255,255,0) 0%, rgba(255,255,255,0.55) 50%, rgba(255,255,255,0) 100%);
          animation: dashBarShimmer 2s ease-in-out infinite;
        }
        .dash-health-grid {
          display: grid;
          grid-template-columns: repeat(3, minmax(0, 1fr));
          gap: 10px;
        }
        .dash-lot-tile {
          padding: 12px 14px;
          border-radius: 12px;
          border: 1px solid #cbd9f5;
          border-left: 4px solid #0f2557;
          background: linear-gradient(145deg, #ffffff 0%, #f1f5fc 100%);
          transition: border-color 0.18s ease, transform 0.18s ease, box-shadow 0.18s ease;
        }
        .dash-lot-tile:hover {
          border-color: #1b3b82;
          transform: translateY(-2px);
          box-shadow: 0 8px 18px rgba(11, 29, 81, 0.12);
        }
        .dash-watchlist-row {
          display: flex;
          align-items: center;
          justify-content: space-between;
          gap: 10px;
          padding: 9px 12px;
          border-radius: 10px;
          background: #f8faff;
          border: 1px solid #d5e1f7;
          font-size: 12px;
        }
        /* Dark theme compatibility */
        body.dark-theme .dash-navy-banner {
          background: linear-gradient(125deg, #061026 0%, #0b1d51 55%, #162e6e 100%);
          border-color: rgba(45, 212, 191, 0.25);
        }
        body.dark-theme .dash-kpi-card,
        body.dark-theme .dash-navy-card {
          background: linear-gradient(180deg, rgba(10, 25, 31, 0.94) 0%, rgba(6, 15, 19, 0.98) 100%);
          border-color: rgba(45, 212, 191, 0.22);
          box-shadow: 0 10px 26px rgba(0, 0, 0, 0.45);
        }
        body.dark-theme .dash-kpi-label,
        body.dark-theme .dash-card-subtitle { color: #94a3b8; }
        body.dark-theme .dash-kpi-value,
        body.dark-theme .dash-card-title { color: #f8fafc; }
        body.dark-theme .dash-kpi-footer {
          color: #5eead4;
          border-top-color: rgba(45, 212, 191, 0.16);
        }
        body.dark-theme .dash-seg-toggle {
          background: rgba(13, 31, 38, 0.9);
          border-color: rgba(45, 212, 191, 0.22);
        }
        body.dark-theme .dash-seg-btn { color: #94a3b8; }
        body.dark-theme .dash-seg-btn.active {
          background: #14b8a6;
          color: #041a1d;
        }
        body.dark-theme .dash-legend-pill,
        body.dark-theme .dash-lot-tile,
        body.dark-theme .dash-watchlist-row {
          background: rgba(11, 29, 36, 0.85);
          border-color: rgba(45, 212, 191, 0.2);
        }
        body.dark-theme .dash-running-track { background: #0d2229; }
        body.dark-theme .dash-donut-hole { fill: #081419 !important; }
      `}</style>

      {/* Royal Navy & White Executive Header with Quick Actions */}
      <div className="dash-navy-banner print-hide">
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flexWrap: 'wrap' }}>
            <span style={{ fontSize: '19px', fontWeight: '800', fontFamily: 'var(--font-family-title)', letterSpacing: '-0.01em' }}>
              Royal Navy Operations Command
            </span>
            <span className="dash-live-badge">
              <span className="dash-live-dot" />
              LIVE ANALYTICS
            </span>
          </div>
          <div style={{ fontSize: '12.5px', opacity: 0.85, marginTop: '4px' }}>
            Real-time BOM pipeline, material movement, and inventory health
          </div>
        </div>

        <div className="dash-quick-actions">
          <button type="button" className="dash-quick-btn" onClick={() => onNavigate?.('design')}>
            <Sparkles size={13} />
            Designs &amp; BOM
          </button>
          <button type="button" className="dash-quick-btn" onClick={() => onNavigate?.('material_verification')}>
            <CheckSquare size={13} />
            Verify Materials
          </button>
          <button type="button" className="dash-quick-btn" onClick={() => onNavigate?.('weight_capture')}>
            <Scale size={13} />
            Weight Capture
          </button>
          <button type="button" className="dash-quick-btn" onClick={() => onNavigate?.('history')}>
            <Package size={13} />
            Issue History
          </button>
          <button
            type="button"
            className="dash-quick-btn"
            onClick={handleManualRefresh}
            title="Refresh live feeds"
          >
            <RefreshCw size={13} className={isRefreshing ? 'dash-spin' : ''} />
            Refresh
          </button>
        </div>
      </div>

      {/* Top 4 KPI Cards (No Total Stock Units card) */}
      <div className="dash-kpi-grid print-hide">
        <div className="dash-kpi-card" style={{ '--kpi-accent': '#0f2557' }} onClick={() => onNavigate?.('design')}>
          <div className="dash-kpi-top">
            <div>
              <div className="dash-kpi-label">Active Designs / Lots</div>
              <div className="dash-kpi-value">{(stats.activeDesigns ?? designs.length).toLocaleString()}</div>
            </div>
            <div className="dash-kpi-icon" style={{ background: 'linear-gradient(135deg, #1b3b82 0%, #0b1d51 100%)' }}>
              <Layers size={20} />
            </div>
          </div>
          <div className="dash-kpi-footer">
            <span>{designStatusStats.approved} approved • {designStatusStats.draft} draft</span>
            <ArrowUpRight size={14} />
          </div>
        </div>

        <div className="dash-kpi-card" style={{ '--kpi-accent': '#f59e0b' }} onClick={() => onNavigate?.('material_verification')}>
          <div className="dash-kpi-top">
            <div>
              <div className="dash-kpi-label">Pending Verification</div>
              <div className="dash-kpi-value">{pendingVerificationCount.toLocaleString()}</div>
            </div>
            <div className="dash-kpi-icon" style={{ background: 'linear-gradient(135deg, #fbbf24 0%, #d97706 100%)', boxShadow: '0 6px 14px rgba(245, 158, 11, 0.28)' }}>
              <ShieldCheck size={20} />
            </div>
          </div>
          <div className="dash-kpi-footer" style={{ color: '#b45309' }}>
            <span>{designStatusStats.verificationPct}% of total designs in review</span>
            <ArrowUpRight size={14} />
          </div>
        </div>

        <div className="dash-kpi-card" style={{ '--kpi-accent': '#10b981' }} onClick={() => onNavigate?.('history')}>
          <div className="dash-kpi-top">
            <div>
              <div className="dash-kpi-label">Today&apos;s Material Issues</div>
              <div className="dash-kpi-value">{materialIssueAnalytics.todayTotalQty.toLocaleString()}</div>
            </div>
            <div className="dash-kpi-icon" style={{ background: 'linear-gradient(135deg, #34d399 0%, #059669 100%)', boxShadow: '0 6px 14px rgba(16, 185, 129, 0.28)' }}>
              <Package size={20} />
            </div>
          </div>
          <div className="dash-kpi-footer" style={{ color: '#059669' }}>
            <span>{materialIssueAnalytics.todayItemCount} items across {materialIssueAnalytics.todaySlips} slips</span>
            <ArrowUpRight size={14} />
          </div>
        </div>

        <div
          className="dash-kpi-card"
          style={{ '--kpi-accent': lowStockCount > 0 ? '#e11d48' : '#06b6d4' }}
          onClick={() => onNavigate?.('material_details')}
        >
          <div className="dash-kpi-top">
            <div>
              <div className="dash-kpi-label">Low Stock Alerts</div>
              <div
                className="dash-kpi-value"
                style={{ color: lowStockCount > 0 ? '#e11d48' : '#059669' }}
              >
                {lowStockCount}
              </div>
            </div>
            <div
              className="dash-kpi-icon"
              style={{
                background:
                  lowStockCount > 0
                    ? 'linear-gradient(135deg, #fb7185 0%, #e11d48 100%)'
                    : 'linear-gradient(135deg, #22d3ee 0%, #0284c7 100%)',
                boxShadow:
                  lowStockCount > 0
                    ? '0 6px 14px rgba(244, 63, 94, 0.28)'
                    : '0 6px 14px rgba(6, 182, 212, 0.28)'
              }}
            >
              {lowStockCount > 0 ? <AlertTriangle size={20} /> : <CheckCircle2 size={20} />}
            </div>
          </div>
          <div className="dash-kpi-footer" style={{ color: lowStockCount > 0 ? '#e11d48' : '#0284c7' }}>
            <span>{inventoryHealth.healthyPct}% SKUs at healthy levels</span>
            <ArrowUpRight size={14} />
          </div>
        </div>
      </div>

      {/* Primary Animated Running Graphs Row */}
      <div className="dash-charts-grid print-hide">
        {/* Animated Running Area + Line Chart */}
        <div className="dash-navy-card">
          <div className="dash-card-header">
            <div>
              <h2 className="dash-card-title">
                <span style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '8px',
                  background: 'linear-gradient(135deg, #1b3b82 0%, #0b1d51 100%)',
                  color: '#ffffff',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <Activity size={15} />
                </span>
                Material Movement &amp; Intake Trend
              </h2>
              <div className="dash-card-subtitle">
                Animated live stream of issued quantities vs. added pieces
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
              <div className="dash-seg-toggle">
                <button
                  type="button"
                  className={`dash-seg-btn ${trendSeries === 'both' ? 'active' : ''}`}
                  onClick={() => setTrendSeries('both')}
                >
                  All
                </button>
                <button
                  type="button"
                  className={`dash-seg-btn ${trendSeries === 'issued' ? 'active' : ''}`}
                  onClick={() => setTrendSeries('issued')}
                >
                  Issued
                </button>
                <button
                  type="button"
                  className={`dash-seg-btn ${trendSeries === 'added' ? 'active' : ''}`}
                  onClick={() => setTrendSeries('added')}
                >
                  Added
                </button>
              </div>
              <div className="dash-seg-toggle">
                {[7, 14, 30].map(days => (
                  <button
                    key={days}
                    type="button"
                    className={`dash-seg-btn ${trendRange === days ? 'active' : ''}`}
                    onClick={() => setTrendRange(days)}
                  >
                    {days}D
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div style={{ position: 'relative', width: '100%', overflowX: 'auto' }}>
            <svg key={`trend-${trendRange}-${trendSeries}`} viewBox={`0 0 ${chartW} ${chartH}`} style={{ width: '100%', height: 'auto', minWidth: '420px', display: 'block' }}>
              <defs>
                <linearGradient id="navyIssuedArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#0f2557" stopOpacity="0.34" />
                  <stop offset="65%" stopColor="#1d4ed8" stopOpacity="0.12" />
                  <stop offset="100%" stopColor="#eef3fc" stopOpacity="0.01" />
                </linearGradient>
                <linearGradient id="navyAddedArea" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#10b981" stopOpacity="0.24" />
                  <stop offset="100%" stopColor="#10b981" stopOpacity="0.01" />
                </linearGradient>
                <linearGradient id="navyLineStroke" x1="0" y1="0" x2="1" y2="0">
                  <stop offset="0%" stopColor="#0b1d51" />
                  <stop offset="50%" stopColor="#1d4ed8" />
                  <stop offset="100%" stopColor="#06b6d4" />
                </linearGradient>
              </defs>

              {/* Grid Lines */}
              {[0, 0.25, 0.5, 0.75, 1].map((t, i) => {
                const y = padT + innerH - t * innerH;
                const val = Math.round(t * maxTrendVal);
                return (
                  <g key={i}>
                    <line
                      x1={padL}
                      y1={y}
                      x2={chartW - padR}
                      y2={y}
                      stroke="#d5e1f7"
                      strokeDasharray={t === 0 ? 'none' : '3 3'}
                    />
                    <text x={padL - 8} y={y + 4} textAnchor="end" fontSize="10" fontWeight="600" fill="#64748b">
                      {val >= 1000 ? `${(val / 1000).toFixed(1)}k` : val}
                    </text>
                  </g>
                );
              })}

              {/* Issued Series */}
              {(trendSeries === 'both' || trendSeries === 'issued') && issuedAreaPath && (
                <>
                  <path d={issuedAreaPath} fill="url(#navyIssuedArea)" />
                  <path
                    className="dash-line-draw"
                    d={issuedLinePath}
                    fill="none"
                    stroke="url(#navyLineStroke)"
                    strokeWidth="3"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <path
                    className="dash-line-flow"
                    d={issuedLinePath}
                    fill="none"
                    stroke="#93c5fd"
                    strokeWidth="2"
                    strokeLinecap="round"
                    opacity="0.75"
                  />
                  <circle r="4.5" fill="#0f2557" stroke="#ffffff" strokeWidth="1.5">
                    <animateMotion dur="3.6s" repeatCount="indefinite" path={issuedLinePath} />
                  </circle>
                </>
              )}

              {/* Added Series */}
              {(trendSeries === 'both' || trendSeries === 'added') && addedAreaPath && (
                <>
                  <path d={addedAreaPath} fill="url(#navyAddedArea)" />
                  <path
                    className="dash-line-draw"
                    d={addedLinePath}
                    fill="none"
                    stroke="#10b981"
                    strokeWidth="2.5"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  <circle r="4" fill="#10b981" stroke="#ffffff" strokeWidth="1.5">
                    <animateMotion dur="4.2s" repeatCount="indefinite" path={addedLinePath} />
                  </circle>
                </>
              )}

              {/* Hover Guide Line */}
              {hoveredTrendIdx != null && trendPoints[hoveredTrendIdx] && (
                <line
                  x1={trendPoints[hoveredTrendIdx].x}
                  y1={padT}
                  x2={trendPoints[hoveredTrendIdx].x}
                  y2={padT + innerH}
                  stroke="#0f2557"
                  strokeWidth="1.2"
                  strokeDasharray="3 3"
                />
              )}

              {/* Data Points & X-Axis Labels */}
              {trendPoints.map((pt, idx) => {
                const labelStep = trendRange === 7 ? 1 : trendRange === 14 ? 2 : 5;
                const showLabel = idx % labelStep === 0 || idx === trendPoints.length - 1;
                const isHovered = hoveredTrendIdx === idx;
                return (
                  <g
                    key={pt.key}
                    onMouseEnter={() => setHoveredTrendIdx(idx)}
                    onMouseLeave={() => setHoveredTrendIdx(null)}
                    style={{ cursor: 'pointer' }}
                  >
                    <rect
                      x={pt.x - innerW / trendPoints.length / 2}
                      y={padT}
                      width={innerW / trendPoints.length}
                      height={innerH + 18}
                      fill="transparent"
                    />
                    {(trendSeries === 'both' || trendSeries === 'issued') && (
                      <circle
                        cx={pt.x}
                        cy={pt.yIssued}
                        r={isHovered ? 5.5 : 3.2}
                        fill="#0f2557"
                        stroke="#ffffff"
                        strokeWidth="1.6"
                      />
                    )}
                    {(trendSeries === 'both' || trendSeries === 'added') && (
                      <circle
                        cx={pt.x}
                        cy={pt.yAdded}
                        r={isHovered ? 5 : 2.8}
                        fill="#10b981"
                        stroke="#ffffff"
                        strokeWidth="1.6"
                      />
                    )}
                    {showLabel && (
                      <text
                        x={pt.x}
                        y={chartH - 8}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight={isHovered ? '800' : '600'}
                        fill={isHovered ? '#0b1d51' : '#64748b'}
                      >
                        {pt.shortLabel}
                      </text>
                    )}
                  </g>
                );
              })}
            </svg>

            {hoveredTrendIdx != null && trendPoints[hoveredTrendIdx] && (
              <div
                style={{
                  position: 'absolute',
                  top: '8px',
                  right: '12px',
                  background: 'var(--bg-card, #ffffff)',
                  border: '1px solid #93b4f0',
                  borderRadius: '10px',
                  padding: '8px 12px',
                  boxShadow: '0 8px 20px rgba(11, 29, 81, 0.16)',
                  fontSize: '11.5px',
                  pointerEvents: 'none',
                  zIndex: 5
                }}
              >
                <div style={{ fontWeight: '800', color: '#0b1d51', marginBottom: '4px' }}>
                  {trendPoints[hoveredTrendIdx].label}
                </div>
                <div style={{ display: 'flex', gap: '12px' }}>
                  <span style={{ color: '#0f2557', fontWeight: '700' }}>
                    Issued: {trendPoints[hoveredTrendIdx].issued.toLocaleString()}
                  </span>
                  <span style={{ color: '#10b981', fontWeight: '700' }}>
                    Added: {trendPoints[hoveredTrendIdx].added.toLocaleString()}
                  </span>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Animated Multi-Color Design Distribution + BOM Pipeline */}
        <div className="dash-navy-card" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '12px' }}>
          <div className="dash-card-header" style={{ marginBottom: '4px' }}>
            <div>
              <h2 className="dash-card-title">
                <span style={{
                  width: '28px',
                  height: '28px',
                  borderRadius: '8px',
                  background: 'linear-gradient(135deg, #8b5cf6 0%, #6d28d9 100%)',
                  color: '#ffffff',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center'
                }}>
                  <PieChartIcon size={15} />
                </span>
                Design Distribution &amp; Pipeline
              </h2>
              <div className="dash-card-subtitle">Styles by category &amp; approval stage</div>
            </div>
          </div>

          <div className="dash-donut-stage" style={{ position: 'relative', height: '188px', display: 'flex', alignItems: 'center', justifyContent: 'center' }}>
            <svg className="dash-donut-spin" width="178" height="178" viewBox="-1.08 -1.08 2.16 2.16">
              {donutSlices.map((s, idx) => (
                <path
                  key={s.name}
                  className={`dash-donut-slice ${hoveredSliceIdx === idx ? 'is-active' : ''}`}
                  d={s.pathData}
                  fill={s.color}
                  stroke="#ffffff"
                  strokeWidth="0.025"
                  opacity={hoveredSliceIdx == null || hoveredSliceIdx === idx ? 1 : 0.48}
                  onMouseEnter={() => setHoveredSliceIdx(idx)}
                  onMouseLeave={() => setHoveredSliceIdx(null)}
                />
              ))}
              <circle className="dash-donut-hole" cx="0" cy="0" r="0.6" fill="#ffffff" />
            </svg>

            <div
              style={{
                position: 'absolute',
                width: '92px',
                height: '92px',
                borderRadius: '999px',
                background: 'radial-gradient(circle at 35% 30%, #ffffff 0%, #eef3fc 100%)',
                border: '2px solid #cbd9f5',
                boxShadow: '0 6px 16px rgba(11, 29, 81, 0.14)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                textAlign: 'center',
                pointerEvents: 'none'
              }}
            >
              <span style={{ fontSize: '22px', fontWeight: '800', color: '#0b1d51', lineHeight: 1.05, fontFamily: 'var(--font-family-title)' }}>
                {activeSlice ? `${activeSlice.value}%` : (stats.activeDesigns ?? designs.length)}
              </span>
              <span
                style={{
                  fontSize: '9.5px',
                  color: '#0f2557',
                  fontWeight: '800',
                  textTransform: 'uppercase',
                  letterSpacing: '0.05em',
                  marginTop: '3px',
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                  maxWidth: '80px'
                }}
              >
                {activeSlice ? activeSlice.name : 'Designs'}
              </span>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '7px' }}>
            {donutSlices.slice(0, 4).map((cat, idx) => (
              <div
                key={cat.name}
                className={`dash-legend-pill ${hoveredSliceIdx === idx ? 'is-active' : ''}`}
                onMouseEnter={() => setHoveredSliceIdx(idx)}
                onMouseLeave={() => setHoveredSliceIdx(null)}
              >
                <span style={{ display: 'flex', alignItems: 'center', gap: '6px', minWidth: 0 }}>
                  <span style={{ width: '9px', height: '9px', borderRadius: '999px', backgroundColor: cat.color, boxShadow: `0 0 6px ${cat.color}88`, flexShrink: 0 }} />
                  <span style={{ fontWeight: '700', color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                    {cat.name}
                  </span>
                </span>
                <span style={{ fontWeight: '800', color: cat.color, flexShrink: 0 }}>{cat.value}%</span>
              </div>
            ))}
          </div>

          {/* BOM Design Pipeline Bar */}
          <div style={{ paddingTop: '10px', borderTop: '1px solid #eef3fc' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '11.5px', fontWeight: '700', color: '#0b1d51', marginBottom: '6px' }}>
              <span>BOM Approval Pipeline</span>
              <span style={{ color: '#059669' }}>{designStatusStats.approvedPct}% Approved</span>
            </div>
            <div style={{ height: '9px', borderRadius: '999px', overflow: 'hidden', display: 'flex', background: '#e2e8f0', gap: '2px' }}>
              {designStatusStats.approvedPct > 0 && (
                <div className="dash-running-fill" style={{ width: `${designStatusStats.approvedPct}%`, background: 'linear-gradient(90deg, #10b981, #34d399)' }} title={`Approved: ${designStatusStats.approved}`} />
              )}
              {designStatusStats.verificationPct > 0 && (
                <div className="dash-running-fill" style={{ width: `${designStatusStats.verificationPct}%`, background: 'linear-gradient(90deg, #f59e0b, #fbbf24)' }} title={`In Verification: ${designStatusStats.inVerification}`} />
              )}
              {designStatusStats.draftPct > 0 && (
                <div className="dash-running-fill" style={{ width: `${designStatusStats.draftPct}%`, background: 'linear-gradient(90deg, #0f2557, #3b82f6)' }} title={`Draft / Other: ${designStatusStats.draft}`} />
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Secondary Row: Recent Transactions + Inventory Health & Low Stock Watchlist */}
      <div className="split-view">
        {/* Left Column: Recent Transactions */}
        <div className="panel transactions-panel" style={{ marginBottom: 0, borderColor: '#d5e1f7' }}>
          <div style={{ display: 'block', borderBottom: '1px solid #d5e1f7', paddingBottom: '12px', marginBottom: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
              <h2 className="panel-title" style={{ margin: 0, color: '#0b1d51' }}>
                <Clock size={17} style={{ color: '#0f2557' }} />
                Recent Transactions
              </h2>
              <div style={{ display: 'flex', gap: '6px' }} className="print-hide">
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handleExportTransactionsCsv}
                  style={{ height: '32px', padding: '0 11px', display: 'flex', alignItems: 'center', gap: '5px', borderColor: '#cbd9f5', color: '#0f2557' }}
                >
                  <Download size={13} />
                  <span>CSV</span>
                </button>
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={handlePrint}
                  style={{ height: '32px', padding: '0 11px', display: 'flex', alignItems: 'center', gap: '5px', borderColor: '#cbd9f5', color: '#0f2557' }}
                >
                  <Printer size={13} />
                  <span>Print</span>
                </button>
              </div>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }} className="print-hide">
              <div style={{ position: 'relative', flex: '1 1 150px', minWidth: '130px' }}>
                <span style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#0f2557', display: 'flex', alignItems: 'center' }}>
                  <Search size={13} />
                </span>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Search ID, item, status..."
                  value={searchQuery}
                  onChange={e => setSearchQuery(e.target.value)}
                  style={{ paddingLeft: '28px', height: '32px', fontSize: '12px', border: '1px solid #cbd9f5', borderRadius: '8px', width: '100%' }}
                />
              </div>
              <select value={txTypeFilter} onChange={e => { setTxTypeFilter(e.target.value); setTxPage(5); }} style={selectStyle}>
                <option value="Product Design">Latest BOMs (Created / Approved)</option>
                <option value="all">All Types</option>
                {txTypes.filter(tp => tp !== 'Product Design').map(tp => (
                  <option key={tp} value={tp}>{tp}</option>
                ))}
              </select>
              <select value={txStatusFilter} onChange={e => setTxStatusFilter(e.target.value)} style={selectStyle}>
                <option value="all">All Status</option>
                {txStatuses.map(s => <option key={s} value={s}>{s}</option>)}
              </select>
              <select value={txDateFilter} onChange={e => setTxDateFilter(e.target.value)} style={selectStyle}>
                <option value="all">All Dates</option>
                <option value="today">Today</option>
                <option value="week">Last 7 Days</option>
                <option value="month">Last 30 Days</option>
              </select>
              <select value={txSort} onChange={e => { setTxSort(e.target.value); setTxPage(5); }} style={selectStyle}>
                <option value="latest">Latest First</option>
                <option value="oldest">Oldest First</option>
              </select>
              {(searchQuery || txTypeFilter !== 'Product Design' || txStatusFilter !== 'all' || txDateFilter !== 'all' || txSort !== 'latest') && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => {
                    setSearchQuery('');
                    setTxTypeFilter('Product Design');
                    setTxStatusFilter('all');
                    setTxDateFilter('all');
                    setTxSort('latest');
                    setTxPage(5);
                  }}
                  style={{ height: '32px', padding: '0 10px', fontSize: '12px' }}
                >
                  Reset
                </button>
              )}
            </div>
          </div>

          <div className="custom-table-container">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>ID</th>
                  <th>Item Name</th>
                  <th>Type</th>
                  <th>Date</th>
                  <th>Status</th>
                </tr>
              </thead>
              <tbody>
                {filteredTransactions.length === 0 ? (
                  <tr>
                    <td colSpan="5" style={{ textAlign: 'center', color: 'var(--text-muted)' }}>
                      No recent transactions found.
                    </td>
                  </tr>
                ) : (
                  filteredTransactions.slice(0, txPage).map((t, idx) => (
                    <tr key={`${t.type}-${t.id}-${idx}`}>
                      <td style={{ fontWeight: '700', color: '#0f2557' }}>{t.id}</td>
                      <td>{t.itemName}</td>
                      <td>{t.type === 'Product Design' ? 'BOM / Design' : t.type}</td>
                      <td>{t.date}</td>
                      <td>
                        <span className={`status-badge ${(t.status || '').toLowerCase().replace(/\s+/g, '-')}`}>
                          {t.status}
                        </span>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
            {filteredTransactions.length > 0 && (
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 4px', flexWrap: 'wrap', gap: '8px' }}>
                <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                  Showing {Math.min(txPage, filteredTransactions.length)} of {filteredTransactions.length} entries
                </span>
                <div style={{ display: 'flex', gap: '6px' }}>
                  {txPage < filteredTransactions.length && (
                    <button className="btn btn-secondary btn-sm" onClick={() => setTxPage(p => p + 5)} style={{ fontSize: '12px', padding: '0 12px', height: '30px' }}>
                      Show More (+5)
                    </button>
                  )}
                  {txPage > 5 && (
                    <button className="btn btn-secondary btn-sm" onClick={() => setTxPage(5)} style={{ fontSize: '12px', padding: '0 12px', height: '30px' }}>
                      Show Less
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Column: Inventory Health, Low Stock Watchlist & Top Categories */}
        <div className="dash-navy-card print-hide" style={{ display: 'flex', flexDirection: 'column', justifyContent: 'space-between', gap: '16px' }}>
          <div>
            <div className="dash-card-header" style={{ marginBottom: '12px' }}>
              <div>
                <h2 className="dash-card-title">
                  <span style={{
                    width: '28px',
                    height: '28px',
                    borderRadius: '8px',
                    background: 'linear-gradient(135deg, #10b981 0%, #059669 100%)',
                    color: '#ffffff',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}>
                    <BarChart3 size={15} />
                  </span>
                  Inventory Health &amp; Alerts
                </h2>
                <div className="dash-card-subtitle">SKU stock status &amp; restock watchlist</div>
              </div>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => onNavigate?.('material_details')}
                style={{ height: '30px', fontSize: '11.5px', padding: '0 10px', borderColor: '#cbd9f5', color: '#0f2557' }}
              >
                Manage Stock →
              </button>
            </div>

            <div style={{ marginBottom: '12px' }}>
              <div style={{ height: '12px', borderRadius: '999px', overflow: 'hidden', display: 'flex', background: '#e2e8f0', gap: '2px' }}>
                {inventoryHealth.healthyPct > 0 && (
                  <div className="dash-running-fill" style={{ width: `${inventoryHealth.healthyPct}%`, background: 'linear-gradient(90deg, #10b981, #34d399)' }} title={`Healthy: ${inventoryHealth.healthy}`} />
                )}
                {inventoryHealth.lowPct > 0 && (
                  <div className="dash-running-fill" style={{ width: `${inventoryHealth.lowPct}%`, background: 'linear-gradient(90deg, #f59e0b, #fbbf24)' }} title={`Low Stock: ${inventoryHealth.low}`} />
                )}
                {inventoryHealth.outPct > 0 && (
                  <div className="dash-running-fill" style={{ width: `${inventoryHealth.outPct}%`, background: 'linear-gradient(90deg, #f43f5e, #fb7185)' }} title={`Out of Stock: ${inventoryHealth.outOfStock}`} />
                )}
              </div>
            </div>

            <div className="dash-health-grid">
              <div style={{ padding: '10px', borderRadius: '10px', background: 'linear-gradient(145deg, #ecfdf5 0%, #ffffff 100%)', border: '1px solid #a7f3d0' }}>
                <div style={{ fontSize: '11px', color: '#059669', fontWeight: '700' }}>Healthy</div>
                <div style={{ fontSize: '19px', fontWeight: '800', color: '#064e3b' }}>{inventoryHealth.healthy}</div>
                <div style={{ fontSize: '11px', color: '#047857' }}>{inventoryHealth.healthyPct}% SKUs</div>
              </div>
              <div style={{ padding: '10px', borderRadius: '10px', background: 'linear-gradient(145deg, #fffbeb 0%, #ffffff 100%)', border: '1px solid #fde68a' }}>
                <div style={{ fontSize: '11px', color: '#d97706', fontWeight: '700' }}>Low Stock</div>
                <div style={{ fontSize: '19px', fontWeight: '800', color: '#78350f' }}>{inventoryHealth.low}</div>
                <div style={{ fontSize: '11px', color: '#b45309' }}>{inventoryHealth.lowPct}% SKUs</div>
              </div>
              <div style={{ padding: '10px', borderRadius: '10px', background: 'linear-gradient(145deg, #fff1f2 0%, #ffffff 100%)', border: '1px solid #fecdd3' }}>
                <div style={{ fontSize: '11px', color: '#e11d48', fontWeight: '700' }}>Out of Stock</div>
                <div style={{ fontSize: '19px', fontWeight: '800', color: '#881337' }}>{inventoryHealth.outOfStock}</div>
                <div style={{ fontSize: '11px', color: '#be123c' }}>{inventoryHealth.outPct}% SKUs</div>
              </div>
            </div>
          </div>

          {/* Low Stock Watchlist */}
          {inventoryHealth.criticalItems.length > 0 && (
            <div>
              <div style={{ fontSize: '12.5px', fontWeight: '800', color: '#0b1d51', marginBottom: '8px', display: 'flex', alignItems: 'center', gap: '6px' }}>
                <AlertTriangle size={14} style={{ color: '#e11d48' }} />
                Restock Watchlist
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '7px' }}>
                {inventoryHealth.criticalItems.map((m, idx) => (
                  <div key={m.id || idx} className="dash-watchlist-row">
                    <div style={{ minWidth: 0 }}>
                      <div style={{ fontWeight: '700', color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {m.name}
                      </div>
                      <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>
                        {m.category || 'Material'} • Min: {m.threshold}
                      </div>
                    </div>
                    <span
                      style={{
                        flexShrink: 0,
                        padding: '3px 9px',
                        borderRadius: '999px',
                        fontWeight: '800',
                        fontSize: '11px',
                        background: m.severity === 'out' ? '#fff1f2' : '#fffbeb',
                        color: m.severity === 'out' ? '#e11d48' : '#d97706',
                        border: `1px solid ${m.severity === 'out' ? '#fecdd3' : '#fde68a'}`
                      }}
                    >
                      {m.stock <= 0 ? 'Out of Stock' : `${m.stock} left`}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Top Material Categories */}
          <div>
            <div style={{ fontSize: '12.5px', fontWeight: '800', color: '#0b1d51', marginBottom: '10px' }}>
              Top Material Categories by Stock
            </div>
            {inventoryHealth.topStockCategories.length === 0 ? (
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>No material stock data available.</div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                {inventoryHealth.topStockCategories.map((cat, idx) => {
                  const maxCatQty = inventoryHealth.topStockCategories[0]?.qty || 1;
                  const pct = Math.max(8, Math.round((cat.qty / maxCatQty) * 100));
                  const barGradients = [
                    'linear-gradient(90deg, #0b1d51 0%, #2563eb 100%)',
                    'linear-gradient(90deg, #059669 0%, #34d399 100%)',
                    'linear-gradient(90deg, #7c3aed 0%, #a78bfa 100%)',
                    'linear-gradient(90deg, #d97706 0%, #fbbf24 100%)'
                  ];
                  return (
                    <div key={cat.name} style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '12px' }}>
                        <span style={{ fontWeight: '700', color: 'var(--text-main)' }}>{cat.name}</span>
                        <span style={{ fontWeight: '800', color: '#0f2557' }}>{cat.qty.toLocaleString()}</span>
                      </div>
                      <div className="dash-running-track">
                        <div className="dash-running-fill" style={{ width: `${pct}%`, background: barGradients[idx % barGradients.length] }} />
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Material Issue Live Overview */}
      <div className="panel print-hide" style={{ marginBottom: 0, borderColor: '#d5e1f7' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', borderBottom: '1px solid #d5e1f7', paddingBottom: '14px', marginBottom: '18px' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
            <div style={{
              width: '38px',
              height: '38px',
              borderRadius: '10px',
              background: 'linear-gradient(135deg, #1b3b82 0%, #0b1d51 100%)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              color: '#ffffff',
              boxShadow: '0 4px 12px rgba(11, 29, 81, 0.25)'
            }}>
              <Package size={18} />
            </div>
            <div>
              <h2 className="panel-title" style={{ margin: 0, color: '#0b1d51' }}>Material Issue Live Overview</h2>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Today&apos;s issued items, top moving materials, and top lots by issue volume
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ padding: '5px 11px', borderRadius: '999px', backgroundColor: '#eef3fc', border: '1px solid #cbd9f5', color: '#0f2557', fontSize: '12px', fontWeight: '700' }}>
              Today: {materialIssueAnalytics.todayItemCount} Items ({materialIssueAnalytics.todaySlips} Slips)
            </span>
            <span style={{ padding: '5px 11px', borderRadius: '999px', backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', color: '#059669', fontSize: '12px', fontWeight: '700' }}>
              Today Qty: {materialIssueAnalytics.todayTotalQty.toLocaleString()} Pcs
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onNavigate?.('history')}
              style={{ height: '30px', fontSize: '12px', padding: '0 12px', borderColor: '#cbd9f5', color: '#0f2557' }}
            >
              View All Issues →
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(310px, 1fr))', gap: '18px', alignItems: 'start' }}>
          {/* Left: Today's / Recent Material Issues */}
          <div className="dash-navy-card" style={{ padding: '16px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '8px', flexWrap: 'wrap' }}>
              <div style={{ fontSize: '14px', fontWeight: '800', color: '#0b1d51' }}>
                {issueViewTab === 'today'
                  ? `Today's Material Issues (${materialIssueAnalytics.todayItemCount})`
                  : `Latest Material Issues (${materialIssueAnalytics.recentItems.length})`}
              </div>
              <div className="dash-seg-toggle">
                <button
                  type="button"
                  className={`dash-seg-btn ${issueViewTab === 'today' ? 'active' : ''}`}
                  onClick={() => { setIssueViewTab('today'); setIssuePage(5); }}
                >
                  Today ({materialIssueAnalytics.todayItemCount})
                </button>
                <button
                  type="button"
                  className={`dash-seg-btn ${issueViewTab === 'recent' ? 'active' : ''}`}
                  onClick={() => { setIssueViewTab('recent'); setIssuePage(5); }}
                >
                  Recent
                </button>
              </div>
            </div>

            {(() => {
              const fullList =
                issueViewTab === 'today' ? materialIssueAnalytics.todayItems : materialIssueAnalytics.recentItems;
              const displayList = fullList.slice(0, issuePage);

              if (fullList.length === 0) {
                return (
                  <div style={{ padding: '24px 12px', textAlign: 'center', color: 'var(--text-muted)', fontSize: '12.5px' }}>
                    {issueViewTab === 'today'
                      ? 'No materials issued today yet. Switch to "Recent" to see latest issues.'
                      : 'No material issue records found.'}
                  </div>
                );
              }

              return (
                <>
                  <div className="custom-table-container">
                    <table className="custom-table" style={{ fontSize: '12px' }}>
                      <thead>
                        <tr>
                          <th>Material</th>
                          <th>Category</th>
                          <th>Lot #</th>
                          <th>Receiver / Dept</th>
                          <th style={{ textAlign: 'right' }}>Qty</th>
                        </tr>
                      </thead>
                      <tbody>
                        {displayList.map((row, idx) => {
                          const isWithoutLot = /w\/o\s*lot|direct/i.test(row.lotId);
                          return (
                            <tr key={`${row.code}-${row.lotId}-${idx}`}>
                              <td>
                                <div style={{ fontWeight: '700', color: 'var(--text-main)' }}>{row.name}</div>
                                {row.code && row.code !== '—' && (
                                  <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>{row.code}</div>
                                )}
                              </td>
                              <td style={{ whiteSpace: 'nowrap' }}>
                                <span style={{ padding: '2px 8px', borderRadius: '999px', backgroundColor: '#eef3fc', border: '1px solid #cbd9f5', color: '#0f2557', fontSize: '11px', fontWeight: '700' }}>
                                  {row.category}
                                </span>
                              </td>
                              <td style={{ fontWeight: '700', whiteSpace: 'nowrap' }}>
                                {isWithoutLot ? (
                                  <span style={{ padding: '2px 7px', borderRadius: '6px', backgroundColor: '#f1f5f9', color: '#475569', fontSize: '10.5px', fontWeight: '700' }}>
                                    {row.lotId}
                                  </span>
                                ) : (
                                  <span style={{ color: '#0f2557' }}>#{row.lotId}</span>
                                )}
                              </td>
                              <td style={{ fontSize: '11.5px' }}>
                                <div style={{ fontWeight: '600' }}>{row.receiver}</div>
                                {row.dept && row.dept !== '—' && (
                                  <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>{row.dept}</div>
                                )}
                              </td>
                              <td style={{ textAlign: 'right', fontWeight: '800', whiteSpace: 'nowrap', color: '#059669' }}>
                                {row.qty.toLocaleString()} {row.unit}
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 4px 2px', flexWrap: 'wrap', gap: '8px' }}>
                    <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                      Showing {Math.min(issuePage, fullList.length)} of {fullList.length} entries
                    </span>
                    <div style={{ display: 'flex', gap: '6px' }}>
                      {issuePage < fullList.length && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setIssuePage(p => p + 5)}
                          style={{ fontSize: '12px', padding: '0 12px', height: '30px' }}
                        >
                          Show More (+5)
                        </button>
                      )}
                      {issuePage > 5 && (
                        <button
                          type="button"
                          className="btn btn-secondary btn-sm"
                          onClick={() => setIssuePage(5)}
                          style={{ fontSize: '12px', padding: '0 12px', height: '30px' }}
                        >
                          Show Less
                        </button>
                      )}
                    </div>
                  </div>
                </>
              );
            })()}
          </div>

          {/* Right: Animated Running Top Issued Items & Top Lots */}
          <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <div className="dash-navy-card" style={{ padding: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', fontWeight: '800', color: '#0b1d51' }}>
                  <TrendingUp size={16} style={{ color: '#0f2557' }} />
                  <span>Top Issued Items</span>
                </div>
                <span style={{ fontSize: '11px', fontWeight: '700', color: '#0f2557' }}>
                  Top {materialIssueAnalytics.topItems.length}
                </span>
              </div>
              {materialIssueAnalytics.topItems.length === 0 ? (
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', padding: '10px 0' }}>No issue data available yet.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '11px' }}>
                  {materialIssueAnalytics.topItems.map((item, idx) => {
                    const maxQty = materialIssueAnalytics.topItems[0]?.totalQty || 1;
                    const pct = Math.max(10, Math.round((item.totalQty / maxQty) * 100));
                    const barGradients = [
                      'linear-gradient(90deg, #0b1d51 0%, #2563eb 100%)',
                      'linear-gradient(90deg, #059669 0%, #34d399 100%)',
                      'linear-gradient(90deg, #7c3aed 0%, #a78bfa 100%)',
                      'linear-gradient(90deg, #d97706 0%, #fbbf24 100%)',
                      'linear-gradient(90deg, #0891b2 0%, #22d3ee 100%)',
                      'linear-gradient(90deg, #e11d48 0%, #fb7185 100%)'
                    ];
                    const solidColors = ['#0f2557', '#10b981', '#8b5cf6', '#f59e0b', '#06b6d4', '#f43f5e'];
                    const grad = barGradients[idx % barGradients.length];
                    const badgeColor = solidColors[idx % solidColors.length];
                    return (
                      <div key={`${item.code}-${idx}`} style={{ display: 'flex', flexDirection: 'column', gap: '5px', minWidth: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', gap: '10px', minWidth: 0 }}>
                          <span style={{ flex: '1 1 auto', minWidth: 0, display: 'flex', alignItems: 'center', gap: '7px', overflow: 'hidden' }}>
                            <span style={{
                              flexShrink: 0,
                              width: '20px',
                              height: '20px',
                              borderRadius: '6px',
                              background: badgeColor,
                              color: '#ffffff',
                              fontSize: '10px',
                              fontWeight: '800',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center'
                            }}>
                              {idx + 1}
                            </span>
                            <span style={{ fontWeight: '700', color: 'var(--text-main)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {item.name}
                            </span>
                          </span>
                          <span style={{ flexShrink: 0, fontWeight: '800', color: badgeColor, whiteSpace: 'nowrap', fontSize: '11.5px' }}>
                            {item.totalQty.toLocaleString()} {String(item.unit || 'PCS').toUpperCase()} • {item.issueCount}x
                          </span>
                        </div>
                        <div className="dash-running-track">
                          <div className="dash-running-fill" style={{ width: `${pct}%`, background: grad }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            <div className="dash-navy-card" style={{ padding: '16px' }}>
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', fontWeight: '800', color: '#0b1d51' }}>
                  <Award size={16} style={{ color: '#10b981' }} />
                  <span>Top Lots by Material Issue</span>
                </div>
                <span style={{ fontSize: '11px', fontWeight: '700', color: '#0f2557' }}>
                  Top {materialIssueAnalytics.topLots.length}
                </span>
              </div>
              {materialIssueAnalytics.topLots.length === 0 ? (
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', padding: '10px 0' }}>No lot issue data available yet.</div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))', gap: '10px' }}>
                  {materialIssueAnalytics.topLots.map((lot, idx) => (
                    <div key={lot.lotId} className="dash-lot-tile">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '12.5px', fontWeight: '800', color: '#0b1d51', whiteSpace: 'nowrap' }}>
                          #{idx + 1} Lot #{lot.lotId}
                        </span>
                        <span style={{
                          padding: '2px 8px',
                          borderRadius: '999px',
                          backgroundColor: '#ecfdf5',
                          border: '1px solid #a7f3d0',
                          color: '#059669',
                          fontSize: '11px',
                          fontWeight: '800',
                          whiteSpace: 'nowrap'
                        }}>
                          {lot.totalQty.toLocaleString()} pcs
                        </span>
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)', marginTop: '5px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
                        {lot.style ? `${lot.style} • ` : ''}{lot.itemCount} item(s) issued
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Material Add Transactions Section */}
      <div className="panel print-hide" style={{ marginBottom: 0, borderColor: '#d5e1f7' }}>
        <div style={{ display: 'block', borderBottom: '1px solid #d5e1f7', paddingBottom: '12px', marginBottom: '18px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px', marginBottom: '10px' }}>
            <h2 className="panel-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px', color: '#0b1d51' }}>
              <Scale size={18} style={{ color: '#0f2557' }} />
              Material Add Transactions
              <span style={{ fontSize: '11px', fontWeight: '700', background: '#eef3fc', color: '#0f2557', border: '1px solid #cbd9f5', borderRadius: '12px', padding: '2px 10px', marginLeft: '4px' }}>
                {filteredWcTransactions.length} / {weightTransactions.length} entries
              </span>
            </h2>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: '1 1 160px', minWidth: '140px' }}>
              <span style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: '#0f2557', display: 'flex', alignItems: 'center' }}>
                <Search size={13} />
              </span>
              <input
                type="text"
                className="form-input"
                placeholder="Search material, lot, location..."
                value={wcSearchQuery}
                onChange={e => setWcSearchQuery(e.target.value)}
                style={{ paddingLeft: '28px', height: '32px', fontSize: '12px', border: '1px solid #cbd9f5', borderRadius: '8px', width: '100%' }}
              />
            </div>
            <select value={wcStatusFilter} onChange={e => setWcStatusFilter(e.target.value)} style={selectStyle}>
              <option value="all">All Status</option>
              {wcStatuses.map(s => <option key={s} value={s}>{s}</option>)}
            </select>
            <select value={wcDateFilter} onChange={e => setWcDateFilter(e.target.value)} style={selectStyle}>
              <option value="all">All Dates</option>
              <option value="today">Today</option>
              <option value="week">Last 7 Days</option>
              <option value="month">Last 30 Days</option>
            </select>
            <select value={wcSort} onChange={e => { setWcSort(e.target.value); setWcPage(10); }} style={selectStyle}>
              <option value="latest">Latest First</option>
              <option value="oldest">Oldest First</option>
            </select>
            {(wcSearchQuery || wcStatusFilter !== 'all' || wcDateFilter !== 'all' || wcSort !== 'latest') && (
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => {
                  setWcSearchQuery('');
                  setWcStatusFilter('all');
                  setWcDateFilter('all');
                  setWcSort('latest');
                  setWcPage(10);
                }}
                style={{ height: '32px', padding: '0 10px', fontSize: '12px' }}
              >
                Reset
              </button>
            )}
          </div>
        </div>

        <div className="custom-table-container">
          <table className="custom-table">
            <thead>
              <tr>
                <th>#</th>
                <th>Material</th>
                <th>Lot No</th>
                <th>Supplier</th>
                <th>Location</th>
                <th>Pieces / Pkts</th>
                <th>Net Wt (kg)</th>
                <th>Captured At</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {filteredWcTransactions.length === 0 ? (
                <tr>
                  <td colSpan="9" style={{ textAlign: 'center', color: 'var(--text-muted)', padding: '24px' }}>
                    {weightTransactions.length === 0 ? 'No material add transactions found.' : 'No results for your search.'}
                  </td>
                </tr>
              ) : (
                filteredWcTransactions.slice(0, wcPage).map((w, idx) => (
                  <tr key={w.id || idx}>
                    <td style={{ fontWeight: 'bold', color: '#0f2557' }}>{w.id}</td>
                    <td>
                      <div style={{ fontWeight: '600', fontSize: '13px' }}>{w.materialName}</div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted)' }}>{w.itemCode || w.materialCode}</div>
                    </td>
                    <td style={{ fontWeight: '600' }}>{w.lotNo || '—'}</td>
                    <td style={{ fontSize: '12px' }}>{w.supplier || '—'}</td>
                    <td style={{ fontSize: '12px' }}>{w.storeLocation || '—'}</td>
                    <td style={{ textAlign: 'center' }}>
                      <span style={{ fontWeight: '700' }}>{w.pieces ?? '—'}</span>
                      <span style={{ color: 'var(--text-muted)', fontSize: '11px', marginLeft: '4px' }}>/ {w.packets ?? '—'} pkt</span>
                    </td>
                    <td style={{ fontWeight: '700', color: '#10b981' }}>
                      {w.netWeightKg != null ? `${Number(w.netWeightKg).toFixed(2)} kg` : '—'}
                    </td>
                    <td style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      {w.capturedAt
                        ? new Date(w.capturedAt).toLocaleDateString('en-IN', {
                            day: '2-digit',
                            month: 'short',
                            year: '2-digit',
                            hour: '2-digit',
                            minute: '2-digit'
                          })
                        : '—'}
                    </td>
                    <td>
                      <span className={`status-badge ${(w.status || 'captured').toLowerCase().replace(/\s+/g, '-')}`}>
                        {w.status || 'Captured'}
                      </span>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
          {filteredWcTransactions.length > 0 && (
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '10px 4px', flexWrap: 'wrap', gap: '8px' }}>
              <span style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Showing {Math.min(wcPage, filteredWcTransactions.length)} of {filteredWcTransactions.length} entries
              </span>
              <div style={{ display: 'flex', gap: '6px' }}>
                {wcPage < filteredWcTransactions.length && (
                  <button className="btn btn-secondary btn-sm" onClick={() => setWcPage(p => p + 10)} style={{ fontSize: '12px', padding: '0 12px', height: '30px' }}>
                    Show More (+10)
                  </button>
                )}
                {wcPage > 10 && (
                  <button className="btn btn-secondary btn-sm" onClick={() => setWcPage(10)} style={{ fontSize: '12px', padding: '0 12px', height: '30px' }}>
                    Show Less
                  </button>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
