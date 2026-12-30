import React, { Suspense, lazy } from 'react';
import ErrorBoundary from '../ErrorBoundary';

const AllIssuedAndAddedReport = lazy(() => import('../AllIssuedAndAddedReport'));

export default function MovementReportSection({
  currencySymbol = '₹',
  currentUser = null,
  materials = [],
  designs = [],
  issueLogs = [],
  onNavigateToLot = null
}) {
  return (
    <ErrorBoundary>
      <Suspense fallback={<div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>Loading Movement Report...</div>}>
        <AllIssuedAndAddedReport
          currencySymbol={currencySymbol}
          currentUser={currentUser}
          materials={materials}
          designs={designs}
          issueLogs={issueLogs}
          onNavigateToLot={onNavigateToLot}
        />
      </Suspense>
    </ErrorBoundary>
  );
}
