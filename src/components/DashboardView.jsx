import { useState, useEffect, useMemo } from 'react';
import { getBackendUrl } from '../utils/api';
import {
  FileText, CheckSquare, Layers,
  ArrowRight, TrendingUp, PieChart, Layers3, Search, Printer,
  ClipboardList, RotateCcw, Scale, Package, Award
} from 'lucide-react';

export default function DashboardView({
  stats,
  transactions,
  designs = [],
  materials = [],
  issueLogs = [],
  onNavigate,
  currencySymbol,
  role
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

  useEffect(() => {
    fetch(`${getBackendUrl()}/api/weight-capture`)
      .then(res => res.ok ? res.json() : { success: false, data: [] })
      .then(data => {
        if (data.success && Array.isArray(data.data)) {
          setWeightTransactions(data.data);
        }
      })
      .catch(err => console.error('Dashboard weight capture fetch error:', err));

    if (!issueLogs || issueLogs.length === 0) {
      fetch(`${getBackendUrl()}/api/issues?limit=150`)
        .then(res => res.ok ? res.json() : [])
        .then(data => {
          if (Array.isArray(data)) setFetchedIssueLogs(data);
        })
        .catch(() => { });
    }
  }, [issueLogs]);

  const parseFlexDateMs = (dateStr) => {
    if (!dateStr) return 0;
    const raw = String(dateStr).trim();
    // Match DD/MM/YYYY or DD-MM-YYYY with optional HH:mm(:ss)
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
  };

  const applyDateFilter = (dateStr, filter) => {
    if (filter === 'all') return true;
    const ms = parseFlexDateMs(dateStr);
    if (!ms) return true;
    const d = new Date(ms);
    const now = new Date();
    if (filter === 'today') return d.toDateString() === now.toDateString();
    if (filter === 'week') {
      const weekAgo = new Date(); weekAgo.setDate(now.getDate() - 7);
      return d >= weekAgo;
    }
    if (filter === 'month') {
      const monthAgo = new Date(); monthAgo.setDate(now.getDate() - 30);
      return d >= monthAgo;
    }
    return true;
  };

  const sortByDate = (arr, dateField, order) => {
    return [...arr].sort((a, b) => {
      const da = parseFlexDateMs(a[dateField]);
      const db = parseFlexDateMs(b[dateField]);
      if (db !== da) return order === 'latest' ? db - da : da - db;
      const idA = Number(String(a.id || '').replace(/\D+/g, '')) || 0;
      const idB = Number(String(b.id || '').replace(/\D+/g, '')) || 0;
      return order === 'latest' ? idB - idA : idA - idB;
    });
  };

  const txTypes = [...new Set(transactions.map(t => t.type))].filter(Boolean);

  const filteredTransactions = sortByDate(
    transactions.filter(t => {
      const query = searchQuery.toLowerCase().trim();
      const matchesSearch = !query || (
        String(t.id || '').toLowerCase().includes(query) ||
        String(t.itemName || '').toLowerCase().includes(query) ||
        String(t.type || '').toLowerCase().includes(query) ||
        String(t.status || '').toLowerCase().includes(query)
      );
      const matchesType = txTypeFilter === 'all' || String(t.type || '').toLowerCase() === txTypeFilter.toLowerCase();
      const matchesStatus = txStatusFilter === 'all' || String(t.status || '').toLowerCase() === txStatusFilter.toLowerCase();
      const matchesDate = applyDateFilter(t.date, txDateFilter);
      return matchesSearch && matchesType && matchesStatus && matchesDate;
    }),
    'date',
    txSort
  );

  const filteredWcTransactions = sortByDate(
    weightTransactions.filter(w => {
      const q = wcSearchQuery.toLowerCase().trim();
      const matchesSearch = !q || (
        (w.itemCode || '').toLowerCase().includes(q) ||
        (w.materialName || '').toLowerCase().includes(q) ||
        (w.materialCode || '').toLowerCase().includes(q) ||
        (w.lotNo || '').toLowerCase().includes(q) ||
        (w.supplier || '').toLowerCase().includes(q) ||
        (w.status || '').toLowerCase().includes(q) ||
        (w.storeLocation || '').toLowerCase().includes(q)
      );
      const matchesStatus = wcStatusFilter === 'all' || (w.status || 'Captured').toLowerCase() === wcStatusFilter.toLowerCase();
      const matchesDate = applyDateFilter(w.capturedAt, wcDateFilter);
      return matchesSearch && matchesStatus && matchesDate;
    }),
    'capturedAt',
    wcSort
  );

  const handlePrint = () => {
    document.body.classList.add('print-transactions-mode');
    window.print();
  };

  // Material Issue Analytics: Today's Issued Items, Top Issued Items & Top Lots
  const materialIssueAnalytics = useMemo(() => {
    const activeLogs = (issueLogs && issueLogs.length > 0 ? issueLogs : fetchedIssueLogs)
      .filter(l => l && !l.isReturn);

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

    activeLogs.forEach(log => {
      const rawDate = log.savedAt || log.created_at || log.date || log.timestamp || '';
      const ms = parseFlexDateMs(rawDate);
      const isToday = ms > 0 && new Date(ms).toDateString() === todayStr;
      if (isToday) todaySlips += 1;

      let mats = log.materials;
      if (typeof mats === 'string') {
        try { mats = JSON.parse(mats); } catch (_) { mats = []; }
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
      topLots
    };
  }, [issueLogs, fetchedIssueLogs, designs, materials]);

  const txStatuses = [...new Set(transactions.map(t => t.status))].filter(Boolean);
  const wcStatuses = [...new Set(weightTransactions.map(w => w.status || 'Captured'))].filter(Boolean);

  const selectStyle = { height: '32px', fontSize: '12px', border: '1px solid var(--border-color)', borderRadius: 'var(--border-radius-sm)', background: 'var(--bg-secondary)', color: 'var(--text-main)', padding: '0 8px', cursor: 'pointer' };

  // Calculate distribution for the Category Pie Chart representation dynamically
  const categoryCounts = {};
  designs.forEach(d => {
    if (d.category) {
      categoryCounts[d.category] = (categoryCounts[d.category] || 0) + 1;
    }
  });

  const totalDesigns = designs.length || 1;
  const colors = ['#3b82f6', '#10b981', '#f59e0b', '#06b6d4', '#8b5cf6', '#ec4899', '#f43f5e', '#14b8a6', '#f97316', '#a855f7'];

  const categories = Object.keys(categoryCounts).map((name, idx) => ({
    name,
    value: Math.round((categoryCounts[name] / totalDesigns) * 100),
    color: colors[idx % colors.length]
  }));

  // fallback if no categories exist
  if (categories.length === 0) {
    categories.push({ name: 'No Designs', value: 100, color: '#6b7280' });
  }

  // SVG parameters for donut chart
  let cumulativePercent = 0;
  const getCoordinatesForPercent = (percent) => {
    const x = Math.cos(2 * Math.PI * percent);
    const y = Math.sin(2 * Math.PI * percent);
    return [x, y];
  };

  return (
    <div className="animate-fade dash-anim-root">
      <style>{`
        @keyframes dashFadeUp {
          0% { opacity: 0; transform: translateY(14px); }
          100% { opacity: 1; transform: translateY(0); }
        }
        @keyframes dashArrowFlow {
          0%, 100% { transform: translateX(0); opacity: 0.65; }
          50% { transform: translateX(4px); opacity: 1; }
        }
        @keyframes dashDonutReveal {
          0% { opacity: 0; transform: rotate(-120deg) scale(0.86); }
          100% { opacity: 1; transform: rotate(-90deg) scale(1); }
        }
        @keyframes dashPulseNumber {
          0%, 100% { transform: scale(1); }
          50% { transform: scale(1.03); }
        }
        .dash-anim-root .panel {
          animation: dashFadeUp 0.45s cubic-bezier(0.22, 1, 0.36, 1) both;
          transition: box-shadow 0.25s ease, transform 0.25s ease;
        }
        .dash-anim-root .split-view .panel:nth-child(1) { animation-delay: 0.08s; }
        .dash-anim-root .split-view .panel:nth-child(2) { animation-delay: 0.16s; }
        .dash-anim-root .flowchart-step {
          animation: dashFadeUp 0.4s cubic-bezier(0.22, 1, 0.36, 1) both;
          transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.22s ease, border-color 0.22s ease, background 0.22s ease;
        }
        .dash-anim-root .flowchart-step:nth-of-type(1) { animation-delay: 0.05s; }
        .dash-anim-root .flowchart-step:nth-of-type(3) { animation-delay: 0.12s; }
        .dash-anim-root .flowchart-step:nth-of-type(5) { animation-delay: 0.19s; }
        .dash-anim-root .flowchart-step:nth-of-type(7) { animation-delay: 0.26s; }
        .dash-anim-root .flowchart-step:nth-of-type(9) { animation-delay: 0.33s; }
        .dash-anim-root .flowchart-step:hover {
          transform: translateY(-4px) scale(1.02);
          box-shadow: 0 10px 24px rgba(2, 132, 199, 0.16);
        }
        .dash-anim-root .flowchart-step svg {
          transition: transform 0.22s ease;
        }
        .dash-anim-root .flowchart-step:hover svg {
          transform: scale(1.14) translateY(-1px);
        }
        .dash-anim-root .flowchart-arrow {
          animation: dashArrowFlow 1.8s ease-in-out infinite;
        }
        .dash-3d-flow-step {
          position: relative;
          flex: 1 1 145px;
          min-width: 140px;
          padding: 16px 12px 14px;
          border-radius: 14px;
          background: linear-gradient(145deg, #ffffff 0%, #eef6ff 100%);
          border: 1.5px solid #88BDF2;
          border-bottom: 4.5px solid #151b3b;
          box-shadow: 0 10px 22px rgba(21, 27, 59, 0.09), inset 0 1px 0 #ffffff;
          display: flex;
          flex-direction: column;
          align-items: center;
          text-align: center;
          cursor: pointer;
          animation: dashFadeUp 0.4s cubic-bezier(0.22, 1, 0.36, 1) both;
          transition: transform 0.22s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.22s ease, border-color 0.22s ease;
        }
        .dash-3d-flow-step:hover {
          transform: translateY(-5px) scale(1.02);
          border-color: #151b3b;
          box-shadow: 0 16px 28px rgba(21, 27, 59, 0.16), inset 0 1px 0 #ffffff;
        }
        .dash-3d-step-num {
          position: absolute;
          top: 8px;
          left: 10px;
          padding: 2px 6px;
          border-radius: 6px;
          background: #e2e8f0;
          color: #151b3b;
          font-size: 10px;
          font-weight: 800;
        }
        .dash-3d-icon-box {
          width: 42px;
          height: 42px;
          border-radius: 12px;
          background: linear-gradient(145deg, #2d3972 0%, #151b3b 100%);
          box-shadow: 0 6px 14px rgba(21, 27, 59, 0.28), inset 0 1px 0 rgba(255, 255, 255, 0.28);
          display: flex;
          align-items: center;
          justify-content: center;
          transition: transform 0.22s ease;
        }
        .dash-3d-flow-step:hover .dash-3d-icon-box {
          transform: scale(1.1) rotate(-3deg);
        }
        .dash-3d-flow-arrow {
          width: 28px;
          height: 28px;
          border-radius: 999px;
          background: linear-gradient(145deg, #ffffff, #e2e8f0);
          border: 1px solid #cbd5e1;
          box-shadow: 0 3px 8px rgba(21, 27, 59, 0.10);
          display: flex;
          align-items: center;
          justify-content: center;
          flex-shrink: 0;
          animation: dashArrowFlow 1.8s ease-in-out infinite;
        }
        @keyframes dash3dDonutSpin {
          0% { transform: rotateX(22deg) rotate(-90deg); }
          100% { transform: rotateX(22deg) rotate(270deg); }
        }
        @keyframes dash3dRimSpin {
          0% { transform: translateY(10px) rotateX(22deg) rotate(-90deg); }
          100% { transform: translateY(10px) rotateX(22deg) rotate(270deg); }
        }
        .dash-3d-donut-top {
          animation: dash3dDonutSpin 24s linear infinite;
          transform-origin: center center;
        }
        .dash-3d-donut-rim {
          animation: dash3dRimSpin 24s linear infinite;
          transform-origin: center center;
        }
        .dash-3d-donut-stage:hover .dash-3d-donut-top,
        .dash-3d-donut-stage:hover .dash-3d-donut-rim {
          animation-play-state: paused;
        }
        .dash-3d-legend-item {
          display: flex;
          align-items: center;
          gap: 7px;
          padding: 6px 9px;
          border-radius: 9px;
          background: linear-gradient(145deg, #ffffff 0%, #f8fafc 100%);
          border: 1px solid #cbd5e1;
          border-bottom: 2.5px solid #94a3b8;
          font-size: 11.5px;
          color: #151b3b;
          transition: transform 0.15s ease;
        }
        .dash-3d-legend-item:hover {
          transform: translateY(-1px);
        }
        body.dark-theme .dash-3d-panel {
          background: linear-gradient(180deg, #0a191f 0%, #061014 100%) !important;
          border: 1px solid rgba(45, 212, 191, 0.22) !important;
          border-bottom: 3px solid rgba(20, 225, 210, 0.45) !important;
          box-shadow: 0 12px 28px rgba(0, 0, 0, 0.48), inset 0 1px 0 rgba(45, 212, 191, 0.14) !important;
        }
        body.dark-theme .dash-3d-lot-tile {
          background: linear-gradient(145deg, #0d2028 0%, #071318 100%) !important;
          border: 1px solid rgba(45, 212, 191, 0.22) !important;
          border-bottom: 3px solid #14b8a6 !important;
          box-shadow: 0 8px 18px rgba(0, 0, 0, 0.42), inset 0 1px 0 rgba(45, 212, 191, 0.12) !important;
        }
        body.dark-theme .dash-3d-lot-tile:hover {
          box-shadow: 0 12px 24px rgba(20, 225, 210, 0.18), inset 0 1px 0 rgba(45, 212, 191, 0.22) !important;
        }
        body.dark-theme .dash-3d-legend-item {
          background: linear-gradient(145deg, #0c1d24 0%, #071318 100%) !important;
          border: 1px solid rgba(45, 212, 191, 0.22) !important;
          border-bottom: 2px solid rgba(45, 212, 191, 0.35) !important;
          color: #f1f5f9 !important;
        }
        body.dark-theme .dash-3d-donut-hub {
          background: radial-gradient(circle at 35% 30%, #0f262e 0%, #061217 100%) !important;
          border-color: rgba(45, 212, 191, 0.38) !important;
          box-shadow: 0 8px 20px rgba(0, 0, 0, 0.55), inset 0 1px 2px rgba(45, 212, 191, 0.25) !important;
        }
        body.dark-theme .dash-3d-donut-hub span:first-child {
          color: #f8fafc !important;
        }
        body.dark-theme .dash-3d-donut-hub span:last-child {
          color: #5eead4 !important;
        }
        body.dark-theme .dash-3d-donut-cutout {
          fill: #081419 !important;
        }
        body.dark-theme .dash-3d-track {
          background-color: #0d2229 !important;
          box-shadow: inset 0 2px 4px rgba(0, 0, 0, 0.45) !important;
        }
        .dash-anim-root .custom-table tbody tr {
          transition: background-color 0.18s ease, transform 0.18s ease;
        }
        .dash-anim-root .custom-table tbody tr:hover {
          background-color: rgba(59, 130, 246, 0.05);
        }
        .dash-anim-root .dash-donut-svg {
          animation: dashDonutReveal 0.7s cubic-bezier(0.22, 1, 0.36, 1) both;
        }
        .dash-anim-root .dash-donut-slice {
          transition: transform 0.22s ease, opacity 0.22s ease;
          transform-origin: 0 0;
          cursor: pointer;
        }
        .dash-anim-root .dash-donut-slice:hover {
          transform: scale(1.05);
          opacity: 0.92;
        }
        .dash-anim-root .chart-legend-item {
          transition: transform 0.18s ease, background-color 0.18s ease;
          padding: 3px 6px;
          border-radius: 6px;
        }
        .dash-anim-root .chart-legend-item:hover {
          transform: translateX(3px);
          background-color: rgba(59, 130, 246, 0.06);
        }
      `}</style>


      {/* Double Column: Recent Transactions & Analytics */}
      <div className="split-view">
        {/* Left Column: Recent Transactions */}
        <div className="panel transactions-panel" style={{ marginBottom: 0 }}>
          <div style={{ display: 'block', borderBottom: '1px solid var(--border-color)', paddingBottom: '12px', marginBottom: '24px' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
              <h2 className="panel-title" style={{ margin: 0 }}>Recent Transactions</h2>
              <button
                type="button"
                className="btn btn-secondary btn-sm print-hide"
                onClick={handlePrint}
                style={{ height: '32px', padding: '0 12px', display: 'flex', alignItems: 'center', gap: '4px' }}
              >
                <Printer size={12} />
                <span>Print</span>
              </button>
            </div>
            <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }} className="print-hide">
              <div style={{ position: 'relative', flex: '1 1 150px', minWidth: '130px' }}>
                <span style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', display: 'flex', alignItems: 'center' }}>
                  <Search size={13} />
                </span>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Search..."
                  value={searchQuery}
                  onChange={(e) => setSearchQuery(e.target.value)}
                  style={{ paddingLeft: '28px', height: '32px', fontSize: '12px', border: '1px solid var(--border-color)', borderRadius: 'var(--border-radius-sm)', width: '100%' }}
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
                <option value="latest">⬇ Latest First</option>
                <option value="oldest">⬆ Oldest First</option>
              </select>
              {(searchQuery || txTypeFilter !== 'Product Design' || txStatusFilter !== 'all' || txDateFilter !== 'all' || txSort !== 'latest') && (
                <button
                  type="button"
                  className="btn btn-secondary btn-sm"
                  onClick={() => { setSearchQuery(''); setTxTypeFilter('Product Design'); setTxStatusFilter('all'); setTxDateFilter('all'); setTxSort('latest'); setTxPage(5); }}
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
                      <td style={{ fontWeight: 'bold' }}>{t.id}</td>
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

        {/* Right Column: Garment Categories Share (3D Extruded SVG Donut Chart) */}
        <div className="panel" style={{ marginBottom: 0, display: 'flex', flexDirection: 'column', justifyContent: 'space-between' }}>
          <div className="panel-header" style={{ marginBottom: '8px' }}>
            <h2 className="panel-title">
              <PieChart size={18} style={{ color: '#151b3b' }} />
              Design Distribution
            </h2>
          </div>

          {(() => {
            const slices = categories.map((cat) => {
              const percent = cat.value / 100;
              const [startX, startY] = getCoordinatesForPercent(cumulativePercent);
              cumulativePercent += percent;
              const [endX, endY] = getCoordinatesForPercent(cumulativePercent);
              const largeArcFlag = percent > 0.5 ? 1 : 0;
              const pathData = [
                `M ${startX} ${startY}`,
                `A 1 1 0 ${largeArcFlag} 1 ${endX} ${endY}`,
                `L 0 0`,
                `Z`
              ].join(' ');
              return { ...cat, pathData };
            });

            return (
              <div className="dash-3d-donut-stage" style={{ position: 'relative', height: '225px', display: 'flex', alignItems: 'center', justifyContent: 'center', perspective: '520px' }}>
                {/* 3D Extruded Depth Rim (Bottom Layer) */}
                <svg
                  className="dash-3d-donut-rim"
                  width="210"
                  height="210"
                  viewBox="-1.04 -1.04 2.08 2.08"
                  style={{
                    position: 'absolute',
                    filter: 'brightness(0.58) drop-shadow(0 12px 14px rgba(21, 27, 59, 0.28))',
                    pointerEvents: 'none'
                  }}
                >
                  {slices.map((s, idx) => (
                    <path key={`rim-${idx}`} d={s.pathData} fill={s.color} stroke="#151b3b" strokeWidth="0.015" />
                  ))}
                  <circle cx="0" cy="0" r="0.58" fill="#cbd5e1" />
                </svg>

                {/* 3D Top Glossy Donut Layer */}
                <svg
                  className="dash-3d-donut-top"
                  width="210"
                  height="210"
                  viewBox="-1.04 -1.04 2.08 2.08"
                  style={{
                    position: 'relative',
                    filter: 'drop-shadow(0 4px 8px rgba(21, 27, 59, 0.14))'
                  }}
                >
                  <defs>
                    <radialGradient id="dash3dGloss" cx="35%" cy="30%" r="70%">
                      <stop offset="0%" stopColor="rgba(255,255,255,0.42)" />
                      <stop offset="55%" stopColor="rgba(255,255,255,0.05)" />
                      <stop offset="100%" stopColor="rgba(15,23,42,0.18)" />
                    </radialGradient>
                  </defs>
                  {slices.map((s, idx) => (
                    <path
                      key={idx}
                      className="dash-donut-slice"
                      d={s.pathData}
                      fill={s.color}
                      stroke="#ffffff"
                      strokeWidth="0.02"
                    />
                  ))}
                  <circle cx="0" cy="0" r="1" fill="url(#dash3dGloss)" style={{ pointerEvents: 'none' }} />
                  <circle className="dash-3d-donut-cutout" cx="0" cy="0" r="0.58" fill="#ffffff" />
                </svg>

                {/* Floating 3D Center Badge */}
                <div className="dash-3d-donut-hub" style={{
                  position: 'absolute',
                  width: '96px',
                  height: '96px',
                  borderRadius: '999px',
                  background: 'radial-gradient(circle at 35% 30%, #ffffff 0%, #eef6ff 100%)',
                  border: '2px solid #BDDDFC',
                  boxShadow: '0 8px 18px rgba(21, 27, 59, 0.15), inset 0 2px 3px #ffffff',
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  justifyContent: 'center',
                  pointerEvents: 'none'
                }}>
                  <span style={{ fontSize: '24px', fontWeight: '900', color: '#151b3b', lineHeight: 1.05, fontFamily: 'var(--font-family-title)' }}>
                    {stats.activeDesigns}
                  </span>
                  <span style={{ fontSize: '10px', color: '#475569', fontWeight: '800', textTransform: 'uppercase', letterSpacing: '0.06em', marginTop: '2px' }}>
                    Designs
                  </span>
                </div>
              </div>
            );
          })()}

          <div className="chart-legend" style={{ marginTop: '10px' }}>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
              {categories.map((cat, idx) => (
                <div key={idx} className="dash-3d-legend-item">
                  <div style={{ width: '10px', height: '10px', borderRadius: '999px', backgroundColor: cat.color, boxShadow: `0 0 0 2px #fff, 0 2px 5px ${cat.color}66`, flexShrink: 0 }} />
                  <span style={{ fontWeight: '700', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{cat.name} ({cat.value}%)</span>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Material Issue Overview: Today's Issues & Top Issued Items / Lots */}
      <div className="panel" style={{ marginTop: '24px' }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '12px', borderBottom: '1px solid var(--border-color)', paddingBottom: '14px', marginBottom: '18px' }}>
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
              <Package size={18} />
            </div>
            <div>
              <h2 className="panel-title" style={{ margin: 0 }}>Material Issue Live Overview</h2>
              <div style={{ fontSize: '12px', color: 'var(--text-muted)' }}>
                Today&apos;s issued items, top moving materials, and top lots by issue volume
              </div>
            </div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
            <span style={{ padding: '5px 11px', borderRadius: '999px', backgroundColor: '#eef6ff', border: '1px solid #88BDF2', color: '#0f2942', fontSize: '12px', fontWeight: '800' }}>
              Today: {materialIssueAnalytics.todayItemCount} Items ({materialIssueAnalytics.todaySlips} Slips)
            </span>
            <span style={{ padding: '5px 11px', borderRadius: '999px', backgroundColor: '#ecfdf5', border: '1px solid #a7f3d0', color: '#047857', fontSize: '12px', fontWeight: '800' }}>
              Today Qty: {materialIssueAnalytics.todayTotalQty.toLocaleString()} Pcs
            </span>
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => onNavigate('history')}
              style={{ height: '30px', fontSize: '12px', padding: '0 12px' }}
            >
              View All Issues →
            </button>
          </div>
        </div>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', gap: '18px', alignItems: 'start' }}>
          {/* Left: Today's Issued Items (or Recent Issues toggle) */}
          <div className="dash-3d-panel">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '12px', gap: '8px', flexWrap: 'wrap' }}>
              <div style={{ fontSize: '13.5px', fontWeight: '800', color: 'var(--text-main)' }}>
                {issueViewTab === 'today' ? `Today's Material Issues (${materialIssueAnalytics.todayItemCount})` : `Latest Material Issues (${materialIssueAnalytics.recentItems.length})`}
              </div>
              <div style={{ display: 'inline-flex', borderRadius: '8px', border: '1px solid var(--border-color)', overflow: 'hidden' }}>
                <button
                  type="button"
                  onClick={() => { setIssueViewTab('today'); setIssuePage(5); }}
                  style={{
                    padding: '4px 10px',
                    fontSize: '11px',
                    fontWeight: '700',
                    border: 'none',
                    cursor: 'pointer',
                    backgroundColor: issueViewTab === 'today' ? '#151b3b' : 'transparent',
                    color: issueViewTab === 'today' ? '#ffffff' : 'var(--text-muted)'
                  }}
                >
                  Today ({materialIssueAnalytics.todayItemCount})
                </button>
                <button
                  type="button"
                  onClick={() => { setIssueViewTab('recent'); setIssuePage(5); }}
                  style={{
                    padding: '4px 10px',
                    fontSize: '11px',
                    fontWeight: '700',
                    border: 'none',
                    cursor: 'pointer',
                    backgroundColor: issueViewTab === 'recent' ? '#151b3b' : 'transparent',
                    color: issueViewTab === 'recent' ? '#ffffff' : 'var(--text-muted)'
                  }}
                >
                  Recent
                </button>
              </div>
            </div>

            {(() => {
              const fullList = issueViewTab === 'today'
                ? materialIssueAnalytics.todayItems
                : materialIssueAnalytics.recentItems;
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
                                <span style={{ padding: '2px 8px', borderRadius: '999px', backgroundColor: '#eef6ff', border: '1px solid #BDDDFC', color: '#0f2942', fontSize: '11px', fontWeight: '700' }}>
                                  {row.category}
                                </span>
                              </td>
                              <td style={{ fontWeight: '700', whiteSpace: 'nowrap' }}>
                                {isWithoutLot ? (
                                  <span style={{ padding: '2px 7px', borderRadius: '6px', backgroundColor: '#f1f5f9', color: '#475569', fontSize: '10.5px', fontWeight: '700' }}>
                                    {row.lotId}
                                  </span>
                                ) : (
                                  <span style={{ color: '#1d4ed8' }}>#{row.lotId}</span>
                                )}
                              </td>
                              <td style={{ fontSize: '11.5px' }}>
                                <div style={{ fontWeight: '600' }}>{row.receiver}</div>
                                {row.dept && row.dept !== '—' && (
                                  <div style={{ fontSize: '10.5px', color: 'var(--text-muted)' }}>{row.dept}</div>
                                )}
                              </td>
                              <td style={{ textAlign: 'right', fontWeight: '800', whiteSpace: 'nowrap', color: '#047857' }}>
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

          {/* Right: Top Issued Items & Top Lots */}
          <div style={{ minWidth: 0, display: 'flex', flexDirection: 'column', gap: '16px' }}>
            <style>{`
              .dash-3d-panel {
                border: 1.5px solid #BDDDFC;
                border-bottom: 3.5px solid #88BDF2;
                border-radius: 14px;
                padding: 16px;
                background: linear-gradient(180deg, #ffffff 0%, #f7fbff 100%);
                box-shadow: 0 10px 24px rgba(15, 41, 66, 0.08), inset 0 1px 0 #ffffff;
                overflow: hidden;
              }
              .dash-3d-lot-tile {
                min-width: 0;
                padding: 11px 13px;
                border-radius: 12px;
                border: 1px solid #88BDF2;
                border-bottom: 3px solid #60a5fa;
                background: linear-gradient(145deg, #ffffff 0%, #eef6ff 100%);
                box-shadow: 0 6px 14px rgba(15, 41, 66, 0.07), inset 0 1px 0 #ffffff;
                transition: transform 0.18s ease, box-shadow 0.18s ease;
              }
              .dash-3d-lot-tile:hover {
                transform: translateY(-2px);
                box-shadow: 0 10px 20px rgba(37, 99, 235, 0.14), inset 0 1px 0 #ffffff;
              }
            `}</style>
            {/* Top Issued Items */}
            <div className="dash-3d-panel">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', fontWeight: '800', color: 'var(--text-main, #0f2942)' }}>
                  <span style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '8px',
                    background: 'linear-gradient(145deg, #dbeafe 0%, #93c5fd 100%)',
                    boxShadow: '0 2px 6px rgba(37, 99, 235, 0.22), inset 0 1px 0 #ffffff',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}>
                    <TrendingUp size={14} color="#1d4ed8" />
                  </span>
                  <span>Top Issued Items</span>
                </div>
                <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-muted, #475569)' }}>Top {materialIssueAnalytics.topItems.length}</span>
              </div>
              {materialIssueAnalytics.topItems.length === 0 ? (
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', padding: '10px 0' }}>No issue data available yet.</div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                  {materialIssueAnalytics.topItems.map((item, idx) => {
                    const maxQty = materialIssueAnalytics.topItems[0]?.totalQty || 1;
                    const pct = Math.max(10, Math.round((item.totalQty / maxQty) * 100));
                    const barPalette = [
                      { grad: 'linear-gradient(180deg, #60a5fa 0%, #2563eb 58%, #1d4ed8 100%)', glow: 'rgba(37, 99, 235, 0.35)', pillBg: '#eff6ff', pillBorder: '#93c5fd', pillText: '#1d4ed8' },
                      { grad: 'linear-gradient(180deg, #34d399 0%, #10b981 58%, #059669 100%)', glow: 'rgba(16, 185, 129, 0.35)', pillBg: '#ecfdf5', pillBorder: '#6ee7b7', pillText: '#047857' },
                      { grad: 'linear-gradient(180deg, #a78bfa 0%, #8b5cf6 58%, #6d28d9 100%)', glow: 'rgba(139, 92, 246, 0.35)', pillBg: '#f5f3ff', pillBorder: '#c4b5fd', pillText: '#6d28d9' },
                      { grad: 'linear-gradient(180deg, #fbbf24 0%, #f59e0b 58%, #d97706 100%)', glow: 'rgba(245, 158, 11, 0.35)', pillBg: '#fffbeb', pillBorder: '#fcd34d', pillText: '#b45309' },
                      { grad: 'linear-gradient(180deg, #22d3ee 0%, #06b6d4 58%, #0e7490 100%)', glow: 'rgba(6, 182, 212, 0.35)', pillBg: '#ecfeff', pillBorder: '#67e8f9', pillText: '#0e7490' },
                      { grad: 'linear-gradient(180deg, #fb7185 0%, #f43f5e 58%, #be123c 100%)', glow: 'rgba(244, 63, 94, 0.35)', pillBg: '#fff1f2', pillBorder: '#fda4af', pillText: '#be123c' }
                    ];
                    const pal = barPalette[idx % barPalette.length];
                    return (
                      <div key={`${item.code}-${idx}`} style={{ display: 'flex', flexDirection: 'column', gap: '5px', minWidth: 0 }}>
                        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: '12px', gap: '10px', minWidth: 0 }}>
                          <span style={{ flex: '1 1 auto', minWidth: 0, display: 'flex', alignItems: 'center', gap: '6px', overflow: 'hidden' }}>
                            <span style={{
                              flexShrink: 0,
                              width: '19px',
                              height: '19px',
                              borderRadius: '6px',
                              background: pal.grad,
                              color: '#ffffff',
                              fontSize: '10px',
                              fontWeight: '800',
                              display: 'inline-flex',
                              alignItems: 'center',
                              justifyContent: 'center',
                              boxShadow: `0 2px 6px ${pal.glow}, inset 0 1px 0 rgba(255,255,255,0.4)`
                            }}>
                              {idx + 1}
                            </span>
                            <span style={{ fontWeight: '700', color: 'var(--text-main, #151b3b)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {item.name}
                            </span>
                            <span style={{ flexShrink: 0, fontSize: '10px', padding: '1px 7px', borderRadius: '999px', backgroundColor: pal.pillBg, border: `1px solid ${pal.pillBorder}`, color: pal.pillText, fontWeight: '700', whiteSpace: 'nowrap' }}>
                              {item.category}
                            </span>
                          </span>
                          <span style={{ flexShrink: 0, fontWeight: '800', color: 'var(--text-main, #151b3b)', whiteSpace: 'nowrap', fontSize: '11.5px' }}>
                            {item.totalQty.toLocaleString()} {String(item.unit || 'PCS').toUpperCase()} • {item.issueCount}x
                          </span>
                        </div>
                        <div className="dash-3d-track" style={{
                          height: '9px',
                          borderRadius: '999px',
                          backgroundColor: '#e2e8f0',
                          boxShadow: 'inset 0 2px 4px rgba(15, 41, 66, 0.12)',
                          overflow: 'hidden'
                        }}>
                          <div style={{
                            width: `${pct}%`,
                            height: '100%',
                            borderRadius: '999px',
                            background: pal.grad,
                            boxShadow: `0 2px 7px ${pal.glow}, inset 0 1px 1px rgba(255, 255, 255, 0.45)`,
                            transition: 'width 0.4s ease'
                          }} />
                        </div>
                      </div>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Top Lots by Issue */}
            <div className="dash-3d-panel">
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: '12px' }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', fontSize: '14px', fontWeight: '800', color: 'var(--text-main, #0f2942)' }}>
                  <span style={{
                    width: '26px',
                    height: '26px',
                    borderRadius: '8px',
                    background: 'linear-gradient(145deg, #d1fae5 0%, #6ee7b7 100%)',
                    boxShadow: '0 2px 6px rgba(5, 150, 105, 0.22), inset 0 1px 0 #ffffff',
                    display: 'inline-flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}>
                    <Award size={14} color="#047857" />
                  </span>
                  <span>Top Lots by Material Issue</span>
                </div>
                <span style={{ fontSize: '11px', fontWeight: '700', color: 'var(--text-muted, #475569)' }}>Top {materialIssueAnalytics.topLots.length}</span>
              </div>
              {materialIssueAnalytics.topLots.length === 0 ? (
                <div style={{ fontSize: '12px', color: 'var(--text-muted)', padding: '10px 0' }}>No lot issue data available yet.</div>
              ) : (
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(205px, 1fr))', gap: '10px' }}>
                  {materialIssueAnalytics.topLots.map((lot, idx) => (
                    <div key={lot.lotId} className="dash-3d-lot-tile">
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                        <span style={{ fontSize: '12.5px', fontWeight: '800', color: 'var(--text-main, #0f2942)', whiteSpace: 'nowrap' }}>
                          #{idx + 1} Lot #{lot.lotId}
                        </span>
                        <span style={{
                          padding: '2px 8px',
                          borderRadius: '999px',
                          backgroundColor: '#ecfdf5',
                          border: '1px solid #a7f3d0',
                          color: '#047857',
                          fontSize: '11px',
                          fontWeight: '800',
                          whiteSpace: 'nowrap'
                        }}>
                          {lot.totalQty.toLocaleString()} pcs
                        </span>
                      </div>
                      <div style={{ fontSize: '11px', color: 'var(--text-muted, #475569)', marginTop: '5px', whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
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

      {/* Weight Capture Transactions Section */}
      <div className="panel" style={{ marginTop: '24px' }}>
        <div style={{ display: 'block', borderBottom: '1px solid var(--border-color)', paddingBottom: '12px', marginBottom: '24px' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '8px' }}>
            <h2 className="panel-title" style={{ margin: 0, display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Scale size={18} style={{ color: 'var(--accent-color)' }} />
              Material Add Transactions
              <span style={{ fontSize: '11px', fontWeight: '600', background: 'var(--accent-light)', color: 'var(--accent-color)', borderRadius: '12px', padding: '2px 10px', marginLeft: '4px' }}>
                {filteredWcTransactions.length} / {weightTransactions.length} entries
              </span>
            </h2>
          </div>
          <div style={{ display: 'flex', gap: '8px', alignItems: 'center', flexWrap: 'wrap' }}>
            <div style={{ position: 'relative', flex: '1 1 160px', minWidth: '140px' }}>
              <span style={{ position: 'absolute', left: '10px', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)', display: 'flex', alignItems: 'center' }}>
                <Search size={13} />
              </span>
              <input
                type="text"
                className="form-input"
                placeholder="Search material, lot, location..."
                value={wcSearchQuery}
                onChange={(e) => setWcSearchQuery(e.target.value)}
                style={{ paddingLeft: '28px', height: '32px', fontSize: '12px', border: '1px solid var(--border-color)', borderRadius: 'var(--border-radius-sm)', width: '100%' }}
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
              <option value="latest">⬇ Latest First</option>
              <option value="oldest">⬆ Oldest First</option>
            </select>
            {(wcSearchQuery || wcStatusFilter !== 'all' || wcDateFilter !== 'all' || wcSort !== 'latest') && (
              <button
                className="btn btn-secondary btn-sm"
                onClick={() => { setWcSearchQuery(''); setWcStatusFilter('all'); setWcDateFilter('all'); setWcSort('latest'); setWcPage(10); }}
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
                    <td style={{ fontWeight: 'bold', color: 'var(--accent-color)' }}>{w.id}</td>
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
                    <td style={{ fontWeight: '700', color: '#10b981' }}>{w.netWeightKg != null ? `${Number(w.netWeightKg).toFixed(2)} kg` : '—'}</td>
                    <td style={{ fontSize: '11px', color: 'var(--text-muted)' }}>
                      {w.capturedAt ? new Date(w.capturedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: '2-digit', hour: '2-digit', minute: '2-digit' }) : '—'}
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
