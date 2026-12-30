import React, { Suspense, lazy } from 'react';
import ErrorBoundary from '../ErrorBoundary';

const HistoryView = lazy(() => import('../HistoryView'));

export default function ProductionHistoryReportSection({
  designs = [],
  currencySymbol = '₹',
  currentUser = null
}) {
  return (
    <ErrorBoundary>
      <Suspense fallback={<div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>Loading Production Work History...</div>}>
        <HistoryView
          designs={designs}
          currencySymbol={currencySymbol}
          currentUser={currentUser}
        />
      </Suspense>
    </ErrorBoundary>
  );
}
