import React, { useState } from 'react';
import {
  BarChart3,
  FileSpreadsheet,
  Calculator,
  Activity,
  Calendar,
  Tag,
  History,
  Layers,
  FolderKanban,
  ArrowLeft,
  ArrowRight
} from 'lucide-react';
import ReportsHistorySection from './reports/ReportsHistorySection';
import MovementReportSection from './reports/MovementReportSection';
import LotCostingReportSection from './reports/LotCostingReportSection';
import DailyActivityReportSection from './reports/DailyActivityReportSection';
import CalendarReportSection from './reports/CalendarReportSection';
import ItemCodeReportSection from './reports/ItemCodeReportSection';
import ProductionHistoryReportSection from './reports/ProductionHistoryReportSection';
import CombinedTransactionsReportSection from './reports/CombinedTransactionsReportSection';

const REPORT_SECTIONS = [
  {
    id: 'reports_history',
    label: 'Report & History',
    description: 'Daily fabric/accessories issue & audit logs',
    icon: BarChart3,
    accent: '#1d4ed8',
    bg: '#eff6ff'
  },
  {
    id: 'movement_register',
    label: 'Movement Report',
    description: 'All issued & added material register',
    icon: FileSpreadsheet,
    accent: '#0f766e',
    bg: '#f0fdfa'
  },
  {
    id: 'lot_costing',
    label: 'Lot Material Costing',
    description: 'Lot-wise costing & valuation breakdown',
    icon: Calculator,
    accent: '#7c3aed',
    bg: '#f5f3ff'
  },
  {
    id: 'daily_analytics',
    label: 'Daily Activity Analytics',
    description: 'Day-wise production & store activity',
    icon: Activity,
    accent: '#0369a1',
    bg: '#f0f9ff'
  },
  {
    id: 'calendar_report',
    label: 'Daily / Weekly Calendar',
    description: 'Calendar view of store & cutting events',
    icon: Calendar,
    accent: '#b45309',
    bg: '#fffbeb'
  },
  {
    id: 'item_code_report',
    label: 'Item Code Report',
    description: 'Item-code-wise stock & movement summary',
    icon: Tag,
    accent: '#4338ca',
    bg: '#eef2ff'
  },
  {
    id: 'production_history',
    label: 'Production Work History',
    description: 'Pipeline & chronological lot work history',
    icon: History,
    accent: '#be123c',
    bg: '#fff1f2'
  },
  {
    id: 'combined_hub',
    label: 'Combine RGP, PO & Scans',
    description: 'Unified RGP, PO & barcode scan report',
    icon: Layers,
    accent: '#15803d',
    bg: '#f0fdf4'
  }
];

