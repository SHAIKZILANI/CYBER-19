import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildTrendData,
  computeDashboardMetrics,
  countCompletedScansThisMonth,
  findLatestCompletedScan,
  formatLocalDayKey,
  getLatestCompletedScansByTarget,
  isInformationalFinding,
  isZapChildScan
} from './dashboardMetrics.js';

test('isZapChildScan excludes OWASP ZAP baseline child scans', () => {
  assert.equal(isZapChildScan({ scanName: 'OWASP ZAP' }), true);
  assert.equal(isZapChildScan({ scanName: 'OWASP ZAP - Juice Shop' }), true);
  assert.equal(isZapChildScan({ scanName: 'JuiceShop-Scan-1' }), false);
});

test('findLatestCompletedScan ignores failed, in-progress, and ZAP child scans', () => {
  const scans = [
    { id: 1, targetId: 10, scanName: 'Scan-1', status: 'COMPLETED', endTime: '2027-01-01T10:00:00Z' },
    { id: 2, targetId: 10, scanName: 'OWASP ZAP - Target', status: 'COMPLETED', endTime: '2027-01-01T10:05:00Z' },
    { id: 3, targetId: 10, scanName: 'Scan-2', status: 'FAILED', endTime: '2027-01-01T10:10:00Z' },
    { id: 4, targetId: 10, scanName: 'Scan-3', status: 'DISCOVERING', startTime: '2027-01-01T10:15:00Z' }
  ];
  assert.equal(findLatestCompletedScan(scans)?.id, 1);
  assert.equal(findLatestCompletedScan([scans[2], scans[3]]), null);
});

test('countCompletedScansThisMonth matches calendar month and excludes ZAP and failed scans', () => {
  const now = new Date('2027-01-15T12:00:00Z');
  const scans = [
    { id: 1, scanName: 'PrevMonth', status: 'COMPLETED', endTime: '2026-12-31T10:00:00Z' },
    { id: 2, scanName: 'ThisMonth-1', status: 'COMPLETED', endTime: '2027-01-02T10:00:00Z' },
    { id: 3, scanName: 'ThisMonth-2', status: 'COMPLETED', startTime: '2027-01-05T10:00:00Z' },
    { id: 4, scanName: 'OWASP ZAP - Lab', status: 'COMPLETED', endTime: '2027-01-05T10:05:00Z' },
    { id: 5, scanName: 'FailedThisMonth', status: 'FAILED', endTime: '2027-01-06T10:00:00Z' },
    { id: 6, scanName: 'NoTimestamp', status: 'COMPLETED' }
  ];
  assert.equal(countCompletedScansThisMonth(scans, now), 2);
});

test('computeDashboardMetrics deduplicates findings per target latest completed scan and excludes INFO from risk', () => {
  const now = new Date('2027-01-15T12:00:00Z');
  const targets = [{ id: 10, name: 'App A' }, { id: 20, name: 'App B' }];
  const scans = [
    { id: 1, targetId: 10, scanName: 'AppA-Old', status: 'COMPLETED', endTime: '2026-12-20T10:00:00Z' },
    { id: 2, targetId: 10, scanName: 'AppA-Latest', status: 'COMPLETED', endTime: '2027-01-10T10:00:00Z' },
    { id: 3, targetId: 10, scanName: 'OWASP ZAP - App A', status: 'COMPLETED', endTime: '2027-01-10T10:05:00Z' },
    { id: 4, targetId: 10, scanName: 'AppA-Failed', status: 'FAILED', endTime: '2027-01-11T10:00:00Z' },
    { id: 5, targetId: 20, scanName: 'AppB-Latest', status: 'COMPLETED', endTime: '2027-01-12T10:00:00Z' }
  ];
  const vulnerabilities = [
    // Superseded old scan finding (must NOT be counted)
    { id: 1, scanId: 1, vulnerabilityType: 'SQL_INJECTION', endpointUrl: 'http://a/old', parameter: 'id', severity: 'CRITICAL', source: 'CUSTOM_CHECK' },
    // Repeated ZAP child scan findings (must NOT be counted)
    { id: 2, scanId: 3, vulnerabilityType: 'MISSING_CSP', endpointUrl: 'http://a/1.js', parameter: 'CSP', severity: 'MEDIUM', source: 'OWASP_ZAP' },
    { id: 3, scanId: 3, vulnerabilityType: 'MISSING_CSP', endpointUrl: 'http://a/2.js', parameter: 'CSP', severity: 'MEDIUM', source: 'OWASP_ZAP' },
    // Latest completed scan for App A: duplicate custom finding should count once
    { id: 4, scanId: 2, vulnerabilityType: 'SQL_INJECTION', endpointUrl: 'http://a/login?x=1', parameter: 'email', severity: 'HIGH', source: 'CUSTOM_CHECK' },
    { id: 5, scanId: 2, vulnerabilityType: 'SQL_INJECTION', endpointUrl: 'http://a/login/', parameter: 'EMAIL', severity: 'HIGH', source: 'CUSTOM_CHECK' },
    // Repeated ZAP alerts attached directly to main scan should collapse to 1 per rule
    { id: 6, scanId: 2, vulnerabilityType: 'MISSING_CSP', endpointUrl: 'http://a/main.js', parameter: 'CSP', severity: 'MEDIUM', source: 'OWASP_ZAP' },
    { id: 7, scanId: 2, vulnerabilityType: 'MISSING_CSP', endpointUrl: 'http://a/vendor.js', parameter: 'CSP', severity: 'MEDIUM', source: 'OWASP_ZAP' },
    // Informational item excluded from risk and posture penalty
    { id: 8, scanId: 2, vulnerabilityType: 'MODERN_WEB_APPLICATION', endpointUrl: 'http://a/', parameter: null, severity: 'INFO', source: 'CUSTOM_CHECK' },
    // Distinct finding on App B latest scan
    { id: 9, scanId: 5, vulnerabilityType: 'XSS', endpointUrl: 'http://b/search', parameter: 'q', severity: 'LOW', source: 'CUSTOM_CHECK' },
    // Informational item with INFORMATIONAL spelling
    { id: 10, scanId: 5, vulnerabilityType: 'TECH_NOTE', endpointUrl: 'http://b/', parameter: null, severity: 'INFORMATIONAL', source: 'CUSTOM_CHECK' }
  ];

  const result = computeDashboardMetrics({
    targets,
    scans,
    vulnerabilities,
    metrics: { detectionCoveragePercentage: 75 },
    now
  });

  assert.equal(getLatestCompletedScansByTarget(scans).length, 2);
  assert.equal(result.activeTargetsCount, 2);
  assert.equal(result.scansCompletedThisMonth, 2);
  assert.equal(result.vulnerabilitiesCount, 3); // HIGH SQLi + MEDIUM CSP + LOW XSS
  assert.equal(result.informationalCount, 2);
  assert.equal(result.criticalCount, 0);
  assert.equal(result.highCount, 1);
  assert.equal(result.mediumCount, 1);
  assert.equal(result.lowCount, 1);
  // 100 - (0*12 + 1*6 + 1*2 + 1*1) = 91
  assert.equal(result.postureScore, 91);
  assert.equal(result.postureStatus, 'Good');
  assert.equal(result.coveragePercentage, '75.0%');
  assert.equal(isInformationalFinding({ severity: 'INFO' }), true);
  assert.equal(isInformationalFinding({ severity: 'LOW' }), false);
});

