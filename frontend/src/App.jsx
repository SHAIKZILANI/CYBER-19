import React, { useState, useEffect } from 'react';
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
import LoginView from './components/LoginView';
import ScanAnyUrlView from './components/ScanAnyUrlView';
import { apiFetch } from './api';

export default function App() {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [authLoading, setAuthLoading] = useState(true);
  const [currentUser, setCurrentUser] = useState(null);
  const [logoutError, setLogoutError] = useState('');
  const [activeTab, setActiveTab] = useState('dashboard');
  const [selectedScanId, setSelectedScanId] = useState(null);
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isMobileMenuOpen, setIsMobileMenuOpen] = useState(false);
  const [activeLiveScan, setActiveLiveScan] = useState(null);
  const [backendOnline, setBackendOnline] = useState(true);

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

  const refreshAllData = () => {
    apiFetch('/api/targets')
      .then(res => {
        if (!res.ok) throw new Error(`Targets request failed: ${res.status}`);
        return res.json();
      })
      .then(data => {
        setTargets(data);
        setBackendOnline(true);
      })
      .catch(() => setBackendOnline(false));

    apiFetch('/api/evaluation/metrics')
      .then(res => res.json())
      .then(setMetrics)
      .catch(() => {});

    apiFetch('/api/evaluation/test-cases')
      .then(res => res.json())
      .then(setTestCases)
      .catch(() => {});

    apiFetch('/api/scans')
      .then(res => res.json())
      .then(setScans)
      .catch(() => {});

    apiFetch('/api/scans/vulnerabilities')
      .then(res => res.json())
      .then(setVulnerabilities)
      .catch(() => {});
  };

  useEffect(() => {
    apiFetch('/api/auth/me')
      .then(response => {
        if (!response.ok) throw new Error('No active session');
        return response.json();
      })
      .then(user => {
        setCurrentUser(user);
        setIsAuthenticated(true);
        refreshAllData();
      })
      .catch(() => setIsAuthenticated(false))
      .finally(() => setAuthLoading(false));
  }, []);

  const handleAddTarget = (newTarget) => {
    apiFetch('/api/targets', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(newTarget)
    })
      .then(res => {
        if (!res.ok) throw new Error(`Target creation failed: ${res.status}`);
        return res.json();
      })
      .then(saved => {
        setTargets(prev => [...prev, saved]);
        refreshAllData();
      })
      .catch(error => console.error(error));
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

  const handleVerifyLive = (callback) => {
    apiFetch('/api/evaluation/verify-live?url=http://localhost:3000&targetName=OWASP%20Juice%20Shop', { method: 'POST' })
      .then(res => res.json())
      .then(() => {
        refreshAllData();
        if (callback) callback();
      })
      .catch(() => {
        refreshAllData();
        if (callback) callback();
      });
  };

  const handleLoginSuccess = async () => {
    const response = await apiFetch('/api/auth/me');
    if (!response.ok) throw new Error('Unable to load the authenticated account');
    const user = await response.json();
    setCurrentUser(user);
    setIsAuthenticated(true);
    refreshAllData();
  };

  const handleLogout = async () => {
    setLogoutError('');
    try {
      const response = await apiFetch('/api/auth/logout', { method: 'POST' });
      if (!response.ok) throw new Error(`Logout failed: ${response.status}`);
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
    return <LoginView onLoginSuccess={handleLoginSuccess} />;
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
      />

      {/* Main Layout Area */}
      <div className="app-main">
        {/* Top Header */}
        <TopHeader
          activeTab={activeTab}
          onToggleMobileMenu={() => setIsMobileMenuOpen(!isMobileMenuOpen)}
          backendOnline={backendOnline}
          onNavigateTab={setActiveTab}
        />

        {/* View Routing */}
        <main>
          {logoutError && <div role="alert" style={{ padding: '0.75rem', color: 'var(--accent-rose)' }}>{logoutError}</div>}
          {activeTab === 'dashboard' && (
            <DashboardView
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
              targets={targets}
              scans={scans}
              onStartLiveScan={(config) => setActiveLiveScan(config)}
              onNavigateTab={setActiveTab}
              onSelectScanId={setSelectedScanId}
            />
          )}

          {activeTab === 'history' && (
            <ScanHistoryView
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
              vulnerabilities={vulnerabilities}
              targets={targets}
              scans={scans}
            />
          )}

          {activeTab === 'metrics' && (
            <EvaluationMetricsView
              metrics={metrics}
              testCases={testCases}
              targets={targets}
              scans={scans}
              onVerifyLive={handleVerifyLive}
            />
          )}

          {activeTab === 'reports' && (
            <ResearchReportsView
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
              scanId={selectedScanId}
              scans={scans}
              onSelectScanId={setSelectedScanId}
              onNavigateTab={setActiveTab}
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
