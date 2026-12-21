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
  CheckCircle2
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
                <span>{lang === 'ar' ? 'SHA-256 + CIRCL + AlienVault OTX' : 'SHA-256 + CIRCL + OTX LIVE'}</span>
              </span>
            </div>
            <p className="text-xs sm:text-sm text-slate-600 dark:text-slate-300">
              {lang === 'ar'
                ? 'حساب فوري لبصمة SHA-256 في الذاكرة (بدون حفظ الملفات) والتحقق المباشر عبر مصادر استخبارات التهديدات.'
                : 'Compute SHA-256/SHA-1/MD5 in memory (zero disk storage) and verify hashes against live Threat Intelligence.'}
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
