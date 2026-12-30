import React, { Suspense, lazy } from 'react';
import ErrorBoundary from '../ErrorBoundary';

const ReportsHistoryView = lazy(() => import('../ReportsHistoryView'));

export default function ReportsHistorySection({
  pos = [],
  designs = [],
  issueLogs = [],
  currencySymbol = '₹',
  currentUser = null,
  onNavigateToMaterialIssue = null,
  onNavigateToElasticIssue = null,
  onNavigateToDesign = null,
  onRedirectToTab = null
}) {
  return (
    <ErrorBoundary>
      <Suspense fallback={<div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>Loading Report &amp; History...</div>}>
        <ReportsHistoryView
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
      </Suspense>
    </ErrorBoundary>
  );
}