export default function ReportsHubView({
  pos = [],
  designs = [],
  materials = [],
  issueLogs = [],
  currencySymbol = '₹',
  currentUser = null,
  initialLotNo = '',
  onNavigateToMaterialIssue = null,
  onNavigateToElasticIssue = null,
  onNavigateToDesign = null,
  onRedirectToTab = null
}) {
  const [activeReport, setActiveReport] = useState(null);

  const currentMeta = REPORT_SECTIONS.find(s => s.id === activeReport) || null;

  const renderActiveReport = () => {
    switch (activeReport) {
      case 'reports_history':
        return (
          <ReportsHistorySection
            pos={pos}
            designs={designs}
            issueLogs={issueLogs}
            currencySymbol={currencySymbol}
            currentUser={currentUser}
            onNavigateToMaterialIssue={onNavigateToMaterialIssue}
            onNavigateToElasticIssue={onNavigateToElasticIssue}
            onNavigateToDesign={onNavigateToDesign}
            onRedirectToTab={onRedirectToTab}
          />
        );
      case 'movement_register':
        return (
          <MovementReportSection
            currencySymbol={currencySymbol}
            currentUser={currentUser}
            materials={materials}
            designs={designs}
            issueLogs={issueLogs}
            onNavigateToLot={onNavigateToMaterialIssue}
          />
        );
      case 'lot_costing':
        return (
          <LotCostingReportSection
            currencySymbol={currencySymbol}
            currentUser={currentUser}
            initialLotNo={initialLotNo}
            onNavigateToDesign={onNavigateToDesign}
            onNavigateToMaterialIssue={onNavigateToMaterialIssue}
          />
        );
      case 'daily_analytics':
        return (
          <DailyActivityReportSection
            materials={materials}
            designs={designs}
            issueLogs={issueLogs}
            pos={pos}
            currencySymbol={currencySymbol}
            onSelectLot={onNavigateToMaterialIssue}
          />
        );
      case 'calendar_report':
        return (
          <CalendarReportSection
            issueLogs={issueLogs}
            pos={pos}
            designs={designs}
            currencySymbol={currencySymbol}
            onSelectLot={onNavigateToMaterialIssue}
          />
        );
      case 'item_code_report':
        return (
          <ItemCodeReportSection
            materials={materials}
            issueLogs={issueLogs}
            currencySymbol={currencySymbol}
          />
        );
      case 'production_history':
        return (
          <ProductionHistoryReportSection
            designs={designs}
            currencySymbol={currencySymbol}
            currentUser={currentUser}
          />
        );
      case 'combined_hub':
        return (
          <CombinedTransactionsReportSection
            currentUser={currentUser}
            currencySymbol={currencySymbol}
          />
        );
      default:
        return null;
    }
  };

  // ── 1. REPORTS DASHBOARD (CARD GRID) ───────────────────────────────────────
  if (!activeReport) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', gap: '18px' }}>
        <div style={{
          background: '#ffffff',
          border: '1px solid #e2e8f0',
          borderRadius: '12px',
          padding: '18px 20px',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          flexWrap: 'wrap',
          gap: '12px',
          boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)'
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '12px' }}>
            <div style={{
              width: '40px',
              height: '40px',
              borderRadius: '10px',
              background: '#eff6ff',
              color: '#1d4ed8',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <FolderKanban size={20} />
            </div>
            <div>
              <h2 style={{ margin: 0, fontSize: '17px', fontWeight: 800, color: '#0f172a' }}>
                Reports Dashboard
              </h2>
              <p style={{ margin: '2px 0 0 0', fontSize: '12.5px', color: '#64748b' }}>
                Select any report card below to open its dedicated view.
              </p>
            </div>
          </div>
          <span style={{
            fontSize: '12px',
            fontWeight: 700,
            color: '#475569',
            background: '#f8fafc',
            border: '1px solid #e2e8f0',
            padding: '5px 12px',
            borderRadius: '999px'
          }}>
            {REPORT_SECTIONS.length} Reports Available
          </span>
        </div>

        <div style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fill, minmax(270px, 1fr))',
          gap: '16px'
        }}>
          {REPORT_SECTIONS.map((sec) => {
            const Icon = sec.icon;
            return (
              <button
                key={sec.id}
                type="button"
                onClick={() => setActiveReport(sec.id)}
                style={{
                  textAlign: 'left',
                  background: '#ffffff',
                  border: '1px solid #e2e8f0',
                  borderRadius: '12px',
                  padding: '18px',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '14px',
                  boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)',
                  transition: 'transform 0.15s ease, box-shadow 0.15s ease, border-color 0.15s ease'
                }}
                onMouseEnter={(e) => {
                  e.currentTarget.style.transform = 'translateY(-2px)';
                  e.currentTarget.style.boxShadow = '0 8px 20px rgba(15, 23, 42, 0.08)';
                  e.currentTarget.style.borderColor = sec.accent;
                }}
                onMouseLeave={(e) => {
                  e.currentTarget.style.transform = 'translateY(0)';
                  e.currentTarget.style.boxShadow = '0 1px 3px rgba(15, 23, 42, 0.04)';
                  e.currentTarget.style.borderColor = '#e2e8f0';
                }}
              >
                <div style={{ display: 'flex', alignItems: 'flex-start', gap: '12px' }}>
                  <div style={{
                    width: '42px',
                    height: '42px',
                    borderRadius: '10px',
                    background: sec.bg,
                    color: sec.accent,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0
                  }}>
                    <Icon size={20} />
                  </div>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '14.5px', fontWeight: 800, color: '#0f172a', marginBottom: '4px' }}>
                      {sec.label}
                    </div>
                    <div style={{ fontSize: '12.5px', color: '#64748b', lineHeight: 1.45 }}>
                      {sec.description}
                    </div>
                  </div>
                </div>

                <div style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  paddingTop: '10px',
                  borderTop: '1px solid #f1f5f9',
                  fontSize: '12px',
                  fontWeight: 700,
                  color: sec.accent
                }}>
                  <span>Open Report</span>
                  <ArrowRight size={15} />
                </div>
              </button>
            );
          })}
        </div>
      </div>
    );
  }

  // ── 2. SELECTED REPORT VIEW WITH BACK TO DASHBOARD BAR ─────────────────────
  const ActiveIcon = currentMeta?.icon || FolderKanban;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
      <div style={{
        background: '#ffffff',
        border: '1px solid #e2e8f0',
        borderRadius: '12px',
        padding: '12px 16px',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'space-between',
        flexWrap: 'wrap',
        gap: '12px',
        boxShadow: '0 1px 3px rgba(15, 23, 42, 0.04)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '12px', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setActiveReport(null)}
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: '6px',
              padding: '7px 12px',
              borderRadius: '8px',
              border: '1px solid #cbd5e1',
              background: '#f8fafc',
              color: '#0f172a',
              fontSize: '12.5px',
              fontWeight: 700,
              cursor: 'pointer'
            }}
          >
            <ArrowLeft size={15} />
            <span>Back to Reports Dashboard</span>
          </button>

          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <div style={{
              width: '30px',
              height: '30px',
              borderRadius: '8px',
              background: currentMeta?.bg || '#eff6ff',
              color: currentMeta?.accent || '#1d4ed8',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center'
            }}>
              <ActiveIcon size={16} />
            </div>
            <div>
              <div style={{ fontSize: '14px', fontWeight: 800, color: '#0f172a' }}>
                {currentMeta?.label}
              </div>
              <div style={{ fontSize: '11.5px', color: '#64748b' }}>
                {currentMeta?.description}
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Isolated Active Report Component */}
      <div style={{ width: '100%', minWidth: 0 }}>
        {renderActiveReport()}
      </div>
    </div>
  );
}
