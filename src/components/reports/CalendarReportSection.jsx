import React, { Suspense, lazy } from 'react';
import ErrorBoundary from '../ErrorBoundary';

const DailyWeeklyCalendarReport = lazy(() => import('../DailyWeeklyCalendarReport'));

export default function CalendarReportSection({
  issueLogs = [],
  pos = [],
  designs = [],
  currencySymbol = '₹',
  onSelectLot = null
}) {
  return (
    <ErrorBoundary>
      <Suspense fallback={<div style={{ padding: '40px', textAlign: 'center', color: '#64748b' }}>Loading Daily / Weekly Calendar...</div>}>
        <DailyWeeklyCalendarReport
          issueLogs={issueLogs}
          pos={pos}
          designs={designs}
          currencySymbol={currencySymbol}
          onSelectLot={onSelectLot}
          embeddedIn="reports_hub"
        />
      </Suspense>
    </ErrorBoundary>
  );
}
