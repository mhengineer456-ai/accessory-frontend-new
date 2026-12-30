import React, { Suspense, lazy } from 'react';
import ErrorBoundary from '../ErrorBoundary';

const CombinedTransactionsHubView = lazy(() => import('../CombinedTransactionsHubView'));

export default function CombinedTransactionsReportSection({
  currentUser = null,
  currencySymbol = '₹'
}) {
  return (
    <ErrorBoundary>
      <Suspense fallback={<div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>Loading Combine RGP, PO &amp; Scans...</div>}>
        <CombinedTransactionsHubView
          currentUser={currentUser}
          currencySymbol={currencySymbol}
        />
      </Suspense>
    </ErrorBoundary>
  );
}
