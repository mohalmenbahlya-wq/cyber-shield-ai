import React, { useState } from 'react';
import {
  FileCheck2,
  Upload,
  Hash,
  Loader2,
  FileDown,
  Radio,
  AlertTriangle,
  Copy,
  Check,
  ChevronDown,
  ChevronUp,
  CheckCircle2,
  ShieldAlert,
  Cpu,
  Smartphone,
  FileWarning
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiPost } from '../utils/api';
import { downloadJsonReport, downloadTextReport } from '../utils/downloadReport';

export function FileHashAnalyzerPage() {
  const { lang, t } = useApp();
  const [inputMode, setInputMode] = useState('file'); // 'file' | 'hash'
  const [sha256Input, setSha256Input] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [copiedHash, setCopiedHash] = useState(false);
  const [showOptionalSources, setShowOptionalSources] = useState(false);

  const handleFileChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setError('');
    if (file.size > 10 * 1024 * 1024) {
      setError(lang === 'ar' ? 'الحد الأقصى لحجم الملف هو 10 ميجابايت.' : 'Maximum file size is 10 MB.');
      return;
    }
    setSelectedFile(file);
    try {
      const buf = await file.arrayBuffer();
      const digest = await window.crypto.subtle.digest('SHA-256', buf);
      const hex = Array.from(new Uint8Array(digest))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      setSha256Input(hex);

      setLoading(true);
      const bytes = new Uint8Array(buf);
      let binary = '';
      for (let i = 0; i < bytes.byteLength; i += 0x8000) {
        binary += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      }
      const fileBase64 = btoa(binary);
      const res = await apiPost('/tools/file-hash', {
        fileBase64,
        fileName: file.name,
        fileSize: file.size
      });
      setResult(res);
    } catch (err) {
      setError(err.message || 'File hash analysis failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleHashLookup = async (e) => {
    e?.preventDefault();
    setError('');
    if (!/^[a-fA-F0-9]{64}$/.test(sha256Input.trim())) {
      setError(lang === 'ar' ? 'يرجى إدخال بصمة SHA-256 صالحة (64 خانة ست عشرية).' : 'Enter a valid 64-character SHA-256 hexadecimal hash.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiPost('/tools/file-hash', { sha256: sha256Input.trim() });
      setResult(res);
    } catch (err) {
      setError(err.message || 'Hash lookup failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleCopyHash = async () => {
    if (!result?.hashes?.sha256) return;
    try {
      await navigator.clipboard.writeText(result.hashes.sha256);
      setCopiedHash(true);
      setTimeout(() => setCopiedHash(false), 1800);
    } catch {
      // Ignore clipboard failure
    }
  };

  const exportText = () => {
    if (!result) return;
    const lines = [
      'CYBER SHIELD AI — File Hash Analysis Report',
      `Analyzed At: ${result.analyzedAt}`,
      `File Name: ${result.fileName || 'Hash lookup only'}`,
      `File Size: ${result.fileSizeBytes ?? 'N/A'} bytes`,
      `SHA-256: ${result.hashes.sha256}`,
      `SHA-1: ${result.hashes.sha1 || 'N/A'}`,
      `MD5: ${result.hashes.md5 || 'N/A'}`,
      `EICAR Test Hash: ${result.isEicarTestHash}`,
      '',
      'Threat Intelligence Sources:',
      ...result.tiSources.map((s) => `- ${s.name} [${s.status}]: ${s.detail}`)
    ].join('\n');
    downloadTextReport(`file-hash-${result.hashes.sha256.slice(0, 12)}.txt`, lines);
  };

  const activeSources = (result?.tiSources || []).filter((s) => s.status !== 'not-configured');
  const optionalSources = (result?.tiSources || []).filter((s) => s.status === 'not-configured');

  return (
    <div className="space-y-5">
      {/* Unified Executive Header + Dual-Mode Switcher Shell */}
      <div className="rounded-3xl border border-slate-200/80 dark:border-cyan-400/25 bg-white/95 dark:bg-[#070B1E] dark:bg-gradient-to-b dark:from-[#0A1128] dark:to-[#050816] backdrop-blur-2xl shadow-xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-slate-200/70 dark:border-cyan-400/15 flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="space-y-1">
            <div className="flex items-center gap-2.5 flex-wrap">
              <h1 className="font-display text-2xl sm:text-3xl font-extrabold flex items-center gap-2.5">
                <FileCheck2 className="w-6 h-6 text-cyan-400" />
                <span>{lang === 'ar' ? 'محلل بصمة الملفات' : 'File Hash Analyzer'}</span>
              </h1>
              <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-0.5 text-[10px] font-bold text-emerald-600 dark:text-emerald-300">
                <Radio className="w-3 h-3 animate-pulse" />
                <span>{lang === 'ar' ? 'تحليل APK / PDF / سكربتات + VirusTotal' : 'APK / PDF / SCRIPT TRIAGE + VT'}</span>
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {lang === 'ar'
                ? 'تحليل ساكن آمن 100% للملفات وتطبيقات الأندرويد APK وملفات PDF والسكربتات (بدون تشغيل أو حفظ) مع فحص البصمة عبر VirusTotal وCIRCL وOTX.'
                : '100% safe in-memory static triage for APK, PDF, Office & scripts (zero execution, zero disk storage) + SHA-256 verification via VirusTotal, CIRCL & OTX.'}
            </p>
          </div>

          <div className="inline-grid grid-cols-2 gap-1 p-1 rounded-2xl bg-slate-100 dark:bg-[#040715] border border-slate-200 dark:border-white/10 shrink-0">
            <button
              type="button"
              onClick={() => setInputMode('file')}
              className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                inputMode === 'file'
                  ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-cyan-400'
              }`}
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'رفع ملف' : 'Upload File'}</span>
            </button>
            <button
              type="button"
              onClick={() => setInputMode('hash')}
              className={`inline-flex items-center justify-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-bold transition-all ${
                inputMode === 'hash'
                  ? 'bg-gradient-to-r from-blue-600 to-cyan-500 text-white shadow-sm'
                  : 'text-slate-600 dark:text-slate-300 hover:text-cyan-400'
              }`}
            >
              <Hash className="w-3.5 h-3.5" />
              <span>{lang === 'ar' ? 'فحص بصمة SHA-256' : 'Lookup SHA-256'}</span>
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-4">
          {inputMode === 'file' ? (
            <label className="flex flex-col items-center justify-center border-2 border-dashed border-cyan-400/35 rounded-2xl p-7 cursor-pointer hover:border-cyan-400 bg-slate-100/60 dark:bg-navy-900/40 transition-colors text-center">
              {loading ? (
                <Loader2 className="w-8 h-8 text-cyan-400 animate-spin mb-2" />
              ) : (
                <Upload className="w-8 h-8 text-cyan-400 mb-2" />
              )}
              <span className="font-semibold text-sm">
                {selectedFile
                  ? `${selectedFile.name} (${selectedFile.size.toLocaleString()} bytes)`
                  : lang === 'ar'
                    ? 'اضغط لاختيار ملف للفحص الفوري (بحد أقصى 10 MB)'
                    : 'Click to select any file for instant inspection (max 10 MB)'}
              </span>
              <span className="text-xs text-slate-500 dark:text-slate-400 mt-1">
                {lang === 'ar' ? 'تُحسب البصمة في الذاكرة فقط ولا يُحفظ الملف على الخادم' : 'Computed in memory only — uploaded files are never stored'}
              </span>
              <input type="file" onChange={handleFileChange} className="hidden" />
            </label>
          ) : (
            <form onSubmit={handleHashLookup} className="space-y-3">
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  value={sha256Input}
                  onChange={(e) => setSha256Input(e.target.value)}
                  placeholder="SHA-256 (64 hex chars)..."
                  className="flex-1 px-4 py-3 rounded-xl bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-cyan-400/25 font-mono text-xs sm:text-sm"
                  dir="ltr"
                />
                <button
                  type="submit"
                  disabled={loading}
                  className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-bold text-sm hover:brightness-110 disabled:opacity-60"
                >
                  {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Hash className="w-4 h-4" />}
                  <span>{loading ? t.common.loading : lang === 'ar' ? 'فحص البصمة' : 'Verify Hash'}</span>
                </button>
              </div>
              <div className="flex flex-wrap items-center gap-2 text-xs">
                <span className="text-slate-500">{lang === 'ar' ? 'عينة اختبار قياسية:' : 'Standard test sample:'}</span>
                <button
                  type="button"
                  onClick={() => setSha256Input('275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f')}
                  className="px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-white/5 font-mono text-[11px] hover:border-cyan-400/40 border border-transparent"
                >
                  EICAR Standard Test Hash
                </button>
              </div>
            </form>
          )}

          {error && (
            <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-500 font-medium">
              {error}
            </div>
          )}
        </div>
      </div>

      {/* Organized Results Panel */}
      {result && (
        <div className="rounded-3xl border border-slate-200/80 dark:border-cyan-400/25 bg-white/85 dark:bg-[#070B1E]/95 backdrop-blur-2xl shadow-2xl overflow-hidden">
          <div className="p-5 sm:p-6 bg-gradient-to-r from-[#040B1E] via-[#071535] to-[#0B1130] text-white flex flex-col lg:flex-row lg:items-center justify-between gap-4 border-b border-cyan-400/20">
            <div className="space-y-1.5 min-w-0">
              <div className="text-xs font-mono text-cyan-300">
                {result.fileName ? `${result.fileName} (${result.fileSizeBytes?.toLocaleString()} bytes)` : 'Direct SHA-256 Lookup'}
              </div>
              <div className="flex items-center gap-2">
                <span className="font-mono text-xs text-white break-all" dir="ltr">
                  SHA-256: {result.hashes.sha256}
                </span>
                <button
                  type="button"
                  onClick={handleCopyHash}
                  className="p-1.5 rounded-lg bg-white/10 hover:bg-white/20 text-cyan-300 shrink-0"
                  title={lang === 'ar' ? 'نسخ SHA-256' : 'Copy SHA-256'}
                >
                  {copiedHash ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                </button>
              </div>
              {result.hashes.sha1 && (
                <div className="font-mono text-[11px] text-slate-300 break-all" dir="ltr">
                  SHA-1: {result.hashes.sha1} | MD5: {result.hashes.md5}
                </div>
              )}
            </div>
            <div className="flex gap-2 shrink-0">
              <button
                type="button"
                onClick={exportText}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-white/10 border border-cyan-400/30 text-xs font-semibold text-white"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>TXT</span>
              </button>
              <button
                type="button"
                onClick={() => downloadJsonReport(`hash-${result.hashes.sha256.slice(0, 12)}`, result)}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-xs font-bold text-white"
              >
                <FileDown className="w-3.5 h-3.5" />
                <span>JSON</span>
              </button>
            </div>
          </div>

          <div className="p-5 sm:p-6 space-y-4">
            {result.isEicarTestHash && (
              <div className="rounded-2xl border border-amber-400/35 bg-amber-500/10 p-4 flex items-center gap-3 text-xs sm:text-sm text-amber-700 dark:text-amber-200">
                <AlertTriangle className="w-5 h-5 text-amber-500 shrink-0" />
                <span>
                  {lang === 'ar'
                    ? 'هذه البصمة تطابق ملف الاختبار القياسي الآمن EICAR المستخدم لاختبار برامج الحماية.'
                    : 'Matches the harmless EICAR standard antivirus test file signature.'}
                </span>
              </div>
            )}

            {result.staticTriage && (
              <div className="rounded-2xl border border-purple-400/30 bg-gradient-to-br from-[#070B1E] via-[#0B0F28] to-[#120A26] p-4 sm:p-5 text-white space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-2">
                    <Cpu className="w-5 h-5 text-cyan-300" />
                    <h2 className="font-display font-bold text-sm sm:text-base">
                      {lang === 'ar' ? 'التحليل الساكن العميق للملف (Static Malware Triage)' : 'Deep Static File Triage (Zero Execution)'}
                    </h2>
                  </div>
                  <div className="flex items-center gap-2 flex-wrap font-mono text-xs">
                    <span className="px-2.5 py-1 rounded-full bg-white/10 text-cyan-200 border border-cyan-400/30">
                      {result.staticTriage.detectedLabel}
                    </span>
                    <span className="px-2.5 py-1 rounded-full bg-white/10 text-purple-200 border border-purple-400/30">
                      Entropy: {result.staticTriage.entropy}/8.0
                    </span>
                    <span
                      className={`px-3 py-1 rounded-full font-extrabold uppercase border ${
                        result.staticTriage.riskScore >= 60
                          ? 'bg-rose-500/25 text-rose-200 border-rose-400/50'
                          : result.staticTriage.riskScore >= 30
                            ? 'bg-amber-500/20 text-amber-200 border-amber-400/45'
                            : 'bg-emerald-500/20 text-emerald-200 border-emerald-400/45'
                      }`}
                    >
                      Risk: {result.staticTriage.riskScore}/100 ({result.staticTriage.riskTier})
                    </span>
                  </div>
                </div>

                {/* Android APK Summary */}
                {result.staticTriage.apkDetails && (
                  <div className="rounded-xl border border-cyan-400/25 bg-black/35 p-3.5 space-y-2 text-xs">
                    <div className="flex items-center gap-2 font-bold text-cyan-300">
                      <Smartphone className="w-4 h-4" />
                      <span>
                        {lang === 'ar'
                          ? `تحليل حزمة أندرويد APK (${result.staticTriage.apkDetails.totalEntries} ملف داخلي • DEX: ${result.staticTriage.apkDetails.dexCount} • موقّع: ${result.staticTriage.apkDetails.hasSignature ? 'نعم' : 'لا'})`
                          : `Android APK Inspection (${result.staticTriage.apkDetails.totalEntries} entries • DEX: ${result.staticTriage.apkDetails.dexCount} • Signed: ${result.staticTriage.apkDetails.hasSignature ? 'Yes' : 'No'})`}
                      </span>
                    </div>
                    {result.staticTriage.apkDetails.dangerousPermissions.length > 0 && (
                      <div className="flex flex-wrap gap-1.5">
                        {result.staticTriage.apkDetails.dangerousPermissions.map((p) => (
                          <span
                            key={p.permission}
                            title={lang === 'ar' ? p.ar : p.en}
                            className={`px-2 py-0.5 rounded-lg border font-mono text-[10px] font-bold ${
                              p.severity === 'Critical'
                                ? 'bg-rose-500/25 text-rose-200 border-rose-400/50'
                                : p.severity === 'High'
                                  ? 'bg-orange-500/20 text-orange-200 border-orange-400/45'
                                  : 'bg-amber-500/15 text-amber-200 border-amber-400/40'
                            }`}
                          >
                            {p.permission.replace('android.permission.', '')}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>
                )}

                {/* Findings List */}
                {result.staticTriage.findings.length === 0 ? (
                  <div className="rounded-xl border border-emerald-400/30 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                    {lang === 'ar'
                      ? 'لم تُرصد مؤشرات خبيثة بنيوية (انتحال امتداد / سكربتات PDF / صلاحيات تجسس APK / أوامر مشفّرة).'
                      : 'No structural static malware indicators detected in this file.'}
                  </div>
                ) : (
                  <div className="grid gap-2">
                    {result.staticTriage.findings.map((f) => (
                      <div key={f.id} className="rounded-xl border border-white/10 bg-black/35 p-3 flex items-start gap-2.5 text-xs">
                        <ShieldAlert className={`w-4 h-4 shrink-0 mt-0.5 ${f.severity === 'Critical' || f.severity === 'High' ? 'text-rose-400' : 'text-amber-400'}`} />
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-bold text-white">{f.title[lang] || f.title.en}</span>
                            <span className="font-mono text-[10px] px-2 py-0.5 rounded bg-white/10 text-amber-200">+{f.points}</span>
                          </div>
                          <div className="font-mono text-[11px] text-cyan-200/80 mt-0.5 break-all" dir="ltr">{f.evidence}</div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}

                {/* Extracted IOCs (Defanged URLs & Public IPs) */}
                {(result.staticTriage.extractedIocs?.urls?.length > 0 || result.staticTriage.extractedIocs?.publicIps?.length > 0) && (
                  <div className="rounded-xl border border-white/10 bg-black/40 p-3 space-y-1.5 text-[11px] font-mono" dir="ltr">
                    <div className="text-amber-300 font-bold">
                      Extracted IOCs ({result.staticTriage.extractedIocs.urls.length} URLs • {result.staticTriage.extractedIocs.publicIps.length} Public IPs)
                    </div>
                    {result.staticTriage.extractedIocs.publicIps.length > 0 && (
                      <div className="text-rose-200">IPs: {result.staticTriage.extractedIocs.publicIps.join(', ')}</div>
                    )}
                    {result.staticTriage.extractedIocs.urls.slice(0, 6).map((u, i) => (
                      <div key={i} className="text-cyan-200 truncate">{u.defanged}</div>
                    ))}
                  </div>
                )}
              </div>
            )}

            <div className="space-y-2.5">
              <h2 className="font-display font-bold text-sm sm:text-base flex items-center gap-2">
                <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                <span>{lang === 'ar' ? 'نتائج مصادر Threat Intelligence المتصلة' : 'Connected Threat Intelligence Results'}</span>
              </h2>
              <div className="grid md:grid-cols-2 gap-3">
                {activeSources.map((src) => (
                  <div
                    key={src.name}
                    className={`rounded-2xl border p-4 space-y-1.5 ${
                      src.status === 'malicious-flagged'
                        ? 'border-rose-500/40 bg-rose-500/10'
                        : 'border-slate-200 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center justify-between text-xs sm:text-sm font-bold">
                      <span>{src.name}</span>
                      <span
                        className={`font-mono text-[10px] uppercase px-2 py-0.5 rounded-full ${
                          src.status === 'malicious-flagged'
                            ? 'bg-rose-500/20 text-rose-400'
                            : 'bg-emerald-500/15 text-emerald-500 dark:text-emerald-300'
                        }`}
                      >
                        {src.status}
                      </span>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-slate-300">{src.detail}</p>
                  </div>
                ))}
              </div>
            </div>

            {optionalSources.length > 0 && (
              <div className="border-t border-slate-200/70 dark:border-white/10 pt-3">
                <button
                  type="button"
                  onClick={() => setShowOptionalSources((v) => !v)}
                  className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500 dark:text-slate-400 hover:text-cyan-400"
                >
                  <span>
                    {lang === 'ar'
                      ? `مصادر اختيارية إضافية غير مفعّلة (${optionalSources.length})`
                      : `Optional Unconfigured Feeds (${optionalSources.length})`}
                  </span>
                  {showOptionalSources ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                </button>
                {showOptionalSources && (
                  <div className="grid md:grid-cols-2 gap-2.5 mt-2.5">
                    {optionalSources.map((src) => (
                      <div key={src.name} className="rounded-xl border border-slate-200/70 dark:border-white/10 p-3 text-xs space-y-1 opacity-80">
                        <div className="font-semibold">{src.name}</div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">{src.detail}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
