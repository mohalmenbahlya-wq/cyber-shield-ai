import React, { useState } from 'react';
import QRCode from 'qrcode';
import {
  Shield,
  KeyRound,
  Flame,
  FileLock2,
  Copy,
  Check,
  Lock,
  Unlock,
  AlertTriangle,
  CheckCircle2,
  Download,
  Upload,
  QrCode,
  Sparkles,
  Users
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  splitSecretShamir,
  combineSecretShamir,
  encryptZkMessage,
  encryptFileLocal,
  decryptFileLocal
} from '../utils/zkCrypto';

export function ZeroKnowledgeVaultPage() {
  const { lang } = useApp();
  const isAr = lang === 'ar';

  const [activeTab, setActiveTab] = useState('shamir'); // 'shamir' | 'drop' | 'file'
  const [copiedId, setCopiedId] = useState('');

  // --- Tab 1: Shamir Secret Sharing ---
  const [shamirMode, setShamirMode] = useState('split'); // 'split' | 'combine'
  const [secretInput, setSecretInput] = useState('');
  const [totalShares, setTotalShares] = useState(5);
  const [threshold, setThreshold] = useState(3);
  const [generatedShares, setGeneratedShares] = useState([]);
  const [shareQrs, setShareQrs] = useState({});
  const [combineText, setCombineText] = useState('');
  const [recoveredSecret, setRecoveredSecret] = useState(null);
  const [shamirError, setShamirError] = useState('');

  // --- Tab 2: Burn-After-Reading Drop ---
  const [dropPlaintext, setDropPlaintext] = useState('');
  const [dropPassphrase, setDropPassphrase] = useState('');
  const [dropHint, setDropHint] = useState('');
  const [dropTtl, setDropTtl] = useState(60);
  const [dropMaxViews, setDropMaxViews] = useState(1);
  const [dropBusy, setDropBusy] = useState(false);
  const [dropResult, setDropResult] = useState(null);
  const [dropQr, setDropQr] = useState('');
  const [dropError, setDropError] = useState('');

  // --- Tab 3: Local File Encryptor ---
  const [fileMode, setFileMode] = useState('encrypt'); // 'encrypt' | 'decrypt'
  const [selectedFile, setSelectedFile] = useState(null);
  const [filePassword, setFilePassword] = useState('');
  const [fileBusy, setFileBusy] = useState(false);
  const [fileMsg, setFileMsg] = useState('');
  const [fileErr, setFileErr] = useState('');

  const copyValue = async (id, text) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      setTimeout(() => setCopiedId(''), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  // Handle Shamir Split
  const handleShamirSplit = async (e) => {
    e.preventDefault();
    setShamirError('');
    setGeneratedShares([]);
    setShareQrs({});
    try {
      const shares = await splitSecretShamir(secretInput, totalShares, threshold);
      setGeneratedShares(shares);
      const qrs = {};
      for (const s of shares) {
        qrs[s.index] = await QRCode.toDataURL(s.token, { width: 150, margin: 1, color: { dark: '#00d2ff', light: '#050816' } });
      }
      setShareQrs(qrs);
    } catch (err) {
      setShamirError(err.message);
    }
  };

  // Handle Shamir Combine
  const handleShamirCombine = async (e) => {
    e.preventDefault();
    setShamirError('');
    setRecoveredSecret(null);
    try {
      const lines = combineText
        .split(/\r?\n/)
        .map((l) => l.trim())
        .filter(Boolean);
      const out = await combineSecretShamir(lines);
      setRecoveredSecret(out);
    } catch (err) {
      setShamirError(err.message);
    }
  };

  // Handle Burn-After-Reading Drop
  const handleCreateDrop = async (e) => {
    e.preventDefault();
    setDropError('');
    setDropResult(null);
    setDropQr('');
    if (!dropPlaintext.trim()) return;
    setDropBusy(true);
    try {
      const encrypted = await encryptZkMessage(dropPlaintext, dropPassphrase);
      const res = await fetch('/api/zk-drop', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          ciphertext: encrypted.ciphertext,
          iv: encrypted.iv,
          salt: encrypted.salt,
          hasPassphrase: encrypted.hasPassphrase,
          hint: dropHint.trim(),
          ttlMinutes: dropTtl,
          maxViews: dropMaxViews
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || `HTTP ${res.status}`);

      // Key stays strictly in URL #fragment (NEVER sent to server!)
      const shareUrl = `${window.location.origin}/drop/${data.drop.id}#k=${encrypted.fragmentKey}`;
      const qr = await QRCode.toDataURL(shareUrl, { width: 190, margin: 1, color: { dark: '#f59e0b', light: '#050816' } });
      setDropResult({
        url: shareUrl,
        id: data.drop.id,
        expiresAt: data.drop.expiresAt,
        remainingViews: data.drop.remainingViews,
        hasPassphrase: data.drop.hasPassphrase
      });
      setDropQr(qr);
      setDropPlaintext('');
      setDropPassphrase('');
    } catch (err) {
      setDropError(err.message);
    } finally {
      setDropBusy(false);
    }
  };

  // Handle Local File Encrypt / Decrypt
  const handleFileProcess = async (e) => {
    e.preventDefault();
    setFileErr('');
    setFileMsg('');
    if (!selectedFile) return;
    setFileBusy(true);
    try {
      const buf = new Uint8Array(await selectedFile.arrayBuffer());
      if (fileMode === 'encrypt') {
        const encrypted = await encryptFileLocal(buf, selectedFile.name, filePassword);
        const blob = new Blob([encrypted], { type: 'application/octet-stream' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `${selectedFile.name}.cshield`;
        a.click();
        URL.revokeObjectURL(url);
        setFileMsg(
          isAr
            ? `تم تشفير الملف محلياً بـ AES-256-GCM وتنزيل "${selectedFile.name}.cshield" دون رفع أي بايت للخادم.`
            : `Encrypted locally with AES-256-GCM and downloaded "${selectedFile.name}.cshield" (0 bytes uploaded).`
        );
      } else {
        const { fileName, fileBytes } = await decryptFileLocal(buf, filePassword);
        const blob = new Blob([fileBytes], { type: 'application/octet-stream' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = fileName;
        a.click();
        URL.revokeObjectURL(url);
        setFileMsg(
          isAr
            ? `تم فك تشفير الملف محلياً واستعادة "${fileName}" بنجاح.`
            : `Decrypted locally and restored "${fileName}" successfully.`
        );
      }
      setFilePassword('');
    } catch (err) {
      setFileErr(err.message);
    } finally {
      setFileBusy(false);
    }
  };

  return (
    <div className="space-y-6 pb-12">
      {/* Military Vault Hero Header */}
      <div className="relative overflow-hidden rounded-3xl border border-amber-400/30 bg-gradient-to-br from-[#060919] via-[#0e0b27] to-[#140e1f] p-6 sm:p-8 shadow-[0_24px_70px_rgba(0,0,0,0.55)]">
        <div className="pointer-events-none absolute -top-24 -right-24 h-72 w-72 rounded-full bg-amber-500/15 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-24 h-72 w-72 rounded-full bg-purple-600/20 blur-3xl" />

        <div className="relative flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
          <div className="space-y-2">
            <div className="inline-flex items-center gap-2 rounded-full border border-amber-400/40 bg-amber-400/10 px-3 py-1 text-[11px] font-extrabold tracking-widest text-amber-300 uppercase">
              <Shield className="w-3.5 h-3.5" />
              <span>{isAr ? 'تشفير عسكري صفر-معرفة • ZERO-KNOWLEDGE VAULT' : 'MILITARY ZERO-KNOWLEDGE CRYPTO VAULT'}</span>
            </div>
            <h1 className="text-2xl sm:text-3xl font-extrabold text-white tracking-tight">
              {isAr ? 'الخزينة العسكرية وتقسيم المفاتيح السرية' : 'Zero-Knowledge Vault & Shamir Secret Sharing'}
            </h1>
            <p className="text-sm text-slate-300 max-w-3xl leading-relaxed">
              {isAr
                ? 'تشفير كامل داخل متصفحك فقط (AES-256-GCM + حقل غالوا GF(256) لتقسيم المفاتيح بين عدة أشخاص + رسائل تدمر نفسها فور القراءة). الخادم لا يرى أبداً مفتاحك أو نصك الأصلي.'
                : '100% client-side cryptography (AES-256-GCM + GF(256) Shamir Secret Sharing across custodians + Burn-After-Reading Drops). The server never sees your plaintext or decryption key.'}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <span className="rounded-xl border border-emerald-400/35 bg-emerald-500/15 px-3 py-1.5 text-xs font-mono font-bold text-emerald-300">
              AES-256-GCM
            </span>
            <span className="rounded-xl border border-amber-400/35 bg-amber-500/15 px-3 py-1.5 text-xs font-mono font-bold text-amber-300">
              GF(2^8) SHAMIR
            </span>
            <span className="rounded-xl border border-cyan-400/35 bg-cyan-500/15 px-3 py-1.5 text-xs font-mono font-bold text-cyan-300">
              PBKDF2-SHA256
            </span>
          </div>
        </div>
      </div>

      {/* 3-Mode Vault Switcher */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        {[
          {
            id: 'shamir',
            icon: Users,
            title: isAr ? 'تقسيم المفتاح السري (Shamir)' : 'Shamir Secret Sharing',
            desc: isAr ? 'قسّم أي سر على N أشخاص ولا يُفتح إلا باجتماع K منهم' : 'Split secret across N custodians; requires K to recover'
          },
          {
            id: 'drop',
            icon: Flame,
            title: isAr ? 'رسائل التدمير الذاتي (Burn Drop)' : 'Burn-After-Reading Drop',
            desc: isAr ? 'رابط مشفّر بـ #fragment يُدمّر نهائياً من الخادم بعد القراءة' : 'Zero-knowledge link permanently destroyed after viewing'
          },
          {
            id: 'file',
            icon: FileLock2,
            title: isAr ? 'مشفّر الملفات العسكري (.cshield)' : 'Local File Encryptor (.cshield)',
            desc: isAr ? 'تشفير وفك تشفير الملفات محلياً 100% بدون رفع أي بايت' : 'Encrypt/decrypt local files in-browser (0 bytes uploaded)'
          }
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`text-start rounded-2xl border p-4 transition-all ${
                active
                  ? 'border-amber-400/60 bg-gradient-to-br from-amber-500/15 via-purple-600/15 to-cyan-500/10 shadow-[0_0_25px_rgba(245,158,11,0.18)]'
                  : 'border-white/10 bg-[#0b1228]/80 hover:border-white/25'
              }`}
            >
              <div className="flex items-center gap-2.5">
                <span className={`p-2 rounded-xl ${active ? 'bg-amber-400/20 text-amber-300' : 'bg-white/5 text-slate-300'}`}>
                  <Icon className="w-4 h-4" />
                </span>
                <div className="font-bold text-sm text-white">{tab.title}</div>
              </div>
              <div className="text-xs text-slate-400 mt-2 leading-relaxed">{tab.desc}</div>
            </button>
          );
        })}
      </div>

      {/* ==================== TAB 1: SHAMIR SECRET SHARING ==================== */}
      {activeTab === 'shamir' && (
        <div className="rounded-3xl border border-white/10 bg-[#091024]/90 p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <KeyRound className="w-5 h-5 text-amber-400" />
                {isAr ? 'خوارزمية شامير لتقسيم الأسرار (GF(256) Threshold Cryptography)' : 'Shamir Secret Sharing — GF(256) Threshold Vault'}
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                {isAr
                  ? 'أمان رياضي مطلق (Information-Theoretic): امتلاك K-1 قطعة لا يكشف أي بت واحد من السر، مع تحقق SHA-256 ضد التلاعب.'
                  : 'Information-theoretically secure: holding K-1 shares reveals zero bits of the secret, with SHA-256 tamper verification.'}
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-white/10 bg-black/40 p-1">
              <button
                type="button"
                onClick={() => { setShamirMode('split'); setShamirError(''); }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                  shamirMode === 'split' ? 'bg-amber-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                {isAr ? 'تقسيم سر (Split)' : 'Split Secret'}
              </button>
              <button
                type="button"
                onClick={() => { setShamirMode('combine'); setShamirError(''); }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                  shamirMode === 'combine' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300 hover:text-white'
                }`}
              >
                {isAr ? 'استعادة السر (Reconstruct)' : 'Reconstruct Secret'}
              </button>
            </div>
          </div>

          {shamirError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{shamirError}</span>
            </div>
          )}

          {shamirMode === 'split' ? (
            <form onSubmit={handleShamirSplit} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  {isAr ? 'السر المراد تقسيمه (كلمة مرور رئيسية، عبارات استرداد محفظة، مفتاح سيرفر، نص سري)' : 'Secret to Split (Master key, seed phrase, credentials, classified note)'}
                </label>
                <textarea
                  rows={3}
                  value={secretInput}
                  onChange={(e) => setSecretInput(e.target.value)}
                  placeholder={isAr ? 'أدخل النص السري هنا — يُعالج داخل متصفحك فقط...' : 'Enter secret text here — processed 100% in your browser...'}
                  className="w-full rounded-xl border border-white/12 bg-black/40 p-3.5 text-sm text-white font-mono placeholder-slate-500 focus:border-amber-400 focus:outline-none"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="rounded-2xl border border-white/10 bg-black/25 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-300 mb-2">
                    <span>{isAr ? 'إجمالي عدد القطع / الحراس (N)' : 'Total Custodian Shares (N)'}</span>
                    <span className="font-mono font-extrabold text-amber-300 text-base">{totalShares}</span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={10}
                    value={totalShares}
                    onChange={(e) => {
                      const n = Number(e.target.value);
                      setTotalShares(n);
                      if (threshold > n) setThreshold(n);
                    }}
                    className="w-full accent-amber-400"
                  />
                </div>

                <div className="rounded-2xl border border-white/10 bg-black/25 p-4">
                  <div className="flex items-center justify-between text-xs text-slate-300 mb-2">
                    <span>{isAr ? 'الحد الأدنى المطلوب للفتح (K)' : 'Minimum Threshold to Unlock (K)'}</span>
                    <span className="font-mono font-extrabold text-cyan-300 text-base">{threshold}</span>
                  </div>
                  <input
                    type="range"
                    min={2}
                    max={totalShares}
                    value={threshold}
                    onChange={(e) => setThreshold(Number(e.target.value))}
                    className="w-full accent-cyan-400"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={!secretInput.trim()}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-500 to-orange-600 hover:from-amber-400 hover:to-orange-500 px-5 py-2.5 text-sm font-extrabold text-slate-950 shadow-lg shadow-amber-500/20 transition disabled:opacity-45"
              >
                <Sparkles className="w-4 h-4" />
                {isAr ? `تقسيم السر إلى ${totalShares} قطع (يتطلب ${threshold} للفتح)` : `Split into ${totalShares} Shares (${threshold} Required)`}
              </button>

              {generatedShares.length > 0 && (
                <div className="space-y-3 pt-2">
                  <div className="text-xs font-bold text-emerald-300 flex items-center gap-1.5">
                    <CheckCircle2 className="w-4 h-4" />
                    {isAr
                      ? `تم توليد ${generatedShares.length} قطع مستقلة بنجاح — وزّع كل قطعة على شخص أو مكان مختلف:`
                      : `Generated ${generatedShares.length} independent custodian shares — distribute each to a separate custodian:`}
                  </div>
                  <div className="grid grid-cols-1 lg:grid-cols-2 gap-3">
                    {generatedShares.map((s) => (
                      <div key={s.index} className="rounded-2xl border border-amber-400/25 bg-black/40 p-4 flex items-center gap-4">
                        {shareQrs[s.index] && (
                          <img
                            src={shareQrs[s.index]}
                            alt={`Share #${s.index}`}
                            className="w-20 h-20 rounded-xl border border-cyan-400/30 shrink-0"
                          />
                        )}
                        <div className="min-w-0 flex-1 space-y-2">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-xs font-extrabold text-amber-300">
                              {isAr ? `القطعة #${s.index} من ${s.total} (الحد: ${s.threshold})` : `Custodian Share #${s.index} of ${s.total} (Threshold: ${s.threshold})`}
                            </span>
                            <button
                              type="button"
                              onClick={() => copyValue(`share-${s.index}`, s.token)}
                              className="inline-flex items-center gap-1 rounded-lg border border-white/15 bg-white/5 hover:bg-white/10 px-2.5 py-1 text-[11px] text-cyan-200"
                            >
                              {copiedId === `share-${s.index}` ? <Check className="w-3 h-3 text-emerald-400" /> : <Copy className="w-3 h-3" />}
                              {copiedId === `share-${s.index}` ? (isAr ? 'تم النسخ' : 'Copied') : (isAr ? 'نسخ' : 'Copy')}
                            </button>
                          </div>
                          <div className="font-mono text-[11px] text-slate-300 break-all bg-black/50 rounded-lg p-2 border border-white/5" dir="ltr">
                            {s.token}
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </form>
          ) : (
            <form onSubmit={handleShamirCombine} className="space-y-4">
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5">
                  {isAr ? 'ألصق قطع الحراس (كل قطعة في سطر مستقل — بأي ترتيب)' : 'Paste Custodian Shares (one share per line, in any order)'}
                </label>
                <textarea
                  rows={5}
                  value={combineText}
                  onChange={(e) => setCombineText(e.target.value)}
                  placeholder="CS-SSS-v1-3-1-...&#10;CS-SSS-v1-3-4-...&#10;CS-SSS-v1-3-5-..."
                  dir="ltr"
                  className="w-full rounded-xl border border-white/12 bg-black/40 p-3.5 text-xs text-cyan-200 font-mono placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
                />
              </div>

              <button
                type="submit"
                disabled={!combineText.trim()}
                className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 px-5 py-2.5 text-sm font-extrabold text-white shadow-lg shadow-cyan-500/20 transition disabled:opacity-45"
              >
                <Unlock className="w-4 h-4" />
                {isAr ? 'دمج القطع واستعادة السر الأصلي' : 'Combine Shares & Reconstruct Secret'}
              </button>

              {recoveredSecret && (
                <div className="rounded-2xl border border-emerald-400/40 bg-emerald-950/30 p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-extrabold text-emerald-300 flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      {isAr
                        ? `تمت الاستعادة بنجاح والتحقق من سلامة البصمة (باستخدام ${recoveredSecret.thresholdUsed} قطع)`
                        : `Secret Reconstructed & SHA-256 Integrity Verified (${recoveredSecret.thresholdUsed} shares)`}
                    </span>
                    <button
                      type="button"
                      onClick={() => copyValue('recovered', recoveredSecret.secret)}
                      className="inline-flex items-center gap-1 rounded-lg border border-emerald-400/35 bg-emerald-500/15 px-2.5 py-1 text-xs text-emerald-200"
                    >
                      {copiedId === 'recovered' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                      {isAr ? 'نسخ السر' : 'Copy'}
                    </button>
                  </div>
                  <pre className="whitespace-pre-wrap break-all rounded-xl bg-black/50 p-3.5 text-sm font-mono text-white border border-emerald-400/20">
                    {recoveredSecret.secret}
                  </pre>
                </div>
              )}
            </form>
          )}
        </div>
      )}

      {/* ==================== TAB 2: BURN-AFTER-READING DROP ==================== */}
      {activeTab === 'drop' && (
        <div className="rounded-3xl border border-white/10 bg-[#091024]/90 p-5 sm:p-6 space-y-5">
          <div className="border-b border-white/10 pb-4">
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <Flame className="w-5 h-5 text-orange-400" />
              {isAr ? 'إنشاء رسالة تدمير ذاتي مشفّرة (Zero-Knowledge Burn Drop)' : 'Create Zero-Knowledge Burn-After-Reading Drop'}
            </h2>
            <p className="text-xs text-slate-400 mt-1">
              {isAr
                ? 'تُشفّر الرسالة داخل متصفحك بـ AES-256-GCM، ويُوضع مفتاح فك التشفير في جزء الرابط (#k=...) الذي لا يصل للخادم أبداً. فور فتحها تُحذف نهائياً من قاعدة البيانات.'
                : 'Encrypted in-browser with AES-256-GCM. The decryption key stays strictly in the URL #fragment (never sent to the server) and the ciphertext is permanently wiped after viewing.'}
            </p>
          </div>

          {dropError && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{dropError}</span>
            </div>
          )}

          <form onSubmit={handleCreateDrop} className="space-y-4">
            <textarea
              rows={4}
              value={dropPlaintext}
              onChange={(e) => setDropPlaintext(e.target.value)}
              placeholder={isAr ? 'اكتب الرسالة السرية أو بيانات الدخول التي تريد تدميرها فور القراءة...' : 'Write your confidential message or credentials...'}
              className="w-full rounded-xl border border-white/12 bg-black/40 p-3.5 text-sm text-white placeholder-slate-500 focus:border-orange-400 focus:outline-none"
            />

            <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
              <input
                type="password"
                value={dropPassphrase}
                onChange={(e) => setDropPassphrase(e.target.value)}
                placeholder={isAr ? 'كلمة سر إضافية (اختياري)' : 'Extra passphrase (optional)'}
                autoComplete="new-password"
                className="rounded-xl border border-white/12 bg-black/40 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:border-orange-400 focus:outline-none"
              />
              <input
                type="text"
                value={dropHint}
                onChange={(e) => setDropHint(e.target.value)}
                placeholder={isAr ? 'تلميح للمستلم (اختياري)' : 'Recipient hint (optional)'}
                className="rounded-xl border border-white/12 bg-black/40 px-3.5 py-2.5 text-xs text-white placeholder-slate-500 focus:border-orange-400 focus:outline-none"
              />
              <select
                value={dropTtl}
                onChange={(e) => setDropTtl(Number(e.target.value))}
                className="rounded-xl border border-white/12 bg-[#0d1630] px-3 py-2.5 text-xs text-white focus:border-orange-400 focus:outline-none"
              >
                <option value={15}>{isAr ? 'تنتهي خلال 15 دقيقة' : 'Expires in 15 min'}</option>
                <option value={60}>{isAr ? 'تنتهي خلال ساعة' : 'Expires in 1 hour'}</option>
                <option value={1440}>{isAr ? 'تنتهي خلال 24 ساعة' : 'Expires in 24 hours'}</option>
                <option value={10080}>{isAr ? 'تنتهي خلال 7 أيام' : 'Expires in 7 days'}</option>
              </select>
              <select
                value={dropMaxViews}
                onChange={(e) => setDropMaxViews(Number(e.target.value))}
                className="rounded-xl border border-white/12 bg-[#0d1630] px-3 py-2.5 text-xs text-white focus:border-orange-400 focus:outline-none"
              >
                <option value={1}>{isAr ? 'قراءة واحدة ثم تدمير' : '1 view then burn'}</option>
                <option value={2}>{isAr ? 'قراءتان ثم تدمير' : '2 views then burn'}</option>
                <option value={3}>{isAr ? '3 قراءات ثم تدمير' : '3 views then burn'}</option>
              </select>
            </div>

            <button
              type="submit"
              disabled={dropBusy || !dropPlaintext.trim()}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-rose-600 hover:from-orange-400 hover:to-rose-500 px-5 py-2.5 text-sm font-extrabold text-white shadow-lg shadow-orange-500/25 transition disabled:opacity-45"
            >
              <Flame className="w-4 h-4" />
              {dropBusy ? (isAr ? 'جارٍ التشفير والإنشاء...' : 'Encrypting...') : (isAr ? 'تشفير وإنشاء رابط التدمير الذاتي' : 'Encrypt & Generate Burn Link')}
            </button>
          </form>

          {dropResult && (
            <div className="rounded-2xl border border-amber-400/40 bg-amber-950/20 p-5 flex flex-col sm:flex-row items-center gap-5">
              {dropQr && (
                <img src={dropQr} alt="Burn Drop QR" className="w-32 h-32 rounded-2xl border border-amber-400/35 shrink-0" />
              )}
              <div className="min-w-0 flex-1 space-y-2.5 w-full">
                <div className="text-xs font-extrabold text-amber-300 flex items-center gap-1.5">
                  <QrCode className="w-4 h-4" />
                  {isAr ? 'رابط التدمير الذاتي جاهز — انسخه الآن (لن يظهر مرة أخرى!):' : 'Self-Destruct Link Ready — copy it now (never shown again):'}
                </div>
                <div className="font-mono text-xs text-cyan-200 break-all rounded-xl bg-black/50 p-3 border border-white/10" dir="ltr">
                  {dropResult.url}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => copyValue('drop-url', dropResult.url)}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-amber-500 hover:bg-amber-400 px-4 py-2 text-xs font-extrabold text-slate-950 transition"
                  >
                    {copiedId === 'drop-url' ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copiedId === 'drop-url' ? (isAr ? 'تم النسخ!' : 'Copied!') : (isAr ? 'نسخ الرابط السري' : 'Copy Secret Link')}
                  </button>
                  <span className="text-[11px] text-slate-400">
                    {isAr ? `عدد القراءات: ${dropResult.remainingViews}` : `Max views: ${dropResult.remainingViews}`}
                    {dropResult.hasPassphrase ? (isAr ? ' • محمي بكلمة سر إضافية' : ' • Passphrase Locked') : ''}
                  </span>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* ==================== TAB 3: LOCAL FILE ENCRYPTOR ==================== */}
      {activeTab === 'file' && (
        <div className="rounded-3xl border border-white/10 bg-[#091024]/90 p-5 sm:p-6 space-y-5">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-4">
            <div>
              <h2 className="text-lg font-bold text-white flex items-center gap-2">
                <FileLock2 className="w-5 h-5 text-cyan-400" />
                {isAr ? 'مشفّر الملفات العسكري المحلي (.cshield — AES-256-GCM)' : 'Military Local File Encryptor (.cshield — AES-256-GCM)'}
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                {isAr
                  ? 'يتم تشفير وفك تشفير ملفاتك بالكامل داخل ذاكرة متصفحك (PBKDF2 120,000 دورة + AES-256-GCM) دون إرسال بايت واحد عبر الإنترنت.'
                  : 'Encrypts & decrypts files 100% inside browser memory (120k-iter PBKDF2-SHA256 + AES-256-GCM). Zero bytes ever leave your device.'}
              </p>
            </div>
            <div className="inline-flex rounded-xl border border-white/10 bg-black/40 p-1">
              <button
                type="button"
                onClick={() => { setFileMode('encrypt'); setFileErr(''); setFileMsg(''); }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                  fileMode === 'encrypt' ? 'bg-cyan-500 text-slate-950' : 'text-slate-300'
                }`}
              >
                {isAr ? 'تشفير ملف' : 'Encrypt File'}
              </button>
              <button
                type="button"
                onClick={() => { setFileMode('decrypt'); setFileErr(''); setFileMsg(''); }}
                className={`px-3.5 py-1.5 rounded-lg text-xs font-bold transition ${
                  fileMode === 'decrypt' ? 'bg-purple-500 text-white' : 'text-slate-300'
                }`}
              >
                {isAr ? 'فك تشفير .cshield' : 'Decrypt .cshield'}
              </button>
            </div>
          </div>

          {fileErr && (
            <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-4 py-3 text-xs text-rose-200 flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              <span>{fileErr}</span>
            </div>
          )}
          {fileMsg && (
            <div className="rounded-xl border border-emerald-500/40 bg-emerald-950/35 px-4 py-3 text-xs text-emerald-200 flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>{fileMsg}</span>
            </div>
          )}

          <form onSubmit={handleFileProcess} className="space-y-4">
            <label className="flex flex-col items-center justify-center rounded-2xl border-2 border-dashed border-cyan-400/30 bg-black/30 hover:bg-black/45 p-7 cursor-pointer transition">
              <Upload className="w-7 h-7 text-cyan-400 mb-2" />
              <span className="text-sm font-bold text-white">
                {selectedFile
                  ? `${selectedFile.name} (${(selectedFile.size / 1024).toFixed(1)} KB)`
                  : fileMode === 'encrypt'
                    ? (isAr ? 'اختر أي ملف لتشفيره محلياً (PDF, صور, وثائق, ZIP...)' : 'Select any file to encrypt locally')
                    : (isAr ? 'اختر ملف .cshield لفك تشفيره محلياً' : 'Select a .cshield file to decrypt locally')}
              </span>
              <input
                type="file"
                onChange={(e) => setSelectedFile(e.target.files?.[0] || null)}
                className="hidden"
              />
            </label>

            <div className="flex flex-col sm:flex-row gap-3">
              <input
                type="password"
                value={filePassword}
                onChange={(e) => setFilePassword(e.target.value)}
                placeholder={isAr ? 'أدخل كلمة سر قوية (6 أحرف فأكثر)...' : 'Enter strong passphrase (min 6 chars)...'}
                autoComplete="new-password"
                className="flex-1 rounded-xl border border-white/12 bg-black/40 px-4 py-2.5 text-sm text-white placeholder-slate-500 focus:border-cyan-400 focus:outline-none"
              />
              <button
                type="submit"
                disabled={fileBusy || !selectedFile || filePassword.length < 6}
                className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-purple-600 hover:from-cyan-400 hover:to-purple-500 px-6 py-2.5 text-sm font-extrabold text-white shadow-lg transition disabled:opacity-45"
              >
                {fileMode === 'encrypt' ? <Lock className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                {fileBusy
                  ? (isAr ? 'جارٍ المعالجة...' : 'Processing...')
                  : fileMode === 'encrypt'
                    ? (isAr ? 'تشفير وتنزيل .cshield' : 'Encrypt & Download')
                    : (isAr ? 'فك التشفير وتنزيل الأصلي' : 'Decrypt & Download')}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
}
