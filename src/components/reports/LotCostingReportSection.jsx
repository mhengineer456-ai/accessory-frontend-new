import React, { Suspense, lazy } from 'react';
import ErrorBoundary from '../ErrorBoundary';

const LotCostingView = lazy(() => import('../LotCostingView'));

export default function LotCostingReportSection({
  currencySymbol = '₹',
  currentUser = null,
  initialLotNo = '',
  onNavigateToDesign = null,
  onNavigateToMaterialIssue = null
}) {
  return (
    <ErrorBoundary>
      <Suspense fallback={<div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>Loading Lot Material Costing...</div>}>
        <LotCostingView
          currencySymbol={currencySymbol}
          currentUser={currentUser}
          initialLotNo={initialLotNo}
          onNavigateToDesign={onNavigateToDesign}
          onNavigateToMaterialIssue={onNavigateToMaterialIssue}
        />
      </Suspense>
    </ErrorBoundary>
  );
}
