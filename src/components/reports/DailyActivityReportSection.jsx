import React, { Suspense, lazy } from 'react';
import ErrorBoundary from '../ErrorBoundary';

const DailyActivityAnalyticsReport = lazy(() => import('../DailyActivityAnalyticsReport'));

export default function DailyActivityReportSection({
  materials = [],
  designs = [],
  issueLogs = [],
  pos = [],
  currencySymbol = '₹',
  onSelectLot = null
}) {
  return (
    <ErrorBoundary>
      <Suspense fallback={<div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>Loading Daily Activity Analytics...</div>}>
        <DailyActivityAnalyticsReport
          materials={materials}
          designs={designs}
          issueLogs={issueLogs}
          pos={pos}
          currencySymbol={currencySymbol}
          onSelectLot={onSelectLot}
        />
      </Suspense>
    </ErrorBoundary>
  );
}
