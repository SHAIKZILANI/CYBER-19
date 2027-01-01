export function isZapChildScan(scan) {
  const name = (scan?.scanName || '').trim().toLowerCase();
  return name === 'owasp zap' || name.startsWith('owasp zap - ');
}

export function isInformationalFinding(finding) {
  const severity = (finding?.severity || '').trim().toUpperCase();
  return severity === 'INFO' || severity === 'INFORMATIONAL';
}

function getScanTimestamp(scan) {
  const raw = scan?.endTime || scan?.startTime;
  if (!raw) return null;
  const parsed = new Date(raw);
  return Number.isNaN(parsed.getTime()) ? null : parsed;
}

export function findLatestCompletedScan(scans = []) {
  const completed = scans.filter(
    scan => scan && scan.status === 'COMPLETED' && !isZapChildScan(scan)
  );
  if (completed.length === 0) return null;

  return completed.reduce((best, current) => {
    const bestTime = getScanTimestamp(best)?.getTime() ?? -Infinity;
    const currentTime = getScanTimestamp(current)?.getTime() ?? -Infinity;
    if (currentTime > bestTime) return current;
    if (currentTime === bestTime && (current.id || 0) > (best.id || 0)) return current;
    return best;
  });
}

export function getLatestCompletedScansByTarget(scans = []) {
  const byTarget = new Map();
  scans.forEach(scan => {
    if (!scan || scan.status !== 'COMPLETED' || isZapChildScan(scan)) return;
    if (scan.targetId === null || scan.targetId === undefined) return;
    const existing = byTarget.get(scan.targetId);
    if (!existing) {
      byTarget.set(scan.targetId, scan);
      return;
    }
    const existingTime = getScanTimestamp(existing)?.getTime() ?? -Infinity;
    const candidateTime = getScanTimestamp(scan)?.getTime() ?? -Infinity;
    if (candidateTime > existingTime || (candidateTime === existingTime && (scan.id || 0) > (existing.id || 0))) {
      byTarget.set(scan.targetId, scan);
    }
  });
  return Array.from(byTarget.values());
}

export function countCompletedScansThisMonth(scans = [], now = new Date()) {
  const year = now.getFullYear();
  const month = now.getMonth();
  return scans.filter(scan => {
    if (!scan || scan.status !== 'COMPLETED' || isZapChildScan(scan)) return false;
    const ts = getScanTimestamp(scan);
    if (!ts) return false;
    return ts.getFullYear() === year && ts.getMonth() === month;
  }).length;
}

function normalizeEndpoint(rawUrl) {
  if (!rawUrl || typeof rawUrl !== 'string') return '';
  const trimmed = rawUrl.trim();
  if (!trimmed) return '';
  try {
    const parsed = new URL(trimmed);
    const path = parsed.pathname.replace(/\/+$/, '') || '/';
    return `${parsed.host.toLowerCase()}${path}`.toLowerCase();
  } catch {
    return trimmed.split('?')[0].split('#')[0].replace(/\/+$/, '').toLowerCase();
  }
}

export function getUniqueFindingKey(finding, targetId) {
  const type = (finding?.vulnerabilityType || 'UNKNOWN').trim().toUpperCase();
  const source = (finding?.source || '').trim().toUpperCase();
  if (source === 'OWASP_ZAP') {
    return `${targetId}|ZAP|${type}`;
  }
  const endpoint = normalizeEndpoint(finding?.endpointUrl);
  const param = (finding?.parameter || '').trim().toLowerCase();
  return `${targetId}|${type}|${endpoint}|${param}`;
}

export function formatLocalDayKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function buildTrendData(riskFindings = [], now = new Date()) {
  const dayNames = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const today = new Date(now);
  today.setHours(0, 0, 0, 0);

  return Array.from({ length: 7 }, (_, i) => {
    const d = new Date(today);
    d.setDate(today.getDate() - (6 - i));
    const dayKey = formatLocalDayKey(d);
    const day = dayNames[d.getDay()];
    const isToday = i === 6;

    const bucket = { critical: 0, high: 0, medium: 0, low: 0 };
    riskFindings.forEach(v => {
      const ts = v.detectedAt || v.evidenceTimestamp;
      if (!ts) return;
      const parsed = new Date(ts);
      if (Number.isNaN(parsed.getTime())) return;
      if (formatLocalDayKey(parsed) !== dayKey) return;
      const sev = (v.severity || '').toUpperCase();
      if (sev === 'CRITICAL') bucket.critical++;
      else if (sev === 'HIGH') bucket.high++;
      else if (sev === 'MEDIUM') bucket.medium++;
      else if (sev === 'LOW') bucket.low++;
    });

    return {
      day,
      dayKey,
      displayLabel: isToday ? `${day} (Today)` : day,
      isToday,
      ...bucket
    };
  });
}

export function computeDashboardMetrics({
  targets = [],
  scans = [],
  vulnerabilities = [],
  metrics = {},
  now = new Date()
} = {}) {
  const latestScans = getLatestCompletedScansByTarget(scans);
  const targetByScanId = new Map();
  latestScans.forEach(scan => {
    targetByScanId.set(scan.id, scan.targetId);
  });

  const seenKeys = new Set();
  const uniqueFindings = [];
  vulnerabilities.forEach(finding => {
    if (!finding || !targetByScanId.has(finding.scanId)) return;
    const targetId = targetByScanId.get(finding.scanId);
    const key = getUniqueFindingKey(finding, targetId);
    if (seenKeys.has(key)) return;
    seenKeys.add(key);
    uniqueFindings.push(finding);
  });

  const riskFindings = uniqueFindings.filter(f => !isInformationalFinding(f));
  const informationalCount = uniqueFindings.length - riskFindings.length;

  const criticalCount = riskFindings.filter(v => (v.severity || '').toUpperCase() === 'CRITICAL').length;
  const highCount = riskFindings.filter(v => (v.severity || '').toUpperCase() === 'HIGH').length;
  const mediumCount = riskFindings.filter(v => (v.severity || '').toUpperCase() === 'MEDIUM').length;
  const lowCount = riskFindings.filter(v => (v.severity || '').toUpperCase() === 'LOW').length;

  const hasCompletedScan = latestScans.length > 0;
  const postureScore = hasCompletedScan
    ? Math.max(0, Math.min(100, 100 - (criticalCount * 12 + highCount * 6 + mediumCount * 2 + lowCount * 1)))
    : null;
  const postureStatus = postureScore === null
    ? 'No Data'
    : (postureScore >= 70 ? 'Good' : (postureScore >= 50 ? 'Moderate' : 'At Risk'));

  const coveragePercentage = metrics.detectionCoveragePercentage !== undefined && metrics.detectionCoveragePercentage !== null
    ? `${Number(metrics.detectionCoveragePercentage).toFixed(1)}%`
    : 'N/A';

  return {
    activeTargetsCount: targets.length,
    scansCompletedThisMonth: countCompletedScansThisMonth(scans, now),
    latestScansCount: latestScans.length,
    uniqueFindings,
    riskFindings,
    vulnerabilitiesCount: riskFindings.length,
    informationalCount,
    criticalCount,
    highCount,
    mediumCount,
    lowCount,
    postureScore,
    postureStatus,
    coveragePercentage
  };
}
