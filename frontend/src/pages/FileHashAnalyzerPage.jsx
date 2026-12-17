import React, { useState } from 'react';
import { FileCheck2, Upload, Hash, Loader2, FileDown, Radio, AlertTriangle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiPost } from '../utils/api';
import { downloadJsonReport, downloadTextReport } from '../utils/downloadReport';

export function FileHashAnalyzerPage() {
  const { lang, t } = useApp();
  const [sha256Input, setSha256Input] = useState('');
  const [selectedFile, setSelectedFile] = useState(null);
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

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

      // Convert to base64 safely and analyze on backend (computes SHA-256, SHA-1, MD5 + CTI lookup)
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

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="font-display text-2xl sm:text-3xl font-bold flex items-center gap-2.5">
            <FileCheck2 className="w-7 h-7 text-cyan-400" />
            <span>{lang === 'ar' ? 'محلل بصمة الملفات' : 'File Hash Analyzer'}</span>
          </h1>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-300">
            <Radio className="w-3 h-3" />
            <span>{lang === 'ar' ? 'حساب SHA-256 حقيقي + CIRCL TI' : 'REAL SHA-256 + CIRCL TI'}</span>
          </span>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
          {lang === 'ar'
            ? 'ارفع ملفاً لحساب بصمته في الذاكرة (لا يتم حفظ الملفات) والتحقق من البصمة عبر مصادر Threat Intelligence.'
            : 'Upload a file to compute SHA-256/SHA-1/MD5 in memory (never stored on disk) and check the hash against Threat Intelligence feeds.'}
        </p>
      </div>

      <div className="glass-panel rounded-2xl p-6 space-y-5">
        <label className="flex flex-col items-center justify-center border-2 border-dashed border-cyan-400/35 rounded-2xl p-6 cursor-pointer hover:border-cyan-400 bg-slate-100/60 dark:bg-navy-900/40 transition-colors text-center">
          <Upload className="w-8 h-8 text-cyan-400 mb-2" />
          <span className="font-semibold text-sm">
            {selectedFile
              ? `${selectedFile.name} (${selectedFile.size.toLocaleString()} bytes)`
              : lang === 'ar'
              ? 'اضغط لاختيار ملف (بحد أقصى 10 MB)'
              : 'Click to upload any file (max 10 MB)'}
          </span>
          <span className="text-xs text-slate-500 dark:text-slate-400 mt-1">
            {lang === 'ar' ? 'يُحسب SHA-256 محلياً وعلى الخادم في الذاكرة فقط' : 'Computed in memory — uploaded files are never persisted'}
          </span>
          <input type="file" onChange={handleFileChange} className="hidden" />
        </label>

        <form onSubmit={handleHashLookup} className="flex flex-col sm:flex-row gap-3">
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
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-semibold text-sm hover:brightness-110 disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Hash className="w-4 h-4" />}
            <span>{loading ? t.common.loading : lang === 'ar' ? 'فحص البصمة' : 'Verify Hash'}</span>
          </button>
        </form>

        <div className="flex flex-wrap gap-2 text-xs">
          <button
            type="button"
            onClick={() => setSha256Input('275a021bbfb6489e54d471899f7db9d1663fc695ec2fe2a2c4538aabf651fd0f')}
            className="px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-white/5 font-mono text-[11px]"
          >
            EICAR Standard Test Hash
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-500 font-medium">
            {error}
          </div>
        )}
      </div>

      {result && (
        <div className="space-y-4">
          <div className="hybrid-navy-surface rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="space-y-1 min-w-0">
              <div className="text-xs font-mono text-cyan-300">
                {result.fileName ? `${result.fileName} (${result.fileSizeBytes} bytes)` : 'Direct SHA-256 Lookup'}
              </div>
              <div className="font-mono text-xs text-white break-all" dir="ltr">
                SHA-256: {result.hashes.sha256}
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
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 border border-cyan-400/30 text-xs font-semibold text-white"
              >
                <FileDown className="w-4 h-4" />
                <span>TXT</span>
              </button>
              <button
                type="button"
                onClick={() => downloadJsonReport(`hash-${result.hashes.sha256.slice(0, 12)}`, result)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-xs font-semibold text-white"
              >
                <FileDown className="w-4 h-4" />
                <span>JSON</span>
              </button>
            </div>
          </div>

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

          <div className="glass-panel rounded-2xl p-5 space-y-3">
            <h2 className="font-display font-bold text-base">
              {lang === 'ar' ? 'نتائج مصادر Threat Intelligence' : 'Threat Intelligence Lookup Results'}
            </h2>
            {result.tiSources.map((src) => (
              <div key={src.name} className="rounded-xl border border-slate-200 dark:border-white/10 p-3.5 space-y-1">
                <div className="flex items-center justify-between text-xs sm:text-sm font-semibold">
                  <span>{src.name}</span>
                  <span className="font-mono text-[11px] uppercase px-2 py-0.5 rounded bg-cyan-500/15 text-cyan-500">
                    {src.status}
                  </span>
                </div>
                <p className="text-xs text-slate-600 dark:text-slate-300">{src.detail}</p>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
