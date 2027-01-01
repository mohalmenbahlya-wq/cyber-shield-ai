import React, { useEffect, useLayoutEffect } from 'react';
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AppProvider } from './context/AppContext';
import { AppShell } from './components/AppShell';
import { SovereignSecretGateway, PrivateModeGateOverlay } from './components/SovereignSecretGateway';
import { LandingPage } from './pages/LandingPage';
import { DashboardPage } from './pages/DashboardPage';
import { WebsiteScannerPage } from './pages/WebsiteScannerPage';
import { PasswordSecurityPage } from './pages/PasswordSecurityPage';
import { PhishingAnalyzerPage } from './pages/PhishingAnalyzerPage';
import { FileHashAnalyzerPage } from './pages/FileHashAnalyzerPage';
import { LogAnalyzerPage } from './pages/LogAnalyzerPage';
import { IpReputationPage } from './pages/IpReputationPage';
import { IncidentResponsePage } from './pages/IncidentResponsePage';
import { TargetLinkPage } from './pages/TargetLinkPage';
import { TargetConsentPage } from './pages/TargetConsentPage';
import { UsbInspectorPage } from './pages/UsbInspectorPage';
import { IraqThreatMapPage } from './pages/IraqThreatMapPage';
import { CyberShieldLabPage } from './pages/CyberShieldLabPage';
import { KeystrokeDnaPage } from './pages/lab/KeystrokeDnaPage';
import { StegoVaultPage } from './pages/lab/StegoVaultPage';
import { SonicKeyPage } from './pages/lab/SonicKeyPage';
import { SafeQrDecoderPage } from './pages/lab/SafeQrDecoderPage';
import { ExifStripperPage } from './pages/lab/ExifStripperPage';
import { VoiceDeepfakeLabPage } from './pages/lab/VoiceDeepfakeLabPage';
import { LabToolUpcomingPage } from './pages/lab/LabToolUpcomingPage';
import { SonicReceiverPage } from './pages/SonicReceiverPage';
import { AiAnalystPage } from './pages/AiAnalystPage';
import { OsintEnginePage } from './pages/OsintEnginePage';
import { IspCommandCenterPage } from './pages/IspCommandCenterPage';
import { IraqIntegrityPage } from './pages/IraqIntegrityPage';
import { DynamicSovereignPage } from './pages/DynamicSovereignPage';

function ScrollToTop() {
  const { pathname, hash } = useLocation();

  useEffect(() => {
    if (typeof window !== 'undefined' && 'scrollRestoration' in window.history) {
      window.history.scrollRestoration = 'manual';
    }
  }, []);

  useLayoutEffect(() => {
    if (hash) {
      const target = document.getElementById(hash.slice(1));
      if (target) {
        target.scrollIntoView({ behavior: 'smooth' });
        return;
      }
    }

    const html = document.documentElement;
    const prevBehavior = html.style.scrollBehavior;
    html.style.scrollBehavior = 'auto';
    window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
    html.scrollTop = 0;
    document.body.scrollTop = 0;

    const rafId = window.requestAnimationFrame(() => {
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      html.scrollTop = 0;
      document.body.scrollTop = 0;
      html.style.scrollBehavior = prevBehavior;
    });

    return () => {
      window.cancelAnimationFrame(rafId);
      html.style.scrollBehavior = prevBehavior;
    };
  }, [pathname, hash]);

  return null;
}

export default function App() {
  return (
    <AppProvider>
      <BrowserRouter>
        <ScrollToTop />
        <PrivateModeGateOverlay />
        <SovereignSecretGateway />
        <Routes>
          <Route path="/" element={<LandingPage />} />
          <Route path="/t/:token" element={<TargetConsentPage />} />
          <Route path="/sonic-rx" element={<SonicReceiverPage />} />
          <Route path="/app" element={<AppShell />}>
            <Route index element={<DashboardPage />} />
            <Route path="cyber-shield-lab" element={<CyberShieldLabPage />} />
            <Route path="project-omega" element={<Navigate to="/app/cyber-shield-lab" replace />} />
            <Route path="lab/keystroke-dna" element={<KeystrokeDnaPage />} />
            <Route path="lab/stego-vault" element={<StegoVaultPage />} />
            <Route path="lab/sonic-key" element={<SonicKeyPage />} />
            <Route path="lab/safe-qr" element={<SafeQrDecoderPage />} />
            <Route path="lab/exif-stripper" element={<ExifStripperPage />} />
            <Route path="lab/voice-deepfake" element={<VoiceDeepfakeLabPage />} />
            <Route path="lab/upcoming/:toolId" element={<LabToolUpcomingPage />} />
            <Route path="website-scanner" element={<WebsiteScannerPage />} />
            <Route path="password-security" element={<PasswordSecurityPage />} />
            <Route path="phishing-analyzer" element={<PhishingAnalyzerPage />} />
            <Route path="file-hash-analyzer" element={<FileHashAnalyzerPage />} />
            <Route path="log-analyzer" element={<LogAnalyzerPage />} />
            <Route path="ip-reputation" element={<IpReputationPage />} />
            <Route path="incident-response" element={<IncidentResponsePage />} />
            <Route path="target-links" element={<TargetLinkPage />} />
            <Route path="usb-inspector" element={<UsbInspectorPage />} />
            <Route path="iraq-threat-map" element={<IraqThreatMapPage />} />
            {/* Full Multi-Provider AI Security Brain */}
            <Route path="ai-analyst" element={<AiAnalystPage />} />
            <Route path="osint-engine" element={<OsintEnginePage />} />
            <Route path="isp-command-center" element={<IspCommandCenterPage />} />
            <Route path="iraq-integrity" element={<IraqIntegrityPage />} />
            <Route path="p/:slug" element={<DynamicSovereignPage />} />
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
