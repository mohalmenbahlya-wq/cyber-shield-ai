import React, { useEffect, useMemo, useState } from 'react';
import {
  Radar,
  UserSearch,
  Image as ImageIcon,
  Mail,
  Search,
  Sparkles,
  FileDown,
  History,
  CheckCircle2,
  AlertTriangle,
  HelpCircle,
  ExternalLink,
  Loader2,
  Trash2,
  Upload,
  ShieldCheck,
  ShieldAlert,
  Globe,
  MapPin,
  Download,
  FileText,
  Lock
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { AiMessageContent } from '../components/AiMessageContent';
import { analyzeLocalImageOsint, compareDHashes } from '../utils/osintImageEngine';
import { downloadJsonReport, downloadTextReport } from '../utils/downloadReport';

const HISTORY_KEY = 'cs_osint_history_v1';

function loadHistory() {
  try {
    const raw = localStorage.getItem(HISTORY_KEY);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

function saveHistory(list) {
  try {
    localStorage.setItem(HISTORY_KEY, JSON.stringify(list.slice(0, 25)));
  } catch {
    // Ignore storage quota errors
  }
}

const STATUS_BADGE = {
  confirmed: 'bg-emerald-500/15 border-emerald-400/45 text-emerald-300',
  probable: 'bg-cyan-500/15 border-cyan-400/45 text-cyan-200',
  unverified: 'bg-amber-500/15 border-amber-400/40 text-amber-200',
  not_found: 'bg-slate-500/15 border-slate-500/30 text-slate-400',
  error: 'bg-rose-500/15 border-rose-400/40 text-rose-300'
};

export function OsintEnginePage() {
  const { lang } = useApp();
  const isAr = lang === 'ar';

  const [activeTab, setActiveTab] = useState('username'); // username | image | email | search | ai | history
  const [history, setHistory] = useState(() => loadHistory());

  // Progress / shared state
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState(0);
  const [errorMsg, setErrorMsg] = useState('');
  const [pdfBusy, setPdfBusy] = useState(false);

  // 1) Username Intelligence (PRO Zero-Clutter — shows FOUND accounts only!)
  const [usernameInput, setUsernameInput] = useState('');
  const [showCheckedDetails, setShowCheckedDetails] = useState(false);
  const [copiedKey, setCopiedKey] = useState('');
  const [usernameRes, setUsernameRes] = useState(null);
  const [providerStatus, setProviderStatus] = useState(null);

  useEffect(() => {
    fetch('/api/osint/status')
      .then((r) => r.json())
      .then((j) => setProviderStatus(j))
      .catch(() => {});
  }, []);

  // 2) Image Intelligence (+ ELA tampering heatmap & 2-image dHash comparator)
  const [imageUrlInput, setImageUrlInput] = useState('');
  const [localImageMeta, setLocalImageMeta] = useState(null);
  const [compareMeta, setCompareMeta] = useState(null);
  const [imageReverseRes, setImageReverseRes] = useState(null);

  // 3) Email Intelligence
  const [emailInput, setEmailInput] = useState('');
  const [emailRes, setEmailRes] = useState(null);

  // 4) Multi-Source Search Engine
  const [searchInput, setSearchInput] = useState('');
  const [searchRes, setSearchRes] = useState(null);

  // 5) AI Intelligence Analysis
  const [aiStyle, setAiStyle] = useState('formal');
  const [aiBusy, setAiBusy] = useState(false);
  const [aiRes, setAiRes] = useState(null);

  useEffect(() => {
    return () => {
      if (localImageMeta?.previewUrl) URL.revokeObjectURL(localImageMeta.previewUrl);
    };
  }, [localImageMeta]);

  useEffect(() => {
    return () => {
      if (compareMeta?.previewUrl) URL.revokeObjectURL(compareMeta.previewUrl);
    };
  }, [compareMeta]);

  const recordHistory = (entry) => {
    setHistory((prev) => {
      const next = [{ id: `OS-${Date.now().toString(36).toUpperCase()}`, savedAt: new Date().toISOString(), ...entry }, ...prev].slice(0, 25);
      saveHistory(next);
      return next;
    });
  };

  const animateProgress = () => {
    setProgress(15);
    const id = setInterval(() => {
      setProgress((p) => (p >= 88 ? p : p + Math.round(Math.random() * 14 + 5)));
    }, 350);
    return () => clearInterval(id);
  };

  // ---------- 1) Username Lookup ----------
  const runUsernameSearch = async (e) => {
    e?.preventDefault();
    const u = usernameInput.trim();
    if (!u) return;
    setBusy(true);
    setErrorMsg('');
    setAiRes(null);
    const stop = animateProgress();
    try {
      const res = await fetch('/api/osint/username', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: u, includeUnverified: false })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      setUsernameRes(json);
      setShowCheckedDetails(false);
      setProgress(100);
      recordHistory({
        type: 'username',
        query: json.query,
        summary: `${json.summary.foundCount ?? json.summary.confirmed + json.summary.probable} found / ${json.summary.totalChecked} checked`,
        payload: json
      });
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      stop();
      setBusy(false);
    }
  };

  // ---------- 2) Image Intelligence ----------
  const handleImageFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setErrorMsg('');
    setBusy(true);
    setProgress(35);
    try {
      const local = await analyzeLocalImageOsint(file);
      setLocalImageMeta((prev) => {
        if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
        return local;
      });
      // Fetch official reverse-search launchers without uploading image bytes!
      const res = await fetch('/api/osint/image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageUrl: '' })
      });
      const rev = await res.json().catch(() => ({}));
      setImageReverseRes(rev);
      setProgress(100);
      recordHistory({
        type: 'image',
        query: file.name,
        summary: local.metadata.gps ? 'GPS Found • dHash Computed' : `${local.metadata.tagCount} EXIF tags • dHash Computed`,
        payload: { localMeta: { ...local, previewUrl: null }, reverseRes: rev }
      });
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setBusy(false);
    }
  };

  const handleImageUrlLookup = async (e) => {
    e?.preventDefault();
    const url = imageUrlInput.trim();
    if (!url) return;
    setBusy(true);
    setErrorMsg('');
    const stop = animateProgress();
    try {
      const res = await fetch('/api/osint/image', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ imageUrl: url })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      setImageReverseRes(json);
      setProgress(100);
      recordHistory({
        type: 'image',
        query: url.slice(0, 64),
        summary: `Reverse status: ${json.reverseSearchStatus}`,
        payload: { localMeta: null, reverseRes: json }
      });
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      stop();
      setBusy(false);
    }
  };

  // ---------- 3) Email Intelligence ----------
  const runEmailLookup = async (e) => {
    e?.preventDefault();
    const em = emailInput.trim();
    if (!em) return;
    setBusy(true);
    setErrorMsg('');
    setAiRes(null);
    const stop = animateProgress();
    try {
      const res = await fetch('/api/osint/email', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: em })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      setEmailRes(json);
      setProgress(100);
      recordHistory({
        type: 'email',
        query: json.emailMasked,
        summary: `Score ${json.postureScore}/100 • DMARC: ${json.dns.dmarc.policy}`,
        payload: json
      });
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      stop();
      setBusy(false);
    }
  };

  // ---------- 4) Multi-Source Search ----------
  const runMultiSearch = async (e) => {
    e?.preventDefault();
    const q = searchInput.trim();
    if (!q) return;
    setBusy(true);
    setErrorMsg('');
    setAiRes(null);
    const stop = animateProgress();
    try {
      const res = await fetch('/api/osint/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query: q })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      setSearchRes(json);
      setProgress(100);
      recordHistory({
        type: 'search',
        query: json.query,
        summary: `${json.results.length} unique results (${json.duplicatesRemoved} dupes removed)`,
        payload: json
      });
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      stop();
      setBusy(false);
    }
  };

  // Build unified active dossier for AI Analysis & PDF export
  const activeDossier = useMemo(() => {
    if (activeTab === 'username' && usernameRes) {
      return {
        investigationType: 'username',
        target: usernameRes.query,
        kpis: [
          { label: isAr ? 'مؤكدة' : 'Confirmed', value: usernameRes.summary.confirmed },
          { label: isAr ? 'محتملة' : 'Probable', value: usernameRes.summary.probable },
          { label: isAr ? 'غير مؤكدة' : 'Unverified', value: usernameRes.summary.unverified },
          { label: isAr ? 'تم فحصها' : 'Checked', value: usernameRes.summary.totalChecked }
        ],
        findings: usernameRes.results
          .filter((r) => r.status !== 'not_found')
          .map((r) => ({ title: r.platform, status: r.status, score: r.matchScore, detail: r.profileUrl, url: r.profileUrl })),
        raw: usernameRes
      };
    }
    if (activeTab === 'email' && emailRes) {
      return {
        investigationType: 'email',
        target: emailRes.emailMasked,
        kpis: [
          { label: isAr ? 'تقييم النطاق' : 'Posture', value: `${emailRes.postureScore}/100` },
          { label: 'SPF', value: emailRes.dns.spf.present ? 'YES' : 'NO' },
          { label: 'DMARC', value: emailRes.dns.dmarc.policy.toUpperCase() },
          { label: 'DKIM', value: emailRes.dns.dkim.foundSelectors.length }
        ],
        findings: [
          { title: 'Mail Provider', status: 'confirmed', detail: emailRes.dns.mailProvider },
          { title: 'SPF Policy', status: emailRes.dns.spf.present ? 'confirmed' : 'unverified', detail: emailRes.dns.spf.policy },
          { title: 'DMARC Policy', status: emailRes.dns.dmarc.present ? 'confirmed' : 'unverified', detail: emailRes.dns.dmarc.policy },
          ...(emailRes.breachExposure?.sources || []).map((s) => ({
            title: s.source,
            status: s.status,
            detail: s.count !== null ? `${s.count} breach name(s)` : s.note || s.status
          }))
        ],
        raw: emailRes
      };
    }
    if (activeTab === 'search' && searchRes) {
      return {
        investigationType: 'search',
        target: searchRes.query,
        kpis: [
          { label: isAr ? 'نتائج فريدة' : 'Unique', value: searchRes.results.length },
          { label: isAr ? 'مكرر أزيل' : 'Deduped', value: searchRes.duplicatesRemoved },
          { label: isAr ? 'مصادر' : 'Sources', value: searchRes.sources.length },
          { label: isAr ? 'مؤكدة' : 'Confirmed', value: searchRes.results.filter((r) => r.verificationStatus === 'confirmed').length }
        ],
        findings: searchRes.results.map((r) => ({
          title: `${r.title} (${r.source})`,
          status: r.verificationStatus,
          score: r.matchScore,
          detail: r.url,
          url: r.url
        })),
        raw: searchRes
      };
    }
    if (activeTab === 'image' && (localImageMeta || imageReverseRes)) {
      return {
        investigationType: 'image',
        target: localImageMeta?.fileName || imageReverseRes?.imageUrl || 'Image',
        kpis: [
          { label: 'EXIF Tags', value: localImageMeta?.metadata?.tagCount ?? 0 },
          { label: 'GPS', value: localImageMeta?.metadata?.gps ? 'YES' : 'NO' },
          { label: 'dHash', value: localImageMeta?.dHash ? 'READY' : '—' },
          { label: isAr ? 'تطابقات' : 'Matches', value: imageReverseRes?.matches?.length ?? 0 }
        ],
        findings: [
          ...(localImageMeta?.sha256 ? [{ title: 'SHA-256', status: 'confirmed', detail: localImageMeta.sha256 }] : []),
          ...(localImageMeta?.dHash ? [{ title: 'Perceptual dHash', status: 'confirmed', detail: localImageMeta.dHash }] : []),
          ...(imageReverseRes?.matches || []).map((m) => ({ title: m.title, status: 'unverified', detail: m.link || m.source }))
        ],
        raw: { local: localImageMeta ? { ...localImageMeta, previewUrl: null } : null, reverse: imageReverseRes }
      };
    }
    // Fallback to most recent available dataset for AI / PDF tab
    if (usernameRes) return { investigationType: 'username', target: usernameRes.query, kpis: [{ label: 'Confirmed', value: usernameRes.summary.confirmed }], findings: usernameRes.results.filter((r) => r.status !== 'not_found').map((r) => ({ title: r.platform, status: r.status, score: r.matchScore, detail: r.profileUrl })), raw: usernameRes };
    if (emailRes) return { investigationType: 'email', target: emailRes.emailMasked, kpis: [{ label: 'Score', value: emailRes.postureScore }], findings: [], raw: emailRes };
    if (searchRes) return { investigationType: 'search', target: searchRes.query, kpis: [{ label: 'Results', value: searchRes.results.length }], findings: searchRes.results.map((r) => ({ title: r.title, status: r.verificationStatus, score: r.matchScore, detail: r.url })), raw: searchRes };
    return null;
  }, [activeTab, usernameRes, emailRes, searchRes, localImageMeta, imageReverseRes, isAr]);

  const handleRunAiAnalysis = async () => {
    if (!activeDossier) return;
    setAiBusy(true);
    setErrorMsg('');
    try {
      const res = await fetch('/api/osint/ai-analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          target: activeDossier.target,
          osintType: activeDossier.investigationType,
          findings: activeDossier.raw,
          lang: isAr ? 'ar' : 'en',
          style: aiStyle
        })
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(json.error || `HTTP ${res.status}`);
      setAiRes(json);
      setActiveTab('ai');
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setAiBusy(false);
    }
  };

  const handleExportPdf = async () => {
    if (!activeDossier) return;
    setPdfBusy(true);
    try {
      const res = await fetch('/api/osint/pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          dossier: {
            investigationType: activeDossier.investigationType,
            target: activeDossier.target,
            generatedAt: new Date().toISOString(),
            kpis: activeDossier.kpis,
            findings: activeDossier.findings,
            aiSummary: aiRes?.analysis || ''
          }
        })
      });
      if (!res.ok) throw new Error('PDF export failed');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `CyberShieldAI-OSINT-${activeDossier.investigationType}.pdf`;
      a.click();
      URL.revokeObjectURL(url);
    } catch (err) {
      setErrorMsg(err.message);
    } finally {
      setPdfBusy(false);
    }
  };

  const loadFromHistory = (item) => {
    setErrorMsg('');
    setAiRes(null);
    if (item.type === 'username') { setUsernameRes(item.payload); setUsernameInput(item.query); setActiveTab('username'); }
    else if (item.type === 'email') { setEmailRes(item.payload); setActiveTab('email'); }
    else if (item.type === 'search') { setSearchRes(item.payload); setSearchInput(item.query); setActiveTab('search'); }
    else if (item.type === 'image') {
      if (item.payload?.localMeta) setLocalImageMeta(item.payload.localMeta);
      if (item.payload?.reverseRes) setImageReverseRes(item.payload.reverseRes);
      setActiveTab('image');
    }
  };

  const deleteHistoryItem = (id) => {
    const next = history.filter((h) => h.id !== id);
    setHistory(next);
    saveHistory(next);
  };

  const clearHistory = () => {
    setHistory([]);
    saveHistory([]);
  };

  const handleCompareImageFile = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    e.target.value = '';
    setErrorMsg('');
    try {
      const res = await analyzeLocalImageOsint(file);
      setCompareMeta((prev) => {
        if (prev?.previewUrl) URL.revokeObjectURL(prev.previewUrl);
        return res;
      });
    } catch (err) {
      setErrorMsg(err.message);
    }
  };

  const similarityComparison = useMemo(() => {
    if (!localImageMeta?.dHash || !compareMeta?.dHash) return null;
    return compareDHashes(localImageMeta.dHash, compareMeta.dHash);
  }, [localImageMeta?.dHash, compareMeta?.dHash]);

  const foundUsernameAccounts = useMemo(() => {
    if (!usernameRes) return [];
    if (Array.isArray(usernameRes.found)) return usernameRes.found;
    return (usernameRes.results || []).filter((r) => r.status === 'confirmed' || r.status === 'probable');
  }, [usernameRes]);

  const platformBrandTone = (name = '') => {
    const n = name.toLowerCase();
    if (n.includes('instagram')) return 'border-fuchsia-500/45 bg-gradient-to-br from-[#1C0D24] via-[#0E0920] to-[#1A0D18]';
    if (n.includes('tiktok')) return 'border-cyan-400/40 bg-gradient-to-br from-[#081921] via-[#0B0920] to-[#200B18]';
    if (n.includes('facebook') || n.includes('linkedin')) return 'border-blue-500/45 bg-gradient-to-br from-[#08142C] to-[#0B0920]';
    if (n.includes('youtube')) return 'border-rose-500/45 bg-gradient-to-br from-[#230B12] to-[#0B0920]';
    if (n.includes('telegram')) return 'border-sky-400/45 bg-gradient-to-br from-[#081828] to-[#0B0920]';
    if (n.includes('snapchat')) return 'border-yellow-400/45 bg-gradient-to-br from-[#211C08] to-[#0B0920]';
    if (n.includes('github') || n.includes('gitlab')) return 'border-purple-400/45 bg-gradient-to-br from-[#140E28] to-[#0B0920]';
    return 'border-white/15 bg-[#0B0920]';
  };

  const handleCopyText = async (val, key) => {
    try {
      await navigator.clipboard.writeText(val);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(''), 1500);
    } catch {
      // Ignore
    }
  };

  const tabs = [
    { id: 'username', icon: UserSearch, ar: 'اسم المستخدم', en: 'Username' },
    { id: 'image', icon: ImageIcon, ar: 'ذكاء الصور', en: 'Image' },
    { id: 'email', icon: Mail, ar: 'البريد الإلكتروني', en: 'Email' },
    { id: 'search', icon: Search, ar: 'البحث المتعدد', en: 'Multi-Source' },
    { id: 'ai', icon: Sparkles, ar: 'تحليل AI', en: 'AI Analysis' },
    { id: 'history', icon: History, ar: `السجل (${history.length})`, en: `History (${history.length})` }
  ];

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="space-y-6 pb-10">
      {/* Executive Dark Command Header */}
      <header className="relative overflow-hidden rounded-3xl border border-cyan-400/35 bg-[#070618] bg-gradient-to-br from-[#0B1128] via-[#070618] to-[#140A2A] p-6 sm:p-7 shadow-[0_20px_60px_-20px_rgba(34,211,238,0.35)]">
        <div aria-hidden="true" className="pointer-events-none absolute -top-24 -end-24 w-72 h-72 rounded-full bg-cyan-500/15 blur-3xl" />
        <div aria-hidden="true" className="pointer-events-none absolute -bottom-24 -start-24 w-72 h-72 rounded-full bg-purple-600/20 blur-3xl" />

        <div className="relative flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start sm:items-center gap-4">
            <div className="w-14 h-14 rounded-2xl bg-gradient-to-br from-cyan-500/20 via-purple-600/20 to-amber-500/20 border border-cyan-400/50 flex items-center justify-center shrink-0">
              <Radar className="w-7 h-7 text-cyan-300" />
            </div>
            <div>
              <div className="flex flex-wrap items-center gap-2 mb-1">
                <span className="px-2.5 py-0.5 rounded-full bg-cyan-500/15 border border-cyan-400/45 text-[10px] font-extrabold tracking-widest text-cyan-300 uppercase">
                  OSINT INTELLIGENCE
                </span>
                <span className="px-2.5 py-0.5 rounded-full bg-emerald-500/15 border border-emerald-400/40 text-[10px] font-bold text-emerald-300">
                  {isAr ? 'مصادر حقيقية ومصرح بها' : 'REAL PUBLIC SOURCES'}
                </span>
              </div>
              <h1 className="font-display font-black text-2xl sm:text-3xl text-white">
                {isAr ? 'محرك استخبارات المصادر المفتوحة (OSINT)' : 'Advanced OSINT Intelligence Engine'}
              </h1>
              <p className="text-xs sm:text-sm text-slate-300 mt-1 max-w-2xl">
                {isAr
                  ? 'استخبارات اسم المستخدم، الصور (بدون تعرف على الوجوه)، البريد الإلكتروني (DNS/SPF/DKIM/DMARC + تسريبات)، وبحث متعدد المصادر مع تحليل AI وتقارير PDF.'
                  : 'Username, Image (zero face recognition), Email (DNS/SPF/DKIM/DMARC & breach names), and multi-source search with AI briefing & PDF dossier.'}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={!activeDossier || aiBusy}
              onClick={handleRunAiAnalysis}
              className="px-4 py-2.5 rounded-xl bg-purple-600/30 hover:bg-purple-600/45 border border-purple-400/50 text-purple-100 text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
            >
              {aiBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-amber-300" />}
              <span>{isAr ? 'تحليل AI للنتائج' : 'AI Briefing'}</span>
            </button>
            <button
              type="button"
              disabled={!activeDossier || pdfBusy}
              onClick={handleExportPdf}
              className="px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-40 shadow-md"
            >
              {pdfBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
              <span>{isAr ? 'تصدير PDF' : 'Export PDF'}</span>
            </button>
          </div>
        </div>

        {/* Clean 6-Tab Strip */}
        <div className="relative grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-2 mt-5">
          {tabs.map((tab) => {
            const Icon = tab.icon;
            const active = activeTab === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => { setActiveTab(tab.id); setErrorMsg(''); }}
                className={`px-3 py-2.5 rounded-xl border text-xs font-bold flex items-center justify-center gap-2 transition-all ${
                  active
                    ? 'bg-cyan-500/20 border-cyan-300/70 text-white shadow-[0_0_20px_-8px_rgba(34,211,238,0.8)]'
                    : 'bg-[#050411] border-white/10 text-slate-300 hover:border-purple-400/50'
                }`}
              >
                <Icon className={`w-4 h-4 ${active ? 'text-cyan-300' : 'text-slate-400'}`} />
                <span className="truncate">{isAr ? tab.ar : tab.en}</span>
              </button>
            );
          })}
        </div>
      </header>

      {/* Progress & Global Error Bar */}
      {busy && (
        <div className="rounded-2xl bg-[#0B0920] border border-cyan-400/35 p-4 space-y-2">
          <div className="flex items-center justify-between text-xs text-cyan-200">
            <span className="flex items-center gap-2"><Loader2 className="w-4 h-4 animate-spin" /> {isAr ? 'جاري الاستعلام من المصادر المفتوحة...' : 'Querying public sources...'}</span>
            <span className="font-mono">{progress}%</span>
          </div>
          <div className="h-2 rounded-full bg-white/10 overflow-hidden">
            <div className="h-full bg-gradient-to-r from-cyan-400 via-purple-500 to-amber-400 transition-all duration-300" style={{ width: `${progress}%` }} />
          </div>
        </div>
      )}

      {errorMsg && (
        <div className="rounded-2xl bg-rose-500/15 border border-rose-400/50 p-4 text-xs sm:text-sm text-rose-200 flex items-center gap-2.5">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* ==================== TAB 1: USERNAME INTELLIGENCE (PRO ZERO-CLUTTER) ==================== */}
      {activeTab === 'username' && (
        <section className="rounded-3xl bg-[#070618] border border-purple-500/35 p-5 sm:p-7 space-y-6">
          <div className="space-y-3">
            <form onSubmit={runUsernameSearch} className="flex flex-col sm:flex-row gap-3">
              <input
                dir="ltr"
                value={usernameInput}
                onChange={(e) => setUsernameInput(e.target.value)}
                placeholder={isAr ? 'اكتب اسم المستخدم (مثلاً: torvalds أو أي يوزر انستا/تيك توك)...' : 'Enter username (e.g. torvalds)...'}
                className="flex-1 rounded-2xl bg-[#050411] border border-cyan-400/45 px-4 py-3.5 font-mono text-sm text-white focus:outline-none focus:border-amber-300"
              />
              <button
                type="submit"
                disabled={busy || usernameInput.trim().length < 2}
                className="px-7 py-3.5 rounded-2xl bg-gradient-to-r from-cyan-500 via-blue-500 to-purple-600 text-white font-display font-black text-sm flex items-center justify-center gap-2 disabled:opacity-45 shadow-[0_0_24px_-6px_rgba(34,211,238,0.55)]"
              >
                <UserSearch className="w-4 h-4" />
                <span>{isAr ? 'بحث شامل (30 منصة)' : 'Scan 30 Platforms'}</span>
              </button>
            </form>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-400">
              <span>
                {isAr
                  ? 'يعرض فقط الحسابات المرصودة فعلياً عبر جميع منصات التواصل والمطورين — بدون قوائم بحث يدوية.'
                  : 'Displays ONLY verified/indexed public accounts across social, video, messaging & developer platforms.'}
              </span>
              {providerStatus && (
                <span className={`px-2.5 py-0.5 rounded-full border font-mono text-[10px] font-bold ${
                  providerStatus.socialIndexProvider !== 'none'
                    ? 'bg-emerald-500/15 border-emerald-400/45 text-emerald-300'
                    : 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                }`}>
                  {providerStatus.socialIndexProvider !== 'none'
                    ? `Social Index: ${providerStatus.socialIndexProvider.toUpperCase()} LIVE`
                    : 'Social Index: Needs API Key'}
                </span>
              )}
            </div>
          </div>

          {usernameRes && (
            <div className="space-y-5">
              {/* Executive KPI Strip */}
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div className="rounded-2xl bg-emerald-500/10 border border-emerald-400/40 p-4">
                  <div className="text-[11px] text-emerald-300 font-semibold">{isAr ? 'حسابات تم العثور عليها' : 'Accounts Found'}</div>
                  <div className="font-display font-black text-3xl text-white mt-0.5">{foundUsernameAccounts.length}</div>
                </div>
                <div className="rounded-2xl bg-[#0B0920] border border-cyan-400/35 p-4">
                  <div className="text-[11px] text-cyan-300 font-semibold">{isAr ? 'متوسط نسبة التطابق' : 'Avg Confidence'}</div>
                  <div className="font-mono font-black text-3xl text-cyan-200 mt-0.5">{usernameRes.summary.avgConfidence ?? 0}%</div>
                </div>
                <div className="rounded-2xl bg-[#0B0920] border border-white/10 p-4">
                  <div className="text-[11px] text-slate-400 font-semibold">{isAr ? 'منصات تم فحصها' : 'Platforms Checked'}</div>
                  <div className="font-mono font-black text-3xl text-white mt-0.5">{usernameRes.summary.totalChecked}</div>
                </div>
                <div className="rounded-2xl bg-[#0B0920] border border-purple-400/30 p-4">
                  <div className="text-[11px] text-purple-300 font-semibold">{isAr ? 'مؤكدة API / مفهرسة' : 'API / Indexed'}</div>
                  <div className="font-mono font-black text-2xl text-purple-200 mt-1.5">
                    {usernameRes.summary.confirmed} / {usernameRes.summary.probable}
                  </div>
                </div>
              </div>

              {/* Category Chips for Found Accounts */}
              {usernameRes.summary.categoryBreakdown && Object.keys(usernameRes.summary.categoryBreakdown).length > 0 && (
                <div className="flex flex-wrap gap-2">
                  {Object.entries(usernameRes.summary.categoryBreakdown).map(([cat, count]) => (
                    <span key={cat} className="px-3 py-1 rounded-full bg-purple-500/15 border border-purple-400/35 text-xs font-semibold text-purple-200">
                      {cat}: <strong className="text-amber-300 font-mono">{count}</strong>
                    </span>
                  ))}
                </div>
              )}

              {/* Honest warning banner if Social Index API errored / rate-limited / quota exceeded */}
              {usernameRes.socialIndexProvider !== 'none' && usernameRes.socialIndexStatus && usernameRes.socialIndexStatus !== 'ok' && (
                <div className="rounded-2xl bg-amber-500/15 border border-amber-400/45 p-4 text-xs sm:text-sm text-amber-100 flex items-start gap-2.5">
                  <AlertTriangle className="w-5 h-5 text-amber-300 shrink-0 mt-0.5" />
                  <div className="space-y-1">
                    <div className="font-bold">
                      {isAr
                        ? `تنبيه: فهرس منصات التواصل (${usernameRes.socialIndexProvider.toUpperCase()}) غير متاح مؤقتاً (${usernameRes.socialIndexStatus})`
                        : `Notice: Social search index (${usernameRes.socialIndexProvider.toUpperCase()}) unavailable (${usernameRes.socialIndexStatus})`}
                    </div>
                    <p className="text-[11px] text-amber-200/85">
                      {usernameRes.socialIndexError || (isAr
                        ? 'تم وسم منصات التواصل كـ "غير مؤكدة" بدلاً من "غير موجودة" لحين توفر الخدمة أو الحصة الشهرية.'
                        : 'Social platforms are marked as unverified instead of not found until the search index recovers.')}
                    </p>
                  </div>
                </div>
              )}

              {/* CLEAN PRO FOUND ACCOUNT CARDS ONLY */}
              {foundUsernameAccounts.length > 0 ? (
                <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-4">
                  {foundUsernameAccounts.map((r) => (
                    <article
                      key={r.platform}
                      className={`rounded-2xl border p-5 flex flex-col justify-between gap-4 shadow-lg transition-all hover:-translate-y-0.5 ${platformBrandTone(r.platform)}`}
                    >
                      <div className="space-y-3">
                        <div className="flex items-start justify-between gap-3">
                          <div className="flex items-center gap-3 min-w-0">
                            {r.meta?.avatarUrl ? (
                              <img
                                src={r.meta.avatarUrl}
                                alt={r.platform}
                                onError={(e) => { e.currentTarget.style.display = 'none'; }}
                                className="w-12 h-12 rounded-2xl object-cover border border-white/25 shrink-0"
                              />
                            ) : (
                              <div className="w-12 h-12 rounded-2xl bg-white/10 border border-white/20 flex items-center justify-center font-display font-black text-base text-amber-200 shrink-0">
                                {r.platform.slice(0, 2).toUpperCase()}
                              </div>
                            )}
                            <div className="min-w-0">
                              <h3 className="font-display font-extrabold text-base text-white truncate">{r.platform}</h3>
                              <div className="text-[11px] text-slate-300 truncate" dir="ltr">@{usernameRes.query} • {r.category}</div>
                            </div>
                          </div>
                          <span className={`px-2.5 py-0.5 rounded-full border text-[10px] font-bold uppercase shrink-0 ${STATUS_BADGE[r.status] || STATUS_BADGE.probable}`}>
                            {r.status === 'confirmed'
                              ? (isAr ? 'مؤكد API' : 'VERIFIED')
                              : String(r.verificationMode || '').endsWith('_posts')
                                ? (isAr ? 'مرصود بمنشورات' : 'MENTIONS')
                                : (isAr ? 'مرصود' : 'INDEXED')}
                          </span>
                        </div>

                        {r.meta?.displayName && (
                          <div className="text-sm font-bold text-amber-100 line-clamp-1">{r.meta.displayName}</div>
                        )}
                        {r.meta?.bio && (
                          <p className="text-xs text-slate-300 leading-relaxed line-clamp-2">{r.meta.bio}</p>
                        )}

                        {/* Public Metrics Strip */}
                        <div className="flex flex-wrap gap-1.5 font-mono text-[10px]">
                          {r.meta?.followersText && <span className="px-2 py-0.5 rounded-md bg-white/10 text-cyan-200">👥 {r.meta.followersText}</span>}
                          {r.meta?.followers !== null && r.meta?.followers !== undefined && !r.meta?.followersText && (
                            <span className="px-2 py-0.5 rounded-md bg-white/10 text-cyan-200">👥 {r.meta.followers}</span>
                          )}
                          {r.meta?.postsText && <span className="px-2 py-0.5 rounded-md bg-white/10 text-amber-200">📄 {r.meta.postsText}</span>}
                          {r.meta?.publicRepos !== null && r.meta?.publicRepos !== undefined && (
                            <span className="px-2 py-0.5 rounded-md bg-white/10 text-purple-200">📦 {r.meta.publicRepos} repos</span>
                          )}
                          {r.meta?.karma !== null && r.meta?.karma !== undefined && (
                            <span className="px-2 py-0.5 rounded-md bg-white/10 text-emerald-200">★ {r.meta.karma}</span>
                          )}
                        </div>

                        {/* Confidence Bar */}
                        <div className="flex items-center gap-2 text-[11px] font-mono">
                          <div className="flex-1 h-1.5 rounded-full bg-white/10 overflow-hidden">
                            <div
                              className="h-full bg-gradient-to-r from-cyan-400 to-emerald-400"
                              style={{ width: `${r.matchScore}%` }}
                            />
                          </div>
                          <span className="text-emerald-300 font-bold">{r.matchScore}%</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 pt-3 border-t border-white/10">
                        <a
                          href={r.profileUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex-1 py-2 px-3 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/35 border border-cyan-400/45 text-cyan-100 text-xs font-bold inline-flex items-center justify-center gap-1.5 transition-colors"
                        >
                          <ExternalLink className="w-3.5 h-3.5" />
                          <span>{isAr ? 'فتح الحساب' : 'Open Profile'}</span>
                        </a>
                        <button
                          type="button"
                          onClick={() => handleCopyText(r.profileUrl, r.platform)}
                          className="py-2 px-3 rounded-xl bg-white/5 hover:bg-white/15 border border-white/15 text-xs font-semibold text-slate-200"
                        >
                          {copiedKey === r.platform ? '✓' : (isAr ? 'نسخ' : 'Copy')}
                        </button>
                      </div>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="rounded-2xl bg-[#0B0920] border border-white/10 p-8 text-center space-y-2">
                  <div className="text-sm font-bold text-white">
                    {isAr ? 'لم يتم العثور على حسابات عامة مطابقة لهذا اليوزر.' : 'No matching public accounts found.'}
                  </div>
                  <p className="text-xs text-slate-400">
                    {isAr
                      ? 'قد يكون الحساب خاصاً (Private) أو غير مفهرس بعد أو باسم مستخدم مختلف.'
                      : 'The account may be private, newly created, or use a different handle.'}
                  </p>
                </div>
              )}

              {/* Real Indexed Social/Web Mentions (ONLY actual API hits, zero Google Dork lists!) */}
              {Array.isArray(usernameRes.otherIndexedHits) && usernameRes.otherIndexedHits.length > 0 && (
                <div className="space-y-3 pt-2">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-sm font-extrabold text-cyan-200 flex items-center gap-2">
                      <Globe className="w-4 h-4 text-cyan-300" />
                      <span>
                        {isAr
                          ? `حسابات وروابط أخرى مرصودة (${usernameRes.otherIndexedHits.length})`
                          : `Other Indexed Mentions & Links (${usernameRes.otherIndexedHits.length})`}
                      </span>
                    </h3>
                    <span className="text-[10px] font-mono text-slate-400">
                      {isAr ? 'نتائج مفهرسة فعلية' : 'Real indexed hits'}
                    </span>
                  </div>
                  <div className="grid md:grid-cols-2 gap-3">
                    {usernameRes.otherIndexedHits.map((hit) => (
                      <article
                        key={hit.url}
                        className="rounded-2xl bg-[#0B0920] border border-cyan-400/25 p-4 flex flex-col justify-between gap-3 hover:border-cyan-400/50 transition-colors"
                      >
                        <div className="space-y-1.5 min-w-0">
                          <div className="flex items-center justify-between gap-2">
                            <span className="px-2 py-0.5 rounded-md bg-cyan-500/15 border border-cyan-400/35 text-[10px] font-mono text-cyan-200 truncate">
                              {hit.domain}
                            </span>
                          </div>
                          <h4 className="text-sm font-bold text-white line-clamp-2">{hit.title}</h4>
                          {hit.snippet && (
                            <p className="text-xs text-slate-300 leading-relaxed line-clamp-2">{hit.snippet}</p>
                          )}
                        </div>
                        <div className="flex items-center gap-2 pt-2 border-t border-white/10">
                          <a
                            href={hit.url}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="flex-1 py-1.5 px-3 rounded-xl bg-cyan-500/15 hover:bg-cyan-500/30 border border-cyan-400/40 text-cyan-100 text-xs font-bold inline-flex items-center justify-center gap-1.5"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            <span>{isAr ? 'فتح الرابط' : 'Open Link'}</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => handleCopyText(hit.url, hit.url)}
                            className="py-1.5 px-3 rounded-xl bg-white/5 hover:bg-white/15 border border-white/15 text-xs font-semibold text-slate-200"
                          >
                            {copiedKey === hit.url ? '✓' : (isAr ? 'نسخ' : 'Copy')}
                          </button>
                        </div>
                      </article>
                    ))}
                  </div>
                </div>
              )}

              {/* Optional Specialist Expandable Summary of Checked Sources */}
              {Array.isArray(usernameRes.checkedPlatforms) && usernameRes.checkedPlatforms.length > 0 && (
                <div className="pt-2">
                  <button
                    type="button"
                    onClick={() => setShowCheckedDetails((v) => !v)}
                    className="text-xs font-semibold text-slate-400 hover:text-cyan-300 inline-flex items-center gap-1.5"
                  >
                    <HelpCircle className="w-3.5 h-3.5" />
                    <span>
                      {showCheckedDetails
                        ? isAr ? 'إخفاء تفاصيل المنصات المفحوصة' : 'Hide checked platforms log'
                        : isAr
                          ? `تفاصيل المنصات المفحوصة (${usernameRes.summary.notFound} غير موجود • ${usernameRes.summary.unverified} غير مؤكد)`
                          : `Show checked platforms (${usernameRes.summary.notFound} not found)`}
                    </span>
                  </button>
                  {showCheckedDetails && (
                    <div className="mt-3 flex flex-wrap gap-1.5">
                      {usernameRes.checkedPlatforms.map((cp) => (
                        <span
                          key={cp.platform}
                          className={`px-2.5 py-1 rounded-lg border font-mono text-[10px] ${STATUS_BADGE[cp.status] || STATUS_BADGE.not_found}`}
                        >
                          {cp.platform}: {cp.status}
                        </span>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* ==================== TAB 2: IMAGE INTELLIGENCE ==================== */}
      {activeTab === 'image' && (
        <section className="rounded-3xl bg-[#070618] border border-purple-500/35 p-5 sm:p-7 space-y-5">
          <div className="rounded-2xl bg-amber-500/10 border border-amber-400/35 p-3.5 text-xs text-amber-100 flex items-center gap-2.5">
            <Lock className="w-4 h-4 text-amber-300 shrink-0" />
            <span>
              {isAr
                ? 'سياسة الخصوصية: لا يستخدم هذا المحرك أي تقنية للتعرف على الوجوه أو تتبع الأشخاص، ولا يرفع صورتك إلى أي خدمة خارجية تلقائياً.'
                : 'Privacy Policy: Strictly NO facial recognition or person tracking. Uploaded images are never auto-uploaded externally.'}
            </span>
          </div>

          <div className="grid lg:grid-cols-2 gap-5">
            <label className="cursor-pointer rounded-2xl bg-[#0B0920] hover:bg-purple-500/10 border-2 border-dashed border-purple-400/45 p-7 flex flex-col items-center justify-center text-center gap-2 transition-colors">
              <Upload className="w-8 h-8 text-purple-300" />
              <span className="text-sm font-bold text-white">{isAr ? 'ارفع صورة لتحليل Metadata وSHA-256 وdHash محلياً' : 'Upload image for local EXIF, SHA-256 & dHash'}</span>
              <span className="text-[11px] text-slate-400">JPG / PNG / WebP / TIFF (≤ 25 MB)</span>
              <input type="file" accept="image/*" onChange={handleImageFile} className="hidden" />
            </label>

            <form onSubmit={handleImageUrlLookup} className="rounded-2xl bg-[#0B0920] border border-white/10 p-5 flex flex-col justify-between gap-3">
              <div className="space-y-2">
                <label className="text-xs font-bold text-cyan-200">{isAr ? 'بحث عكسي عبر رابط صورة عام (اختياري)' : 'Reverse Search by Public Image URL (Optional)'}</label>
                <input
                  dir="ltr"
                  value={imageUrlInput}
                  onChange={(e) => setImageUrlInput(e.target.value)}
                  placeholder="https://example.com/photo.jpg"
                  className="w-full rounded-xl bg-[#050411] border border-white/15 px-3.5 py-2.5 font-mono text-xs text-white"
                />
              </div>
              <button
                type="submit"
                disabled={busy || !imageUrlInput.trim()}
                className="py-2.5 px-4 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-cyan-200 text-xs font-bold flex items-center justify-center gap-1.5 disabled:opacity-40"
              >
                <Globe className="w-4 h-4" />
                <span>{isAr ? 'تجهيز فحص البحث العكسي' : 'Run Reverse Image Lookup'}</span>
              </button>
            </form>
          </div>

          {localImageMeta && (
            <div className="space-y-4">
              <div className="grid md:grid-cols-3 gap-4 rounded-2xl bg-[#0B0920] border border-white/10 p-5">
                <div className="flex items-center justify-center bg-[#050411] rounded-xl p-2">
                  {localImageMeta.previewUrl ? (
                    <img src={localImageMeta.previewUrl} alt="Target" className="max-h-[200px] rounded-lg object-contain" />
                  ) : (
                    <ImageIcon className="w-10 h-10 text-slate-600" />
                  )}
                </div>
                <div className="md:col-span-2 space-y-2.5 text-xs">
                  <div className="font-bold text-white text-sm">{localImageMeta.fileName}</div>
                  <div className="font-mono text-slate-300">
                    {localImageMeta.dimensions?.width ?? '?'}×{localImageMeta.dimensions?.height ?? '?'}px • {Math.round(localImageMeta.sizeBytes / 1024)} KB • {localImageMeta.metadata.tagCount} EXIF tags
                  </div>
                  {localImageMeta.sha256 && (
                    <div dir="ltr" className="rounded-lg bg-[#050411] p-2 font-mono text-[10px] text-cyan-200 break-all">
                      <span className="text-slate-400">SHA-256: </span>{localImageMeta.sha256}
                    </div>
                  )}
                  {localImageMeta.dHash && (
                    <div dir="ltr" className="rounded-lg bg-[#050411] p-2 font-mono text-xs text-amber-200">
                      <span className="text-slate-400">Perceptual dHash (64-bit): </span>{localImageMeta.dHash}
                    </div>
                  )}
                  <div className="grid sm:grid-cols-2 gap-2 pt-1 text-slate-200">
                    <div>{isAr ? 'الكاميرا:' : 'Camera:'} <strong>{[localImageMeta.metadata.make, localImageMeta.metadata.model].filter(Boolean).join(' ') || '—'}</strong></div>
                    <div>{isAr ? 'التاريخ:' : 'Date:'} <strong>{localImageMeta.metadata.dateTimeOriginal || '—'}</strong></div>
                    <div>{isAr ? 'البرنامج:' : 'Software:'} <strong>{localImageMeta.metadata.software || '—'}</strong></div>
                    <div className="flex items-center gap-1">
                      <MapPin className="w-3.5 h-3.5 text-rose-300" />
                      <span>{localImageMeta.metadata.gps ? `${localImageMeta.metadata.gps.latitude}, ${localImageMeta.metadata.gps.longitude}` : (isAr ? 'لا يوجد GPS' : 'No GPS')}</span>
                    </div>
                  </div>
                </div>
              </div>

              {/* ELA Tampering Heatmap */}
              {localImageMeta.ela && (
                <div className="rounded-2xl bg-[#0B0920] border border-purple-500/35 p-5 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-sm font-bold text-purple-200">
                      {isAr ? 'تحليل التلاعب والتعديل (ELA — Error Level Analysis)' : 'Image Tampering Heatmap (ELA)'}
                    </h3>
                    <div className="flex flex-wrap gap-2 font-mono text-[10px]">
                      <span className="px-2 py-0.5 rounded bg-white/10 text-cyan-200">Mean Err: {localImageMeta.ela.meanError}</span>
                      <span className="px-2 py-0.5 rounded bg-white/10 text-amber-200">Max Err: {localImageMeta.ela.maxError}</span>
                      <span className="px-2 py-0.5 rounded bg-rose-500/20 text-rose-200">Hotspots: {localImageMeta.ela.hotspotPct}%</span>
                    </div>
                  </div>
                  <div className="grid sm:grid-cols-2 gap-3">
                    <div className="rounded-xl bg-[#050411] p-2 space-y-1">
                      <div className="text-[10px] font-mono text-slate-400 text-center">{isAr ? 'الصورة الأصلية' : 'ORIGINAL'}</div>
                      <img src={localImageMeta.previewUrl} alt="Original" className="max-h-[210px] mx-auto rounded-lg object-contain" />
                    </div>
                    <div className="rounded-xl bg-[#050411] p-2 space-y-1 border border-purple-400/30">
                      <div className="text-[10px] font-mono text-purple-300 text-center">ELA HEATMAP (JPEG Q=90 ×14)</div>
                      <img src={localImageMeta.ela.elaDataUrl} alt="ELA Heatmap" className="max-h-[210px] mx-auto rounded-lg object-contain" />
                    </div>
                  </div>
                  <p className="text-[11px] text-slate-400">
                    {isAr
                      ? 'المناطق الأكثر إضاءة تشير إلى فروقات في مستوى الضغط الرقمي (مفيد لرصد الأجزاء المعدّلة أو المُلصقة، ولا يُعد دليلاً قطعياً وحده).'
                      : 'Brighter regions reveal compression-level differences useful for spotting edits; interpret alongside EXIF metadata.'}
                  </p>
                </div>
              )}

              {/* 2-Image Visual Similarity Comparator */}
              <div className="rounded-2xl bg-[#0B0920] border border-cyan-400/35 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-cyan-200">
                    {isAr ? 'مقارنة التشابه البصري مع صورة ثانية (dHash)' : 'Compare Similarity With a Second Image (dHash)'}
                  </h3>
                  <label className="cursor-pointer px-3.5 py-1.5 rounded-xl bg-cyan-500/20 hover:bg-cyan-500/30 border border-cyan-400/45 text-xs font-bold text-cyan-100">
                    {compareMeta ? compareMeta.fileName : (isAr ? 'ارفع صورة ثانية للمقارنة' : 'Upload 2nd Image')}
                    <input type="file" accept="image/*" onChange={handleCompareImageFile} className="hidden" />
                  </label>
                </div>
                {similarityComparison && (
                  <div className="flex flex-wrap items-center gap-4 rounded-xl bg-[#050411] p-4 border border-white/10">
                    <div className={`font-display font-black text-3xl font-mono ${
                      similarityComparison.similarityPct >= 88 ? 'text-emerald-300'
                        : similarityComparison.similarityPct >= 70 ? 'text-amber-300'
                        : 'text-rose-300'
                    }`}>
                      {similarityComparison.similarityPct}%
                    </div>
                    <div className="text-xs text-slate-200 space-y-0.5">
                      <div className="font-bold">
                        {similarityComparison.similarityPct >= 92
                          ? (isAr ? 'نسخة مطابقة تقريباً أو معاد تحجيمها/ضغطها!' : 'Near-identical or resized/recompressed copy!')
                          : similarityComparison.similarityPct >= 75
                            ? (isAr ? 'تشابه بصري ملحوظ بين الصورتين.' : 'Notable visual similarity.')
                            : (isAr ? 'الصورتان مختلفتان بصرياً.' : 'Images appear visually distinct.')}
                      </div>
                      <div className="font-mono text-[11px] text-slate-400">
                        Hamming Distance: {similarityComparison.hammingDistance} / 64 bits
                      </div>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {imageReverseRes && (
            <div className="rounded-2xl bg-[#0B0920] border border-cyan-400/35 p-5 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-sm font-bold text-white">{isAr ? 'خدمات البحث العكسي الرسمية عن الصور' : 'Official Reverse Image Search'}</h3>
                <span className="font-mono text-[10px] px-2.5 py-0.5 rounded-full bg-white/10 text-amber-200">
                  {imageReverseRes.reverseSearchStatus}
                </span>
              </div>
              {imageReverseRes.note && <p className="text-xs text-slate-300">{imageReverseRes.note}</p>}
              <div className="flex flex-wrap gap-2">
                {[
                  { label: 'Google Lens', url: imageReverseRes.launchers?.googleLens },
                  { label: 'Bing Visual Search', url: imageReverseRes.launchers?.bingVisual },
                  { label: 'Yandex Images', url: imageReverseRes.launchers?.yandex },
                  { label: 'TinEye', url: imageReverseRes.launchers?.tineye }
                ].filter((x) => x.url).map((l) => (
                  <a
                    key={l.label}
                    href={l.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="px-3.5 py-2 rounded-xl bg-white/5 hover:bg-cyan-500/20 border border-white/15 hover:border-cyan-400/50 text-xs font-bold text-cyan-200 inline-flex items-center gap-1.5"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>{l.label}</span>
                  </a>
                ))}
              </div>
              {imageReverseRes.matches?.length > 0 && (
                <div className="grid sm:grid-cols-2 gap-2.5 pt-2">
                  {imageReverseRes.matches.map((m, idx) => (
                    <a key={idx} href={m.link} target="_blank" rel="noopener noreferrer" className="rounded-xl bg-[#050411] border border-white/10 hover:border-cyan-400/45 p-3 text-xs space-y-1">
                      <div className="font-bold text-white line-clamp-1">{m.title}</div>
                      <div className="text-slate-400">{m.source}</div>
                    </a>
                  ))}
                </div>
              )}
            </div>
          )}
        </section>
      )}

      {/* ==================== TAB 3: EMAIL INTELLIGENCE ==================== */}
      {activeTab === 'email' && (
        <section className="rounded-3xl bg-[#070618] border border-purple-500/35 p-5 sm:p-7 space-y-5">
          <form onSubmit={runEmailLookup} className="flex flex-col sm:flex-row gap-3">
            <input
              dir="ltr"
              type="email"
              value={emailInput}
              onChange={(e) => setEmailInput(e.target.value)}
              placeholder="name@company.com"
              className="flex-1 rounded-xl bg-[#050411] border border-cyan-400/45 px-4 py-3 font-mono text-sm text-white focus:outline-none focus:border-amber-300"
            />
            <button
              type="submit"
              disabled={busy || !emailInput.trim()}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-emerald-500 to-cyan-500 text-[#051218] font-display font-black text-sm flex items-center justify-center gap-2 disabled:opacity-45"
            >
              <Mail className="w-4 h-4" />
              <span>{isAr ? 'تحليل البريد والنطاق' : 'Analyze Email'}</span>
            </button>
          </form>

          {emailRes && (
            <div className="space-y-4">
              <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-3">
                <div className="rounded-2xl bg-[#0B0920] border border-cyan-400/35 p-4 text-center">
                  <div className="text-[11px] text-slate-400">{isAr ? 'درجة أمان النطاق' : 'Domain Posture'}</div>
                  <div className="font-display font-black text-3xl text-cyan-300 mt-1">{emailRes.postureScore}/100</div>
                </div>
                <div className="rounded-2xl bg-[#0B0920] border border-white/10 p-4">
                  <div className="text-[11px] text-slate-400">{isAr ? 'مزود البريد (MX)' : 'Mail Provider'}</div>
                  <div className="font-bold text-sm text-white mt-1">{emailRes.dns.mailProvider}</div>
                  <div className="text-[10px] font-mono text-slate-400 mt-0.5">{emailRes.dns.mxRecords.length} MX records</div>
                </div>
                <div className="rounded-2xl bg-[#0B0920] border border-white/10 p-4">
                  <div className="text-[11px] text-slate-400">SPF / DMARC / DKIM</div>
                  <div className="text-xs font-mono text-amber-200 mt-1 space-y-0.5">
                    <div>SPF: {emailRes.dns.spf.present ? emailRes.dns.spf.policy : 'MISSING'}</div>
                    <div>DMARC: {emailRes.dns.dmarc.policy}</div>
                    <div>DKIM: {emailRes.dns.dkim.foundSelectors.length ? emailRes.dns.dkim.foundSelectors.map((s) => s.selector).join(', ') : 'Not in common selectors'}</div>
                  </div>
                </div>
                <div className="rounded-2xl bg-[#0B0920] border border-white/10 p-4">
                  <div className="text-[11px] text-slate-400">{isAr ? 'التصنيف' : 'Classification'}</div>
                  <div className="text-xs text-slate-200 mt-1 space-y-1">
                    <div>{emailRes.structure.isDisposable ? '⚠ Disposable / Temp' : emailRes.structure.isAcademicOrGov ? '🏛 Academic / Gov' : emailRes.structure.isFreeProvider ? '📧 Free Webmail' : '🏢 Custom / Corporate'}</div>
                    {emailRes.gravatar?.status === 'confirmed' && (
                      <div className="text-emerald-300 font-semibold">✓ Public Gravatar Found</div>
                    )}
                  </div>
                </div>
              </div>

              {/* Breach Exposure Sources (Names ONLY — ZERO passwords!) */}
              <div className="rounded-2xl bg-[#0B0920] border border-purple-500/35 p-5 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-sm font-bold text-white flex items-center gap-2">
                    <ShieldAlert className="w-4 h-4 text-amber-300" />
                    <span>{isAr ? 'مؤشرات التعرض في التسريبات العامة المصرح بها' : 'Authorized Public Breach Indicators'}</span>
                  </h3>
                  <span className="text-[10px] text-slate-400">{emailRes.breachExposure.privacyNotice}</span>
                </div>

                <div className="grid md:grid-cols-2 gap-3">
                  {emailRes.breachExposure.sources.map((s) => (
                    <div key={s.source} className="rounded-xl bg-[#050411] border border-white/10 p-4 space-y-2">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-xs text-white">{s.source}</span>
                        <span className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                          s.status === 'checked_clean' ? 'bg-emerald-500/20 text-emerald-300'
                          : s.status === 'checked_exposed' ? 'bg-rose-500/20 text-rose-300'
                          : 'bg-amber-500/20 text-amber-200'
                        }`}>
                          {s.status === 'checked_clean' ? (isAr ? 'لا توجد تسريبات' : 'Clean')
                            : s.status === 'checked_exposed' ? `${s.count} ${isAr ? 'تسريب' : 'breaches'}`
                            : s.status}
                        </span>
                      </div>
                      {s.note && <p className="text-[11px] text-slate-400">{s.note}</p>}
                      {s.breaches?.length > 0 && (
                        <div className="flex flex-wrap gap-1.5 pt-1">
                          {s.breaches.map((b, i) => (
                            <span key={i} className="px-2 py-0.5 rounded bg-rose-500/15 border border-rose-400/35 text-[10px] font-mono text-rose-200">
                              {typeof b === 'string' ? b : `${b.name}${b.date ? ` (${b.date})` : ''}`}
                            </span>
                          ))}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}
        </section>
      )}

      {/* ==================== TAB 4: MULTI-SOURCE SEARCH ENGINE ==================== */}
      {activeTab === 'search' && (
        <section className="rounded-3xl bg-[#070618] border border-purple-500/35 p-5 sm:p-7 space-y-5">
          <form onSubmit={runMultiSearch} className="flex flex-col sm:flex-row gap-3">
            <input
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder={isAr ? 'ابحث عن اسم، شركة، مشروع، أو نطاق (مثل uomus.edu.iq)...' : 'Search name, project, topic, or domain (e.g. uomus.edu.iq)...'}
              className="flex-1 rounded-xl bg-[#050411] border border-cyan-400/45 px-4 py-3 text-sm text-white focus:outline-none focus:border-amber-300"
            />
            <button
              type="submit"
              disabled={busy || searchInput.trim().length < 2}
              className="px-6 py-3 rounded-xl bg-gradient-to-r from-amber-500 to-purple-600 text-[#070618] font-display font-black text-sm flex items-center justify-center gap-2 disabled:opacity-45"
            >
              <Search className="w-4 h-4" />
              <span>{isAr ? 'بحث متعدد المصادر' : 'Search All Sources'}</span>
            </button>
          </form>

          {searchRes && (
            <div className="space-y-4">
              <div className="flex flex-wrap items-center gap-2 text-xs">
                {searchRes.sources.map((s) => (
                  <span key={s.name} className={`px-2.5 py-1 rounded-full border font-mono text-[10px] ${
                    s.status === 'ok' ? 'bg-emerald-500/15 border-emerald-400/40 text-emerald-200' : 'bg-amber-500/15 border-amber-400/40 text-amber-200'
                  }`}>
                    {s.name}: {s.status === 'ok' ? `${s.count}` : s.status}
                  </span>
                ))}
                <span className="px-2.5 py-1 rounded-full bg-purple-500/15 border border-purple-400/35 text-[10px] text-purple-200 font-mono">
                  Deduped: {searchRes.duplicatesRemoved}
                </span>
              </div>

              <div className="space-y-2.5">
                {searchRes.results.map((r, idx) => (
                  <a
                    key={idx}
                    href={r.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="block rounded-2xl bg-[#0B0920] border border-white/10 hover:border-cyan-400/50 p-4 space-y-1.5 transition-colors"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-bold text-sm text-white">{r.title}</span>
                      <div className="flex items-center gap-2">
                        <span className="font-mono text-[10px] text-cyan-300">{r.matchScore}%</span>
                        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-bold uppercase ${STATUS_BADGE[r.verificationStatus] || STATUS_BADGE.unverified}`}>
                          {r.verificationStatus}
                        </span>
                      </div>
                    </div>
                    <p className="text-xs text-slate-300 line-clamp-2">{r.snippet}</p>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[10px] font-mono text-slate-400 pt-1">
                      <span>{r.source}</span>
                      <span>{new Date(r.collectedAt).toLocaleString()}</span>
                    </div>
                  </a>
                ))}
                {searchRes.results.length === 0 && (
                  <p className="text-xs text-slate-400 text-center py-6">{isAr ? 'لم يتم العثور على نتائج مطابقة عبر المصادر العامة.' : 'No matching public results found.'}</p>
                )}
              </div>
            </div>
          )}
        </section>
      )}

      {/* ==================== TAB 5: AI INTELLIGENCE ANALYSIS ==================== */}
      {activeTab === 'ai' && (
        <section className="rounded-3xl bg-[#070618] border border-purple-500/35 p-5 sm:p-7 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-display font-bold text-lg text-white flex items-center gap-2">
                <Sparkles className="w-5 h-5 text-amber-300" />
                <span>{isAr ? 'التحليل الاستخباراتي بالذكاء الاصطناعي' : 'AI Intelligence Analysis'}</span>
              </h2>
              <p className="text-xs text-slate-400 mt-0.5">
                {activeDossier
                  ? isAr ? `الهدف الحالي: ${activeDossier.target} (${activeDossier.investigationType})` : `Active Target: ${activeDossier.target}`
                  : isAr ? 'نفّذ بحثاً في أي تبويب أولاً ثم اطلب الملخص الاستخباراتي.' : 'Run any lookup first to generate a grounded AI brief.'}
              </p>
            </div>
            <div className="flex items-center gap-2">
              <select value={aiStyle} onChange={(e) => setAiStyle(e.target.value)} className="rounded-xl bg-[#050411] border border-white/15 px-3 py-2 text-xs text-amber-200">
                <option value="formal">{isAr ? 'تقرير رسمي احترافي' : 'Formal Report'}</option>
                <option value="iraqi">{isAr ? 'شرح عراقي مبسط' : 'Iraqi Friendly'}</option>
              </select>
              <button
                type="button"
                disabled={!activeDossier || aiBusy}
                onClick={handleRunAiAnalysis}
                className="px-4 py-2 rounded-xl bg-gradient-to-r from-purple-600 to-cyan-500 text-white text-xs font-bold flex items-center gap-1.5 disabled:opacity-40"
              >
                {aiBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>{isAr ? 'توليد الملخص' : 'Analyze'}</span>
              </button>
            </div>
          </div>

          {aiRes ? (
            <div className="rounded-2xl bg-[#0B0920] border border-purple-500/35 p-5 space-y-3">
              <div className="flex items-center justify-between text-[11px] font-mono text-purple-200">
                <span>{aiRes.providerName || aiRes.model}</span>
                <span>{new Date(aiRes.generatedAt).toLocaleString()}</span>
              </div>
              <div className="text-sm text-slate-100 leading-relaxed">
                <AiMessageContent text={aiRes.analysis} />
              </div>
            </div>
          ) : (
            <div className="rounded-2xl bg-[#0B0920] border border-dashed border-white/15 p-8 text-center text-xs text-slate-400">
              {isAr ? 'اضغط «توليد الملخص» لتلخيص النتائج المؤكدة، اكتشاف التناقضات، وتقدير درجة الثقة.' : 'Click Analyze to summarize verified hits, contradictions, and confidence levels.'}
            </div>
          )}

          {activeDossier && (
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => downloadJsonReport(`OSINT-${activeDossier.investigationType}.json`, { ...activeDossier, aiAnalysis: aiRes })}
                className="px-4 py-2 rounded-xl bg-cyan-500/20 border border-cyan-400/45 text-cyan-200 text-xs font-bold flex items-center gap-1.5"
              >
                <Download className="w-3.5 h-3.5" />
                <span>JSON</span>
              </button>
              <button
                type="button"
                onClick={() => downloadTextReport(`OSINT-${activeDossier.investigationType}.txt`, `${activeDossier.target}\n\n${aiRes?.analysis || JSON.stringify(activeDossier.findings, null, 2)}`)}
                className="px-4 py-2 rounded-xl bg-purple-500/20 border border-purple-400/45 text-purple-200 text-xs font-bold flex items-center gap-1.5"
              >
                <FileText className="w-3.5 h-3.5" />
                <span>TXT</span>
              </button>
            </div>
          )}
        </section>
      )}

      {/* ==================== TAB 6: SEARCH HISTORY ==================== */}
      {activeTab === 'history' && (
        <section className="rounded-3xl bg-[#070618] border border-purple-500/35 p-5 sm:p-7 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="font-display font-bold text-lg text-white flex items-center gap-2">
              <History className="w-5 h-5 text-cyan-300" />
              <span>{isAr ? 'سجل عمليات البحث المحفوظ محلياً' : 'Local Search History'}</span>
            </h2>
            {history.length > 0 && (
              <button type="button" onClick={clearHistory} className="px-3 py-1.5 rounded-xl bg-rose-500/15 border border-rose-400/40 text-rose-200 text-xs font-bold flex items-center gap-1.5">
                <Trash2 className="w-3.5 h-3.5" />
                <span>{isAr ? 'مسح الكل' : 'Clear All'}</span>
              </button>
            )}
          </div>

          {history.length === 0 ? (
            <p className="text-xs text-slate-400 text-center py-8">
              {isAr ? 'لا توجد عمليات بحث محفوظة بعد.' : 'No saved investigations yet.'}
            </p>
          ) : (
            <div className="space-y-2.5">
              {history.map((item) => (
                <div key={item.id} className="rounded-2xl bg-[#0B0920] border border-white/10 p-4 flex flex-wrap items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2">
                      <span className="px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-300 font-mono text-[10px] uppercase font-bold">{item.type}</span>
                      <span className="font-bold text-sm text-white truncate">{item.query}</span>
                    </div>
                    <div className="text-xs text-slate-400 mt-0.5">{item.summary} • {new Date(item.savedAt).toLocaleString()}</div>
                  </div>
                  <div className="flex items-center gap-2">
                    <button type="button" onClick={() => loadFromHistory(item)} className="px-3 py-1.5 rounded-lg bg-purple-500/20 border border-purple-400/40 text-purple-200 text-xs font-bold">
                      {isAr ? 'عرض' : 'Open'}
                    </button>
                    <button type="button" onClick={() => deleteHistoryItem(item.id)} className="p-1.5 rounded-lg hover:bg-rose-500/20 text-slate-400 hover:text-rose-300">
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
