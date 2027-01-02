import React, { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { Flame, Lock, Shield, AlertTriangle, Copy, Check, Home, Eye } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { decryptZkMessage } from '../utils/zkCrypto';

export function ZkDropReceivePage() {
  const { id } = useParams();
  const { lang } = useApp();
  const isAr = lang === 'ar';

  const [meta, setMeta] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [passphrase, setPassphrase] = useState('');
  const [burning, setBurning] = useState(false);
  const [decryptedText, setDecryptedText] = useState('');
  const [burnedNotice, setBurnedNotice] = useState(false);
  const [copied, setCopied] = useState(false);

  const fragmentKey = (() => {
    const hash = window.location.hash || '';
    const m = /k=([A-Za-z0-9_-]+)/.exec(hash);
    return m ? m[1] : '';
  })();

  useEffect(() => {
    let mounted = true;
    (async () => {
      setLoading(true);
      setError('');
      try {
        const res = await fetch(`/api/zk-drop/${encodeURIComponent(id)}/meta`);
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'Drop not found or already destroyed.');
        if (mounted) setMeta(data.drop);
      } catch (err) {
        if (mounted) setError(err.message);
      } finally {
        if (mounted) setLoading(false);
      }
    })();
    return () => { mounted = false; };
  }, [id]);

  const handleRevealAndBurn = async (e) => {
    e.preventDefault();
    if (!fragmentKey) {
      setError(isAr ? 'مفتاح فك التشفير مفقود من الرابط (#k=...).' : 'Decryption key is missing from URL fragment (#k=...).');
      return;
    }
    setBurning(true);
    setError('');
    try {
      const res = await fetch(`/api/zk-drop/${encodeURIComponent(id)}/burn`, { method: 'POST' });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'Drop already destroyed or expired.');

      const plaintext = await decryptZkMessage({
        ciphertext: data.drop.ciphertext,
        iv: data.drop.iv,
        salt: data.drop.salt,
        fragmentKey,
        passphrase
      });
      setDecryptedText(plaintext);
      setBurnedNotice(Boolean(data.drop.burned));
    } catch (err) {
      setError(err.message);
    } finally {
      setBurning(false);
    }
  };

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(decryptedText);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch {
      // ignore
    }
  };

  return (
    <div dir={isAr ? 'rtl' : 'ltr'} className="min-h-screen bg-[#050816] text-white flex items-center justify-center p-4">
      <div className="w-full max-w-xl rounded-3xl border border-amber-400/30 bg-gradient-to-b from-[#0b1228] to-[#070a18] p-6 sm:p-8 shadow-[0_30px_90px_rgba(0,0,0,0.7)] space-y-5">
        <div className="flex items-center justify-between gap-2 border-b border-white/10 pb-4">
          <div className="flex items-center gap-2.5">
            <span className="p-2.5 rounded-2xl bg-orange-500/15 border border-orange-400/35 text-orange-400">
              <Flame className="w-5 h-5" />
            </span>
            <div>
              <h1 className="text-lg font-extrabold text-white">
                {isAr ? 'رسالة تدمير ذاتي مشفّرة' : 'Zero-Knowledge Self-Destruct Message'}
              </h1>
              <div className="text-[11px] font-mono text-amber-300/80">CYBER SHIELD AI • AES-256-GCM</div>
            </div>
          </div>
          <Link to="/" className="p-2 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-slate-300">
            <Home className="w-4 h-4" />
          </Link>
        </div>

        {loading ? (
          <div className="py-10 text-center text-sm text-slate-400">
            {isAr ? 'جارٍ التحقق من وجود الرسالة المشفّرة...' : 'Checking encrypted drop status...'}
          </div>
        ) : decryptedText ? (
          <div className="space-y-4">
            {burnedNotice && (
              <div className="rounded-xl border border-orange-400/40 bg-orange-950/35 px-4 py-3 text-xs text-orange-200 flex items-center gap-2">
                <Flame className="w-4 h-4 shrink-0" />
                <span>
                  {isAr
                    ? 'تم تدمير هذه الرسالة نهائياً من خادم CYBER SHIELD AI. احفظ محتواها الآن قبل إغلاق الصفحة!'
                    : 'This message has been permanently destroyed from the server. Save it now before leaving!'}
                </span>
              </div>
            )}
            <pre className="whitespace-pre-wrap break-words rounded-2xl border border-emerald-400/35 bg-black/55 p-4 text-sm font-mono text-emerald-100">
              {decryptedText}
            </pre>
            <button
              type="button"
              onClick={handleCopy}
              className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-500 hover:bg-emerald-400 px-4 py-2 text-xs font-extrabold text-slate-950"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? (isAr ? 'تم النسخ' : 'Copied') : (isAr ? 'نسخ المحتوى' : 'Copy Message')}
            </button>
          </div>
        ) : error && !meta ? (
          <div className="rounded-2xl border border-rose-500/40 bg-rose-950/35 p-5 text-center space-y-2">
            <AlertTriangle className="w-8 h-8 text-rose-400 mx-auto" />
            <div className="text-sm font-bold text-rose-200">
              {isAr ? 'هذه الرسالة غير موجودة أو تم تدميرها بالفعل!' : 'This secret message no longer exists or has been burned!'}
            </div>
            <div className="text-xs text-slate-400">{error}</div>
          </div>
        ) : (
          <form onSubmit={handleRevealAndBurn} className="space-y-4">
            <div className="rounded-2xl border border-amber-400/25 bg-amber-950/20 p-4 text-xs text-amber-100 space-y-1.5">
              <div className="font-bold flex items-center gap-1.5">
                <Shield className="w-4 h-4 text-amber-400" />
                {isAr ? 'تحذير التدمير الذاتي:' : 'Self-Destruct Warning:'}
              </div>
              <p className="text-slate-300 leading-relaxed">
                {isAr
                  ? `بمجرد الضغط على زر الفتح، ستُفك الرسالة محلياً داخل متصفحك (القراءات المتبقية: ${meta?.remainingViews || 1}) وتُمسح نهائياً عند استنفاد القراءات.`
                  : `Clicking Reveal will decrypt this message locally in your browser (remaining views: ${meta?.remainingViews || 1}) and permanently erase it from the server once exhausted.`}
              </p>
              {meta?.hint && (
                <div className="pt-1 text-cyan-300 font-semibold">
                  {isAr ? `تلميح المرسل: ${meta.hint}` : `Sender hint: ${meta.hint}`}
                </div>
              )}
            </div>

            {meta?.hasPassphrase && (
              <div>
                <label className="block text-xs font-bold text-slate-300 mb-1.5 flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-amber-400" />
                  {isAr ? 'هذه الرسالة محمية بكلمة سر إضافية:' : 'Additional Passphrase Required:'}
                </label>
                <input
                  type="password"
                  value={passphrase}
                  onChange={(e) => setPassphrase(e.target.value)}
                  placeholder={isAr ? 'أدخل كلمة السر...' : 'Enter passphrase...'}
                  required
                  className="w-full rounded-xl border border-white/15 bg-black/45 px-4 py-2.5 text-sm text-white focus:border-amber-400 focus:outline-none"
                />
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-rose-500/40 bg-rose-950/40 px-3.5 py-2.5 text-xs text-rose-200">
                {error}
              </div>
            )}

            <button
              type="submit"
              disabled={burning || !fragmentKey}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-orange-500 to-rose-600 hover:from-orange-400 hover:to-rose-500 px-5 py-3 text-sm font-extrabold text-white shadow-lg shadow-orange-500/25 transition disabled:opacity-45"
            >
              <Eye className="w-4 h-4" />
              {burning ? (isAr ? 'جارٍ الفتح والتدمير...' : 'Decrypting & Burning...') : (isAr ? 'فتح الرسالة وتدميرها فوراً' : 'Reveal & Burn Message')}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