test('computeDashboardMetrics returns No Data when only failed scans exist', () => {
  const result = computeDashboardMetrics({
    targets: [{ id: 10, name: 'App A' }],
    scans: [{ id: 1, targetId: 10, scanName: 'Fail-1', status: 'FAILED', endTime: '2027-01-10T10:00:00Z' }],
    vulnerabilities: [],
    metrics: {}
  });
  assert.equal(result.postureScore, null);
  assert.equal(result.postureStatus, 'No Data');
  assert.equal(result.vulnerabilitiesCount, 0);
  assert.equal(result.scansCompletedThisMonth, 0);
  assert.equal(result.coveragePercentage, 'N/A');
});

test('buildTrendData buckets findings by local calendar date without UTC shifting', () => {
  const now = new Date('2027-01-01T17:58:00');
  const findings = [
    { id: 1, severity: 'CRITICAL', detectedAt: '2026-12-28T19:01:43.427186' },
    { id: 2, severity: 'HIGH', detectedAt: '2027-01-01T00:10:00.000000' },
    { id: 3, severity: 'HIGH', detectedAt: '2027-01-01T12:23:07.928721' },
    { id: 4, severity: 'HIGH', detectedAt: '2027-01-01T12:23:14.577647' },
    { id: 5, severity: 'MEDIUM', detectedAt: '2027-01-01T12:23:07.795745' },
    { id: 6, severity: 'LOW', detectedAt: '2027-01-01T12:23:14.543760' }
  ];

  const trend = buildTrendData(findings, now);
  assert.equal(trend.length, 7);
  assert.equal(trend[0].dayKey, formatLocalDayKey(new Date('2026-12-26T12:00:00')));
  assert.equal(trend[2].dayKey, '2026-12-28');
  assert.equal(trend[2].critical, 1);
  assert.equal(trend[6].dayKey, '2027-01-01');
  assert.equal(trend[6].isToday, true);
  assert.equal(trend[6].high, 3);
  assert.equal(trend[6].medium, 1);
  assert.equal(trend[6].low, 1);
});

test('UTC timestamps with trailing Z are interpreted consistently across month and day boundaries', () => {
  // 2026-12-31T19:00:00Z is 2027-01-01 00:30:00 in Asia/Kolkata (+05:30).
  const utcCrossBoundary = '2026-12-31T19:00:00Z';
  const expectedDate = new Date(utcCrossBoundary);
  const now = new Date('2027-01-01T12:00:00Z');

  const expectedMonthCount = (
    expectedDate.getFullYear() === now.getFullYear() &&
    expectedDate.getMonth() === now.getMonth()
  ) ? 1 : 0;
  assert.equal(
    countCompletedScansThisMonth([
      { id: 10, targetId: 1, scanName: 'Cross-boundary scan', status: 'COMPLETED', endTime: utcCrossBoundary }
    ], now),
    expectedMonthCount
  );

  const expectedDayKey = formatLocalDayKey(expectedDate);
  const trend = buildTrendData([{ id: 10, severity: 'HIGH', detectedAt: utcCrossBoundary }], now);
  const matchingBuckets = trend.filter(bucket => bucket.high > 0).map(bucket => bucket.dayKey);
  assert.deepEqual(matchingBuckets, [expectedDayKey]);
});
