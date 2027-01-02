import { getBackendUrl, isTokenExpired, clearAuthSession, getAuthToken } from './utils/api';
import { useState, useEffect, useRef, lazy, Suspense } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import {
  LayoutDashboard, Layers3, CheckSquare, FileText,
  Layers, BarChart3, Settings as SettingsIcon, Sun, Moon,
  CheckCircle, AlertTriangle, Scissors,
  LogOut, X, ClipboardList, Shield, RotateCcw, ShieldCheck,
  History, Bell, QrCode, Truck, Download, ChevronDown, ChevronRight, ArrowLeft, ArrowLeftRight, Menu,
  PanelLeftClose, PanelLeftOpen, PanelLeft, Sparkles, Sliders, Boxes, PackageCheck, Scan, Barcode, Tag,
  FileSpreadsheet, Calculator, Disc, PackagePlus, Send, FolderKanban
} from 'lucide-react';
import './App.css';

// Import helper functions and constants
import { GARMENT_CATEGORIES, getCleanImageUrl } from './utils/designHelpers';
import {
  upsertIssueInCache,
  confirmIssueInCache,
  failIssueInCache,
  mergeLogsWithIssueCache,
  markDbRecordsConfirmedInCache
} from './utils/issueCache';

import {
  startDeploymentManager,
  subscribeDeploymentState,
  getDeploymentSnapshot,
  triggerSafeReload,
  clearReloadLoopGuard,
  isChunkLoadError,
} from './utils/deploymentManager';

// Retry helper for Vite lazy chunks after a new Vercel deployment
const lazyWithRetry = (importer) =>
  lazy(async () => {
    try {
      const mod = await importer();
      clearReloadLoopGuard();
      return mod;
    } catch (err) {
      if (isChunkLoadError(err)) {
        const reloaded = triggerSafeReload('lazy_chunk_error', { forceManual: false });
        if (reloaded) {
          return new Promise(() => { });
        }
      }
      throw err;
    }
  });

// Code-split heavy views with React.lazy + auto-retry for stale Vercel chunks
const DashboardView = lazyWithRetry(() => import('./components/DashboardView'));
const DesignView = lazyWithRetry(() => import('./components/DesignView'));
const MaterialVerificationView = lazyWithRetry(() => import('./components/MaterialVerificationView'));
const MaterialIssueView = lazyWithRetry(() => import('./components/MaterialIssueView'));
const BarcodeMaterialIssueView = lazyWithRetry(() => import('./components/BarcodeMaterialIssueView'));
const ExtraMaterialIssueView = lazyWithRetry(() => import('./components/ExtraMaterialIssueView'));
const GeneratePOView = lazyWithRetry(() => import('./components/GeneratePOView'));
const ItemCodeGeneratorView = lazyWithRetry(() => import('./components/ItemCodeGeneratorView'));
const ConeItemCodeView = lazyWithRetry(() => import('./components/ConeItemCodeView'));
const ConeMaterialAddView = lazyWithRetry(() => import('./components/cone/ConeMaterialAddView'));
const IssueConeView = lazyWithRetry(() => import('./components/cone/IssueConeView'));
const MaterialDetailConeView = lazyWithRetry(() => import('./components/cone/MaterialDetailConeView'));
const ConeMaterialReturnView = lazyWithRetry(() => import('./components/cone/ConeMaterialReturnView'));
const YarnIssueDetailsView = lazyWithRetry(() => import('./components/cone/YarnIssueDetailsView'));
const MaterialDetailsView = lazyWithRetry(() => import('./components/MaterialDetailsView'));
const ReportsHistoryView = lazyWithRetry(() => import('./components/ReportsHistoryView'));
const ReportsHubView = lazyWithRetry(() => import('./components/ReportsHubView'));
const SettingsView = lazyWithRetry(() => import('./components/SettingsView'));
const AuthView = lazyWithRetry(() => import('./components/AuthView'));
const ApprovalQueueView = lazyWithRetry(() => import('./components/ApprovalQueueView'));
const ReturnMaterialView = lazyWithRetry(() => import('./components/ReturnMaterialView'));
const PuneetZip = lazyWithRetry(() => import('./components/pogenerate'));
const HistoryView = lazyWithRetry(() => import('./components/HistoryView'));
const PublicScanView = lazyWithRetry(() => import('./components/PublicScanView'));
const ScannerLogsView = lazyWithRetry(() => import('./components/ScannerLogsView'));
const ScannerDetailsView = lazyWithRetry(() => import('./components/ScannerDetailsView'));
const FabricRgpForm = lazyWithRetry(() => import('./components/rgp'));
const RgpWithoutBom = lazyWithRetry(() => import('./components/RgpWithoutBom'));
const RgpDyeingView = lazyWithRetry(() => import('./components/RgpDyeingView'));
const ReDownloadView = lazyWithRetry(() => import('./components/ReDownloadView'));
const CombinedTransactionsHubView = lazyWithRetry(() => import('./components/CombinedTransactionsHubView'));
const WeightCapture = lazyWithRetry(() => import('./components/WeightCapture'));
const ManuallyWeightCapture = lazyWithRetry(() => import('./components/ManuallyWeightCapture'));
const MaterialTransferView = lazyWithRetry(() => import('./components/MaterialTransferView'));
const POVerificationView = lazyWithRetry(() => import('./components/POVerificationView'));
const WarehouseLocationView = lazyWithRetry(() => import('./components/WarehouseLocationView'));
const OnlyCutting = lazyWithRetry(() => import('./components/OnlyCutting'));
const ElasticIssueView = lazyWithRetry(() => import('./components/ElasticIssueView'));
const ZipDoriIssueView = lazyWithRetry(() => import('./components/ZipDoriIssueView'));
const ElasticTapeIssueView = lazyWithRetry(() => import('./components/ElasticTapeIssueView'));
const ChallanView = lazyWithRetry(() => import('./components/ChallanView'));
const WithoutBomMaterialIssueView = lazyWithRetry(() => import('./components/WithoutBomMaterialIssueView'));
const AllIssuedAndAddedReport = lazyWithRetry(() => import('./components/AllIssuedAndAddedReport'));
const LotCostingView = lazyWithRetry(() => import('./components/LotCostingView'));
const BomAllotmentView = lazyWithRetry(() => import('./components/BomAllotmentView'));
import ErrorBoundary from './components/ErrorBoundary';
import FastSearchModal from './components/FastSearchModal';
import { clientDSA } from './utils/dsaSearchEngine';
import { Search, Zap, Package } from 'lucide-react';

// No hardcoded demo data: All data is loaded directly from live MySQL database.


const getRolePanel = (role) => {
  const r = (role || '').toLowerCase();
  if (r === 'admin' || r === 'supply chain lead') return 'admin';
  if (r === 'designer' || r === 'lead designer' || r === 'pattern auditor') return 'designer';
  if (r === 'yarn' || r === 'yarn manager' || r === 'yarn store') return 'yarn';
  if (r === 'account' || r === 'accounts' || r === 'accountant' || r === 'account panel') return 'account';
  return 'store';
};

const hasTabAccess = (tabName, role) => {
  const panel = getRolePanel(role);
  if (panel === 'admin') {
    return [
      'dashboard',
      'design',
      'material_verification',
      'rgp',
      'rgp_without_bom',
      'rgp_dyeing',
      'zip_po',
      'dori_po',
      'zip_dori_issue',
      'elastic_issue',
      'elastic_po',
      'elastic_tape_issue',
      'generate_po',
      'history',
      'scanner_logs', 'scanner_details',
      'scanner_details',
      'weight_capture',
      'manually_weight_capture',
      'material_issue',
      'bone_issue',
      'bone_po',
      'barcode_material_issue',
      'without_bom_material_issue',
      'extra_material_issue',
      'return_material',
      'material_details',
      'material_transfer',
      'warehouse_locations',
      'reports_history',
      'reports_hub',
      'settings',
      'approval_queue',
      'po_verification',
      're_download',
      'combine_hub',
      'only_cutting',
      'item_codes',
      'cone_item_codes',
      'cone_material_add',
      'issue_cone',
      'material_detail_cone',
      'cone_material_return',
      'yarn_issue_details',
      'challan',
      'movement_report',
      'lot_costing',
      'bom_allotment'
    ].includes(tabName);
  }
  if (panel === 'designer') {
    return [
      'dashboard',
      'design',
      'bom_allotment',
      'material_verification',
      'rgp',
      'rgp_without_bom',
      'rgp_dyeing',
      'zip_po',
      'dori_po',
      'zip_dori_issue',
      'elastic_issue',
      'elastic_po',
      'elastic_tape_issue',
      'without_bom_material_issue',
      'generate_po',
      'history',
      'scanner_logs', 'scanner_details',
      'scanner_details',
      'po_verification',
      'warehouse_locations',
      'approval_queue',
      'only_cutting',
      'material_details',
      're_download',
      'combine_hub',
      'item_codes',
      'cone_item_codes',
      'cone_material_add',
      'issue_cone',
      'material_detail_cone',
      'cone_material_return',
      'yarn_issue_details',
      'challan',
      'movement_report',
      'reports_hub'
    ].includes(tabName);
  }
  if (panel === 'store') {
    return [
      'dashboard',
      'weight_capture',
      'manually_weight_capture',
      'material_issue',
      'bone_issue',
      'bone_po',
      'barcode_material_issue',
      'without_bom_material_issue',
      'extra_material_issue',
      'return_material',
      'material_details',
      'material_transfer',
      'warehouse_locations',
      'history',
      'scanner_logs', 'scanner_details',
      'scanner_details',
      'po_verification',
      'approval_queue',
      'rgp',
      'rgp_without_bom',
      'rgp_dyeing',
      'generate_po',
      're_download',
      'combine_hub',
      'zip_dori_issue',
      'elastic_issue',
      'elastic_po',
      'elastic_tape_issue',
      'only_cutting',
      'item_codes',
      'cone_item_codes',
      'cone_material_add',
      'issue_cone',
      'material_detail_cone',
      'cone_material_return',
      'yarn_issue_details',
      'challan',
      'movement_report',
      'reports_hub',
      'bom_allotment'
    ].includes(tabName);
  }
  if (panel === 'yarn') {
    return [
      'material_detail_cone',
      'cone_material_add',
      'issue_cone',
      'cone_material_return',
      'yarn_issue_details',
      'cone_item_codes'
    ].includes(tabName);
  }
  if (panel === 'account') {
    return [
      'weight_capture',
      'manually_weight_capture',
      'item_codes',
      'rgp',
      'rgp_without_bom',
      'rgp_dyeing',
      'generate_po',
      're_download',
      'movement_report',
      'reports_history'
    ].includes(tabName);
  }
  return false;
};

const TAB_ROUTES = {
  dashboard: '/dashboard',
  design: '/design',
  material_verification: '/material-verification',
  material_issue: '/material-issue',
  barcode_material_issue: '/barcode-material-issue',
  without_bom_material_issue: '/without-bom-material-issue',
  extra_material_issue: '/extra-material-issue',
  return_material: '/return-material',
  generate_po: '/generate-po',
  re_download: '/re-download',
  combine_hub: '/combine-hub',
  zip_po: '/zip-po',
  dori_po: '/dori-po',
  zip_dori_issue: '/zip-dori-issue',
  bone_issue: '/material-issue',
  bone_po: '/material-issue',
  elastic_issue: '/elastic-issue',
  elastic_po: '/elastic-issue',
  elastic_tape_issue: '/elastic-issue',
  material_details: '/material-details',
  reports_history: '/reports-history',
  reports_hub: '/reports-hub',
  settings: '/settings',
  approval_queue: '/approval-queue',
  history: '/history',
  scanner_logs: '/scanner-logs',
  scanner_details: '/scanner-details',
  rgp: '/rgp',
  rgp_without_bom: '/rgp-without-bom',
  rgp_dyeing: '/rgp-dyeing',
  weight_capture: '/weight-capture',
  manually_weight_capture: '/manually-weight-capture',
  material_transfer: '/material-transfer',
  warehouse_locations: '/warehouse-locations',
  po_verification: '/po-verification',
  only_cutting: '/only-cutting',
  item_codes: '/item-codes',
  cone_item_codes: '/cone-item-codes',
  cone_material_add: '/cone-material-add',
  issue_cone: '/issue-cone',
  material_detail_cone: '/material-detail-cone',
  cone_material_return: '/cone-material-return',
  yarn_issue_details: '/yarn-issue-details',
  movement_report: '/movement-report',
  challan: '/challan',
  lot_costing: '/lot-costing',
  bom_allotment: '/bom-allotment'
};

const PATH_TO_TAB = Object.entries(TAB_ROUTES).reduce((acc, [tab, path]) => {
  acc[path] = tab;
  acc[path.replace(/-/g, '_')] = tab;
  return acc;
}, {
  '/': 'dashboard',
  '/material-detail': 'material_details',
  '/material_detail': 'material_details',
  '/bone-po': 'material_issue',
  '/bone_po': 'material_issue',
  '/bone-issue': 'material_issue',
  '/bone_issue': 'material_issue',
  '/elastic-po': 'elastic_issue',
  '/elastic_po': 'elastic_issue',
  '/elastic-tape-issue': 'elastic_issue',
  '/elastic_tape_issue': 'elastic_issue',
  '/reports/daily-fabric-issue': 'reports_history',
  '/reports/daily-report': 'reports_history',
  '/daily-fabric-issue': 'reports_history',
  '/without-bom-material-issue': 'without_bom_material_issue',
  '/material-issue-without-bom': 'without_bom_material_issue',
  '/without-bom': 'without_bom_material_issue',
  '/rgp-without-bom': 'rgp_without_bom',
  '/rgp_without_bom': 'rgp_without_bom',
  '/create-rgp-without-bom': 'rgp_without_bom',
  '/rgp-dyeing': 'rgp_dyeing',
  '/rgp_dyeing': 'rgp_dyeing',
  '/reports/all-issued-added': 'movement_report',
  '/reports/movement-register': 'movement_report',
  '/all-issued-added': 'movement_report',
  '/movement-report': 'movement_report',
  '/challan': 'challan',
  '/component-challan': 'challan',
  '/lot-costing': 'lot_costing',
  '/costing': 'lot_costing',
  '/bom-allotment': 'bom_allotment',
  '/bom_allotment': 'bom_allotment',
  '/allotment': 'bom_allotment'
});

// Ensure primary canonical tabs always win over secondary/legacy aliases
PATH_TO_TAB['/material-issue'] = 'material_issue';
PATH_TO_TAB['/material_issue'] = 'material_issue';
PATH_TO_TAB['/elastic-issue'] = 'elastic_issue';
PATH_TO_TAB['/elastic_issue'] = 'elastic_issue';
PATH_TO_TAB['/bone-issue'] = 'material_issue';
PATH_TO_TAB['/bone_issue'] = 'material_issue';
PATH_TO_TAB['/bone-po'] = 'material_issue';
PATH_TO_TAB['/bone_po'] = 'material_issue';

