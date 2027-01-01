import React, { useState, useEffect, useRef } from 'react';
import Sidebar from './components/Sidebar';
import TopHeader from './components/TopHeader';
import DashboardView from './components/DashboardView';
import TargetApplicationsView from './components/TargetApplicationsView';
import NewScanView from './components/NewScanView';
import LiveScanModal from './components/LiveScanModal';
import VulnerabilityFindingsView from './components/VulnerabilityFindingsView';
import ScanHistoryView from './components/ScanHistoryView';
import EvaluationMetricsView from './components/EvaluationMetricsView';
import ResearchReportsView from './components/ResearchReportsView';
import SecurityAssessmentReportView from './components/SecurityAssessmentReportView';
import SettingsView from './components/SettingsView';
import TeamMembersView from './components/TeamMembersView';
import LoginView from './components/LoginView';
import ScanAnyUrlView from './components/ScanAnyUrlView';
import { apiFetch, readApiError, setActiveTeamId, setUnauthorizedHandler } from './api';
import { findLatestCompletedScan } from './utils/dashboardMetrics';

const ACTIVE_TEAM_STORAGE_KEY = 'cyber19_active_team_id';

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState(null);
  const [sessionMessage, setSessionMessage] = useState('');
  const [logoutError, setLogoutError] = useState('');
  const [appError, setAppError] = useState('');
  const [activeTab, setActiveTab] = useState('dashboard');
  const [selectedScanId, setSelectedScanId] = useState(null);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [activeLiveScan, setActiveLiveScan] = useState(null);
  const [backendOnline, setBackendOnline] = useState(true);

  // Team state
  const [teams, setTeams] = useState([]);
  const [selectedTeamId, setSelectedTeamId] = useState(null);
  const refreshGenerationRef = useRef(0);

  // Targets state
  const [targets, setTargets] = useState([]);

  // Research metrics state
  const [metrics, setMetrics] = useState({});

  // Test cases ground truth state
  const [testCases, setTestCases] = useState([]);

  // Scans history state
  const [scans, setScans] = useState([]);

  // Vulnerabilities telemetry state
  const [vulnerabilities, setVulnerabilities] = useState([]);

  const activeTeam = teams.find(t => t.id === selectedTeamId) || null;
  const teamKey = selectedTeamId ?? 'none';

  const clearTeamData = () => {
    setTargets([]);
    setMetrics({});
    setTestCases([]);
    setScans([]);
    setVulnerabilities([]);
    setSelectedScanId(null);
    setActiveLiveScan(null);
    setAppError('');
  };

  const clearAppState = () => {
    refreshGenerationRef.current += 1;
    setActiveTeamId(null);
    try {
      window.localStorage.removeItem(ACTIVE_TEAM_STORAGE_KEY);
    } catch {
      // Ignore storage errors.
    }
    setTeams([]);
    setSelectedTeamId(null);
    clearTeamData();
    setActiveTab('dashboard');
    setLogoutError('');
  };

  useEffect(() => {
    setUnauthorizedHandler(() => {
      clearAppState();
      setCurrentUser(null);
      setIsAuthenticated(false);
      setSessionMessage('Your session has expired. Please sign in again.');
    });
    return () => setUnauthorizedHandler(null);
  }, []);

  const refreshAllData = (teamIdOverride = selectedTeamId) => {
    const requestGen = ++refreshGenerationRef.current;
    const isCurrent = () => refreshGenerationRef.current === requestGen;
    const requestHeaders = teamIdOverride !== null && teamIdOverride !== undefined
      ? { 'X-Team-Id': String(teamIdOverride) }
      : undefined;
    const requestOptions = requestHeaders ? { headers: requestHeaders } : {};

    setAppError('');
    const reportError = (message) => {
      if (!isCurrent()) return;
      setAppError(prev => (prev ? prev : message));
    };

    apiFetch('/api/targets', requestOptions)
      .then(async res => {
        if (!res.ok) throw new Error(await readApiError(res, `Targets request failed (${res.status})`));
        return res.json();
      })
      .then(data => {
        if (!isCurrent()) return;
        setTargets(Array.isArray(data) ? data : []);
        setBackendOnline(true);
      })
      .catch(error => {
        if (!isCurrent()) return;
        setBackendOnline(false);
        reportError(error.message || 'Unable to load targets.');
      });

    apiFetch('/api/evaluation/test-cases', requestOptions)
      .then(async res => {
        if (!res.ok) throw new Error(await readApiError(res, `Test cases request failed (${res.status})`));
        return res.json();
      })
      .then(data => {
        if (!isCurrent()) return;
        setTestCases(Array.isArray(data) ? data : []);
      })
      .catch(error => reportError(error.message || 'Unable to load benchmark test cases.'));

    apiFetch('/api/scans', requestOptions)
      .then(async res => {
        if (!res.ok) throw new Error(await readApiError(res, `Scans request failed (${res.status})`));
        return res.json();
      })
      .then(data => {
        if (!isCurrent()) return;
        const scanList = Array.isArray(data) ? data : [];
        setScans(scanList);

        const latestCompleted = findLatestCompletedScan(scanList);
        if (!latestCompleted) {
          setMetrics({});
          return;
        }
        apiFetch(`/api/evaluation/metrics?scanId=${latestCompleted.id}`, requestOptions)
          .then(async res => {
            if (res.status === 404 || res.status === 409) return {};
            if (!res.ok) throw new Error(await readApiError(res, `Evaluation metrics failed (${res.status})`));
            return res.json();
          })
          .then(metricsData => {
            if (!isCurrent()) return;
            setMetrics(metricsData || {});
          })
          .catch(error => reportError(error.message || 'Unable to load evaluation metrics.'));
      })
      .catch(error => reportError(error.message || 'Unable to load scans.'));

    apiFetch('/api/scans/vulnerabilities', requestOptions)
      .then(async res => {
        if (!res.ok) throw new Error(await readApiError(res, `Vulnerabilities request failed (${res.status})`));
        return res.json();
      })
      .then(data => {
        if (!isCurrent()) return;
        setVulnerabilities(Array.isArray(data) ? data : []);
      })
      .catch(error => reportError(error.message || 'Unable to load vulnerabilities.'));
  };

  const loadTeamsAndData = async (preferredTeamId = null) => {
    const res = await apiFetch('/api/teams', { skipTeamHeader: true });
    if (!res.ok) {
      throw new Error(await readApiError(res, `Teams request failed (${res.status})`));
    }
    const teamList = await res.json();
    const list = Array.isArray(teamList) ? teamList : [];
    setTeams(list);

    let savedPreference = null;
    try {
      const raw = window.localStorage.getItem(ACTIVE_TEAM_STORAGE_KEY);
      if (raw) savedPreference = Number(raw);
    } catch {
      // Ignore storage errors.
    }

    const candidateId = preferredTeamId ?? savedPreference;
    const chosen = list.find(t => t.id === candidateId)
      || list.find(t => t.name?.toLowerCase() === 'default')
      || list[0]
      || null;

    const nextTeamId = chosen ? chosen.id : null;
    clearTeamData();
    setActiveTeamId(nextTeamId);
    setSelectedTeamId(nextTeamId);
    if (nextTeamId !== null) {
      try {
        window.localStorage.setItem(ACTIVE_TEAM_STORAGE_KEY, String(nextTeamId));
      } catch {
        // Ignore storage errors.
      }
      refreshAllData(nextTeamId);
    } else {
      clearTeamData();
      setAppError('Your account does not belong to any enabled team.');
    }
  };

  const handleSelectTeam = (teamId) => {
    if (!teamId || teamId === selectedTeamId) return;
    setActiveTeamId(teamId);
    try {
      window.localStorage.setItem(ACTIVE_TEAM_STORAGE_KEY, String(teamId));
    } catch {
      // Ignore storage errors.
    }
    clearTeamData();
    setSelectedTeamId(teamId);
    refreshAllData(teamId);
  };

  const handleTeamCreated = async (createdTeam) => {
    await loadTeamsAndData(createdTeam?.id ?? null);
  };

  useEffect(() => {
    apiFetch('/api/auth/me', { skipAuthRedirect: true, skipTeamHeader: true })
      .then(response => {
        if (!response.ok) throw new Error('No active session');
        return response.json();
      })
      .then(async user => {
        setCurrentUser(user);
        setIsAuthenticated(true);
        try {
          await loadTeamsAndData();
        } catch (error) {
          setAppError(error.message || 'Unable to load teams.');
        }
      })
      .catch(() => setIsAuthenticated(false))
      .finally(() => setAuthLoading(false));
  }, []);

  const handleAddTarget = async (newTarget, authorized = false) => {
    const res = await apiFetch(`/api/targets?authorized=${Boolean(authorized)}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        name: newTarget.name,
        url: newTarget.url,
        environment: newTarget.environment
      })
    });
    if (!res.ok) {
      throw new Error(await readApiError(res, `Target creation failed (${res.status})`));
    }
    const saved = await res.json();
    setTargets(prev => [...prev, saved]);
    refreshAllData();
    return saved;
  };

  const handleTriggerScan = (targetId, callback) => {
    const foundTarget = targets.find(t => t.id === targetId) || targets[0];
    // Open Live Scan Screen modal which executes the authoritative scan pipeline
    setActiveLiveScan({
      targetId: foundTarget?.id || targetId,
      targetName: foundTarget?.name || 'Authorized Lab',
      targetUrl: foundTarget?.url || 'http://localhost:3000'
    });
    if (callback) callback();
  };

  const handleVerifyLive = async ({ url, targetName, authorized } = {}) => {
    if (!url || !authorized) {
      throw new Error('Explicit authorization confirmation is required before live verification.');
    }
    const params = new URLSearchParams({
      url,
      targetName: targetName || 'Authorized Target',
      authorized: 'true'
    });
    const res = await apiFetch(`/api/evaluation/verify-live?${params.toString()}`, { method: 'POST' });
    if (!res.ok) {
      const message = await readApiError(res, `Live verification failed (${res.status})`);
      setAppError(message);
      throw new Error(message);
    }
    const data = await res.json();
    refreshAllData();
    return data;
  };

  const handleLoginSuccess = async () => {
    const response = await apiFetch('/api/auth/me', { skipAuthRedirect: true, skipTeamHeader: true });
    if (!response.ok) throw new Error('Unable to load the authenticated account');
    const user = await response.json();
    clearAppState();
    setSessionMessage('');
    setCurrentUser(user);
    setIsAuthenticated(true);
    try {
      await loadTeamsAndData();
    } catch (error) {
      setAppError(error.message || 'Unable to load teams.');
    }
  };

  const handleLogout = async () => {
    setLogoutError('');
    try {
      const response = await apiFetch('/api/auth/logout', { method: 'POST', skipAuthRedirect: true });
      if (!response.ok) throw new Error(`Logout failed: ${response.status}`);
      clearAppState();
      setSessionMessage('');
      setCurrentUser(null);
      setIsAuthenticated(false);
    } catch (error) {
      setLogoutError('Sign out failed. Please try again.');
      console.error(error);
    }
  };

  if (authLoading) {
    return <div role="status" style={{ padding: '2rem', color: 'var(--text-secondary)' }}>Checking session...</div>;
  }

  if (!isAuthenticated) {
    return <LoginView onLoginSuccess={handleLoginSuccess} sessionMessage={sessionMessage} />;
  }

  return (
    <div className="app-container">
      {/* Fixed Collapsible Left Sidebar */}
      <Sidebar
        activeTab={activeTab}
        setActiveTab={setActiveTab}
        isCollapsed={isSidebarCollapsed}
        setIsCollapsed={setIsSidebarCollapsed}
        backendOnline={backendOnline}
        onLogout={handleLogout}
        userEmail={currentUser?.email}
        activeTeam={activeTeam}
      />

      {/* Main Layout Area */}
      <div className="app-main">
        {/* Top Header */}
        <TopHeader
          activeTab={activeTab}
          onToggleMobileMenu={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          backendOnline={backendOnline}
          onNavigateTab={setActiveTab}
          teams={teams}
          selectedTeamId={selectedTeamId}
          onSelectTeam={handleSelectTeam}
        />

        {/* View Routing */}
        <main>
          {logoutError && <div role="alert" style={{ padding: '0.75rem', color: 'var(--accent-rose)' }}>{logoutError}</div>}
          {appError && (
            <div
              role="alert"
              style={{
                margin: '0.75rem 1.5rem 0',
                padding: '0.65rem 0.9rem',
                borderRadius: '8px',
                border: '1px solid var(--accent-rose)',
                background: 'rgba(244, 63, 94, 0.12)',
                color: 'var(--accent-rose)',
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.75rem',
                fontSize: '0.84rem'
              }}
            >
              <span>{appError}</span>
              <button
                type="button"
                onClick={() => setAppError('')}
                style={{ background: 'transparent', border: 'none', color: 'inherit', cursor: 'pointer', fontWeight: 700 }}
              >
                Dismiss
              </button>
            </div>
          )}
          {activeTab === 'dashboard' && (
            <DashboardView
              key={teamKey}
              targets={targets}
              scans={scans}
              vulnerabilities={vulnerabilities}
              metrics={metrics}
              onNavigateTab={setActiveTab}
              onTriggerScan={handleTriggerScan}
            />
          )}

          {activeTab === 'targets' && (
            <TargetApplicationsView
              key={teamKey}
              targets={targets}
              scans={scans}
              vulnerabilities={vulnerabilities}
              testCases={testCases}
              onAddTarget={handleAddTarget}
              onTriggerScan={handleTriggerScan}
              onNavigateTab={setActiveTab}
            />
          )}

          {activeTab === 'scan-url' && (
            <ScanAnyUrlView
              key={teamKey}
              onViewReport={(newScanId) => {
                refreshAllData();
                setSelectedScanId(newScanId);
                setActiveTab('assessment-report');
              }}
              onNavigateTab={setActiveTab}
            />
          )}

          {activeTab === 'new-scan' && (
            <NewScanView
              key={teamKey}
              targets={targets}
              scans={scans}
              onStartLiveScan={(config) => setActiveLiveScan(config)}
              onNavigateTab={setActiveTab}
              onSelectScanId={setSelectedScanId}
            />
          )}

          {activeTab === 'history' && (
            <ScanHistoryView
              key={teamKey}
              scans={scans}
              targets={targets}
              vulnerabilities={vulnerabilities}
              onTriggerScan={handleTriggerScan}
              onNavigateTab={setActiveTab}
              onSelectScanId={setSelectedScanId}
            />
          )}

          {activeTab === 'findings' && (
            <VulnerabilityFindingsView
              key={teamKey}
              vulnerabilities={vulnerabilities}
              targets={targets}
              scans={scans}
            />
          )}

          {activeTab === 'metrics' && (
            <EvaluationMetricsView
              key={teamKey}
              metrics={metrics}
              testCases={testCases}
              targets={targets}
              scans={scans}
              onVerifyLive={handleVerifyLive}
            />
          )}

          {activeTab === 'reports' && (
            <ResearchReportsView
              key={teamKey}
              targets={targets}
              metrics={metrics}
              vulnerabilities={vulnerabilities}
              scans={scans}
              testCases={testCases}
              defaultSubTab="report"
            />
          )}

          {activeTab === 'assessment-report' && (
            <SecurityAssessmentReportView
              key={teamKey}
              scanId={selectedScanId}
              scans={scans}
              onSelectScanId={setSelectedScanId}
              onNavigateTab={setActiveTab}
            />
          )}

          {activeTab === 'teams' && (
            <TeamMembersView
              key={teamKey}
              activeTeam={activeTeam}
              currentUserEmail={currentUser?.email}
              onTeamCreated={handleTeamCreated}
            />
          )}

          {activeTab === 'settings' && (
            <SettingsView backendOnline={backendOnline} />
          )}
        </main>
      </div>

      {/* Live Scan Screen Modal */}
      {activeLiveScan && (
        <LiveScanModal
          scanConfig={activeLiveScan}
          onCancelScan={() => setActiveLiveScan(null)}
          onFinishScan={() => {
            refreshAllData();
            setActiveLiveScan(null);
          }}
          onViewReport={(newScanId) => {
            refreshAllData();
            setSelectedScanId(newScanId);
            setActiveLiveScan(null);
            setActiveTab('assessment-report');
          }}
          onViewFindings={(newScanId) => {
            refreshAllData();
            setActiveLiveScan(null);
            setActiveTab('findings');
          }}
        />
      )}
    </div>
  );
}
