import React from 'react';
import { BrowserRouter, Routes, Route, Navigate } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { AppShell } from './components/AppShell';
import { LandingPage } from './pages/LandingPage';
import { DashboardPage } from './pages/DashboardPage';
import { WebsiteScannerPage } from './pages/WebsiteScannerPage';
import { PasswordSecurityPage } from './pages/PasswordSecurityPage';
import { EthicalLabPage } from './pages/EthicalLabPage';
import { PhishingAnalyzerPage } from './pages/PhishingAnalyzerPage';
import { FileHashAnalyzerPage } from './pages/FileHashAnalyzerPage';
import { LogAnalyzerPage } from './pages/LogAnalyzerPage';
import { IpReputationPage } from './pages/IpReputationPage';
import { IncidentResponsePage } from './pages/IncidentResponsePage';
import { TargetLinkPage } from './pages/TargetLinkPage';
import { TargetConsentPage } from './pages/TargetConsentPage';
import { UsbInspectorPage } from './pages/UsbInspectorPage';
import { IraqThreatMapPage } from './pages/IraqThreatMapPage';

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/t/:token" element={<TargetConsentPage />} />
          <Route path="/app" element={<AppShell />}>
            <Route index element={<DashboardPage />} />
            <Route path="website-scanner" element={<WebsiteScannerPage />} />
            <Route path="password-security" element={<PasswordSecurityPage />} />
            <Route path="phishing-analyzer" element={<PhishingAnalyzerPage />} />
            <Route path="file-hash-analyzer" element={<FileHashAnalyzerPage />} />
            <Route path="log-analyzer" element={<LogAnalyzerPage />} />
            <Route path="ip-reputation" element={<IpReputationPage />} />
            <Route path="incident-response" element={<IncidentResponsePage />} />
            <Route path="ethical-hacking" element={<EthicalLabPage />} />
            <Route path="target-links" element={<TargetLinkPage />} />
            <Route path="usb-inspector" element={<UsbInspectorPage />} />
            <Route path="iraq-threat-map" element={<IraqThreatMapPage />} />
            {/* Redirect legacy routes cleanly so bookmarks never break */}
            <Route path="ai-analyst" element={<Navigate to="/app/incident-response" replace />} />
            <Route path="digital-forensics" element={<Navigate to="/app/file-hash-analyzer" replace />} />
            <Route path="network-security" element={<Navigate to="/app/log-analyzer" replace />} />
            <Route path="router-security" element={<Navigate to="/app/ip-reputation" replace />} />
            <Route path="threat-intel" element={<Navigate to="/app/phishing-analyzer" replace />} />
          </Route>
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </BrowserRouter>
    </AppProvider>
  );
}