export default function App() {
  const navigate = useNavigate();
  const location = useLocation();
  const [deploymentState, setDeploymentState] = useState(() => getDeploymentSnapshot());
  const [sidebarSearchQuery, setSidebarSearchQuery] = useState('');
  const [sidebarSearchMatchCount, setSidebarSearchMatchCount] = useState(null);
  const sidebarMenuRef = useRef(null);

  const [dbSaveError, setDbSaveError] = useState(null);

  useEffect(() => {
    const onSaveError = (e) => {
      setDbSaveError(e?.detail || { message: 'Failed to save to database. Please retry.' });
    };
    const onSaveOk = () => {
      setDbSaveError(null);
    };
    window.addEventListener('db:save-error', onSaveError);
    window.addEventListener('db:save-ok', onSaveOk);
    return () => {
      window.removeEventListener('db:save-error', onSaveError);
      window.removeEventListener('db:save-ok', onSaveOk);
    };
  }, []);

  useEffect(() => {
    if (deploymentState.activeTxCount <= 0) return;
    const handleBeforeUnload = (e) => {
      e.preventDefault();
      e.returnValue = 'Data is currently saving to the database. Please wait before leaving.';
      return e.returnValue;
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [deploymentState.activeTxCount]);

  const [dismissedUpdateBanner, setDismissedUpdateBanner] = useState(false);

  // Production-grade Deployment Update Manager (2-min check + visibility + multi-tab + transaction guard)
  useEffect(() => {
    const stopManager = startDeploymentManager();
    const unsub = subscribeDeploymentState((snap) => {
      setDeploymentState(snap);
    });
    return () => {
      unsub();
      stopManager();
    };
  }, []);

  // Automatically reload when a new deployment is ready AND no unsaved work / active transactions exist
  useEffect(() => {
    if (!deploymentState.updateAvailable) return;
    if (deploymentState.reloadBlockedByLimit) return;
    if (!deploymentState.safeToReload) return;

    const timer = setTimeout(() => {
      const latest = getDeploymentSnapshot();
      if (latest.updateAvailable && latest.safeToReload && !latest.reloadBlockedByLimit) {
        triggerSafeReload('auto_safe_idle_reload');
      }
    }, 600);
    return () => clearTimeout(timer);
  }, [
    deploymentState.updateAvailable,
    deploymentState.safeToReload,
    deploymentState.reloadBlockedByLimit,
    location.pathname,
  ]);

  const [currentUser, setCurrentUser] = useState(null);
  const [sessionExpiredNotice, setSessionExpiredNotice] = useState('');
  const [isVerifyingToken, setIsVerifyingToken] = useState(true);
  const [showSplash, setShowSplash] = useState(true);

  const activeTab = PATH_TO_TAB[location.pathname] || 'dashboard';
  const currentUserRef = useRef(currentUser);
  const activeTabRef = useRef(activeTab);
  const prevLoggedTabRef = useRef(null);
  useEffect(() => { currentUserRef.current = currentUser; }, [currentUser]);
  useEffect(() => { activeTabRef.current = activeTab; }, [activeTab]);

  // Attach user & active-tab context headers on backend API mutations for universal audit logging
  useEffect(() => {
    if (typeof window === 'undefined' || window.__mhAuditFetchWrapped) return;
    const origFetch = window.fetch.bind(window);
    window.__mhAuditFetchWrapped = true;
    window.fetch = (input, init = {}) => {
      try {
        const url = typeof input === 'string' ? input : (input && input.url ? input.url : '');
        const base = getBackendUrl();
        const method = String((init && init.method) || (input && input.method) || 'GET').toUpperCase();
        if (base && url.startsWith(base) && ['POST', 'PUT', 'PATCH', 'DELETE'].includes(method)) {
          const user = currentUserRef.current;
          const headers = new Headers(init.headers || (input && typeof input !== 'string' ? input.headers : undefined) || {});
          if (user?.username && !headers.has('x-user-name')) headers.set('x-user-name', user.username);
          if (user?.role && !headers.has('x-user-role')) headers.set('x-user-role', user.role);
          if (activeTabRef.current && !headers.has('x-active-tab')) headers.set('x-active-tab', activeTabRef.current);
          init = { ...init, headers };
        }
      } catch (_) { }
      return origFetch(input, init);
    };

    const panelLabelsMap = {
      dashboard: 'Dashboard',
      design: 'Below of Material',
      material_verification: 'Stock Accessories',
      rgp: 'Returnable Gate Pass',
      rgp_without_bom: 'Create RGP (Without BOM)',
      rgp_dyeing: 'RGP Dyeing',
      zip_po: 'Zip Purcharge Orders',
      dori_po: 'Dori Purcharge Orders',
      zip_dori_issue: 'Zip & Dori Issue',
      bone_issue: 'Material Issue',
      elastic_issue: 'Elastic Issue',
      elastic_tape_issue: 'Elastic & Tape Issue',
      generate_po: 'Generate PO',
      history: 'Production Work',
      scanner_logs: 'Scanner Log',
      scanner_details: 'Scanner Details',
      weight_capture: 'Material Add',
      material_issue: 'Material Issue',
      barcode_material_issue: 'Barcode Material Issue',
      without_bom_material_issue: 'Without BOM Material Issue',
      extra_material_issue: 'Extra Material Issue',
      return_material: 'Return Material',
      material_details: 'Material Detail',
      material_transfer: 'Material Transfer',
      warehouse_locations: 'Warehouse Locations',
      reports_history: 'Report and History',
      reports_hub: 'Reports Center',
      movement_report: 'All Issued & Added Report',
      settings: 'Setting',
      approval_queue: 'Approval Queue',
      item_codes: 'Item Code Generator',
      cone_item_codes: 'Yarn Item Code Master',
      cone_material_add: 'Yarn Material Add',
      issue_cone: 'Issue Yarn',
      material_detail_cone: 'Material Detail Yarn',
      cone_material_return: 'Yarn Material Return',
      yarn_issue_details: 'Yarn Issue Details',
      challan: 'Component Issue Challan',
      combine_hub: 'Combine RGP, PO & Scans',
      lot_costing: 'Lot Material Costing',
      bom_allotment: 'BOM Stock Allotment'
    };

    // Intercept <a download="..."> clicks across all panels to log report/PDF/Excel downloads
    const origAnchorClick = HTMLAnchorElement.prototype.click;
    let lastDownloadKey = '';
    let lastDownloadAt = 0;
    HTMLAnchorElement.prototype.click = function (...args) {
      try {
        const dlName = this.getAttribute('download') || this.download;
        const user = currentUserRef.current;
        if (dlName && user?.username) {
          const now = Date.now();
          const key = `${activeTabRef.current}||${dlName}`;
          if (key !== lastDownloadKey || now - lastDownloadAt > 1500) {
            lastDownloadKey = key;
            lastDownloadAt = now;
            const tab = activeTabRef.current || 'dashboard';
            origFetch(`${getBackendUrl()}/api/activity-logs`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({
                panel: panelLabelsMap[tab] || tab,
                tab,
                action: 'DOWNLOAD_REPORT',
                entityType: 'REPORT',
                entityId: String(dlName).slice(0, 140),
                actorName: user.username,
                actorRole: user.role || '',
                details: `Downloaded "${dlName}" from ${panelLabelsMap[tab] || tab}`
              })
            }).catch(() => { });
          }
        }
      } catch (_) { }
      return origAnchorClick.apply(this, args);
    };

    // Intercept window.print() across all panels
    const origPrint = window.print.bind(window);
    window.print = (...args) => {
      try {
        const user = currentUserRef.current;
        if (user?.username) {
          const tab = activeTabRef.current || 'dashboard';
          origFetch(`${getBackendUrl()}/api/activity-logs`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              panel: panelLabelsMap[tab] || tab,
              tab,
              action: 'PRINT',
              entityType: 'REPORT',
              entityId: tab,
              actorName: user.username,
              actorRole: user.role || '',
              details: `User "${user.username}" triggered Print in "${panelLabelsMap[tab] || tab}"`
            })
          }).catch(() => { });
        }
      } catch (_) { }
      return origPrint(...args);
    };

    // Track sub-tab / section / button checks inside main content across all panels
    let lastClickKey = '';
    let lastClickAt = 0;
    const handleGlobalCheckClick = (e) => {
      try {
        const user = currentUserRef.current;
        if (!user?.username) return;
        const target = e.target?.closest?.('button, [role="tab"], [role="button"], a[href]');
        if (!target) return;
        if (!target.closest('.main-content')) return;
        const rawLabel = (target.innerText || target.getAttribute('aria-label') || target.getAttribute('title') || '').replace(/\s+/g, ' ').trim();
        if (!rawLabel || rawLabel.length < 2) return;
        const label = rawLabel.slice(0, 55);
        const tab = activeTabRef.current || 'dashboard';
        const key = `${tab}||${label}`;
        const now = Date.now();
        if (key === lastClickKey && now - lastClickAt < 1500) return;
        lastClickKey = key;
        lastClickAt = now;
        const panelName = panelLabelsMap[tab] || tab;
        origFetch(`${getBackendUrl()}/api/activity-logs`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            panel: panelName,
            tab,
            action: 'CHECK_ACTION',
            entityType: 'UI_CHECK',
            entityId: label,
            actorName: user.username,
            actorRole: user.role || '',
            details: `User "${user.username}" in "${panelName}" checked/clicked "${label}"`
          })
        }).catch(() => { });
      } catch (_) { }
    };
    document.addEventListener('click', handleGlobalCheckClick, true);
  }, []);

  // Log panel / tab shifts across all panels
  useEffect(() => {
    const user = currentUser;
    if (!user?.username) return;
    const prev = prevLoggedTabRef.current;
    if (prev === activeTab) return;
    prevLoggedTabRef.current = activeTab;

    const panelLabels = {
      dashboard: 'Dashboard',
      design: 'Below of Material',
      material_verification: 'Stock Accessories',
      rgp: 'Returnable Gate Pass',
      rgp_without_bom: 'Create RGP (Without BOM)',
      rgp_dyeing: 'RGP Dyeing',
      zip_po: 'Zip Purcharge Orders',
      dori_po: 'Dori Purcharge Orders',
      zip_dori_issue: 'Zip & Dori Issue',
      bone_issue: 'Material Issue',
      elastic_issue: 'Elastic Issue',
      elastic_tape_issue: 'Elastic & Tape Issue',
      generate_po: 'Generate PO',
      history: 'Production Work',
      scanner_logs: 'Scanner Log',
      scanner_details: 'Scanner Details',
      weight_capture: 'Material Add',
      material_issue: 'Material Issue',
      barcode_material_issue: 'Barcode Material Issue',
      without_bom_material_issue: 'Without BOM Material Issue',
      extra_material_issue: 'Extra Material Issue',
      return_material: 'Return Material',
      material_details: 'Material Detail',
      material_transfer: 'Material Transfer',
      warehouse_locations: 'Warehouse Locations',
      reports_history: 'Report and History',
      reports_hub: 'Reports Center',
      movement_report: 'All Issued & Added Report',
      settings: 'Setting',
      approval_queue: user.role === 'Admin' ? 'Approval Queue' : 'My Requests',
      item_codes: 'Item Code Generator',
      cone_item_codes: 'Yarn Item Code Master',
      cone_material_add: 'Yarn Material Add',
      issue_cone: 'Issue Yarn',
      material_detail_cone: 'Material Detail Yarn',
      cone_material_return: 'Yarn Material Return',
      yarn_issue_details: 'Yarn Issue Details',
      challan: 'Component Issue Challan',
      combine_hub: 'Combine RGP, PO & Scans',
      lot_costing: 'Lot Material Costing',
      bom_allotment: 'BOM Stock Allotment'
    };

    const nextLabel = panelLabels[activeTab] || activeTab;
    const prevLabel = prev ? (panelLabels[prev] || prev) : null;
    const details = prevLabel
      ? `User "${user.username}" (${user.role || 'User'}) shifted tab from "${prevLabel}" to "${nextLabel}"`
      : `User "${user.username}" (${user.role || 'User'}) opened tab "${nextLabel}"`;

    fetch(`${getBackendUrl()}/api/activity-logs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        panel: nextLabel,
        tab: activeTab,
        action: 'TAB_SHIFT',
        entityType: 'NAVIGATION',
        entityId: activeTab,
        actorName: user.username,
        actorRole: user.role || '',
        details
      })
    }).catch(() => { });
  }, [activeTab, currentUser]);

  const setActiveTab = (tabName) => {
    const targetPath = TAB_ROUTES[tabName] || '/dashboard';
    const snap = getDeploymentSnapshot();
    if (snap.updateAvailable && snap.safeToReload && !snap.reloadBlockedByLimit) {
      triggerSafeReload('route_navigation', { targetUrl: targetPath });
      return;
    }
    if (location.pathname !== targetPath) {
      navigate(targetPath);
    }
  };
  const [preselectedReturnIssue, setPreselectedReturnIssue] = useState(null);
  const [isSidebarOpen, setIsSidebarOpen] = useState(false);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(() => {
    try {
      return localStorage.getItem('mh_sidebar_collapsed') === 'true';
    } catch (e) {
      return false;
    }
  });

  useEffect(() => {
    const menuEl = sidebarMenuRef.current;
    if (!menuEl) return;
    const q = sidebarSearchQuery.trim().toLowerCase();
    const items = menuEl.querySelectorAll('li.sidebar-item');
    let matches = 0;
    items.forEach((item) => {
      if (!q) {
        item.style.display = '';
        matches++;
        return;
      }
      const text = (item.textContent || '').toLowerCase();
      const title = (item.getAttribute('title') || '').toLowerCase();
      const isMatch = text.includes(q) || title.includes(q);
      item.style.display = isMatch ? '' : 'none';
      if (isMatch) matches++;
    });
    setSidebarSearchMatchCount(q ? matches : null);
  }, [sidebarSearchQuery, currentUser?.role, isSidebarCollapsed]);

  const toggleSidebar = () => {
    if (window.innerWidth < 1024) {
      setIsSidebarOpen(prev => !prev);
    } else {
      setIsSidebarCollapsed(prev => {
        const next = !prev;
        try {
          localStorage.setItem('mh_sidebar_collapsed', next ? 'true' : 'false');
        } catch (e) { }
        return next;
      });
    }
  };

  const handleTabClick = (tabName) => {
    setActiveTab(tabName);
    if (window.innerWidth < 1024) {
      setIsSidebarOpen(false);
    }
  };

  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'b') {
        e.preventDefault();
        toggleSidebar();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const [designMenuOpen, setDesignMenuOpen] = useState(true);
  const [adminDesignMenuOpen, setAdminDesignMenuOpen] = useState(true);
  const [adminStoreMenuOpen, setAdminStoreMenuOpen] = useState(true);
  const [coneMenuOpen, setConeMenuOpen] = useState(true);
  const [prefilledLotNo, setPrefilledLotNo] = useState('');
  const [prefilledPoType, setPrefilledPoType] = useState('zip');
  const [prefilledPoData, setPrefilledPoData] = useState(null);
  const [prefilledRgpData, setPrefilledRgpData] = useState(null);
  const [customAlert, setCustomAlert] = useState(null);

  // QR Scanning routing states
  const [scanAction, setScanAction] = useState(null);
  const [scanLot, setScanLot] = useState(null);
  const [scanPoType, setScanPoType] = useState(null);

  useEffect(() => {
    window.alert = (message) => {
      setCustomAlert(message);
    };

    const timer = setTimeout(() => {
      setShowSplash(false);
    }, 2200);

    const params = new URLSearchParams(window.location.search);
    const action = params.get('action');
    const lot = params.get('lot');
    const po = params.get('po');
    const poType = params.get('poType');
    const rgp = params.get('rgp');
    if (action) {
      setScanAction(action);
    }
    if (po) {
      setScanLot(po);
    } else if (lot) {
      setScanLot(lot);
    } else if (rgp) {
      setScanLot(rgp);
    }
    if (poType) {
      setScanPoType(poType);
    }

    return () => {
      clearTimeout(timer);
    };
  }, []);

  const handleRedirectToTab = (tabName) => {
    setActiveTab(tabName);
  };
  const handleRedirectToZipPO = (lotNo, type = 'zip') => {
    setPrefilledLotNo(lotNo);
    setPrefilledPoType(type);
    if (type === 'dori') {
      setActiveTab('dori_po');
    } else if (type === 'bone' || type === 'bone_issue') {
      setActiveTab('material_issue');
    } else if (type === 'elastic' || type === 'elastic_issue') {
      setActiveTab('elastic_issue');
    } else {
      setActiveTab('zip_po');
    }
  };
  const handleRedirectToPO = (poData) => {
    setPrefilledPoData(poData);
    setActiveTab('generate_po');
  };
  const handleRedirectToRGP = (rgpData) => {
    setPrefilledRgpData(rgpData);
    setActiveTab('rgp');
  };
  const [designs, setDesigns] = useState(() => {
    try {
      const saved = localStorage.getItem('gpdms_designs');
      if (!saved) return [];
      const parsed = JSON.parse(saved);
      if (!Array.isArray(parsed)) return [];
      // Clean out any legacy demo designs
      const cleaned = parsed.filter(d => d.id !== '11000' && d.id !== '11001' && d.id !== '11002' && !String(d.name || '').includes('Summer Denim') && !String(d.name || '').includes('Cotton Polo') && !String(d.name || '').includes('Comfort Trousers'));
      return cleaned.sort((a, b) => {
        const numA = parseInt(a.id, 10);
        const numB = parseInt(b.id, 10);
        if (!isNaN(numA) && !isNaN(numB)) {
          return numB - numA;
        }
        return (b.id || '').localeCompare(a.id || '');
      });
    } catch (e) {
      return [];
    }
  });
  const [materials, setMaterials] = useState([]);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  // POs — backed by database
  const [pos, setPOs] = useState([]);
  // Vendors — backed by database
  const [vendors, setVendors] = useState([]);

  // Global keyboard shortcut for DSA Fast Search (Ctrl+K or Cmd+K)
  useEffect(() => {
    const handleKeyDown = (e) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setIsSearchOpen(prev => !prev);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  const settingsHydratedRef = useRef(false);
  const lastSyncedHallsRef = useRef('');
  const lastSyncedRacksRef = useRef('');

  // Warehouse Halls/Zones configuration state
  const [halls, setHalls] = useState(() => {
    const saved = localStorage.getItem('warehouse_halls');
    if (!saved) return ['Main Store'];
    try {
      const parsed = JSON.parse(saved);
      return Array.isArray(parsed) && parsed.length > 0 ? parsed : ['Main Store'];
    } catch {
      return ['Main Store'];
    }
  });

  useEffect(() => {
    const currentStr = JSON.stringify(halls);
    localStorage.setItem('warehouse_halls', currentStr);
    if (settingsHydratedRef.current && currentStr !== lastSyncedHallsRef.current) {
      lastSyncedHallsRef.current = currentStr;
      fetch(`${getBackendUrl()}/api/settings/warehouse_halls`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value: halls })
      }).catch(() => { });
    }
  }, [halls]);

  // Warehouse Racks configuration state (manually configured locations only)
  const [racks, setRacks] = useState(() => {
    const saved = localStorage.getItem('warehouse_racks');
    if (!saved) return [];
    try {
      const parsed = JSON.parse(saved);
      if (Array.isArray(parsed)) {
        // Purge any legacy 350-item default seeded racks
        const isLegacyDemo = parsed.length > 50 || parsed.some(r => String(r.id || '').startsWith('rack-hall-'));
        if (isLegacyDemo) {
          localStorage.setItem('warehouse_racks', JSON.stringify([]));
          return [];
        }
        return parsed;
      }
      return [];
    } catch (e) {
      return [];
    }
  });

  useEffect(() => {
    const currentStr = JSON.stringify(racks);
    localStorage.setItem('warehouse_racks', currentStr);
    if (settingsHydratedRef.current && currentStr !== lastSyncedRacksRef.current) {
      lastSyncedRacksRef.current = currentStr;
      fetch(`${getBackendUrl()}/api/settings/warehouse_racks`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value: racks })
      }).catch(() => { });
    }
  }, [racks]);

  // Accessories & designers — backed by database (settings table)
  const [accessoriesList, setAccessoriesList] = useState([
    'Label', 'Tag', 'Dori', 'Zip', 'Button', 'Elastic', 'Tape / Lace', 'Rib', 'Collar',
    'Sticker / Label', 'Thread', 'Pocket', 'Drawstring / Nara',
    'Hook, buckle, velcro', 'Interlining / fusing', 'Bone', 'Full Baju'
  ]);

  const [designersList, setDesignersList] = useState(['Admin']);

  // Settings & Themes
  const [currencySymbol, setCurrencySymbol] = useState(() => {
    return localStorage.getItem('gpdms_currency') || 'R';
  });
  const [defaultTax, setDefaultTax] = useState(() => {
    return Number(localStorage.getItem('gpdms_tax') || '18');
  });
  const [isDarkTheme, setIsDarkTheme] = useState(false); // Light mode by default
  const [allowMaterialPhotoEdit, setAllowMaterialPhotoEdit] = useState(true);
  const [allowWarehouseAddRack, setAllowWarehouseAddRack] = useState(() => {
    const saved = localStorage.getItem('gpdms_allow_warehouse_add_rack');
    return saved !== null ? saved === 'true' : false; // OFF by default as requested
  });
  const [allowAgainstLotPo, setAllowAgainstLotPo] = useState(() => {
    const saved = localStorage.getItem('gpdms_allow_against_lot_po');
    return saved !== null ? saved === 'true' : false; // OFF by default as requested
  });
  const [blockDecemberWithoutBom, setBlockDecemberWithoutBom] = useState(() => {
    const saved = localStorage.getItem('gpdms_block_december_without_bom');
    return saved !== null ? saved === 'true' : false;
  });
  const [globalNotice, setGlobalNotice] = useState(() => {
    try {
      const saved = localStorage.getItem('gpdms_global_notice');
      if (saved) {
        const parsed = JSON.parse(saved);
        if (parsed && typeof parsed === 'object') return parsed;
      }
    } catch (_) { }
    return { text: '', type: 'info', updatedAt: '', updatedBy: '' };
  });

  // Modal State
  const [isNewDesignModalOpen, setIsNewDesignModalOpen] = useState(false);
  const [toast, setToast] = useState(null);
  const [showNotificationsDropdown, setShowNotificationsDropdown] = useState(false);
  const [dismissedNotifications, setDismissedNotifications] = useState(() => {
    const saved = localStorage.getItem('dismissed_notifications');
    return saved ? JSON.parse(saved) : [];
  });

  useEffect(() => {
    localStorage.setItem('dismissed_notifications', JSON.stringify(dismissedNotifications));
  }, [dismissedNotifications]);

  const [confirmResetOpen, setConfirmResetOpen] = useState(false);
  // Issue logs — initialized immediately from frontend cache, synced & confirmed with DB
  const [issueLogs, setIssueLogs] = useState(() => mergeLogsWithIssueCache([]));

  // Approval requests state — backed by database, NOT localStorage
  const [approvalRequests, setApprovalRequests] = useState([]);

  // Form states for simple modal dashboard design creation (no name — Lot No IS the identifier)
  const [mCategory, setMCategory] = useState('T-SHIRT R/N');
  const [mFabric, setMFabric] = useState('Cotton Knit');
  const [mLotNo, setMLotNo] = useState('');
  const [mLotNo2, setMLotNo2] = useState('');
  const [mBrand, setMBrand] = useState('');
  const [mStyle, setMStyle] = useState('');
  const [mSection, setMSection] = useState('Men');
  const [mSeason, setMSeason] = useState('Summer');
  const [syncedLots, setSyncedLots] = useState([]);
  const [mImageUrl, setMImageUrl] = useState('');
  const [mQuantity, setMQuantity] = useState(100);

  // Persistence Effects
  useEffect(() => {
    localStorage.setItem('gpdms_designs', JSON.stringify(designs));
  }, [designs]);

  // Materials, POs, vendors, accessories, designers, issueLogs — synced to DB, no localStorage needed

  useEffect(() => {
    localStorage.setItem('gpdms_currency', currencySymbol);
  }, [currencySymbol]);

  // approvalRequests are backed by DB — no localStorage persistence

  useEffect(() => {
    localStorage.setItem('gpdms_tax', defaultTax.toString());
  }, [defaultTax]);
  useEffect(() => {
    localStorage.removeItem('gpdms_darktheme');
    if (isDarkTheme) {
      document.body.classList.add('dark-theme');
    } else {
      document.body.classList.remove('dark-theme');
    }
  }, [isDarkTheme]);

  // Guard activeTab based on currentUser role access
  useEffect(() => {
    if (currentUser) {
      if (!hasTabAccess(activeTab, currentUser.role)) {
        const panel = getRolePanel(currentUser.role);
        if (panel === 'yarn') {
          setActiveTab('material_detail_cone');
        } else if (panel === 'account') {
          setActiveTab('weight_capture');
        } else {
          setActiveTab('dashboard');
        }
      }
    }
  }, [currentUser, activeTab]);

  // ── Document Title — update on every page navigation ────────────────
  useEffect(() => {
    const pageTitles = {
      dashboard: 'Dashboard',
      design: 'Below of Material',
      material_verification: 'Stock Accessories',
      rgp: 'Returnable Gate Pass',
      rgp_without_bom: 'Create RGP (Without BOM)',
      rgp_dyeing: 'RGP Dyeing',
      zip_po: 'Zip Purcharge Orders',
      dori_po: 'Dori Purcharge Orders',
      zip_dori_issue: 'Zip & Dori Issue',
      bone_issue: 'Material Issue',
      bone_po: 'Material Issue',
      elastic_issue: 'Elastic Issue',
      elastic_po: 'Elastic Issue',
      elastic_tape_issue: 'Elastic & Tape Issue',
      generate_po: 'Generate PO',
      history: 'Production Work',
      scanner_logs: 'Scanner Log',
      scanner_details: 'Scanner Details',
      weight_capture: 'Material Add',
      material_issue: 'Material Issue',
      barcode_material_issue: 'Barcode Material Issue',
      without_bom_material_issue: 'Without BOM Material Issue',
      extra_material_issue: 'Extra Material Issue',
      return_material: 'Return Material',
      material_details: 'Material Detail',
      material_transfer: 'Material Transfer',
      warehouse_locations: 'Warehouse Locations',
      reports_history: 'Report and History',
      reports_hub: 'Reports Center',
      movement_report: 'All Issued & Added Report',
      settings: 'Setting',
      approval_queue: currentUser?.role === 'Admin' ? 'Approval Queue' : 'My Requests',
      item_codes: 'Item Code Generator',
      cone_item_codes: 'Yarn Item Code Master',
      cone_material_add: 'Yarn Material Add',
      issue_cone: 'Issue Yarn',
      material_detail_cone: 'Material Detail Yarn',
      cone_material_return: 'Yarn Material Return',
      yarn_issue_details: 'Yarn Issue Details (Cone Reconciliation)',
      challan: 'Component Issue Challan',
      combine_hub: 'Combine RGP, PO & Scans Hub',
      lot_costing: 'Lot Material Costing & Valuation',
      bom_allotment: 'BOM Stock Allotment & Requirement Engine'
    };
    const title = pageTitles[activeTab] || 'MH Store';
    document.title = `Garment PDMS - ${title}`;
  }, [activeTab, currentUser]);

  useEffect(() => {
    setIsSidebarOpen(false);
  }, [activeTab]);

  useEffect(() => {
    const handleAfterPrint = () => {
      document.body.classList.remove(
        'print-transactions-mode',
        'print-materials-mode',
        'print-techpack-mode',
        'print-single-issue-slip-mode',
        'print-lot-audit-mode',
        'print-issue-logs-mode',
        'print-po-mode',
        'print-barcodes-only',
        'print-approval-request-mode',
        'print-issue-preview-mode'
      );
    };
    window.addEventListener('afterprint', handleAfterPrint);
    return () => window.removeEventListener('afterprint', handleAfterPrint);
  }, []);

  // Fetch synced lot lists from Google Sheet via backend
  const [backendReadyTick, setBackendReadyTick] = useState(0);

  useEffect(() => {
    const fetchSyncedLots = async () => {
      try {
        const response = await fetch(`${getBackendUrl()}/api/lots`);
        if (response.ok) {
          const data = await response.json();
          setSyncedLots(data);
        }
      } catch (err) {
        console.error('Failed to fetch synced lots:', err);
      }
    };
    fetchSyncedLots();
  }, [backendReadyTick]);

  // Single initial backend readiness check on mount (no repeated keep-alive pings needed on Railway)
  useEffect(() => {
    let retryTimer = null;
    let cancelled = false;
    let startupRetries = 0;

    const checkInitialHealth = async () => {
      if (cancelled) return;
      try {
        const res = await fetch(`${getBackendUrl()}/api/health`, {
          method: 'GET',
          headers: { 'Cache-Control': 'no-cache' }
        });
        if (!res.ok) return;
        const data = await res.json().catch(() => ({}));
        if (data.status === 'STARTING' && startupRetries < 3) {
          startupRetries += 1;
          retryTimer = setTimeout(checkInitialHealth, 2500);
          return;
        }
        if (startupRetries > 0) {
          setBackendReadyTick(t => t + 1);
          window.dispatchEvent(new CustomEvent('backend-ready'));
        }
      } catch {
        // Do not continuously poll/ping when offline
      }
    };

    checkInitialHealth();

    return () => {
      cancelled = true;
      if (retryTimer) clearTimeout(retryTimer);
    };
  }, []);

  const inFlightFetchesRef = useRef({});
  const lastFetchTimesRef = useRef({});

  const dedupedJsonFetch = async (key, url, minIntervalMs = 30000, force = false) => {
    const now = Date.now();
    if (!force && lastFetchTimesRef.current[key] && (now - lastFetchTimesRef.current[key] < minIntervalMs)) {
      return null;
    }
    if (inFlightFetchesRef.current[key]) {
      return inFlightFetchesRef.current[key];
    }
    const reqPromise = fetch(url)
      .then(async (res) => {
        if (!res.ok) return null;
        const data = await res.json();
        lastFetchTimesRef.current[key] = Date.now();
        return data;
      })
      .finally(() => {
        delete inFlightFetchesRef.current[key];
      });
    inFlightFetchesRef.current[key] = reqPromise;
    return reqPromise;
  };

  const fetchDesigns = async (force = false, full = false) => {
    if (document.hidden && !force) return;
    try {
      const url = full
        ? `${getBackendUrl()}/api/designs`
        : `${getBackendUrl()}/api/designs?limit=400`;
      const data = await dedupedJsonFetch(full ? 'designs_full' : 'designs', url, 60000, force);
      if (!Array.isArray(data)) return;
      const sorted = data.sort((a, b) => {
        const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
        const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
        if (timeA !== timeB) return timeB - timeA;
        const numA = parseInt(a.id, 10);
        const numB = parseInt(b.id, 10);
        if (!isNaN(numA) && !isNaN(numB)) return numB - numA;
        return String(b.id).localeCompare(String(a.id));
      });
      setDesigns(prev => (JSON.stringify(prev) === JSON.stringify(sorted) ? prev : sorted));
    } catch (err) {
      console.error('Failed to fetch designs from DB:', err);
    }
  };

  const fetchMaterials = async (force = true) => {
    if (document.hidden && !force) return;
    try {
      const data = await dedupedJsonFetch('materials', `${getBackendUrl()}/api/materials`, 45000, force);
      if (!Array.isArray(data)) return;
      setMaterials(data);
      clientDSA.loadDataset(data);
    } catch (err) {
      console.error('Failed to fetch materials from DB:', err);
    }
  };

  const fetchApprovalRequests = async (force = false) => {
    if (document.hidden && !force) return;
    try {
      const data = await dedupedJsonFetch('approvals', `${getBackendUrl()}/api/approval-requests`, 45000, force);
      if (!Array.isArray(data)) return;
      setApprovalRequests(prev => (JSON.stringify(prev) === JSON.stringify(data) ? prev : data));
    } catch (err) {
      console.error('Failed to fetch approval requests from DB:', err);
    }
  };

  // Pre-fetch warehouse locations on app launch to eliminate view flicker
  useEffect(() => {
    const fetchWarehouseLocations = async () => {
      try {
        const res = await fetch(`${getBackendUrl()}/api/warehouse-locations`);
        if (res.ok) {
          const data = await res.json();
          const list = Array.isArray(data) ? data : (data.data || []);
          if (list.length > 0) {
            localStorage.setItem('gpdms_cached_warehouse_locations', JSON.stringify(list));
            setRacks(list);
          }
        }
      } catch (_) { }
    };
    fetchWarehouseLocations();
  }, []);

  const playNotificationSound = () => {
    try {
      const AudioContext = window.AudioContext || window.webkitAudioContext;
      if (!AudioContext) return;
      const ctx = new AudioContext();
      const now = ctx.currentTime;

      const osc1 = ctx.createOscillator();
      const gain1 = ctx.createGain();
      osc1.type = 'sine';
      osc1.frequency.setValueAtTime(523.25, now);
      gain1.gain.setValueAtTime(0.12, now);
      gain1.gain.exponentialRampToValueAtTime(0.001, now + 0.35);
      osc1.connect(gain1);
      gain1.connect(ctx.destination);
      osc1.start(now);
      osc1.stop(now + 0.4);

      const osc2 = ctx.createOscillator();
      const gain2 = ctx.createGain();
      osc2.type = 'sine';
      osc2.frequency.setValueAtTime(659.25, now + 0.1);
      gain2.gain.setValueAtTime(0.12, now + 0.1);
      gain2.gain.exponentialRampToValueAtTime(0.001, now + 0.45);
      osc2.connect(gain2);
      gain2.connect(ctx.destination);
      osc2.start(now + 0.1);
      osc2.stop(now + 0.5);
    } catch (e) {
      console.error('Failed to play web audio notification:', e);
    }
  };

  useEffect(() => {
    if (toast) {
      playNotificationSound();
    }
  }, [toast]);

  const prevRequestsRef = useRef([]);

  // Helper to resolve request type labels in notifications
  const getRequestTypeText = (type) => {
    if (type === 'material_issue') return 'Material Issue';
    if (type === 'design_verification') return 'Design Verification';
    if (type === 'material_delete') return 'Material Delete';
    return 'Request';
  };

  // Detect new requests or status changes to trigger Live Toast Notifications
  useEffect(() => {
    if (!currentUser) {
      prevRequestsRef.current = approvalRequests;
      return;
    }

    const prevRequests = prevRequestsRef.current;

    if (prevRequests && prevRequests.length > 0) {
      approvalRequests.forEach(req => {
        const prev = prevRequests.find(p => p.id === req.id);

        // 1. Detect new requests (useful for Admin and Designer notification toast)
        if (!prev) {
          if (req.status === 'pending') {
            if (req.type === 'design_verification') {
              setToast({
                type: 'success',
                title: 'Design Verification Required',
                message: 'new design is ready please verify it',
                onClick: currentUser.role === 'Admin' ? () => setActiveTab('approval_queue') : null
              });
            } else {
              if (currentUser.role === 'Admin' && req.requesterName !== currentUser.name) {
                setToast({
                  type: 'success',
                  title: 'New Request Submitted',
                  message: `New request ${req.id} submitted by ${req.requesterName} for ${getRequestTypeText(req.type)}.`
                });
              }
            }
            setTimeout(() => setToast(null), 8000);
          }
        }
        // 2. Detect status transitions (useful for Requester)
        else if (prev.status === 'pending' && req.status !== 'pending') {
          if (req.requesterName === currentUser.name) {
            const isApproved = req.status === 'approved';
            if (req.type === 'design_verification') {
              setToast({
                type: isApproved ? 'success' : 'error',
                title: isApproved ? 'Design Approved' : 'Design Rejected',
                message: isApproved
                  ? `Accept u are design lot no ${req.lotId}`
                  : `Reject u are design lot no ${req.lotId}. Reason: ${req.rejectionReason || 'No reason provided'}`
              });
            } else {
              setToast({
                type: isApproved ? 'success' : 'error',
                title: isApproved ? 'Request Approved' : 'Request Rejected',
                message: isApproved
                  ? `Your request (ID: ${req.id}) for ${getRequestTypeText(req.type)} has been APPROVED.`
                  : `Your request (ID: ${req.id}) has been REJECTED. Reason: ${req.rejectionReason || 'No reason provided'}`
              });
            }
            setTimeout(() => setToast(null), 8000);
          }
        }
      });
    }

    prevRequestsRef.current = approvalRequests;
  }, [approvalRequests, currentUser]);

  const fetchPOs = async (force = false) => {
    if (document.hidden && !force) return;
    try {
      const data = await dedupedJsonFetch('pos', `${getBackendUrl()}/api/pos`, 90000, force);
      if (Array.isArray(data)) setPOs(data);
    } catch (err) {
      console.error('Failed to fetch POs from DB:', err);
    }
  };

  const fetchVendors = async (force = false) => {
    if (document.hidden && !force) return;
    try {
      const data = await dedupedJsonFetch('vendors', `${getBackendUrl()}/api/vendors`, 300000, force);
      if (Array.isArray(data)) setVendors(data);
    } catch (err) {
      console.error('Failed to fetch vendors from DB:', err);
    }
  };

  const fetchSettings = async (force = false) => {
    if (document.hidden && !force) return;
    try {
      const data = await dedupedJsonFetch('settings', `${getBackendUrl()}/api/settings`, 300000, force);
      if (!data) return;
      if (data.accessoriesList && data.accessoriesList.length > 0)
        setAccessoriesList(data.accessoriesList);
      if (data.designersList && data.designersList.length > 0) {
        const cleaned = data.designersList.filter(d => !['sarah connor', 'michael scott'].includes(String(d).toLowerCase().trim()));
        setDesignersList(cleaned.length > 0 ? (cleaned.includes('Admin') ? cleaned : ['Admin', ...cleaned]) : ['Admin']);
      }
      if (data.warehouseHalls && data.warehouseHalls.length > 0) {
        lastSyncedHallsRef.current = JSON.stringify(data.warehouseHalls);
        setHalls(data.warehouseHalls);
      }
      if (data.warehouseRacks && data.warehouseRacks.length > 0) {
        lastSyncedRacksRef.current = JSON.stringify(data.warehouseRacks);
        setRacks(data.warehouseRacks);
      }
      if (data.allowMaterialPhotoEdit !== undefined)
        setAllowMaterialPhotoEdit(Boolean(data.allowMaterialPhotoEdit));
      if (data.allowWarehouseAddRack !== undefined) {
        setAllowWarehouseAddRack(Boolean(data.allowWarehouseAddRack));
        localStorage.setItem('gpdms_allow_warehouse_add_rack', Boolean(data.allowWarehouseAddRack).toString());
      }
      if (data.allowAgainstLotPo !== undefined) {
        setAllowAgainstLotPo(Boolean(data.allowAgainstLotPo));
        localStorage.setItem('gpdms_allow_against_lot_po', Boolean(data.allowAgainstLotPo).toString());
      }
      if (data.blockDecemberWithoutBom !== undefined) {
        setBlockDecemberWithoutBom(Boolean(data.blockDecemberWithoutBom));
        localStorage.setItem('gpdms_block_december_without_bom', Boolean(data.blockDecemberWithoutBom).toString());
      }
      if (data.globalNotice !== undefined && typeof data.globalNotice === 'object') {
        const normalizedNotice = {
          text: String(data.globalNotice.text || ''),
          type: data.globalNotice.type || 'info',
          updatedAt: data.globalNotice.updatedAt || '',
          updatedBy: data.globalNotice.updatedBy || '',
          durationLabel: data.globalNotice.durationLabel || '',
          expiresAt: data.globalNotice.expiresAt ? Number(data.globalNotice.expiresAt) : null
        };
        setGlobalNotice(normalizedNotice);
        try {
          localStorage.setItem('gpdms_global_notice', JSON.stringify(normalizedNotice));
        } catch (_) { }
      }
    } catch (err) {
      console.error('Failed to fetch settings from DB:', err);
    } finally {
      settingsHydratedRef.current = true;
    }
  };

  const fetchIssueLogs = async (force = false, full = false) => {
    if (document.hidden && !force) return;
    try {
      const url = full
        ? `${getBackendUrl()}/api/issue-logs`
        : `${getBackendUrl()}/api/issue-logs?limit=250`;
      const data = await dedupedJsonFetch(full ? 'issue_logs_full' : 'issue_logs', url, 60000, force);
      if (Array.isArray(data)) {
        markDbRecordsConfirmedInCache(data);
        setIssueLogs(mergeLogsWithIssueCache(data));
      }
    } catch (err) {
      console.error('Failed to fetch issue logs from DB:', err);
    }
  };

  // Lazy-load only the datasets required by the active tab after authentication (never load everything at login)
  useEffect(() => {
    if (!currentUser) return;

    const DESIGN_TABS = new Set(['dashboard', 'design', 'po', 'bom_allotment', 'material_issue', 'without_bom_issue', 'movement_report', 'extra_issue', 'rgp', 'rgp_without_bom', 'rgp_dyeing', 'lot_costing', 'zip_po', 'dori_po', 'zip_dori_issue', 'elastic_issue', 'daily_analytics', 'daily_calendar', 'reports', 'reports_hub', 'redownload', 'transactions_hub', 'material_details']);
    const MATERIAL_TABS = new Set(['dashboard', 'materials', 'material_issue', 'without_bom_issue', 'movement_report', 'extra_issue', 'po', 'design', 'bom_allotment', 'weight_capture', 'manual_weight', 'item_code', 'warehouse', 'reports', 'reports_hub', 'redownload', 'transactions_hub', 'material_details', 'lot_costing', 'elastic_issue', 'zip_dori_issue']);
    const PO_TABS = new Set(['dashboard', 'po', 'po_verification', 'rgp', 'rgp_without_bom', 'rgp_dyeing', 'reports', 'reports_hub', 'redownload', 'transactions_hub', 'daily_analytics', 'daily_calendar', 'weight_capture', 'manual_weight']);
    const VENDOR_TABS = new Set(['po', 'vendors', 'rgp', 'rgp_without_bom', 'rgp_dyeing', 'zip_po', 'dori_po', 'reports', 'reports_hub', 'transactions_hub', 'weight_capture', 'manual_weight']);
    const ISSUE_TABS = new Set(['dashboard', 'bom_allotment', 'material_issue', 'without_bom_issue', 'movement_report', 'extra_issue', 'elastic_issue', 'reports', 'reports_hub', 'daily_analytics', 'daily_calendar', 'transactions_hub', 'lot_costing', 'material_details']);
    const FULL_HISTORY_TABS = new Set(['bom_allotment', 'reports', 'reports_hub', 'movement_report', 'redownload', 'transactions_hub', 'lot_costing']);

    const loadActiveTabDatasets = () => {
      fetchSettings(false);
      fetchApprovalRequests(false);
      if (DESIGN_TABS.has(activeTab)) fetchDesigns(false, FULL_HISTORY_TABS.has(activeTab));
      if (MATERIAL_TABS.has(activeTab)) fetchMaterials(false);
      if (PO_TABS.has(activeTab)) fetchPOs(false);
      if (VENDOR_TABS.has(activeTab)) fetchVendors(false);
      if (ISSUE_TABS.has(activeTab)) fetchIssueLogs(false, FULL_HISTORY_TABS.has(activeTab));
    };

    loadActiveTabDatasets();
    let lastRefreshAt = Date.now();
    const refreshInterval = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      lastRefreshAt = Date.now();
      loadActiveTabDatasets();
    }, 300000);
    const handleVisibilityRefresh = () => {
      if (typeof document !== 'undefined' && !document.hidden && Date.now() - lastRefreshAt >= 300000) {
        lastRefreshAt = Date.now();
        loadActiveTabDatasets();
      }
    };
    if (typeof document !== 'undefined') {
      document.addEventListener('visibilitychange', handleVisibilityRefresh);
    }
    return () => {
      clearInterval(refreshInterval);
      if (typeof document !== 'undefined') {
        document.removeEventListener('visibilitychange', handleVisibilityRefresh);
      }
    };
  }, [currentUser, activeTab, backendReadyTick]);

  useEffect(() => {
    // Session token validation check on mount (enforces 12-hour expiration)
    const verifySession = async () => {
      const token = getAuthToken();
      if (!token) {
        setIsVerifyingToken(false);
        return;
      }

      // Check if the 12-hour session validity period has lapsed
      if (isTokenExpired()) {
        const expiredMsg = 'Your 12-hour secure session has expired. Please log in again to continue.';
        clearAuthSession(expiredMsg);
        setSessionExpiredNotice(expiredMsg);
        setCurrentUser(null);
        setIsVerifyingToken(false);
        return;
      }

      try {
        const response = await fetch(`${getBackendUrl()}/api/auth/me`, {
          headers: { 'Authorization': `Bearer ${token}` }
        });
        const data = await response.json();

        if (response.ok && data.user) {
          setCurrentUser(data.user);
          if (getRolePanel(data.user?.role) === 'yarn' && (location.pathname === '/' || location.pathname === '/dashboard')) {
            setActiveTab('material_detail_cone');
          } else if (getRolePanel(data.user?.role) === 'account' && (location.pathname === '/' || location.pathname === '/dashboard')) {
            setActiveTab('weight_capture');
          }
        } else {
          const isExpired = response.status === 401 || data.expired || data.code === 'TOKEN_EXPIRED';
          const msg = isExpired
            ? 'Your 12-hour secure session has expired. Please log in again to continue.'
            : 'Session could not be verified. Please log in again.';
          clearAuthSession(msg);
          setSessionExpiredNotice(msg);
          setCurrentUser(null);
        }
      } catch (err) {
        console.error('Session verification error:', err);
      } finally {
        setIsVerifyingToken(false);
      }
    };

    verifySession();
  }, []);

  const handleLogout = (reasonMsg = null) => {
    const cleanMsg = typeof reasonMsg === 'string' ? reasonMsg : '';
    const prevUser = currentUserRef.current;
    if (prevUser?.username) {
      fetch(`${getBackendUrl()}/api/activity-logs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          panel: 'Authentication',
          tab: activeTabRef.current || 'dashboard',
          action: 'LOGOUT',
          entityType: 'AUTH',
          entityId: prevUser.username,
          actorName: prevUser.username,
          actorRole: prevUser.role || '',
          details: `User "${prevUser.username}" (${prevUser.role || 'User'}) logged out${cleanMsg ? ' (Session expired)' : ''}`
        })
      }).catch(() => { });
    }
    clearAuthSession(cleanMsg);
    if (cleanMsg) {
      setSessionExpiredNotice(cleanMsg);
    }
    setCurrentUser(null);
    setActiveTab('dashboard');
  };

  // Active 12-Hour Session Expiration Watcher & Tab Focus Listener
  useEffect(() => {
    if (!currentUser) return;

    const checkSessionExpiry = () => {
      if (isTokenExpired()) {
        handleLogout('Your 12-hour secure session has expired. Please log in again to secure your application.');
      }
    };

    // Periodic check every 30 seconds
    const intervalId = setInterval(checkSessionExpiry, 30000);

    // Immediate check when user returns to browser tab or wakes device
    const handleVisibilityOrFocus = () => {
      if (document.visibilityState === 'visible') {
        checkSessionExpiry();
      }
    };

    window.addEventListener('visibilitychange', handleVisibilityOrFocus);
    window.addEventListener('focus', handleVisibilityOrFocus);

    // Listen for custom auth:expired events
    const handleAuthExpiredEvent = (e) => {
      handleLogout(e.detail?.message || 'Your 12-hour session has expired. Please log in again.');
    };
    window.addEventListener('auth:expired', handleAuthExpiredEvent);

    return () => {
      clearInterval(intervalId);
      window.removeEventListener('visibilitychange', handleVisibilityOrFocus);
      window.removeEventListener('focus', handleVisibilityOrFocus);
      window.removeEventListener('auth:expired', handleAuthExpiredEvent);
    };
  }, [currentUser]);

  const getInitials = (name) => {
    if (!name) return 'AD';
    return name
      .split(' ')
      .map(n => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  // Dashboard Stats calculation
  const getStats = () => {
    const activeDesigns = designs.length;
    const pendingVerification = designs.filter(d => d.status === 'In Verification').length;



    // Alert if materials stock is below threshold
    const lowStockAlerts = materials.filter(m => m.stock <= m.threshold).length;

    return {
      activeDesigns,
      pendingVerification,
      poGeneratedToday: 112000, // Static baseline R 1,12,000 as per dashboard mock
      materialsCataloged: materials.reduce((sum, m) => sum + m.stock, 0),
      recentPoValue: pos[0]?.total || 38500, // PO1301 value is R 38,500
      criticalAlerts: lowStockAlerts
    };
  };

  // Compile Transactions matching layout
  const getTransactions = () => {
    const transactionsList = [];

    // Push designs in progress (Lot No is the primary identifier)
    designs.forEach(d => {
      transactionsList.push({
        id: d.id,
        itemName: `LOT ${d.id} \u2014 ${d.category}`,
        type: 'Product Design',
        date: d.date,
        status: d.status
      });
    });

    // Push POs
    pos.forEach(po => {
      transactionsList.push({
        id: po.id,
        itemName: `${po.vendorName} Order`,
        type: 'Purchase Order',
        date: po.date,
        status: po.status
      });
    });

    // Push material logs
    materials.forEach(m => {
      transactionsList.push({
        id: m.id,
        itemName: m.name,
        type: 'Material Details',
        date: '23/02/2023',
        status: m.stock <= m.threshold ? 'Low Stock' : 'Cataloged'
      });
    });

    // Sort transactions alphabetically by ID or date (let's keep ID order similar to mock)
    return transactionsList.sort((a, b) => a.id.localeCompare(b.id));
  };

  // State Updates
  const handleAddDesign = async (newDesign) => {
    const isEdit = !!newDesign.isEdit;
    // Check if design already exists and is Approved - only block if trying to create brand new duplicate
    const currentDesign = designs.find(d => String(d.id).trim().toLowerCase() === String(newDesign.id).trim().toLowerCase());
    if (!isEdit && currentDesign && String(currentDesign.status).trim().toLowerCase() === 'approved') {
      setToast({
        type: 'error',
        title: 'Already Created',
        message: `BOM for Lot #${newDesign.id} already exists. To update components or material mapping, click on the lot and use Edit Design / Material Mapping.`
      });
      return { success: false, error: 'Already created' };
    }

    const finalStatus = (currentDesign && String(currentDesign.status).trim().toLowerCase() === 'approved')
      ? (newDesign.status || 'Approved')
      : (newDesign.status || 'In Verification');

    const designWithTime = {
      ...newDesign,
      status: finalStatus,
      created_at: currentDesign?.created_at || new Date().toISOString()
    };

    // Update local state immediately for instant UI feedback
    setDesigns(prev => {
      const exists = prev.some(d => d.id === designWithTime.id);
      let updated;
      if (exists) {
        updated = prev.map(d => d.id === designWithTime.id ? designWithTime : d);
      } else {
        updated = [designWithTime, ...prev];
      }
      return [...updated].sort((a, b) => {
        const timeA = a.created_at ? new Date(a.created_at).getTime() : 0;
        const timeB = b.created_at ? new Date(b.created_at).getTime() : 0;
        if (timeA !== timeB) {
          return timeB - timeA;
        }
        const numA = parseInt(a.id, 10);
        const numB = parseInt(b.id, 10);
        if (!isNaN(numA) && !isNaN(numB)) {
          return numB - numA;
        }
        return b.id.localeCompare(a.id);
      });
    });

    // ── PERSIST TO DATABASE ────────────────────────────────────────────────────
    try {
      const payload = {
        ...designWithTime,
        actorName: designWithTime.designer || 'Designer',
        bom: Array.isArray(designWithTime.bom)
          ? JSON.stringify(designWithTime.bom)
          : (designWithTime.bom || '[]')
      };
      const res = await fetch(`${getBackendUrl()}/api/designs`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload)
      });
      if (!res.ok) {
        const errData = await res.json().catch(() => ({}));
        // If BOM already approved on server side, show error
        if (errData.alreadyCreated) {
          setToast({
            type: 'error',
            title: 'Already Approved',
            message: errData.error || `BOM for Lot #${newDesign.id} is already approved.`
          });
          return { success: false, error: errData.error };
        }
        console.warn('BOM save to DB returned non-OK status:', res.status, errData);
      } else {
        setToast({
          type: 'success',
          title: 'BOM Saved',
          message: `BOM for Lot #${designWithTime.id} saved to database successfully.`
        });
      }
    } catch (err) {
      console.error('Failed to save BOM design to database:', err);
      setToast({
        type: 'error',
        title: 'DB Save Failed',
        message: `BOM saved locally but failed to sync to database: ${err.message}. Please check server connection.`
      });
    }

    return { success: true };
  };

  const handleUpdateDesignMapping = async (designId, updatedBom) => {
    try {
      const res = await fetch(`${getBackendUrl()}/api/designs/${designId}/mapping`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ bom: updatedBom, actorName: currentUser?.username || 'Designer' })
      });
      if (res.ok) {
        setDesigns(prev => prev.map(d => String(d.id) === String(designId) ? { ...d, bom: updatedBom } : d));
        setToast({
          type: 'success',
          title: 'Mapping Saved',
          message: `Material mapping for Lot #${designId} updated successfully.`
        });
        return { success: true };
      }
    } catch (err) {
      console.error('Failed to update design mapping:', err);
    }
    return { success: false };
  };

  // Helper to persist updated material stock to the backend database
  const syncMaterialsToDb = (changedMaterials) => {
    if (!changedMaterials) return;
    const items = Array.isArray(changedMaterials) ? changedMaterials : [changedMaterials];
    if (items.length === 0) return;

    items.forEach(async (m) => {
      if (!m || !m.id) return;
      try {
        await fetch(`${getBackendUrl()}/api/materials/${encodeURIComponent(m.id)}`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(m)
        });
      } catch (err) {
        console.warn(`Failed to sync material ${m.id} to DB:`, err);
      }
    });
  };

  const handleAddPO = (newPO) => {
    setPOs(prev => [newPO, ...prev]);

    // Add to raw materials stock when PO is compiled (buying fabric adds stock)
    const changedMaterials = [];
    const newMaterials = materials.map(m => {
      const poItem = newPO.items.find(i => i.name === m.name);
      if (poItem) {
        const updated = { ...m, stock: m.stock + poItem.qty };
        changedMaterials.push(updated);
        return updated;
      }
      return m;
    });
    setMaterials(newMaterials);
    if (changedMaterials.length > 0) syncMaterialsToDb(changedMaterials);

    // Save PO to database
    fetch(`${getBackendUrl()}/api/pos`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newPO)
    }).catch(err => console.error('Failed to save PO to DB:', err));
  };

  // Helper to persist a new issue/return log entry to the backend
  const syncIssueLogToDb = async (log) => {
    const res = await fetch(`${getBackendUrl()}/api/issue-logs`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(log)
    });
    if (!res.ok) {
      const errData = await res.json().catch(() => ({}));
      throw new Error(errData.error || `Server returned ${res.status}`);
    }
    return res.json().catch(() => ({ ok: true }));
  };

  const handleIssueMaterials = async (lotId, volume, issuedItems, isReissue = false, personName = '', receiverName = '', receiverDept = '', isWithoutBom = false, customId = null, remarks = '', extraOptions = {}) => {
    const design = designs.find(d => String(d.id).trim().toLowerCase() === String(lotId).trim().toLowerCase());

    // Strict BOM validation: If design has required BOM components:
    // - For mapped components, ensure only mapped materials are issued
    // - For unmapped components, allow them to issue and log without inventory stock deduction
    let validatedItems = issuedItems;
    if (!isWithoutBom && design && Array.isArray(design.bom) && design.bom.some(b => String(b.status).toLowerCase() === 'yes')) {
      const mappedMaterialIds = new Set(
        design.bom
          .filter(b => String(b.status).toLowerCase() === 'yes' && b.materialId)
          .map(b => String(b.materialId))
      );
      validatedItems = issuedItems.filter(item => {
        // If the item has a materialId, ensure it is valid
        if (item.materialId) {
          const origBom = design.bom.find(b => (b.name || '').toLowerCase() === (item.bomItemName || '').toLowerCase());
          // If the component was originally unmapped in design BOM, allow the user's chosen material
          if (origBom && !origBom.materialId) {
            return true;
          }
          return mappedMaterialIds.has(String(item.materialId));
        }
        // If it's an unmapped component without a materialId, allow it to issue
        return true;
      });
      if (validatedItems.length === 0) {
        console.warn(`[handleIssueMaterials] Blocked issue: No valid components selected for Lot ${lotId}.`);
        throw new Error(`No valid mapped BOM components selected for Lot ${lotId}.`);
      }
    }

    // Build atomic stock deduction list & updated local materials preview
    const materialDeductions = [];
    const updatedMaterials = materials.map(m => {
      const issued = validatedItems.find(item => item.materialId && String(item.materialId) === String(m.id));
      if (issued) {
        const deductQty = Math.max(0, Number(issued.totalRequired) || 0);
        const nextStock = Math.round(Math.max(0, (Number(m.stock) || 0) - deductQty) * 100) / 100;
        if (deductQty > 0) {
          materialDeductions.push({ id: m.id, deductQty, stock: nextStock });
        }
        return { ...m, stock: nextStock };
      }
      return m;
    });

    // 1. Build issue log entry & cache optimistically FIRST ('saving')
    const newLog = {
      id: customId || `${isWithoutBom ? 'WO-MI-' : (isReissue ? 'RI' : 'MI')}${Math.floor(1300 + Math.random() * 8000)}`,
      lotId: lotId || 'DIRECT-ITEM',
      isReissue,
      isWithoutBom: Boolean(isWithoutBom),
      category: design ? design.category : (isWithoutBom ? 'Without BOM Floor Issue' : 'Unknown'),
      volume: volume || 0,
      personName,
      receiverName: receiverName || '',
      receiverDept: receiverDept || '',
      remarks: remarks || '',
      date: new Date().toLocaleDateString('en-GB') + ' ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
      syncStatus: 'saving',
      materials: validatedItems.map(item => {
        const mat = materials.find(m => m.id === item.materialId);
        return {
          name: item.materialName,
          bomItemName: item.bomItemName,
          qty: item.totalRequired,
          unit: item.unit,
          itemCode: item.itemCode || (mat ? (mat.itemCode || mat.stCode || mat.materialCode || '') : '') || '',
          location: item.location || (mat ? mat.location : '') || '',
          materialId: item.materialId || '',
          imageUrl: item.imageUrl || (mat ? (mat.imageUrl || mat.image || mat.photo || mat.imgUrl || '') : '') || '',
          multiplier: item.multiplier !== undefined && item.multiplier !== null && item.multiplier !== '' ? item.multiplier : 1,
          multiplierOp: item.multiplierOp || 'multiply',
          multiplierStr: item.multiplierStr || String(item.multiplier || 1),
          factor: item.factor !== undefined ? item.factor : (item.multiplierOp === 'divide' ? (item.multiplier ? 1 / Number(item.multiplier) : 1) : (Number(item.multiplier) || 1)),
          baseQty: item.baseQty
        };
      })
    };

    upsertIssueInCache(newLog, 'saving');
    setIssueLogs(prev => [newLog, ...prev.filter(l => String(l.id) !== String(newLog.id))]);

    // 2. Execute atomic DB transaction & wait for 200/201 OK BEFORE confirming
    try {
      const txRes = await fetch(`${getBackendUrl()}/api/issues/commit`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          materialDeductions,
          extraMaterialIssue: extraOptions?.extraMaterialIssue || null,
          issueLog: newLog
        })
      });
      const txJson = await txRes.json().catch(() => ({}));
      if (!txRes.ok || txJson.ok === false) {
        throw new Error(txJson.error || `Database rejected issue save (HTTP ${txRes.status})`);
      }

      // 3. DB Transaction committed -> update stock, cache syncStatus:'confirmed', and return confirmation
      confirmIssueInCache(newLog, txJson);
      const confirmedLog = { ...newLog, syncStatus: 'confirmed', savedAt: txJson.savedAt || new Date().toISOString() };
      setMaterials(updatedMaterials);
      setIssueLogs(prev => prev.map(l => String(l.id) === String(newLog.id) ? confirmedLog : l));
      return { ok: true, syncStatus: 'confirmed', savedAt: confirmedLog.savedAt, log: confirmedLog };
    } catch (err) {
      failIssueInCache(newLog, err.message);
      setIssueLogs(prev => prev.map(l => String(l.id) === String(newLog.id) ? { ...l, syncStatus: 'failed', errorMsg: err.message } : l));
      console.error('Database issue transaction failed:', err);
      throw err;
    }
  };

  const handleReturnMaterials = (returnItems, comment = '', lotId = 'N/A', personName = '') => {
    // 1. Add back to materials stock counts
    const updatedMaterials = materials.map(m => {
      const returned = returnItems.find(item => item.materialId === m.id);
      if (returned) {
        return {
          ...m,
          stock: Math.round((m.stock + returned.qty) * 100) / 100
        };
      }
      return m;
    });
    setMaterials(updatedMaterials);
    // Sync returned stock to DB
    syncMaterialsToDb(updatedMaterials.filter(m => returnItems.find(i => i.materialId === m.id)));

    // 2. Add audit trail log entry
    const finalLotId = String(lotId || 'N/A').trim();
    const finalComment = (typeof comment === 'string' ? comment : (comment?.notes || '')).trim();
    const finalPerson = (typeof personName === 'string' ? personName : (comment?.personName || '')).trim();
    const displayPerson = finalPerson || (finalComment && finalComment !== 'Material Return' ? finalComment : '') || currentUser?.name || 'Store Staff';

    const design = designs.find(d =>
      String(d.id).trim().toLowerCase() === finalLotId.toLowerCase() ||
      (d.lotNo2 && String(d.lotNo2).trim().toLowerCase() === finalLotId.toLowerCase())
    );

    const newLog = {
      id: `MR${Math.floor(1300 + Math.random() * 8000)}`,
      lotId: finalLotId || 'N/A',
      isReissue: false,
      isReturn: true,
      category: design ? design.category : 'N/A',
      volume: 0,
      personName: displayPerson,
      receiverName: currentUser?.name || 'Main Store',
      receiverDept: 'Main Store',
      remarks: finalComment || 'Material Return',
      date: new Date().toLocaleDateString('en-GB') + ' ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
      materials: returnItems.map(item => {
        const material = materials.find(m => m.id === item.materialId);
        return {
          name: material ? (material.color && material.color !== 'Default' ? `${material.name} (${material.color})` : material.name) : 'Unknown Material',
          itemCode: material?.itemCode || material?.id || '',
          materialId: item.materialId,
          bomItemName: item.bomItemName || 'Return',
          qty: item.qty,
          unit: material ? material.unit : 'pcs'
        };
      })
    };
    setIssueLogs(prev => [newLog, ...prev]);
    syncIssueLogToDb(newLog);
  };

  const handleAddMaterial = async (newMat) => {
    const targetCode = (newMat.itemCode || '').trim();
    const targetId = (newMat.id || '').trim();
    const existingIdx = materials.findIndex(m =>
      (targetId && m.id && m.id.toLowerCase() === targetId.toLowerCase()) ||
      (targetCode && (
        (m.itemCode && m.itemCode.toLowerCase() === targetCode.toLowerCase()) ||
        (m.stCode && m.stCode.toLowerCase() === targetCode.toLowerCase()) ||
        (m.id && m.id.toLowerCase() === targetCode.toLowerCase())
      ))
    );

    if (existingIdx !== -1) {
      setMaterials(prev => {
        const updated = [...prev];
        const ext = updated[existingIdx];
        updated[existingIdx] = {
          ...ext,
          stock: (Number(ext.stock) || 0) + (Number(newMat.stock) || 0),
          packets: (Number(ext.packets) || 0) + (Number(newMat.packets) || 1),
          location: newMat.location || ext.location,
          brand: newMat.brand || ext.brand,
          poNumber: newMat.poNumber || ext.poNumber,
          invoiceNo: newMat.invoiceNo || ext.invoiceNo,
          imageUrl: newMat.imageUrl || ext.imageUrl
        };
        return updated;
      });
    } else {
      setMaterials(prev => [newMat, ...prev]);
    }

    try {
      const res = await fetch(`${getBackendUrl()}/api/materials`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...newMat, accumulateStock: existingIdx !== -1 })
      });
      if (res.ok) {
        const refreshed = await fetch(`${getBackendUrl()}/api/materials`).then(r => r.json());
        if (Array.isArray(refreshed)) {
          setMaterials(refreshed);
        }
      }
    } catch (err) {
      console.error('Failed to save material to DB:', err);
    }
  };

  const handleDeleteMaterial = async (id) => {
    setMaterials(prev => prev.filter(m => m.id !== id));
    try {
      await fetch(`${getBackendUrl()}/api/materials/${id}`, { method: 'DELETE' });
    } catch (err) {
      console.error('Failed to delete material from DB:', err);
    }
  };

  // ── Approval Request Handlers ──────────────────────────────────────────────

  const handleSubmitApprovalRequest = async (type, payload, requester) => {
    const newRequest = {
      id: `AR${Date.now()}`,
      type,
      status: 'pending',
      requesterName: requester?.name || 'Unknown User',
      requesterRole: requester?.role || 'User',
      date: new Date().toLocaleDateString('en-GB') + ' ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
      ...payload
    };
    // Optimistic local update
    setApprovalRequests(prev => [newRequest, ...prev]);
    // Persist to DB so admin sees it
    try {
      await fetch(`${getBackendUrl()}/api/approval-requests`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newRequest)
      });
    } catch (err) {
      console.error('Failed to save approval request to DB:', err);
    }
  };

  const handleApproveRequest = async (requestId) => {
    const req = approvalRequests.find(r => r.id === requestId);
    if (!req) return;

    if (req.type === 'material_issue') {
      // Execute the actual material issue
      handleIssueMaterials(req.lotId, req.pieces, req.items, req.isReissue, req.personName);
      setToast({
        message: `Material issue for Lot ${req.lotId} by ${req.requesterName} has been approved and executed.`,
        type: 'success'
      });
      setTimeout(() => setToast(null), 5000);
    } else if (req.type === 'material_delete') {
      // Execute the material deletion
      handleDeleteMaterial(req.materialId);
      setToast({
        message: `Deletion of "${req.materialName}" by ${req.requesterName} has been approved.`,
        type: 'success'
      });
      setTimeout(() => setToast(null), 5000);
    } else if (req.type === 'design_verification') {
      // Update the design status in list and DB
      setDesigns(prev => prev.map(d => String(d.id) === String(req.lotId) ? { ...d, status: 'Approved' } : d));
      try {
        await fetch(`${getBackendUrl()}/api/designs/${req.lotId}/status`, {
          method: 'PUT',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ status: 'Approved', comments: 'Approved via Queue', actorName: currentUser?.name || 'Admin' })
        });
      } catch (err) {
        console.error('Failed to update design status:', err);
      }
    } else if (req.type === 'inward_approval') {
      // Execute the material capture and stock update
      const inwardData = req.items?.[0] || req.items || {};
      try {
        await fetch(`${getBackendUrl()}/api/weight-capture`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify(inwardData)
        });
        fetchMaterials();
      } catch (inwErr) {
        console.error('Failed to execute inward on approval:', inwErr);
      }
      setToast({
        message: `Inward receipt of "${req.materialName}" (${req.pieces} pcs) by ${req.requesterName} has been approved and added to inventory.`,
        type: 'success'
      });
      setTimeout(() => setToast(null), 5000);
    }

    const formattedTime = new Date().toLocaleDateString('en-GB') + ' ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    const resolvedDate = `${formattedTime} by ${currentUser?.name || 'Admin'} (ID: ${currentUser?.id || 'N/A'})`;
    setApprovalRequests(prev =>
      prev.map(r => r.id === requestId ? { ...r, status: 'approved', resolvedDate } : r)
    );
    try {
      await fetch(`${getBackendUrl()}/api/approval-requests/${requestId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'approved', resolvedDate })
      });
    } catch (err) {
      console.error('Failed to update approval request in DB:', err);
    }
  };

  const handleRejectRequest = async (requestId, reason) => {
    const req = approvalRequests.find(r => r.id === requestId);
    const formattedTime = new Date().toLocaleDateString('en-GB') + ' ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' });
    const resolvedDate = `${formattedTime} by ${currentUser?.name || 'Admin'} (ID: ${currentUser?.id || 'N/A'})`;
    setApprovalRequests(prev =>
      prev.map(r => r.id === requestId
        ? { ...r, status: 'rejected', rejectionReason: reason, resolvedDate }
        : r
      )
    );
    if (req) {
      if (req.type === 'design_verification') {
        // Update the design status in list and DB
        setDesigns(prev => prev.map(d => String(d.id) === String(req.lotId) ? { ...d, status: 'Rejected', comments: reason } : d));
        try {
          await fetch(`${getBackendUrl()}/api/designs/${req.lotId}/status`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ status: 'Rejected', comments: reason, actorName: currentUser?.name || 'Admin' })
          });
        } catch (err) {
          console.error('Failed to update design status on rejection:', err);
        }
      }
      setToast({
        message: `Request from ${req.requesterName} has been rejected.`,
        type: 'error'
      });
      setTimeout(() => setToast(null), 5000);
    }
    try {
      await fetch(`${getBackendUrl()}/api/approval-requests/${requestId}/status`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status: 'rejected', rejectionReason: reason, resolvedDate })
      });
    } catch (err) {
      console.error('Failed to update rejection in DB:', err);
    }
  };

  const handleAddVendor = (newVendor) => {
    setVendors(prev => [...prev, newVendor]);
    fetch(`${getBackendUrl()}/api/vendors`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newVendor)
    }).catch(err => console.error('Failed to save vendor to DB:', err));
  };

  const handleDeleteVendor = (id) => {
    setVendors(prev => prev.filter(v => v.id !== id));
    fetch(`${getBackendUrl()}/api/vendors/${id}`, { method: 'DELETE' })
      .catch(err => console.error('Failed to delete vendor from DB:', err));
  };

  const handleUpdateMaterial = async (updatedMat) => {
    setMaterials(prev => prev.map(m => m.id === updatedMat.id ? updatedMat : m));
    try {
      await fetch(`${getBackendUrl()}/api/materials/${updatedMat.id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(updatedMat)
      });
      setToast({
        type: 'success',
        title: 'Material Updated',
        message: `Successfully updated material "${updatedMat.name}".`
      });
      setTimeout(() => setToast(null), 5000);
    } catch (err) {
      console.error('Failed to update material in DB:', err);
    }
  };

  const handleResetDatabase = () => {
    setConfirmResetOpen(true);
  };

  const executeResetDatabase = async () => {
    try {
      localStorage.clear();
      setCurrencySymbol('R');
      setDefaultTax(18);
      setIsDarkTheme(false);
      setRacks([]);
      setHalls(['Main Store']);
      await Promise.all([
        fetchMaterials(),
        fetch(`${getBackendUrl()}/api/designs`).then(r => r.json()).then(d => setDesigns(Array.isArray(d) ? d : [])).catch(() => { }),
        fetch(`${getBackendUrl()}/api/pos`).then(r => r.json()).then(p => setPOs(Array.isArray(p) ? p : [])).catch(() => { }),
        fetch(`${getBackendUrl()}/api/vendors`).then(r => r.json()).then(v => setVendors(Array.isArray(v) ? v : [])).catch(() => { })
      ]);
      setToast({
        type: 'success',
        title: 'System Cache Cleared',
        message: 'Local storage reset and live database records re-synchronized.'
      });
      setTimeout(() => setToast(null), 5000);
    } catch (err) {
      console.error('Reset error:', err);
    }
  };

  const handleAddAccessory = (name) => {
    if (!name || !name.trim()) return;
    const trimmed = name.trim();
    if (!accessoriesList.some(item => item.toLowerCase() === trimmed.toLowerCase())) {
      const updated = [...accessoriesList, trimmed];
      setAccessoriesList(updated);
      fetch(`${getBackendUrl()}/api/settings/accessories_list`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value: updated })
      }).catch(err => console.error('Failed to update accessories in DB:', err));
    }
  };

  const handleDeleteAccessory = (name) => {
    const updated = accessoriesList.filter(item => item !== name);
    setAccessoriesList(updated);
    fetch(`${getBackendUrl()}/api/settings/accessories_list`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value: updated })
    }).catch(err => console.error('Failed to update accessories in DB:', err));
  };

  const handleAddDesigner = (name) => {
    if (!name || !name.trim()) return;
    const trimmed = name.trim();
    if (!designersList.some(item => item.toLowerCase() === trimmed.toLowerCase())) {
      const updated = [...designersList, trimmed];
      setDesignersList(updated);
      fetch(`${getBackendUrl()}/api/settings/designers_list`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value: updated })
      }).catch(err => console.error('Failed to update designers in DB:', err));
    }
  };

  const handleDeleteDesigner = (name) => {
    const updated = designersList.filter(item => item !== name);
    setDesignersList(updated);
    fetch(`${getBackendUrl()}/api/settings/designers_list`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ value: updated })
    }).catch(err => console.error('Failed to update designers in DB:', err));
  };

  const handleToggleAllowMaterialPhotoEdit = async (newValue) => {
    setAllowMaterialPhotoEdit(newValue);
    try {
      await fetch(`${getBackendUrl()}/api/settings/allow_material_photo_edit`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value: newValue })
      });
      setToast({
        type: 'success',
        title: 'Photo Control Setting Saved',
        message: newValue
          ? 'Material Photo Change & Delete option is now ENABLED.'
          : 'Material Photo Change & Delete option is now DISABLED (Normal View Panel Mode).'
      });
      setTimeout(() => setToast(null), 4000);
    } catch (err) {
      console.error('Failed to save allow_material_photo_edit setting:', err);
    }
  };

  const handleToggleAllowWarehouseAddRack = async (newValue) => {
    setAllowWarehouseAddRack(newValue);
    localStorage.setItem('gpdms_allow_warehouse_add_rack', newValue.toString());
    try {
      await fetch(`${getBackendUrl()}/api/settings/allow_warehouse_add_rack`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value: newValue })
      });
      setToast({
        type: 'success',
        title: 'Warehouse Rack Control Saved',
        message: newValue
          ? 'Warehouse Rack & Hall Add option is now ENABLED.'
          : 'Warehouse Rack & Hall Add option is now DISABLED (Normal View Panel Mode).'
      });
      setTimeout(() => setToast(null), 4000);
    } catch (err) {
      console.error('Failed to save allow_warehouse_add_rack setting:', err);
    }
  };

  const handleToggleAllowAgainstLotPo = async (newValue) => {
    setAllowAgainstLotPo(newValue);
    localStorage.setItem('gpdms_allow_against_lot_po', newValue.toString());
    try {
      await fetch(`${getBackendUrl()}/api/settings/allow_against_lot_po`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value: newValue })
      });
      setToast({
        type: 'success',
        title: 'Against Lot PO Setting Saved',
        message: newValue
          ? 'Against Lot PO mode is now ENABLED in Generate PO.'
          : 'Against Lot PO mode is now HIDDEN (Normal PO only).'
      });
      setTimeout(() => setToast(null), 4000);
    } catch (err) {
      console.error('Failed to save allow_against_lot_po setting:', err);
    }
  };

  const handleToggleBlockDecemberWithoutBom = async (newValue) => {
    setBlockDecemberWithoutBom(newValue);
    localStorage.setItem('gpdms_block_december_without_bom', newValue.toString());
    try {
      await fetch(`${getBackendUrl()}/api/settings/block_december_without_bom`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value: newValue })
      });
      setToast({
        type: 'success',
        title: 'December Without-BOM Setting Saved',
        message: newValue
          ? 'December lots are now BLOCKED in Without BOM Issue (With BOM only).'
          : 'December lots are now ALLOWED in Without BOM Issue.'
      });
      setTimeout(() => setToast(null), 4000);
    } catch (err) {
      console.error('Failed to save block_december_without_bom setting:', err);
    }
  };

  const handleSaveGlobalNotice = async (nextNotice) => {
    const cleanText = String(nextNotice?.text || '').trim();
    const durationValue = Number(nextNotice?.durationValue) || 0;
    const durationUnit = nextNotice?.durationUnit === 'hours' ? 'hours' : 'days';
    let expiresAt = null;
    let durationLabel = 'Always (No Expiry)';
    if (cleanText && durationValue > 0) {
      const ms = durationUnit === 'hours'
        ? durationValue * 60 * 60 * 1000
        : durationValue * 24 * 60 * 60 * 1000;
      expiresAt = Date.now() + ms;
      durationLabel = `${durationValue} ${durationUnit === 'hours' ? (durationValue === 1 ? 'Hour' : 'Hours') : (durationValue === 1 ? 'Day' : 'Days')}`;
    } else if (!cleanText) {
      durationLabel = '';
    }
    const payloadNotice = {
      text: cleanText,
      type: nextNotice?.type || 'info',
      updatedAt: cleanText ? new Date().toLocaleString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' }) : '',
      updatedBy: cleanText ? (currentUser?.name || currentUser?.username || 'Admin') : '',
      durationLabel,
      expiresAt
    };
    setGlobalNotice(payloadNotice);
    try {
      localStorage.setItem('gpdms_global_notice', JSON.stringify(payloadNotice));
    } catch (_) { }
    try {
      await fetch(`${getBackendUrl()}/api/settings/global_notice`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ value: payloadNotice })
      });
      setToast({
        type: 'success',
        title: cleanText ? 'Notice Published' : 'Notice Removed',
        message: cleanText
          ? `Notice is now visible across all panels (${durationLabel}).`
          : 'Notice has been cleared from all panels.'
      });
      setTimeout(() => setToast(null), 4000);
    } catch (err) {
      console.error('Failed to save global_notice setting:', err);
    }
  };

  const handleModalAutofillFromLot = async (lotNo) => {
    if (!lotNo) return;
    try {
      const response = await fetch(`${getBackendUrl()}/api/lot/${lotNo}`);
      if (!response.ok) throw new Error('Failed to fetch lot details');
      const data = await response.json();

      if (data.lotNo) setMLotNo(data.lotNo);
      if (data.lotNo2) setMLotNo2(data.lotNo2);
      if (data.brand) setMBrand(data.brand);
      if (data.style) setMStyle(data.style);
      if (data.fabric) setMFabric(data.fabric);
      if (data.imageUrl) setMImageUrl(getCleanImageUrl(data.imageUrl));
      if (data.quantity) setMQuantity(Number(data.quantity) || 100);

      if (data.section) {
        const secLower = data.section.trim().toLowerCase();
        if (secLower.includes('gents') || secLower.includes('men') || secLower.includes('man')) {
          setMSection('Men');
        } else if (secLower.includes('ladies') || secLower.includes('women') || secLower.includes('woman')) {
          setMSection('Women');
        } else if (secLower.includes('kids') || secLower.includes('kid')) {
          setMSection('Kids');
        } else if (secLower.includes('boys')) {
          setMSection('Boys');
        } else if (secLower.includes('girls')) {
          setMSection('Girls');
        } else if (secLower.includes('infant')) {
          setMSection('Infant');
        } else {
          setMSection('Unisex');
        }
      }

      if (data.season) {
        const seasLower = data.season.trim().toLowerCase();
        if (seasLower.includes('winter')) {
          setMSeason('Winter');
        } else {
          setMSeason('Summer');
        }
      }

      if (data.garmentType) {
        const typeNormalized = data.garmentType.trim().toUpperCase();
        const matchedCategory = GARMENT_CATEGORIES.find(cat =>
          cat === typeNormalized || cat.includes(typeNormalized) || typeNormalized.includes(cat)
        );
        if (matchedCategory) {
          setMCategory(matchedCategory);
        }
      }
    } catch (err) {
      console.error(err);
      setToast({
        type: 'error',
        title: 'Autofill Error',
        message: 'Error autofilling from sheet: ' + err.message
      });
      setTimeout(() => setToast(null), 5000);
    }
  };

  const handleCreateDesignFromModal = (e) => {
    e.preventDefault();

    const defaultBom = accessoriesList.map(name => ({
      name,
      status: 'No',
      detail: ''
    }));

    // Auto-increment Lot Number (Design ID) starting at 30000 — Lot No IS the name
    const numericIds = designs
      .map(d => parseInt(d.id, 10))
      .filter(id => !isNaN(id) && id >= 30000 && id < 60000);
    const maxId = numericIds.length > 0 ? Math.max(...numericIds) : 0;
    const nextId = maxId >= 30000 ? maxId + 1 : 30000;

    const finalId = mLotNo.trim() || String(nextId);

    const newDesign = {
      id: finalId,
      name: finalId, // Lot No serves as primary identifier
      lotNo2: mLotNo2.trim() || 'N/A',
      brand: mBrand.trim() || 'Custom Brand',
      category: mCategory,
      designer: 'Lead Designer',
      fabricType: mFabric,
      targetSizes: 'M, L',
      colorCode: '#4f46e5',
      status: 'In Verification',
      date: new Date().toLocaleDateString('en-GB') + ' ' + new Date().toLocaleTimeString('en-GB', { hour: '2-digit', minute: '2-digit' }),
      comments: '',
      section: mSection,
      season: mSeason,
      style: mStyle.trim() || 'ST-DEFAULT',
      tapeLace: 'No',
      bottomType: 'N/A',
      zip: 'No',
      sticker: 'No',
      collar: 'No',
      bone: 'No',
      fullBaju: 'No',
      bom: defaultBom,
      totalCost: 0,
      imageUrl: mImageUrl,
      quantity: Number(mQuantity) || 100
    };

    handleAddDesign(newDesign);

    // Reset Form States
    setMCategory('T-SHIRT R/N');
    setMFabric('Cotton Knit');
    setMLotNo('');
    setMLotNo2('');
    setMBrand('');
    setMStyle('');
    setMSection('Men');
    setMSeason('Summer');
    setMImageUrl('');
    setMQuantity(100);

    setIsNewDesignModalOpen(false);
    setActiveTab('design'); // go straight to design review
  };

  // If we are viewing a scanned QR code URL, bypass login/token check and render PublicScanView directly
  if (scanAction) {
    return (
      <Suspense fallback={
        <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--bg-main, #0f172a)' }}>
          <div className="spinner" style={{ width: '36px', height: '36px', border: '3px solid rgba(255,255,255,0.1)', borderTopColor: 'var(--accent-color, #6366f1)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }}></div>
        </div>
      }>
        <PublicScanView
          initialAction={scanAction}
          initialLot={scanLot || ''}
          initialPoType={scanPoType || ''}
          onBackToLogin={() => {
            // Clear query params so we go to normal login screen
            window.history.replaceState({}, document.title, window.location.pathname);
            setScanAction(null);
            setScanLot(null);
            setScanPoType(null);
          }}
        />
      </Suspense>
    );
  }

  if (showSplash || isVerifyingToken) {
    return (
      <div style={{
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        minHeight: '100vh',
        background: 'linear-gradient(135deg, #0f172a 0%, #1e1b4b 50%, #020617 100%)',
        color: '#ffffff',
        fontFamily: 'system-ui, -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif',
        position: 'fixed',
        top: 0,
        left: 0,
        right: 0,
        bottom: 0,
        zIndex: 9999,
        transition: 'opacity 0.5s ease',
      }}>
        {/* Pulsing glow ring */}
        <div style={{
          position: 'relative',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          marginBottom: '28px'
        }}>
          <div style={{
            position: 'absolute',
            width: '100px',
            height: '100px',
            borderRadius: '50%',
            background: 'radial-gradient(circle, rgba(2, 132, 199, 0.35) 0%, rgba(2, 132, 199, 0) 70%)',
            animation: 'pulseGlow 2s infinite ease-in-out'
          }} />

          <div style={{
            width: '80px',
            height: '80px',
            borderRadius: '24px',
            background: 'linear-gradient(135deg, #0284c7 0%, #0369a1 100%)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            boxShadow: '0 20px 25px -5px rgba(2, 132, 199, 0.25), 0 10px 10px -5px rgba(2, 132, 199, 0.2)',
            animation: 'floatLogo 3s infinite ease-in-out',
            zIndex: 1
          }}>
            <svg width="40" height="40" viewBox="0 0 24 24" fill="none" stroke="#ffffff" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round">
              <path d="M12 2L2 7l10 5 10-5-10-5zM2 17l10 5 10-5M2 12l10 5 10-5" />
            </svg>
          </div>
        </div>

        <h1 style={{
          fontSize: '32px',
          fontWeight: '900',
          letterSpacing: '6px',
          margin: '0 0 8px 0',
          background: 'linear-gradient(to right, #ffffff 30%, #c7d2fe 100%)',
          WebkitBackgroundClip: 'text',
          WebkitTextFillColor: 'transparent',
          textShadow: '0 4px 12px rgba(0,0,0,0.3)',
          textTransform: 'uppercase'
        }}>
          MH STORE
        </h1>

        <p style={{
          fontSize: '11px',
          fontWeight: '600',
          letterSpacing: '3px',
          color: '#94a3b8',
          margin: '0 0 40px 0',
          textTransform: 'uppercase',
          textAlign: 'center',
          maxWidth: '80%'
        }}>
          Garment Production & Inventory Management System
        </p>

        <div style={{
          display: 'flex',
          flexDirection: 'column',
          alignItems: 'center',
          gap: '12px'
        }}>
          <div style={{
            width: '160px',
            height: '4px',
            backgroundColor: 'rgba(255, 255, 255, 0.1)',
            borderRadius: '2px',
            overflow: 'hidden',
            position: 'relative'
          }}>
            <div style={{
              position: 'absolute',
              height: '100%',
              width: '50%',
              background: 'linear-gradient(90deg, #0284c7, #38bdf8)',
              borderRadius: '2px',
              animation: 'loadingProgress 1.5s infinite ease-in-out'
            }} />
          </div>
          <span style={{
            fontSize: '12px',
            fontWeight: '600',
            color: '#64748b',
            letterSpacing: '1px',
            textTransform: 'uppercase'
          }}>
            {isVerifyingToken ? 'Verifying Secure Session...' : 'Loading system data...'}
          </span>
        </div>

        <style>{`
          @keyframes pulseGlow {
            0%, 100% { transform: scale(0.9); opacity: 0.5; }
            50% { transform: scale(1.3); opacity: 0.9; }
          }
          @keyframes floatLogo {
            0%, 100% { transform: translateY(0); }
            50% { transform: translateY(-8px); }
          }
          @keyframes loadingProgress {
            0% { left: -50%; width: 30%; }
            50% { width: 50%; }
            100% { left: 120%; width: 30%; }
          }
        `}</style>
      </div>
    );
  }

  if (!currentUser) {
    return (
      <Suspense fallback={
        <div style={{ minHeight: '100vh', display: 'flex', alignItems: 'center', justifyContent: 'center', backgroundColor: 'var(--bg-main, #0f172a)' }}>
          <div className="spinner" style={{ width: '36px', height: '36px', border: '3px solid rgba(255,255,255,0.1)', borderTopColor: 'var(--accent-color, #6366f1)', borderRadius: '50%', animation: 'spin 0.8s linear infinite' }}></div>
        </div>
      }>
        {/* Floating Theme Toggle on Login Screen */}
        <button
          className="theme-toggle auth-theme-toggle"
          style={{ width: '40px', height: '40px', borderRadius: '50%', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
          onClick={() => setIsDarkTheme(!isDarkTheme)}
          title="Toggle Theme"
        >
          {isDarkTheme ? <Sun size={20} /> : <Moon size={20} />}
        </button>
        <AuthView
          sessionExpiredMessage={sessionExpiredNotice}
          onLoginSuccess={(user) => {
            setSessionExpiredNotice('');
            setCurrentUser(user);
            if (user?.username) {
              fetch(`${getBackendUrl()}/api/activity-logs`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json' },
                body: JSON.stringify({
                  panel: 'Authentication',
                  tab: getRolePanel(user?.role) === 'yarn' ? 'material_detail_cone' : getRolePanel(user?.role) === 'account' ? 'weight_capture' : 'dashboard',
                  action: 'LOGIN',
                  entityType: 'AUTH',
                  entityId: user.username,
                  actorName: user.username,
                  actorRole: user.role || '',
                  details: `User "${user.username}" (${user.role || 'User'}) logged in`
                })
              }).catch(() => { });
            }
            if (getRolePanel(user?.role) === 'yarn') {
              setActiveTab('material_detail_cone');
            } else if (getRolePanel(user?.role) === 'account') {
              setActiveTab('weight_capture');
            }
          }}
        />
      </Suspense>
    );
  }

  return (
    <div className={`app-container ${isSidebarOpen ? 'sidebar-open' : ''} ${isSidebarCollapsed ? 'sidebar-collapsed' : ''}`}>
      {/* Toast Notification */}
      {toast && (
        <div
          className="notification-toast"
          onClick={() => {
            if (toast.onClick) toast.onClick();
            setToast(null);
          }}
          style={{
            position: 'fixed',
            top: '24px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 1100,
            cursor: toast.onClick ? 'pointer' : 'default'
          }}
        >
          {toast.type === 'success' ? (
            <CheckCircle size={24} style={{ color: '#10b981', flexShrink: 0 }} />
          ) : (
            <AlertTriangle size={24} style={{ color: '#f43e5c', flexShrink: 0 }} />
          )}
          <div className="notification-content">
            <div className="notification-title" style={{ color: toast.type === 'success' ? '#10b981' : '#f43e5c' }}>
              {toast.title || (toast.type === 'success' ? 'Success' : 'Error')}
            </div>
            <div className="notification-body">{toast.message}</div>
          </div>
          <button className="notification-close" onClick={(e) => { e.stopPropagation(); setToast(null); }}>
            <X size={18} />
          </button>
        </div>
      )}
      {/* Sidebar Overlay for Mobile */}
      {isSidebarOpen && (
        <div
          className="sidebar-overlay"
          onClick={() => setIsSidebarOpen(false)}
        />
      )}
      {/* Sidebar Navigation */}
      <aside className={`sidebar ${isSidebarCollapsed ? 'collapsed' : ''}`}>
        <div className="sidebar-logo">
          <div
            className="sidebar-brand-group"
            onClick={() => isSidebarCollapsed && toggleSidebar()}
            style={{ display: 'flex', alignItems: 'center', gap: '12px', cursor: isSidebarCollapsed ? 'pointer' : 'default', overflow: 'hidden' }}
            title={isSidebarCollapsed ? "Click to expand sidebar" : "MH STORE"}
          >
            <Layers3 size={28} style={{ color: '#93c5fd', flexShrink: 0 }} />
            <span className="sidebar-logo-text">MH STORE</span>
          </div>
          <div className="sidebar-header-actions" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <button
              type="button"
              className="sidebar-collapse-toggle-btn desktop-only"
              onClick={toggleSidebar}
              title={isSidebarCollapsed ? "Expand Sidebar (Ctrl+B)" : "Collapse Sidebar (Ctrl+B)"}
              aria-label={isSidebarCollapsed ? "Expand Sidebar" : "Collapse Sidebar"}
            >
              {isSidebarCollapsed ? <PanelLeftOpen size={18} /> : <PanelLeftClose size={18} />}
            </button>
            <button
              type="button"
              className="mobile-sidebar-close"
              onClick={() => setIsSidebarOpen(false)}
              title="Close Sidebar"
              aria-label="Close Sidebar"
            >
              <X size={20} />
            </button>
          </div>
          {isSidebarCollapsed && (
            <button
              type="button"
              className="sidebar-open-btn-collapsed"
              onClick={toggleSidebar}
              title="Open / Expand Sidebar (Ctrl+B)"
              aria-label="Open Sidebar"
            >
              <PanelLeftOpen size={18} />
            </button>
          )}
        </div>

        {!isSidebarCollapsed && (
          <div style={{ padding: '10px 12px 6px 12px', borderBottom: '1px solid rgba(147, 197, 253, 0.12)' }}>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Search
                size={14}
                style={{
                  position: 'absolute',
                  left: '10px',
                  color: '#93c5fd',
                  pointerEvents: 'none'
                }}
              />
              <input
                type="text"
                value={sidebarSearchQuery}
                onChange={(e) => setSidebarSearchQuery(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Escape') {
                    setSidebarSearchQuery('');
                  } else if (e.key === 'Enter' && sidebarSearchQuery.trim() && sidebarMenuRef.current) {
                    const firstVisible = Array.from(sidebarMenuRef.current.querySelectorAll('li.sidebar-item'))
                      .find(el => el.style.display !== 'none');
                    if (firstVisible) {
                      firstVisible.click();
                    }
                  }
                }}
                placeholder="Search menu..."
                aria-label="Search sidebar menu"
                style={{
                  width: '100%',
                  height: '33px',
                  paddingLeft: '30px',
                  paddingRight: sidebarSearchQuery ? '28px' : '10px',
                  borderRadius: '8px',
                  border: '1px solid rgba(147, 197, 253, 0.22)',
                  background: 'rgba(255, 255, 255, 0.08)',
                  color: '#ffffff',
                  fontSize: '12px',
                  fontWeight: '500',
                  outline: 'none'
                }}
              />
              {sidebarSearchQuery && (
                <button
                  type="button"
                  onClick={() => setSidebarSearchQuery('')}
                  title="Clear menu search"
                  aria-label="Clear menu search"
                  style={{
                    position: 'absolute',
                    right: '6px',
                    background: 'none',
                    border: 'none',
                    color: '#cbd5e1',
                    cursor: 'pointer',
                    padding: '2px',
                    display: 'flex',
                    alignItems: 'center'
                  }}
                >
                  <X size={13} />
                </button>
              )}
            </div>
            {sidebarSearchMatchCount === 0 && (
              <div style={{ fontSize: '11px', color: '#93c5fd', padding: '6px 4px 2px 4px', textAlign: 'center' }}>
                No matching menu
              </div>
            )}
          </div>
        )}

        <nav className="sidebar-nav">
          <ul className="sidebar-menu" ref={sidebarMenuRef}>
            {/* Dashboard */}
            {hasTabAccess('dashboard', currentUser?.role) && (
              <li
                className={`sidebar-item ${activeTab === 'dashboard' ? 'active' : ''}`}
                onClick={() => handleTabClick('dashboard')}
                title="Dashboard Overview"
              >
                <LayoutDashboard size={18} />
                <span className="sidebar-text">Dashboard</span>
              </li>
            )}

            {/* ADMIN DIRECT TABS (FLAT LIST — NO DESIGN/STORE PANEL DROPDOWNS) */}
            {currentUser?.role === 'Admin' && (
              <>
                <li className={`sidebar-item ${activeTab === 'design' ? 'active' : ''}`} onClick={() => handleTabClick('design')} title="Below of Material">
                  <Layers3 size={18} />
                  <span className="sidebar-text">Below of Material</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'bom_allotment' ? 'active' : ''}`} onClick={() => handleTabClick('bom_allotment')} title="BOM Stock Allotment">
                  <Boxes size={18} />
                  <span className="sidebar-text">BOM Stock Allotment</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'material_verification' ? 'active' : ''}`} onClick={() => handleTabClick('material_verification')} title="Stock Accessories">
                  <CheckSquare size={18} />
                  <span className="sidebar-text">Stock Accessories</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'zip_po' ? 'active' : ''}`} onClick={() => { handleTabClick('zip_po'); setPrefilledPoType('zip'); }} title="Zip Purcharge Orders">
                  <FileText size={18} />
                  <span className="sidebar-text">Zip Purcharge Orders</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'dori_po' ? 'active' : ''}`} onClick={() => { handleTabClick('dori_po'); setPrefilledPoType('dori'); }} title="Dori Purcharge Orders">
                  <FileText size={18} />
                  <span className="sidebar-text">Dori Purcharge Orders</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'zip_dori_issue' ? 'active' : ''}`} onClick={() => handleTabClick('zip_dori_issue')} title="Zip & Dori Issue">
                  <Send size={18} />
                  <span className="sidebar-text">Zip &amp; Dori Issue</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'elastic_issue' || activeTab === 'elastic_po' ? 'active' : ''}`} onClick={() => handleTabClick('elastic_issue')} title="Elastic Issue">
                  <Sliders size={18} />
                  <span className="sidebar-text">Elastic Issue</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'generate_po' ? 'active' : ''}`} onClick={() => handleTabClick('generate_po')} title="Generate PO">
                  <FileText size={18} />
                  <span className="sidebar-text">Generate PO</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'only_cutting' ? 'active' : ''}`} onClick={() => handleTabClick('only_cutting')} title="Only Cutting">
                  <Scissors size={18} />
                  <span className="sidebar-text">Only Cutting</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'weight_capture' ? 'active' : ''}`} onClick={() => handleTabClick('weight_capture')} title="Material Add (Scale)">
                  <PackagePlus size={18} />
                  <span className="sidebar-text">Material Add (Scale)</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'manually_weight_capture' ? 'active' : ''}`} onClick={() => handleTabClick('manually_weight_capture')} title="Manual Material Add">
                  <ClipboardList size={18} />
                  <span className="sidebar-text">Manual Material Add</span>
                </li>
                <li className={`sidebar-item ${['material_issue', 'bone_issue', 'bone_po'].includes(activeTab) ? 'active' : ''}`} onClick={() => handleTabClick('material_issue')} title="Material Issue">
                  <Send size={18} />
                  <span className="sidebar-text">Material Issue</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'barcode_material_issue' ? 'active' : ''}`} onClick={() => handleTabClick('barcode_material_issue')} title="Barcode Material Issue">
                  <Barcode size={18} />
                  <span className="sidebar-text">Barcode Material Issue</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'without_bom_material_issue' ? 'active' : ''}`} onClick={() => handleTabClick('without_bom_material_issue')} title="Material Issue (Without BOM)">
                  <Sparkles size={18} />
                  <span className="sidebar-text">Without BOM Issue</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'challan' ? 'active' : ''}`} onClick={() => handleTabClick('challan')} title="Component Challan">
                  <FileText size={18} />
                  <span className="sidebar-text">Component Challan</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'movement_report' ? 'active' : ''}`} onClick={() => handleTabClick('movement_report')} title="All Issued & Added Material Report">
                  <FileSpreadsheet size={18} />
                  <span className="sidebar-text">Movement Report</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'extra_material_issue' ? 'active' : ''}`} onClick={() => handleTabClick('extra_material_issue')} title="Extra Material Issue">
                  <PackagePlus size={18} />
                  <span className="sidebar-text">Extra Material Issue</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'return_material' ? 'active' : ''}`} onClick={() => handleTabClick('return_material')} title="Return Material">
                  <RotateCcw size={18} />
                  <span className="sidebar-text">Return Material</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'material_details' ? 'active' : ''}`} onClick={() => handleTabClick('material_details')} title="Material Detail">
                  <Layers size={18} />
                  <span className="sidebar-text">Material Detail</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'material_transfer' ? 'active' : ''}`} onClick={() => handleTabClick('material_transfer')} title="Material Transfer">
                  <ArrowLeftRight size={18} />
                  <span className="sidebar-text">Material Transfer</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'warehouse_locations' ? 'active' : ''}`} onClick={() => handleTabClick('warehouse_locations')} title="Warehouse Locations">
                  <Boxes size={18} />
                  <span className="sidebar-text">Warehouse Locations</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'rgp' ? 'active' : ''}`} onClick={() => handleTabClick('rgp')} title="Returnable Gate Pass">
                  <Truck size={18} />
                  <span className="sidebar-text">Returnable Gate Pass</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'rgp_without_bom' ? 'active' : ''}`} onClick={() => handleTabClick('rgp_without_bom')} title="Returnable Gate Pass (Without BOM)">
                  <Truck size={18} />
                  <span className="sidebar-text">RGP (Without BOM)</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'rgp_dyeing' ? 'active' : ''}`} onClick={() => handleTabClick('rgp_dyeing')} title="RGP Dyeing">
                  <Tag size={18} />
                  <span className="sidebar-text">RGP Dyeing</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'item_codes' ? 'active' : ''}`} onClick={() => handleTabClick('item_codes')} title="Item Code Generator">
                  <Tag size={18} />
                  <span className="sidebar-text">Item Code Generator</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'cone_item_codes' ? 'active' : ''}`} onClick={() => handleTabClick('cone_item_codes')} title="Yarn Item Code Master">
                  <Disc size={18} />
                  <span className="sidebar-text">Yarn Item Code</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'history' ? 'active' : ''}`} onClick={() => handleTabClick('history')} title="Production Work">
                  <History size={18} />
                  <span className="sidebar-text">Production Work</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'scanner_logs' ? 'active' : ''}`} onClick={() => handleTabClick('scanner_logs')} title="Scanner Log">
                  <QrCode size={18} />
                  <span className="sidebar-text">Scanner Log</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'scanner_details' ? 'active' : ''}`} onClick={() => handleTabClick('scanner_details')} title="Scanner Details">
                  <Scan size={18} />
                  <span className="sidebar-text">Scanner Details</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'po_verification' ? 'active' : ''}`} onClick={() => handleTabClick('po_verification')} title="PO Verification">
                  <PackageCheck size={18} />
                  <span className="sidebar-text">PO Verification</span>
                </li>
              </>
            )}

            {/* ═══════════════════════════════════════════════════════════════ */}
            {/* SEPARATE SIDEBAR SECTION: YARN MATERIAL MANAGEMENT           */}
            {/* ═══════════════════════════════════════════════════════════════ */}
            {!['yarn', 'account'].includes(getRolePanel(currentUser?.role)) && (
              <>
                <li
                  className={`sidebar-item ${['cone_material_add', 'issue_cone', 'material_detail_cone', 'cone_material_return', 'yarn_issue_details'].includes(activeTab) ? 'active' : ''}`}
                  onClick={() => {
                    if (isSidebarCollapsed) {
                      setIsSidebarCollapsed(false);
                      setConeMenuOpen(true);
                    } else {
                      setConeMenuOpen(!coneMenuOpen);
                    }
                  }}
                  title="Yarn Material Management"
                  style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}
                >
                  <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
                    <Disc size={18} />
                    <span className="sidebar-text" style={{ fontWeight: '700' }}>YARN MATERIAL MANAGEMENT</span>
                  </div>
                  <span className="sidebar-arrow-icon">
                    {coneMenuOpen ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                  </span>
                </li>
                {coneMenuOpen && (
                  <ul className="sidebar-submenu">
                    <li
                      className={`sidebar-subitem ${activeTab === 'cone_material_add' ? 'active' : ''}`}
                      onClick={() => handleTabClick('cone_material_add')}
                      title="Yarn Material Add"
                    >
                      <span className="sidebar-text">1. Yarn Material Add</span>
                    </li>
                    <li
                      className={`sidebar-subitem ${activeTab === 'issue_cone' ? 'active' : ''}`}
                      onClick={() => handleTabClick('issue_cone')}
                      title="Issue Yarn"
                    >
                      <span className="sidebar-text">2. Issue Yarn</span>
                    </li>
                    <li
                      className={`sidebar-subitem ${activeTab === 'yarn_issue_details' ? 'active' : ''}`}
                      onClick={() => handleTabClick('yarn_issue_details')}
                      title="Yarn Issue Details (Cone Reconciliation)"
                    >
                      <span className="sidebar-text">3. Yarn Issue Details</span>
                    </li>
                    <li
                      className={`sidebar-subitem ${activeTab === 'material_detail_cone' ? 'active' : ''}`}
                      onClick={() => handleTabClick('material_detail_cone')}
                      title="Material Detail Yarn"
                    >
                      <span className="sidebar-text">4. Material Detail Yarn</span>
                    </li>
                    <li
                      className={`sidebar-subitem ${activeTab === 'cone_material_return' ? 'active' : ''}`}
                      onClick={() => handleTabClick('cone_material_return')}
                      title="Yarn Material Return"
                    >
                      <span className="sidebar-text">5. Yarn Material Return</span>
                    </li>
                  </ul>
                )}
              </>
            )}

            {/* DESIGNER PANEL ITEMS (FLAT LIST) */}
            {currentUser?.role !== 'Admin' && getRolePanel(currentUser?.role) === 'designer' && (
              <>
                <li className={`sidebar-item ${activeTab === 'design' ? 'active' : ''}`} onClick={() => handleTabClick('design')} title="Below of Material">
                  <Scissors size={18} />
                  <span className="sidebar-text">Below of Material</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'bom_allotment' ? 'active' : ''}`} onClick={() => handleTabClick('bom_allotment')} title="BOM Stock Allotment">
                  <Boxes size={18} />
                  <span className="sidebar-text">Virtual Stock Allotment</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'material_verification' ? 'active' : ''}`} onClick={() => handleTabClick('material_verification')} title="Stock Accessories">
                  <CheckSquare size={18} />
                  <span className="sidebar-text">Stock Accessories</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'material_details' ? 'active' : ''}`} onClick={() => handleTabClick('material_details')} title="Material Detail">
                  <Layers size={18} />
                  <span className="sidebar-text">Material Detail</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'rgp' ? 'active' : ''}`} onClick={() => handleTabClick('rgp')} title="Returnable Gate Pass">
                  <Truck size={18} />
                  <span className="sidebar-text">Returnable Gate Pass</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'rgp_without_bom' ? 'active' : ''}`} onClick={() => handleTabClick('rgp_without_bom')} title="Returnable Gate Pass (Without BOM)">
                  <Zap size={18} />
                  <span className="sidebar-text">RGP (Without BOM)</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'rgp_dyeing' ? 'active' : ''}`} onClick={() => handleTabClick('rgp_dyeing')} title="RGP Dyeing">
                  <Tag size={18} />
                  <span className="sidebar-text">RGP Dyeing</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'zip_po' ? 'active' : ''}`} onClick={() => { handleTabClick('zip_po'); setPrefilledPoType('zip'); }} title="Zip Purcharge Orders">
                  <FileText size={18} />
                  <span className="sidebar-text">Zip Purcharge Orders</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'dori_po' ? 'active' : ''}`} onClick={() => { handleTabClick('dori_po'); setPrefilledPoType('dori'); }} title="Dori Purcharge Orders">
                  <FileText size={18} />
                  <span className="sidebar-text">Dori Purcharge Orders</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'zip_dori_issue' ? 'active' : ''}`} onClick={() => handleTabClick('zip_dori_issue')} title="Zip & Dori Issue">
                  <Package size={18} />
                  <span className="sidebar-text">Zip &amp; Dori Issue</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'elastic_issue' || activeTab === 'elastic_po' ? 'active' : ''}`} onClick={() => { handleTabClick('elastic_issue'); }} title="Elastic Issue">
                  <Sliders size={18} />
                  <span className="sidebar-text">Elastic Issue</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'generate_po' ? 'active' : ''}`} onClick={() => handleTabClick('generate_po')} title="Generate PO">
                  <FileText size={18} />
                  <span className="sidebar-text">Generate PO</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'item_codes' ? 'active' : ''}`} onClick={() => handleTabClick('item_codes')} title="Item Code Generator">
                  <Tag size={18} />
                  <span className="sidebar-text">Item Code Generator</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'cone_item_codes' ? 'active' : ''}`} onClick={() => handleTabClick('cone_item_codes')} title="Yarn Item Code Master">
                  <Tag size={18} />
                  <span className="sidebar-text">Yarn Item Code</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'history' ? 'active' : ''}`} onClick={() => handleTabClick('history')} title="Production Work">
                  <History size={18} />
                  <span className="sidebar-text">Production Work</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'scanner_logs' ? 'active' : ''}`} onClick={() => handleTabClick('scanner_logs')} title="Scanner Log">
                  <QrCode size={18} />
                  <span className="sidebar-text">Scanner Log</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'scanner_details' ? 'active' : ''}`} onClick={() => handleTabClick('scanner_details')} title="Scanner Details">
                  <QrCode size={18} />
                  <span className="sidebar-text">Scanner Details</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'po_verification' ? 'active' : ''}`} onClick={() => handleTabClick('po_verification')} title="PO Verification">
                  <CheckCircle size={18} />
                  <span className="sidebar-text">PO Verification</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'only_cutting' ? 'active' : ''}`} onClick={() => handleTabClick('only_cutting')} title="Only Cutting">
                  <Scissors size={18} />
                  <span className="sidebar-text">Only Cutting</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'approval_queue' ? 'active' : ''}`} onClick={() => handleTabClick('approval_queue')} style={{ position: 'relative' }} title="My Requests">
                  <Shield size={18} />
                  <span className="sidebar-text">My Requests</span>
                  {approvalRequests.filter(r => r.requesterName === currentUser?.name && r.status === 'pending').length > 0 && (
                    <span style={{
                      position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)',
                      backgroundColor: 'var(--warning)', color: '#fff', fontSize: '10px',
                      fontWeight: '800', padding: '2px 6px', borderRadius: '10px',
                      lineHeight: 1
                    }}>
                      {approvalRequests.filter(r => r.requesterName === currentUser?.name && r.status === 'pending').length}
                    </span>
                  )}
                </li>
              </>
            )}

            {/* STORE ROOM PANEL ITEMS (FLAT LIST) */}
            {currentUser?.role !== 'Admin' && getRolePanel(currentUser?.role) === 'store' && (
              <>
                <li className={`sidebar-item ${activeTab === 'weight_capture' ? 'active' : ''}`} onClick={() => handleTabClick('weight_capture')} title="Material Add (Scale)">
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" /><line x1="4" y1="22" x2="4" y2="15" /></svg>
                  <span className="sidebar-text">Material Add (Scale)</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'manually_weight_capture' ? 'active' : ''}`} onClick={() => handleTabClick('manually_weight_capture')} title="Manual Material Add">
                  <Layers size={18} />
                  <span className="sidebar-text">Manual Material Add</span>
                </li>
                <li className={`sidebar-item ${['material_issue', 'bone_issue', 'bone_po'].includes(activeTab) ? 'active' : ''}`} onClick={() => handleTabClick('material_issue')} title="Material Issue">
                  <ClipboardList size={18} />
                  <span className="sidebar-text">Material Issue</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'barcode_material_issue' ? 'active' : ''}`} onClick={() => handleTabClick('barcode_material_issue')} title="Barcode Material Issue">
                  <Scan size={18} />
                  <span className="sidebar-text">Barcode Material Issue</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'without_bom_material_issue' ? 'active' : ''}`} onClick={() => handleTabClick('without_bom_material_issue')} title="Material Issue (Without BOM)">
                  <Zap size={18} />
                  <span className="sidebar-text">Without BOM Issue</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'elastic_issue' || activeTab === 'elastic_po' ? 'active' : ''}`} onClick={() => handleTabClick('elastic_issue')} title="Elastic Issue">
                  <Sliders size={18} />
                  <span className="sidebar-text">Elastic Issue</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'zip_dori_issue' ? 'active' : ''}`} onClick={() => handleTabClick('zip_dori_issue')} title="Zip & Dori Issue">
                  <Package size={18} />
                  <span className="sidebar-text">Zip &amp; Dori Issue</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'challan' ? 'active' : ''}`} onClick={() => handleTabClick('challan')} title="Component Challan">
                  <FileSpreadsheet size={18} />
                  <span className="sidebar-text">Component Challan</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'extra_material_issue' ? 'active' : ''}`} onClick={() => handleTabClick('extra_material_issue')} title="Extra Material Issue">
                  <Sparkles size={18} />
                  <span className="sidebar-text">Extra Material Issue</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'movement_report' ? 'active' : ''}`} onClick={() => handleTabClick('movement_report')} title="All Issued & Added Material Report">
                  <FileSpreadsheet size={18} />
                  <span className="sidebar-text">Movement Report (All Issues)</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'return_material' ? 'active' : ''}`} onClick={() => handleTabClick('return_material')} title="Return Material">
                  <RotateCcw size={18} />
                  <span className="sidebar-text">Return Material</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'material_details' ? 'active' : ''}`} onClick={() => handleTabClick('material_details')} title="Material Detail">
                  <Layers size={18} />
                  <span className="sidebar-text">Material Detail</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'material_transfer' ? 'active' : ''}`} onClick={() => handleTabClick('material_transfer')} title="Material Transfer">
                  <ArrowLeftRight size={18} />
                  <span className="sidebar-text">Material Transfer</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'warehouse_locations' ? 'active' : ''}`} onClick={() => handleTabClick('warehouse_locations')} title="Warehouse Locations">
                  <Layers size={18} />
                  <span className="sidebar-text">Warehouse Locations</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'rgp' ? 'active' : ''}`} onClick={() => handleTabClick('rgp')} title="Returnable Gate Pass">
                  <Truck size={18} />
                  <span className="sidebar-text">Returnable Gate Pass</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'rgp_without_bom' ? 'active' : ''}`} onClick={() => handleTabClick('rgp_without_bom')} title="Returnable Gate Pass (Without BOM)">
                  <Zap size={18} />
                  <span className="sidebar-text">RGP (Without BOM)</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'rgp_dyeing' ? 'active' : ''}`} onClick={() => handleTabClick('rgp_dyeing')} title="RGP Dyeing">
                  <Tag size={18} />
                  <span className="sidebar-text">RGP Dyeing</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'generate_po' ? 'active' : ''}`} onClick={() => handleTabClick('generate_po')} title="Generate PO">
                  <FileText size={18} />
                  <span className="sidebar-text">Generate PO</span>
                </li>
                <li className={`sidebar-item ${activeTab === 're_download' ? 'active' : ''}`} onClick={() => handleTabClick('re_download')} title="Re-Download (Old PO & RGP)">
                  <Download size={18} />
                  <span className="sidebar-text">Re-Download (PO & RGP)</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'combine_hub' ? 'active' : ''}`} onClick={() => handleTabClick('combine_hub')} title="Combine RGP, PO & Scans Hub">
                  <Layers size={18} />
                  <span className="sidebar-text">Combine RGP, PO & Scans</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'item_codes' ? 'active' : ''}`} onClick={() => handleTabClick('item_codes')} title="Item Code Generator">
                  <Tag size={18} />
                  <span className="sidebar-text">Item Code Generator</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'cone_item_codes' ? 'active' : ''}`} onClick={() => handleTabClick('cone_item_codes')} title="Yarn Item Code Master">
                  <Tag size={18} />
                  <span className="sidebar-text">Yarn Item Code</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'history' ? 'active' : ''}`} onClick={() => handleTabClick('history')} title="Production Work">
                  <History size={18} />
                  <span className="sidebar-text">Production Work</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'scanner_logs' ? 'active' : ''}`} onClick={() => handleTabClick('scanner_logs')} title="Scanner Log">
                  <QrCode size={18} />
                  <span className="sidebar-text">Scanner Log</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'scanner_details' ? 'active' : ''}`} onClick={() => handleTabClick('scanner_details')} title="Scanner Details">
                  <QrCode size={18} />
                  <span className="sidebar-text">Scanner Details</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'po_verification' ? 'active' : ''}`} onClick={() => handleTabClick('po_verification')} title="PO Verification">
                  <CheckCircle size={18} />
                  <span className="sidebar-text">PO Verification</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'only_cutting' ? 'active' : ''}`} onClick={() => handleTabClick('only_cutting')} title="Only Cutting">
                  <Scissors size={18} />
                  <span className="sidebar-text">Only Cutting</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'approval_queue' ? 'active' : ''}`} onClick={() => handleTabClick('approval_queue')} style={{ position: 'relative' }} title="My Requests">
                  <Shield size={18} />
                  <span className="sidebar-text">My Requests</span>
                  {approvalRequests.filter(r => r.requesterName === currentUser?.name && r.status === 'pending').length > 0 && (
                    <span style={{
                      position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)',
                      backgroundColor: 'var(--warning)', color: '#fff', fontSize: '10px',
                      fontWeight: '800', padding: '2px 6px', borderRadius: '10px',
                      lineHeight: 1
                    }}>
                      {approvalRequests.filter(r => r.requesterName === currentUser?.name && r.status === 'pending').length}
                    </span>
                  )}
                </li>
              </>
            )}

            {/* YARN PANEL ITEMS (YARN MANAGEMENT - ALL YARN DETAIL) */}
            {currentUser?.role !== 'Admin' && getRolePanel(currentUser?.role) === 'yarn' && (
              <>
                <li className={`sidebar-item ${activeTab === 'material_detail_cone' ? 'active' : ''}`} onClick={() => handleTabClick('material_detail_cone')} title="Material Detail Yarn">
                  <Layers size={18} />
                  <span className="sidebar-text">Material Detail Yarn</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'cone_material_add' ? 'active' : ''}`} onClick={() => handleTabClick('cone_material_add')} title="Yarn Material Add">
                  <PackagePlus size={18} />
                  <span className="sidebar-text">Yarn Material Add</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'issue_cone' ? 'active' : ''}`} onClick={() => handleTabClick('issue_cone')} title="Issue Yarn">
                  <Send size={18} />
                  <span className="sidebar-text">Issue Yarn</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'yarn_issue_details' ? 'active' : ''}`} onClick={() => handleTabClick('yarn_issue_details')} title="Yarn Issue Details (Cone Reconciliation)">
                  <ClipboardList size={18} />
                  <span className="sidebar-text">Yarn Issue Details</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'cone_material_return' ? 'active' : ''}`} onClick={() => handleTabClick('cone_material_return')} title="Yarn Material Return">
                  <RotateCcw size={18} />
                  <span className="sidebar-text">Yarn Material Return</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'cone_item_codes' ? 'active' : ''}`} onClick={() => handleTabClick('cone_item_codes')} title="Yarn Item Code Master">
                  <Disc size={18} />
                  <span className="sidebar-text">Yarn Item Code Master</span>
                </li>
              </>
            )}

            {/* ACCOUNT PANEL ITEMS */}
            {currentUser?.role !== 'Admin' && getRolePanel(currentUser?.role) === 'account' && (
              <>
                <li className={`sidebar-item ${activeTab === 'weight_capture' ? 'active' : ''}`} onClick={() => handleTabClick('weight_capture')} title="Material Add">
                  <svg xmlns="http://www.w3.org/2000/svg" width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"><path d="M4 15s1-1 4-1 5 2 8 2 4-1 4-1V3s-1 1-4 1-5-2-8-2-4 1-4 1z" /><line x1="4" y1="22" x2="4" y2="15" /></svg>
                  <span className="sidebar-text">Material Add</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'manually_weight_capture' ? 'active' : ''}`} onClick={() => handleTabClick('manually_weight_capture')} title="Manually Material Add">
                  <Layers size={18} />
                  <span className="sidebar-text">Manually Material Add</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'item_codes' ? 'active' : ''}`} onClick={() => handleTabClick('item_codes')} title="Item Code Generator">
                  <Tag size={18} />
                  <span className="sidebar-text">Item Code Generator</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'rgp' ? 'active' : ''}`} onClick={() => handleTabClick('rgp')} title="Returnable Gate Pass">
                  <Truck size={18} />
                  <span className="sidebar-text">Returnable Gate Pass</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'rgp_without_bom' ? 'active' : ''}`} onClick={() => handleTabClick('rgp_without_bom')} title="RGP (Without BOM)">
                  <Zap size={18} />
                  <span className="sidebar-text">RGP (Without BOM)</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'rgp_dyeing' ? 'active' : ''}`} onClick={() => handleTabClick('rgp_dyeing')} title="RGP Dyeing">
                  <Tag size={18} />
                  <span className="sidebar-text">RGP Dyeing</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'generate_po' ? 'active' : ''}`} onClick={() => handleTabClick('generate_po')} title="Generate PO (Open PO & Lot PO)">
                  <FileText size={18} />
                  <span className="sidebar-text">Generate PO</span>
                </li>
                <li className={`sidebar-item ${activeTab === 're_download' ? 'active' : ''}`} onClick={() => handleTabClick('re_download')} title="Re-Download (PO & RGP)">
                  <Download size={18} />
                  <span className="sidebar-text">Re-Download (PO &amp; RGP)</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'movement_report' ? 'active' : ''}`} onClick={() => handleTabClick('movement_report')} title="Movement Report">
                  <FileSpreadsheet size={18} />
                  <span className="sidebar-text">Movement Report</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'reports_history' ? 'active' : ''}`} onClick={() => handleTabClick('reports_history')} title="Report and History">
                  <BarChart3 size={18} />
                  <span className="sidebar-text">Report and History</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'reports_hub' ? 'active' : ''}`} onClick={() => handleTabClick('reports_hub')} title="Reports Center (All Reports)">
                  <FolderKanban size={18} />
                  <span className="sidebar-text">Reports Center</span>
                </li>
              </>
            )}

            {/* ADMIN-SPECIFIC GLOBAL ITEMS */}
            {currentUser?.role === 'Admin' && (
              <>
                <li className={`sidebar-item ${activeTab === 'lot_costing' ? 'active' : ''}`} onClick={() => handleTabClick('lot_costing')} title="Lot Material Costing">
                  <Calculator size={18} />
                  <span className="sidebar-text">Lot Material Costing</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'reports_history' ? 'active' : ''}`} onClick={() => handleTabClick('reports_history')} title="Report and History">
                  <BarChart3 size={18} />
                  <span className="sidebar-text">Report and History</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'reports_hub' ? 'active' : ''}`} onClick={() => handleTabClick('reports_hub')} title="Reports Center (All Reports)">
                  <FolderKanban size={18} />
                  <span className="sidebar-text">Reports Center</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'settings' ? 'active' : ''}`} onClick={() => handleTabClick('settings')} title="Setting">
                  <SettingsIcon size={18} />
                  <span className="sidebar-text">Setting</span>
                </li>
                <li className={`sidebar-item ${activeTab === 're_download' ? 'active' : ''}`} onClick={() => handleTabClick('re_download')} title="Re-Download & Reports">
                  <Download size={18} />
                  <span className="sidebar-text">Re-Download & Reports</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'combine_hub' ? 'active' : ''}`} onClick={() => handleTabClick('combine_hub')} title="Combine RGP, PO & Scans Hub">
                  <Layers size={18} />
                  <span className="sidebar-text">Combine RGP, PO & Scans</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'history' ? 'active' : ''}`} onClick={() => handleTabClick('history')} title="Production Work">
                  <History size={18} />
                  <span className="sidebar-text">Production Work</span>
                </li>
                <li className={`sidebar-item ${activeTab === 'approval_queue' ? 'active' : ''}`} onClick={() => handleTabClick('approval_queue')} style={{ position: 'relative' }} title="Approval Queue">
                  <Shield size={18} />
                  <span className="sidebar-text">Approval Queue</span>
                  {approvalRequests.filter(r => r.status === 'pending').length > 0 && (
                    <span className="sidebar-badge" style={{
                      position: 'absolute', right: '10px', top: '50%', transform: 'translateY(-50%)',
                      backgroundColor: 'var(--warning)', color: '#fff', fontSize: '10px',
                      fontWeight: '800', padding: '2px 6px', borderRadius: '10px',
                      lineHeight: 1
                    }}>
                      {approvalRequests.filter(r => r.status === 'pending').length}
                    </span>
                  )}
                </li>
              </>
            )}
          </ul>
        </nav>

        <div className="sidebar-footer" style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
          <button
            className="theme-toggle"
            style={{ width: '100%', borderRadius: 'var(--border-radius-md)', display: 'flex', gap: '8px', color: '#e2e8f0', backgroundColor: 'rgba(255, 255, 255, 0.1)', border: '1px solid rgba(255, 255, 255, 0.18)' }}
            onClick={() => setIsDarkTheme(!isDarkTheme)}
            title={isDarkTheme ? 'Switch to Light Theme' : 'Switch to Dark Theme'}
          >
            {isDarkTheme ? <Sun size={18} /> : <Moon size={18} />}
            <span className="sidebar-text" style={{ fontSize: '13px', fontWeight: 'bold' }}>{isDarkTheme ? 'Light Theme' : 'Dark Theme'}</span>
          </button>
          <button
            className="theme-toggle"
            style={{ width: '100%', borderRadius: 'var(--border-radius-md)', display: 'flex', gap: '8px', color: '#ff4d4d', backgroundColor: 'rgba(255, 77, 77, 0.1)', border: '1px solid rgba(255, 77, 77, 0.2)' }}
            onClick={() => handleLogout()}
            title="Sign Out"
          >
            <LogOut size={18} />
            <span className="sidebar-text" style={{ fontSize: '13px', fontWeight: 'bold' }}>Sign Out</span>
          </button>
        </div>
      </aside>

      {/* Main Panel Content Area */}
      <main className="main-content">
        {/* Top Header */}
        <header className="top-header">
          <div className="header-left-cluster" style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
            <button
              type="button"
              className="sidebar-toggle-btn"
              onClick={toggleSidebar}
              title={isSidebarCollapsed ? "Toggle Menu / Expand sidebar (Ctrl+B)" : "Toggle Menu / Collapse sidebar (Ctrl+B)"}
              aria-label="Toggle sidebar"
            >
              <span className="mobile-only-icon"><Menu size={20} strokeWidth={2.2} /></span>
              <span className="desktop-only-icon">{isSidebarCollapsed ? <PanelLeftOpen size={19} strokeWidth={2.2} /> : <PanelLeftClose size={19} strokeWidth={2.2} />}</span>
            </button>
            <div className="header-title-container">
              <h1>
                {activeTab === 'dashboard' && 'Dashboard Overview'}
                {activeTab === 'design' && 'Below of Material'}
                {activeTab === 'material_verification' && 'Stock Accessories'}
                {activeTab === 'rgp' && 'Returnable Gate Pass'}
                {activeTab === 'rgp_dyeing' && 'RGP Dyeing'}
                {activeTab === 'zip_po' && 'Zip Purcharge Orders'}
                {activeTab === 'dori_po' && 'Dori Purcharge Orders'}
                {activeTab === 'zip_dori_issue' && 'Zip & Dori Issue'}
                {(activeTab === 'elastic_issue' || activeTab === 'elastic_po') && 'Elastic Issue'}
                {activeTab === 'elastic_tape_issue' && 'Elastic & Tape Issue'}
                {activeTab === 'challan' && 'Component Issue Challan'}
                {activeTab === 'movement_report' && 'Movement Report (All Issues)'}
                {activeTab === 'generate_po' && 'Generate PO'}
                {activeTab === 'combine_hub' && 'Combine RGP, PO & Scans Hub'}
                {activeTab === 'item_codes' && 'Item Code Generator & Master Registry'}
                {activeTab === 'cone_item_codes' && 'Yarn Item Code Master'}
                {activeTab === 'cone_material_add' && 'Yarn Material Add'}
                {activeTab === 'issue_cone' && 'Issue Yarn'}
                {activeTab === 'yarn_issue_details' && 'Yarn Issue Details (Cone Reconciliation)'}
                {activeTab === 'material_detail_cone' && 'Material Detail Yarn'}
                {activeTab === 'cone_material_return' && 'Yarn Material Return'}
                {activeTab === 'history' && 'Production Work'}
                {activeTab === 'scanner_logs' && 'Scanner Log'}
                {activeTab === 'scanner_details' && 'Scanner Details'}
                {activeTab === 'weight_capture' && 'Material Add (Scale Inward)'}
                {activeTab === 'manually_weight_capture' && 'Manual Material Inward Entry'}
                {(activeTab === 'material_issue' || activeTab === 'bone_issue' || activeTab === 'bone_po') && 'Material Issue'}
                {activeTab === 'barcode_material_issue' && 'Barcode Material Issue'}
                {activeTab === 'without_bom_material_issue' && 'Without BOM Material Issue'}
                {activeTab === 'extra_material_issue' && 'Extra Material Issue'}
                {activeTab === 'return_material' && 'Return Material'}
                {activeTab === 'material_details' && 'Material Detail'}
                {activeTab === 'material_transfer' && 'Material Transfer'}
                {activeTab === 'warehouse_locations' && 'Warehouse Locations'}
                {activeTab === 'reports_history' && 'Report and History'}
                {activeTab === 'reports_hub' && 'Reports Center'}
                {activeTab === 'settings' && 'Setting'}
                {activeTab === 'approval_queue' && (currentUser?.role === 'Admin' ? 'Approval Queue' : 'My Requests')}
                {activeTab === 'po_verification' && 'PO Verification'}
                {activeTab === 'only_cutting' && 'Only Cutting (Not Designed)'}
                {activeTab === 'lot_costing' && 'Lot Material Costing & Valuation'}
                {activeTab === 'bom_allotment' && 'BOM Stock Allotment & Requirement Engine'}
              </h1>
            </div>
          </div>

          <div className="header-actions" style={{ display: 'flex', alignItems: 'center', gap: '16px' }}>
            {/* DSA Global Fast Search Trigger Button */}
            <button
              type="button"
              onClick={() => setIsSearchOpen(true)}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: '8px',
                padding: '6px 12px',
                borderRadius: '10px',
                border: '1px solid rgba(255, 255, 255, 0.24)',
                background: 'rgba(255, 255, 255, 0.12)',
                color: '#ffffff',
                fontSize: '12.5px',
                cursor: 'pointer',
                fontWeight: '600',
                transition: 'all 0.15s'
              }}
              title="Search 10,000+ accessories with In-Memory DSA Index (Ctrl+K)"
            >
              <Search size={14} color="#bfdbfe" />
              <span className="search-label-desktop">Fast Search</span>
              <kbd style={{
                fontSize: '10px',
                padding: '2px 5px',
                borderRadius: '4px',
                background: 'rgba(255, 255, 255, 0.16)',
                border: '1px solid rgba(255, 255, 255, 0.26)',
                color: '#ffffff',
                fontWeight: '700'
              }}>Ctrl K</kbd>
            </button>



            {/* Notification Bell Icon */}
            <div style={{ position: 'relative' }}>
              <button
                className="theme-toggle"
                onClick={() => setShowNotificationsDropdown(!showNotificationsDropdown)}
                style={{
                  width: '38px',
                  height: '38px',
                  borderRadius: '50%',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  position: 'relative',
                  border: '1px solid rgba(255, 255, 255, 0.24)',
                  backgroundColor: 'rgba(255, 255, 255, 0.12)',
                  color: '#ffffff',
                  cursor: 'pointer'
                }}
                title="Notifications"
              >
                <Bell size={18} />
                {approvalRequests.filter(req => req.type === 'design_verification' && req.status === 'pending' && !dismissedNotifications.includes(req.id)).length > 0 && (
                  <span style={{
                    position: 'absolute',
                    top: '-2px',
                    right: '-2px',
                    backgroundColor: '#ef4444',
                    color: '#fff',
                    borderRadius: '50%',
                    width: '16px',
                    height: '16px',
                    fontSize: '10px',
                    fontWeight: 'bold',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center'
                  }}>
                    {approvalRequests.filter(req => req.type === 'design_verification' && req.status === 'pending' && !dismissedNotifications.includes(req.id)).length}
                  </span>
                )}
              </button>

              {showNotificationsDropdown && (() => {
                const pendingVerifications = approvalRequests.filter(req =>
                  req.type === 'design_verification' &&
                  req.status === 'pending' &&
                  !dismissedNotifications.includes(req.id)
                );
                return (
                  <div
                    style={{
                      position: 'absolute',
                      top: '48px',
                      right: 0,
                      width: '360px',
                      maxWidth: 'calc(100vw - 24px)',
                      borderRadius: '14px',
                      overflow: 'hidden',
                      zIndex: 1000,
                      boxShadow: '0 20px 48px rgba(15, 23, 42, 0.22)',
                      border: '1.5px solid #bfdbfe',
                      backgroundColor: '#ffffff'
                    }}
                  >
                    {/* Deep Navy Header */}
                    <div style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      alignItems: 'center',
                      padding: '12px 16px',
                      background: 'linear-gradient(135deg, #0f172a 0%, #172554 55%, #1e3a8a 100%)',
                      color: '#ffffff'
                    }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <span style={{ fontWeight: '800', fontSize: '13.5px', letterSpacing: '0.01em' }}>
                          🔔 Notifications
                        </span>
                        {pendingVerifications.length > 0 && (
                          <span style={{
                            padding: '2px 8px',
                            borderRadius: '999px',
                            fontSize: '11px',
                            fontWeight: '800',
                            backgroundColor: '#ef4444',
                            color: '#ffffff'
                          }}>
                            {pendingVerifications.length}
                          </span>
                        )}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        {pendingVerifications.length > 0 && (
                          <button
                            type="button"
                            onClick={() => setDismissedNotifications(prev => [...new Set([...prev, ...pendingVerifications.map(r => r.id)])])}
                            style={{
                              fontSize: '11px',
                              color: '#bfdbfe',
                              background: 'rgba(255,255,255,0.1)',
                              border: '1px solid rgba(255,255,255,0.2)',
                              borderRadius: '6px',
                              padding: '3px 8px',
                              cursor: 'pointer',
                              fontWeight: '700'
                            }}
                          >
                            Clear All
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => setShowNotificationsDropdown(false)}
                          style={{
                            fontSize: '11px',
                            color: '#ffffff',
                            background: 'rgba(255,255,255,0.15)',
                            border: '1px solid rgba(255,255,255,0.25)',
                            borderRadius: '6px',
                            padding: '3px 9px',
                            cursor: 'pointer',
                            fontWeight: '700'
                          }}
                        >
                          ✕
                        </button>
                      </div>
                    </div>

                    {/* Notification List */}
                    <div style={{
                      maxHeight: '340px',
                      overflowY: 'auto',
                      padding: '10px',
                      backgroundColor: '#f8fafc'
                    }}>
                      {pendingVerifications.length === 0 ? (
                        <div style={{
                          padding: '28px 16px',
                          textAlign: 'center',
                          color: '#64748b',
                          fontSize: '12.5px',
                          backgroundColor: '#ffffff',
                          borderRadius: '10px',
                          border: '1px solid #e2e8f0'
                        }}>
                          <div style={{ fontSize: '22px', marginBottom: '6px' }}>✓</div>
                          <div style={{ fontWeight: '700', color: '#1e3a8a' }}>All caught up</div>
                          <div style={{ fontSize: '11.5px', marginTop: '2px' }}>No pending design verifications.</div>
                        </div>
                      ) : (
                        <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
                          {pendingVerifications.map(req => (
                            <div
                              key={req.id}
                              onClick={() => {
                                if (currentUser.role === 'Admin') {
                                  setActiveTab('approval_queue');
                                }
                                setShowNotificationsDropdown(false);
                              }}
                              style={{
                                padding: '10px 12px',
                                borderRadius: '10px',
                                backgroundColor: '#ffffff',
                                border: '1px solid #dbeafe',
                                boxShadow: '0 2px 6px rgba(15, 23, 42, 0.04)',
                                cursor: currentUser.role === 'Admin' ? 'pointer' : 'default',
                                textAlign: 'left',
                                position: 'relative',
                                display: 'flex',
                                alignItems: 'flex-start',
                                gap: '10px',
                                transition: 'border-color 0.15s ease'
                              }}
                            >
                              <div style={{
                                width: '34px',
                                height: '34px',
                                borderRadius: '10px',
                                backgroundColor: '#eff6ff',
                                border: '1px solid #bfdbfe',
                                color: '#1e3a8a',
                                display: 'flex',
                                alignItems: 'center',
                                justifyContent: 'center',
                                fontWeight: '800',
                                fontSize: '13px',
                                flexShrink: 0,
                                marginTop: '1px'
                              }}>
                                {String(req.requesterName || 'A').charAt(0).toUpperCase()}
                              </div>

                              <div style={{ flex: 1, minWidth: 0, paddingRight: '20px' }}>
                                <div style={{ fontSize: '12.5px', fontWeight: '700', color: '#0f172a', lineHeight: '1.3' }}>
                                  {req.requesterName} created a design
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', gap: '6px', marginTop: '4px', flexWrap: 'wrap' }}>
                                  <span style={{ fontSize: '11.5px', color: '#475569' }}>
                                    Verify design
                                  </span>
                                  <span style={{
                                    fontSize: '11px',
                                    fontWeight: '800',
                                    padding: '1px 7px',
                                    borderRadius: '999px',
                                    backgroundColor: '#eff6ff',
                                    color: '#1d4ed8',
                                    border: '1px solid #bfdbfe'
                                  }}>
                                    Lot #{req.lotId}
                                  </span>
                                </div>
                                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginTop: '6px' }}>
                                  <span style={{ fontSize: '10.5px', color: '#64748b', fontWeight: '600' }}>
                                    🕒 {req.date}
                                  </span>
                                  {currentUser.role === 'Admin' && (
                                    <span style={{ fontSize: '10.5px', color: '#2563eb', fontWeight: '700' }}>
                                      Review →
                                    </span>
                                  )}
                                </div>
                              </div>

                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setDismissedNotifications(prev => [...prev, req.id]);
                                }}
                                style={{
                                  position: 'absolute',
                                  top: '8px',
                                  right: '8px',
                                  background: '#f1f5f9',
                                  border: '1px solid #e2e8f0',
                                  color: '#64748b',
                                  cursor: 'pointer',
                                  width: '20px',
                                  height: '20px',
                                  display: 'flex',
                                  alignItems: 'center',
                                  justifyContent: 'center',
                                  borderRadius: '50%'
                                }}
                                title="Dismiss notification"
                              >
                                <X size={11} />
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })()}
            </div>

            <div className="user-profile">
              {/* Dynamic avatar representation */}
              <div style={{
                width: '38px',
                height: '38px',
                borderRadius: '50%',
                backgroundColor: 'var(--accent-color)',
                color: '#fff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                fontWeight: 'bold',
                fontFamily: 'var(--font-family-title)'
              }}>
                {getInitials(currentUser.name)}
              </div>
              <div className="user-info">
                <span className="user-name">{currentUser.name}</span>
                <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                  <span className="user-role">{currentUser.role}</span>
                  <span
                    style={{
                      fontSize: '10px',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '3px',
                      color: '#10b981',
                      backgroundColor: 'rgba(16, 185, 129, 0.12)',
                      border: '1px solid rgba(16, 185, 129, 0.25)',
                      padding: '1px 6px',
                      borderRadius: '10px',
                      fontWeight: '600'
                    }}
                    title="Session is tokenized and securely expires 12 hours after login"
                  >
                    <ShieldCheck size={10} /> 12h Token
                  </span>
                </div>
              </div>
            </div>

            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={() => {
                if (window.history.length > 1) {
                  navigate(-1);
                } else {
                  const panel = getRolePanel(currentUser?.role);
                  setActiveTab(panel === 'yarn' ? 'material_detail_cone' : panel === 'account' ? 'weight_capture' : 'dashboard');
                }
              }}
              style={{ display: 'inline-flex', alignItems: 'center', gap: '5px' }}
              title="Go Back to Previous Page"
            >
              <ArrowLeft size={14} />
              <span>Back</span>
            </button>

            <button
              className="btn btn-secondary btn-sm"
              onClick={() => handleLogout()}
              style={{ display: 'flex', alignItems: 'center', gap: '6px' }}
              title="Sign Out"
            >
              <LogOut size={14} />
              <span>Logout</span>
            </button>
          </div>
        </header>

        {/* Content Wrapper */}
        <div className="page-container">
          {globalNotice?.text && String(globalNotice.text).trim() !== '' && (!globalNotice.expiresAt || Date.now() < Number(globalNotice.expiresAt)) && (() => {
            const nType = globalNotice.type || 'info';
            const theme = nType === 'urgent'
              ? { bg: 'linear-gradient(135deg, #fef2f2 0%, #fee2e2 100%)', border: '#fca5a5', text: '#991b1b', badgeBg: '#dc2626', label: 'URGENT NOTICE' }
              : nType === 'warning'
                ? { bg: 'linear-gradient(135deg, #fffbeb 0%, #fef3c7 100%)', border: '#fcd34d', text: '#92400e', badgeBg: '#d97706', label: 'IMPORTANT NOTE' }
                : { bg: 'linear-gradient(135deg, #f0f9ff 0%, #e0f2fe 100%)', border: '#7dd3fc', text: '#0c4a6e', badgeBg: '#0284c7', label: 'NOTICE' };
            let validityText = '';
            if (globalNotice.expiresAt) {
              const diffMs = Math.max(0, Number(globalNotice.expiresAt) - Date.now());
              const totalMins = Math.ceil(diffMs / 60000);
              const days = Math.floor(totalMins / (60 * 24));
              const hours = Math.floor((totalMins % (60 * 24)) / 60);
              const mins = totalMins % 60;
              validityText = days > 0
                ? `${days}d ${hours}h left`
                : hours > 0
                  ? `${hours}h ${mins}m left`
                  : `${mins}m left`;
            }
            return (
              <div
                className="print-hide"
                style={{
                  marginBottom: '16px',
                  padding: '12px 16px',
                  borderRadius: '12px',
                  background: theme.bg,
                  border: `1.5px solid ${theme.border}`,
                  color: theme.text,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  gap: '12px',
                  flexWrap: 'wrap',
                  boxShadow: '0 4px 12px rgba(15, 23, 42, 0.05)'
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', gap: '10px', flex: 1, minWidth: '220px' }}>
                  <span style={{
                    padding: '3px 9px',
                    borderRadius: '999px',
                    background: theme.badgeBg,
                    color: '#ffffff',
                    fontSize: '10.5px',
                    fontWeight: '800',
                    letterSpacing: '0.04em',
                    whiteSpace: 'nowrap',
                    display: 'inline-flex',
                    alignItems: 'center',
                    gap: '4px'
                  }}>
                    <Bell size={12} />
                    {theme.label}
                  </span>
                  <span style={{ fontSize: '13px', fontWeight: '700', lineHeight: '1.45', whiteSpace: 'pre-wrap' }}>
                    {globalNotice.text}
                  </span>
                </div>
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px', flexWrap: 'wrap' }}>
                  {validityText && (
                    <span style={{
                      fontSize: '10.5px',
                      fontWeight: '800',
                      padding: '2px 8px',
                      borderRadius: '999px',
                      background: 'rgba(255,255,255,0.75)',
                      border: `1px solid ${theme.border}`,
                      whiteSpace: 'nowrap'
                    }}>
                      ⏳ {validityText}
                    </span>
                  )}
                  {(globalNotice.updatedBy || globalNotice.updatedAt) && (
                    <span style={{ fontSize: '11px', fontWeight: '600', opacity: 0.85, whiteSpace: 'nowrap' }}>
                      {globalNotice.updatedBy ? `By ${globalNotice.updatedBy}` : ''}{globalNotice.updatedAt ? ` • ${globalNotice.updatedAt}` : ''}
                    </span>
                  )}
                </div>
              </div>
            );
          })()}
          <ErrorBoundary>
            <Suspense fallback={
              <div style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                padding: '60px 20px',
                color: 'var(--text-muted, #64748b)'
              }}>
                <div className="spinner" style={{
                  width: '32px',
                  height: '32px',
                  border: '3px solid rgba(99, 102, 241, 0.2)',
                  borderTopColor: 'var(--accent-color, #6366f1)',
                  borderRadius: '50%',
                  animation: 'spin 0.8s linear infinite',
                  marginBottom: '14px'
                }}></div>
                <span style={{ fontSize: '13px', fontWeight: '600' }}>Loading module...</span>
              </div>
            }>
              {activeTab === 'dashboard' && (
                <DashboardView
                  stats={getStats()}
                  transactions={getTransactions()}
                  designs={designs}
                  materials={materials}
                  issueLogs={issueLogs}
                  onNavigate={setActiveTab}
                  onOpenNewDesignModal={() => setIsNewDesignModalOpen(true)}
                  currencySymbol={currencySymbol}
                  role={currentUser?.role}
                />
              )}

              {activeTab === 'design' && (
                <DesignView
                  designs={designs}
                  materials={materials}
                  onAddDesign={handleAddDesign}
                  onUpdateDesignMapping={handleUpdateDesignMapping}
                  currencySymbol={currencySymbol}
                  accessoriesList={accessoriesList}
                  designersList={designersList}
                  onRedirectToTab={handleRedirectToTab}
                  prefilledLotNo={prefilledLotNo}
                  setPrefilledLotNo={setPrefilledLotNo}
                />
              )}

              {activeTab === 'bom_allotment' && (
                <BomAllotmentView
                  designs={designs}
                  materials={materials}
                  issueLogs={issueLogs}
                  onNavigateToTab={handleRedirectToTab}
                  setPrefilledPoData={setPrefilledPoData}
                  onRefreshData={() => {
                    fetchMaterials();
                    fetchIssueLogs(true, true);
                    fetch(`${getBackendUrl()}/api/designs`)
                      .then(r => r.json())
                      .then(d => setDesigns(Array.isArray(d) ? d : []))
                      .catch(() => { });
                  }}
                />
              )}

              {activeTab === 'material_verification' && (
                <MaterialVerificationView
                  designs={designs}
                  materials={materials}
                  vendors={vendors}
                  currencySymbol={currencySymbol}
                  currentUser={currentUser}
                  onRedirectToTab={handleRedirectToTab}
                  onRedirectToZipPO={handleRedirectToZipPO}
                  onRedirectToPO={handleRedirectToPO}
                  onRedirectToRGP={handleRedirectToRGP}
                />
              )}



              {(activeTab === 'material_issue' || activeTab === 'bone_issue' || activeTab === 'bone_po') && (
                <MaterialIssueView
                  designs={designs}
                  materials={materials}
                  onIssueMaterials={handleIssueMaterials}
                  onReturnMaterials={handleReturnMaterials}
                  issueLogs={issueLogs}
                  currencySymbol={currencySymbol}
                  currentUser={currentUser}
                  onSubmitApproval={handleSubmitApprovalRequest}
                  onRedirectToZipPO={handleRedirectToZipPO}
                  onRedirectToTab={(tab) => handleTabClick(tab)}
                />
              )}

              {activeTab === 'barcode_material_issue' && (
                <BarcodeMaterialIssueView
                  materials={materials}
                  designs={designs}
                  onIssueMaterials={handleIssueMaterials}
                  onReturnMaterials={handleReturnMaterials}
                  issueLogs={issueLogs}
                  currencySymbol={currencySymbol}
                  currentUser={currentUser}
                  onRedirectToTab={(tab) => handleTabClick(tab)}
                />
              )}

              {activeTab === 'without_bom_material_issue' && (
                <WithoutBomMaterialIssueView
                  materials={materials}
                  designs={designs}
                  onIssueMaterials={handleIssueMaterials}
                  issueLogs={issueLogs}
                  currencySymbol={currencySymbol}
                  currentUser={currentUser}
                  onSwitchToWithBom={() => handleTabClick('material_issue')}
                  onRedirectToTab={(tab) => handleTabClick(tab)}
                  onSubmitApproval={handleSubmitApprovalRequest}
                  blockDecemberWithoutBom={blockDecemberWithoutBom}
                />
              )}

              {activeTab === 'extra_material_issue' && (
                <ExtraMaterialIssueView
                  designs={designs}
                  materials={materials}
                  onIssueMaterials={handleIssueMaterials}
                  issueLogs={issueLogs}
                  currencySymbol={currencySymbol}
                  currentUser={currentUser}
                  onSubmitApproval={handleSubmitApprovalRequest}
                />
              )}

              {activeTab === 'return_material' && (
                <ReturnMaterialView
                  designs={designs}
                  materials={materials}
                  onReturnMaterials={handleReturnMaterials}
                  issueLogs={issueLogs}
                  currencySymbol={currencySymbol}
                  currentUser={currentUser}
                />
              )}

              {activeTab === 'generate_po' && (
                <GeneratePOView
                  designs={designs}
                  vendors={vendors}
                  pos={pos}
                  onAddPO={handleAddPO}
                  onAddVendor={handleAddVendor}
                  currencySymbol={currencySymbol}
                  prefilledPoData={prefilledPoData}
                  setPrefilledPoData={setPrefilledPoData}
                  materials={materials}
                  issueLogs={issueLogs}
                  currentUser={currentUser}
                  allowAgainstLotPo={allowAgainstLotPo}
                  approvalRequests={approvalRequests}
                />
              )}

              {activeTab === 'item_codes' && (
                <ItemCodeGeneratorView currentUser={currentUser} />
              )}

              {activeTab === 'cone_item_codes' && (
                <ConeItemCodeView currentUser={currentUser} />
              )}

              {activeTab === 'cone_material_add' && (
                <ConeMaterialAddView
                  currentUser={currentUser}
                  onNavigateToItemCodes={() => setActiveTab('cone_item_codes')}
                />
              )}

              {activeTab === 'issue_cone' && (
                <IssueConeView currentUser={currentUser} />
              )}

              {activeTab === 'yarn_issue_details' && (
                <YarnIssueDetailsView
                  currentUser={currentUser}
                  onNavigateToReturn={(issueObj) => {
                    setPreselectedReturnIssue(issueObj || null);
                    setActiveTab('cone_material_return');
                  }}
                />
              )}

              {activeTab === 'material_detail_cone' && (
                <MaterialDetailConeView currentUser={currentUser} />
              )}

              {activeTab === 'cone_material_return' && (
                <ConeMaterialReturnView
                  currentUser={currentUser}
                  preselectedIssue={preselectedReturnIssue}
                  onClearPreselectedIssue={() => setPreselectedReturnIssue(null)}
                />
              )}

              {activeTab === 're_download' && (
                <ReDownloadView
                  currencySymbol={currencySymbol}
                  currentUser={currentUser}
                  onNavigate={setActiveTab}
                />
              )}

              {activeTab === 'combine_hub' && (
                <CombinedTransactionsHubView
                  currencySymbol={currencySymbol}
                  currentUser={currentUser}
                />
              )}

              {activeTab === 'zip_po' && (
                <PuneetZip prefilledLotNo={prefilledLotNo} setPrefilledLotNo={setPrefilledLotNo} initialTab="zip" />
              )}

              {activeTab === 'dori_po' && (
                <PuneetZip prefilledLotNo={prefilledLotNo} setPrefilledLotNo={setPrefilledLotNo} initialTab="dori" />
              )}

              {activeTab === 'zip_dori_issue' && (
                <ZipDoriIssueView currentUser={currentUser} />
              )}

              {(activeTab === 'elastic_issue' || activeTab === 'elastic_po' || activeTab === 'elastic_tape_issue') && (
                <ElasticIssueView
                  materials={materials}
                  onUpdateMaterial={handleUpdateMaterial}
                  syncMaterialsToDb={syncMaterialsToDb}
                  prefilledLotNo={prefilledLotNo}
                  setPrefilledLotNo={setPrefilledLotNo}
                  currentUser={currentUser}
                  currencySymbol={currencySymbol}
                  onNavigate={setActiveTab}
                  issueLogs={issueLogs}
                />
              )}

              {activeTab === 'challan' && (
                <ChallanView
                  currentUser={currentUser}
                  currencySymbol={currencySymbol}
                  prefilledLotNo={prefilledLotNo}
                  onNavigate={setActiveTab}
                />
              )}

              {activeTab === 'material_details' && (
                <MaterialDetailsView
                  materials={materials}
                  issueLogs={issueLogs}
                  onAddMaterial={handleAddMaterial}
                  onDeleteMaterial={handleDeleteMaterial}
                  onUpdateMaterial={handleUpdateMaterial}
                  currencySymbol={currencySymbol}
                  currentUser={currentUser}
                  onSubmitApproval={handleSubmitApprovalRequest}
                  allowMaterialPhotoEdit={allowMaterialPhotoEdit}
                />
              )}

              {activeTab === 'reports_hub' && (
                <ReportsHubView
                  pos={pos}
                  designs={designs}
                  materials={materials}
                  issueLogs={issueLogs}
                  currencySymbol={currencySymbol}
                  currentUser={currentUser}
                  initialLotNo={prefilledLotNo}
                  onNavigateToMaterialIssue={(lotNo) => {
                    setPrefilledLotNo(lotNo);
                    setActiveTab('material_issue');
                  }}
                  onNavigateToElasticIssue={(lotNo) => {
                    setPrefilledLotNo(lotNo);
                    setActiveTab('elastic_issue');
                  }}
                  onNavigateToDesign={(lotNo) => {
                    setPrefilledLotNo(lotNo);
                    setActiveTab('design');
                  }}
                  onRedirectToTab={(tab, lotNo) => {
                    if (lotNo) setPrefilledLotNo(lotNo);
                    setActiveTab(tab);
                  }}
                />
              )}

              {activeTab === 'reports_history' && (
                <ReportsHistoryView
                  pos={pos}
                  designs={designs}
                  issueLogs={issueLogs}
                  currencySymbol={currencySymbol}
                  currentUser={currentUser}
                  onNavigateToMaterialIssue={(lotNo) => {
                    setPrefilledLotNo(lotNo);
                    setActiveTab('material_issue');
                  }}
                  onNavigateToElasticIssue={(lotNo) => {
                    setPrefilledLotNo(lotNo);
                    setActiveTab('elastic_issue');
                  }}
                  onNavigateToDesign={(lotNo) => {
                    setPrefilledLotNo(lotNo);
                    setActiveTab('design');
                  }}
                  onRedirectToTab={(tab, lotNo) => {
                    if (lotNo) setPrefilledLotNo(lotNo);
                    setActiveTab(tab);
                  }}
                />
              )}

              {activeTab === 'movement_report' && (
                <AllIssuedAndAddedReport
                  currencySymbol={currencySymbol}
                  currentUser={currentUser}
                  materials={materials}
                  designs={designs}
                  issueLogs={issueLogs}
                  onNavigateToLot={(lotNo) => {
                    setPrefilledLotNo(lotNo);
                    setActiveTab('material_issue');
                  }}
                />
              )}

              {activeTab === 'lot_costing' && (
                <LotCostingView
                  currencySymbol={currencySymbol}
                  currentUser={currentUser}
                  initialLotNo={prefilledLotNo}
                  onNavigateToDesign={(lotNo) => {
                    setPrefilledLotNo(lotNo);
                    setActiveTab('design');
                  }}
                  onNavigateToMaterialIssue={(lotNo) => {
                    setPrefilledLotNo(lotNo);
                    setActiveTab('material_issue');
                  }}
                />
              )}

              {activeTab === 'only_cutting' && (
                <OnlyCutting
                  currentUser={currentUser}
                  role={currentUser?.role}
                  onNavigateToDesign={(lotNo) => {
                    setPrefilledLotNo(lotNo);
                    setActiveTab('design');
                  }}
                  onNavigateToZipPO={(lotNo) => handleRedirectToZipPO(lotNo, 'zip')}
                  onNavigateToDoriPO={(lotNo) => handleRedirectToZipPO(lotNo, 'dori')}
                  onNavigateToBonePO={(lotNo) => handleRedirectToZipPO(lotNo, 'bone')}
                  onNavigateToMaterialIssue={(lotNo) => {
                    setPrefilledLotNo(lotNo);
                    setActiveTab('material_issue');
                  }}
                  onNavigateToStockAccessories={(lotNo) => {
                    setPrefilledLotNo(lotNo);
                    setActiveTab('material_verification');
                  }}
                  onRedirectToTab={handleRedirectToTab}
                />
              )}

              {activeTab === 'settings' && currentUser?.role === 'Admin' && (
                <SettingsView
                  currentUser={currentUser}
                  vendors={vendors}
                  pos={pos}
                  onAddVendor={handleAddVendor}
                  onDeleteVendor={handleDeleteVendor}
                  currencySymbol={currencySymbol}
                  setCurrencySymbol={setCurrencySymbol}
                  defaultTax={defaultTax}
                  setDefaultTax={setDefaultTax}
                  onResetDatabase={handleResetDatabase}
                  accessoriesList={accessoriesList}
                  onAddAccessory={handleAddAccessory}
                  onDeleteAccessory={handleDeleteAccessory}
                  designersList={designersList}
                  onAddDesigner={handleAddDesigner}
                  onDeleteDesigner={handleDeleteDesigner}
                  materials={materials}
                  onAddMaterial={handleAddMaterial}
                  onDeleteMaterial={handleDeleteMaterial}
                  onUpdateMaterial={handleUpdateMaterial}
                  racks={racks}
                  setRacks={setRacks}
                  halls={halls}
                  setHalls={setHalls}
                  allowMaterialPhotoEdit={allowMaterialPhotoEdit}
                  onToggleAllowMaterialPhotoEdit={handleToggleAllowMaterialPhotoEdit}
                  allowWarehouseAddRack={allowWarehouseAddRack}
                  onToggleAllowWarehouseAddRack={handleToggleAllowWarehouseAddRack}
                  allowAgainstLotPo={allowAgainstLotPo}
                  onToggleAllowAgainstLotPo={handleToggleAllowAgainstLotPo}
                  blockDecemberWithoutBom={blockDecemberWithoutBom}
                  onToggleBlockDecemberWithoutBom={handleToggleBlockDecemberWithoutBom}
                  globalNotice={globalNotice}
                  onSaveGlobalNotice={handleSaveGlobalNotice}
                />
              )}

              {activeTab === 'approval_queue' && currentUser && (
                <ApprovalQueueView
                  approvalRequests={approvalRequests}
                  onApprove={handleApproveRequest}
                  onReject={handleRejectRequest}
                  materials={materials}
                  designs={designs}
                  currencySymbol={currencySymbol}
                  currentUser={currentUser}
                />
              )}

              {activeTab === 'history' && currentUser && (
                <HistoryView
                  designs={designs}
                  currencySymbol={currencySymbol}
                  currentUser={currentUser}
                />
              )}

              {activeTab === 'scanner_logs' && currentUser && (
                <ScannerLogsView currencySymbol={currencySymbol} />
              )}

              {activeTab === 'scanner_details' && currentUser && (
                <ScannerDetailsView currencySymbol={currencySymbol} />
              )}

              {activeTab === 'rgp' && currentUser && (
                <FabricRgpForm
                  onSubmit={(payload) => console.log('RGP submitted:', payload)}
                  onBack={() => setActiveTab('dashboard')}
                  prefilledRgpData={prefilledRgpData}
                  setPrefilledRgpData={setPrefilledRgpData}
                  currentUser={currentUser}
                />
              )}

              {activeTab === 'rgp_without_bom' && currentUser && (
                <RgpWithoutBom
                  currentUser={currentUser}
                  onNavigate={handleTabClick}
                />
              )}

              {activeTab === 'rgp_dyeing' && currentUser && (
                <RgpDyeingView
                  currentUser={currentUser}
                  designs={designs}
                  materials={materials}
                  vendors={vendors}
                  onBack={() => handleTabClick('rgp')}
                />
              )}

              {activeTab === 'weight_capture' && currentUser && (
                <WeightCapture racks={racks} currentUser={currentUser} onNavigate={setActiveTab} />
              )}

              {activeTab === 'manually_weight_capture' && currentUser && (
                <ManuallyWeightCapture racks={racks} currentUser={currentUser} onNavigate={setActiveTab} />
              )}

              {activeTab === 'material_transfer' && currentUser && (
                <MaterialTransferView
                  currentUser={currentUser}
                  racks={racks}
                  halls={halls}
                  materials={materials}
                  onUpdateMaterial={handleUpdateMaterial}
                />
              )}

              {activeTab === 'warehouse_locations' && (
                <WarehouseLocationView
                  racks={racks}
                  materials={materials}
                  halls={halls}
                  onNavigate={setActiveTab}
                  currentUser={currentUser}
                  allowWarehouseAddRack={allowWarehouseAddRack}
                  onUpdateMaterial={handleUpdateMaterial}
                />
              )}

              {activeTab === 'po_verification' && (
                <POVerificationView currencySymbol={currencySymbol} currentUser={currentUser} />
              )}
            </Suspense>
          </ErrorBoundary>
        </div>
      </main>

      {/* Modal Dialog for quick new Design Requests */}
      {isNewDesignModalOpen && (
        <div className="modal-overlay">
          <div className="modal-content modal-content-lg animate-scale" style={{ maxWidth: '650px', maxHeight: '90vh', overflowY: 'auto' }}>
            <div className="modal-header">
              <h3 className="modal-title">Create Design Request</h3>
              <button className="btn btn-secondary btn-sm" onClick={() => setIsNewDesignModalOpen(false)}>Cancel</button>
            </div>

            <form onSubmit={handleCreateDesignFromModal}>
              {/* Auto Lot No Preview and override input */}
              <div style={{
                display: 'flex',
                alignItems: 'center',
                gap: '16px',
                backgroundColor: 'var(--accent-light)',
                border: '1.5px solid var(--accent-color)',
                borderRadius: 'var(--border-radius-md)',
                padding: '14px 18px',
                marginBottom: '20px',
                flexWrap: 'wrap'
              }}>
                <div style={{ display: 'flex', flexDirection: 'column', minWidth: '100px' }}>
                  <span style={{ fontSize: '10px', fontWeight: '700', color: 'var(--accent-color)', textTransform: 'uppercase', letterSpacing: '0.08em' }}>Auto Lot No</span>
                  <span style={{ fontFamily: 'var(--font-family-title)', fontSize: '24px', fontWeight: '800', color: 'var(--accent-color)', lineHeight: 1.2 }}>
                    {(() => {
                      const ids = designs.map(d => parseInt(d.id, 10)).filter(id => !isNaN(id) && id >= 30000 && id < 60000);
                      const maxId = ids.length > 0 ? Math.max(...ids) : 0;
                      return maxId >= 30000 ? maxId + 1 : 30000;
                    })()}
                  </span>
                </div>
                <div style={{ borderLeft: '1px solid var(--accent-color)', paddingLeft: '16px', flex: '1 1 180px' }}>
                  <label className="form-label" style={{ fontSize: '11px', color: 'var(--accent-color)', fontWeight: 'bold', marginBottom: '2px' }}>Override Lot Number</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="Enter custom Lot No (e.g. MH-4458)"
                    value={mLotNo}
                    onChange={(e) => setMLotNo(e.target.value)}
                    style={{ height: '34px', fontSize: '13px', padding: '4px 8px' }}
                  />
                </div>
                <div style={{ borderLeft: '1px solid var(--accent-color)', paddingLeft: '16px', flex: '1 1 200px' }}>
                  <label className="form-label" style={{ fontSize: '11px', color: 'var(--accent-color)', fontWeight: 'bold', marginBottom: '2px' }}>Autofill from Synced Sheet</label>
                  <select
                    className="form-input"
                    value=""
                    onChange={(e) => handleModalAutofillFromLot(e.target.value)}
                    style={{ height: '34px', fontSize: '13px', padding: '4px 8px', cursor: 'pointer' }}
                  >
                    <option value="" disabled>-- Select Lot Batch --</option>
                    {syncedLots.map((s) => (
                      <option key={s.lotNo} value={s.lotNo}>
                        {s.lotNo} - {s.itemName}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '12px' }}>
                <div className="form-group">
                  <label className="form-label">Lot No 2 (Secondary)</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. LOT-MH-B"
                    value={mLotNo2}
                    onChange={(e) => setMLotNo2(e.target.value)}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Brand / Client</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. Zara, Nike, custom"
                    value={mBrand}
                    onChange={(e) => setMBrand(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '12px' }}>
                <div className="form-group">
                  <label className="form-label">Garment Style Category</label>
                  <select
                    className="form-input"
                    value={mCategory}
                    onChange={(e) => setMCategory(e.target.value)}
                  >
                    {GARMENT_CATEGORIES.map(cat => (
                      <option key={cat} value={cat}>{cat}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Style Code / Code Name</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. ST-9921"
                    value={mStyle}
                    onChange={(e) => setMStyle(e.target.value)}
                  />
                </div>
              </div>

              <div className="form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '12px' }}>
                <div className="form-group">
                  <label className="form-label">Section / Target Aud.</label>
                  <select
                    className="form-input"
                    value={mSection}
                    onChange={(e) => setMSection(e.target.value)}
                  >
                    <option value="Men">Men</option>
                    <option value="Women">Women</option>
                    <option value="Kids">Kids</option>
                    <option value="Boys">Boys</option>
                    <option value="Girls">Girls</option>
                    <option value="Infant">Infant</option>
                    <option value="Unisex">Unisex</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Season</label>
                  <select
                    className="form-input"
                    value={mSeason}
                    onChange={(e) => setMSeason(e.target.value)}
                  >
                    <option value="Summer">Summer</option>
                    <option value="Winter">Winter</option>
                  </select>
                </div>
              </div>

              <div className="form-grid" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', marginBottom: '16px' }}>
                <div className="form-group">
                  <label className="form-label">Fabric Specification</label>
                  <input
                    type="text"
                    className="form-input"
                    placeholder="e.g. 100% Wool, Cotton Fleece"
                    value={mFabric}
                    onChange={(e) => setMFabric(e.target.value)}
                    required
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Order Quantity (Pieces)</label>
                  <input
                    type="number"
                    min="1"
                    className="form-input"
                    placeholder="e.g. 500"
                    value={mQuantity}
                    onChange={(e) => setMQuantity(Number(e.target.value) || 100)}
                    required
                  />
                </div>
              </div>

              <div className="form-group" style={{ marginBottom: '16px' }}>
                <label className="form-label">Design Image URL (Auto-fetched or Manual)</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="Google Drive link or direct image link"
                  value={mImageUrl}
                  onChange={(e) => setMImageUrl(e.target.value)}
                />
              </div>

              {mImageUrl && (
                <div style={{
                  marginBottom: '16px',
                  borderRadius: 'var(--border-radius-md)',
                  border: '1.5px solid var(--border-color)',
                  overflow: 'hidden',
                  backgroundColor: '#f8fafc',
                  display: 'flex',
                  justifyContent: 'center',
                  alignItems: 'center',
                  height: '140px',
                  padding: '8px'
                }}>
                  <img
                    src={getCleanImageUrl(mImageUrl)}
                    alt="Quick Design Preview"
                    style={{ maxHeight: '100%', maxWidth: '100%', objectFit: 'contain' }}
                    onError={(e) => { e.target.style.display = 'none'; }}
                  />
                </div>
              )}

              <div style={{ display: 'flex', gap: '12px', justifyContent: 'flex-end', marginTop: '24px', borderTop: '1px solid var(--border-color)', paddingTop: '16px' }}>
                <button type="button" className="btn btn-secondary" onClick={() => setIsNewDesignModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Create Tech Pack Base</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {confirmResetOpen && (
        <div className="modal-overlay" style={{ zIndex: 1200 }}>
          <div className="modal-content animate-scale" style={{ maxWidth: '450px' }}>
            <div className="modal-header">
              <h3 className="modal-title" style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                <AlertTriangle size={20} style={{ color: 'var(--danger-color, #ef4444)' }} />
                <span>Restore Mock Data</span>
              </h3>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={() => setConfirmResetOpen(false)}
                style={{ padding: '4px 8px' }}
              >
                Close
              </button>
            </div>
            <div style={{ margin: '16px 0', fontSize: '14px', lineHeight: '1.5', color: 'var(--text-color)' }}>
              Are you sure you want to restore all mock data? All custom progress and data changes will be permanently deleted.
            </div>
            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '12px', marginTop: '20px' }}>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => setConfirmResetOpen(false)}
              >
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  setConfirmResetOpen(false);
                  executeResetDatabase();
                }}
              >
                Restore Mock Data
              </button>
            </div>
          </div>
        </div>
      )}

      {customAlert !== null && (
        <div className="modal-overlay" style={{ zIndex: 9999 }}>
          <div className="modal-content animate-scale" style={{ maxWidth: '400px', textAlign: 'center', padding: '36px 24px' }}>
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
              {(() => {
                let type = 'info';
                let cleanMessage = customAlert || '';

                if (cleanMessage.includes('✅') || cleanMessage.toLowerCase().includes('success') || cleanMessage.toLowerCase().includes('downloaded')) {
                  type = 'success';
                  cleanMessage = cleanMessage.replace('✅', '').trim();
                } else if (cleanMessage.includes('❌') || cleanMessage.toLowerCase().includes('error') || cleanMessage.toLowerCase().includes('fail')) {
                  type = 'error';
                  cleanMessage = cleanMessage.replace('❌', '').trim();
                } else if (cleanMessage.toLowerCase().includes('required') || cleanMessage.toLowerCase().includes('please enter') || cleanMessage.toLowerCase().includes('valid')) {
                  type = 'warning';
                }

                const lines = cleanMessage.split('\n');

                const getIcon = () => {
                  switch (type) {
                    case 'success':
                      return <CheckCircle size={48} style={{ color: 'var(--success, #10b981)', marginBottom: '16px' }} />;
                    case 'error':
                      return <AlertTriangle size={48} style={{ color: 'var(--danger, #ef4444)', marginBottom: '16px' }} />;
                    case 'warning':
                      return <AlertTriangle size={48} style={{ color: 'var(--warning, #f59e0b)', marginBottom: '16px' }} />;
                    default:
                      return <CheckSquare size={48} style={{ color: 'var(--accent-color, #3b82f6)', marginBottom: '16px' }} />;
                  }
                };

                const getHeaderColor = () => {
                  switch (type) {
                    case 'success': return 'var(--success, #10b981)';
                    case 'error': return 'var(--danger, #ef4444)';
                    case 'warning': return 'var(--warning, #f59e0b)';
                    default: return 'var(--accent-color, #3b82f6)';
                  }
                };

                return (
                  <>
                    {getIcon()}
                    <h3 style={{
                      fontFamily: 'var(--font-family-title)',
                      fontSize: '20px',
                      fontWeight: '800',
                      color: getHeaderColor(),
                      marginBottom: '12px',
                      textTransform: 'uppercase',
                      letterSpacing: '0.05em'
                    }}>
                      {type === 'success' ? 'Success' : type === 'error' ? 'Error' : type === 'warning' ? 'Alert' : 'Notification'}
                    </h3>
                    <div style={{
                      fontSize: '14.5px',
                      color: 'var(--text-main)',
                      lineHeight: '1.6',
                      marginBottom: '24px',
                      fontWeight: '500',
                      textAlign: 'center'
                    }}>
                      {lines.map((line, idx) => (
                        <p key={idx} style={{ margin: '4px 0' }}>{line}</p>
                      ))}
                    </div>
                  </>
                );
              })()}
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setCustomAlert(null)}
                style={{
                  minWidth: '120px',
                  borderRadius: '20px',
                  padding: '10px 24px',
                  boxShadow: 'var(--shadow-md)',
                  fontSize: '14px',
                  fontWeight: '700'
                }}
              >
                OK
              </button>
            </div>
          </div>
        </div>
      )}

      {/* DSA Global Fast Search Modal (Ctrl+K) */}
      <FastSearchModal
        isOpen={isSearchOpen}
        onClose={() => setIsSearchOpen(false)}
        onNavigate={(tab, params) => {
          setActiveTab(tab);
        }}
      />

      {/* Non-intrusive New Deployment Notification (shown when waiting on unsaved work or retry cap) */}
      {deploymentState.updateAvailable && !dismissedUpdateBanner && (
        <div
          role="status"
          aria-live="polite"
          style={{
            position: 'fixed',
            bottom: '18px',
            right: '18px',
            zIndex: 99999,
            maxWidth: '380px',
            background: 'linear-gradient(135deg, #0f172a 0%, #1e3a8a 100%)',
            color: '#ffffff',
            borderRadius: '12px',
            padding: '12px 14px',
            boxShadow: '0 12px 30px rgba(15, 23, 42, 0.35)',
            border: '1px solid rgba(147, 197, 253, 0.35)',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            fontSize: '12.5px'
          }}
        >
          <div style={{ flex: 1, minWidth: 0 }}>
            <div style={{ fontWeight: '800', marginBottom: '2px' }}>
              New version available
            </div>
            <div style={{ fontSize: '11.5px', color: '#dbeafe', lineHeight: 1.35 }}>
              {deploymentState.activeTxCount > 0
                ? `Waiting for ${deploymentState.activeTxCount} active save/API transaction to finish...`
                : deploymentState.hasUnsaved
                  ? 'Finish your current form work, or click Update now.'
                  : 'Ready to load the latest version.'}
            </div>
          </div>
          <button
            type="button"
            disabled={deploymentState.activeTxCount > 0}
            onClick={() => triggerSafeReload('manual_banner_click', { forceManual: true })}
            style={{
              padding: '6px 12px',
              borderRadius: '8px',
              border: 'none',
              background: deploymentState.activeTxCount > 0 ? '#64748b' : '#ffffff',
              color: deploymentState.activeTxCount > 0 ? '#e2e8f0' : '#1e3a8a',
              fontWeight: '800',
              fontSize: '11.5px',
              cursor: deploymentState.activeTxCount > 0 ? 'not-allowed' : 'pointer',
              whiteSpace: 'nowrap'
            }}
          >
            Update now
          </button>
          <button
            type="button"
            onClick={() => setDismissedUpdateBanner(true)}
            aria-label="Dismiss update notification"
            style={{
              background: 'none',
              border: 'none',
              color: '#cbd5e1',
              cursor: 'pointer',
              padding: '2px',
              display: 'flex'
            }}
          >
            <X size={15} />
          </button>
        </div>
      )}

      {/* Global Database Save Error Alert */}
      {dbSaveError && (
        <div
          role="alert"
          style={{
            position: 'fixed',
            top: '16px',
            left: '50%',
            transform: 'translateX(-50%)',
            zIndex: 10001,
            maxWidth: '520px',
            width: 'calc(100% - 32px)',
            background: '#fef2f2',
            border: '1.5px solid #fca5a5',
            color: '#991b1b',
            borderRadius: '12px',
            padding: '12px 16px',
            boxShadow: '0 14px 35px rgba(153, 27, 27, 0.22)',
            display: 'flex',
            alignItems: 'center',
            gap: '12px',
            fontSize: '13px',
            fontWeight: '700'
          }}
        >
          <AlertTriangle size={18} style={{ color: '#dc2626', flexShrink: 0 }} />
          <div style={{ flex: 1, minWidth: 0 }}>
            <div>{dbSaveError.message}</div>
            {dbSaveError.endpoint && (
              <div style={{ fontSize: '11px', color: '#b91c1c', fontWeight: '600', marginTop: '2px' }}>
                Endpoint: {dbSaveError.endpoint}
              </div>
            )}
          </div>
          <button
            type="button"
            onClick={() => setDbSaveError(null)}
            aria-label="Dismiss save error"
            style={{ background: 'none', border: 'none', color: '#991b1b', cursor: 'pointer', padding: '2px', display: 'flex' }}
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Global Database Saving Overlay (blocks accidental double-submit/navigation until DB confirms) */}
      {deploymentState.activeTxCount > 0 && (
        <div
          role="status"
          aria-live="assertive"
          style={{
            position: 'fixed',
            inset: 0,
            zIndex: 10000,
            background: 'rgba(7, 19, 48, 0.45)',
            backdropFilter: 'blur(3px)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            padding: '16px'
          }}
        >
          <div
            style={{
              background: '#ffffff',
              borderRadius: '14px',
              border: '1.5px solid #bfdbfe',
              boxShadow: '0 20px 50px rgba(7, 19, 48, 0.35)',
              padding: '22px 28px',
              maxWidth: '380px',
              width: '100%',
              display: 'flex',
              alignItems: 'center',
              gap: '16px'
            }}
          >
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '12px',
                background: 'linear-gradient(135deg, #071330 0%, #0b1d51 60%, #1e3a8a 100%)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                flexShrink: 0
              }}
            >
              <div
                style={{
                  width: '22px',
                  height: '22px',
                  border: '3px solid rgba(255, 255, 255, 0.25)',
                  borderTopColor: '#ffffff',
                  borderRadius: '50%',
                  animation: 'spin 0.75s linear infinite'
                }}
              />
            </div>
            <div style={{ minWidth: 0 }}>
              <div style={{ fontSize: '15px', fontWeight: '800', color: '#0b1d51', letterSpacing: '-0.01em' }}>
                Saving to Database...
              </div>
              <div style={{ fontSize: '12px', color: '#475569', marginTop: '3px', lineHeight: 1.4 }}>
                Please wait until confirmation completes. Do not refresh or close this tab.
              </div>
            </div>
          </div>
        </div>
      )}

    </div>
  );
}

