import React, { Suspense, lazy } from 'react';
import ErrorBoundary from '../ErrorBoundary';

const ItemCodeReportView = lazy(() => import('../ItemCodeReportView'));

export default function ItemCodeReportSection({
  materials = [],
  issueLogs = [],
  currencySymbol = '₹'
}) {
  return (
    <ErrorBoundary>
      <Suspense fallback={<div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>Loading Item Code Report...</div>}>
        <ItemCodeReportView
          materials={materials}
          issueLogs={issueLogs}
          currencySymbol={currencySymbol}
        />
      </Suspense>
    </ErrorBoundary>
  );
}
