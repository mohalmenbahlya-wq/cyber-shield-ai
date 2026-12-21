import React, { useEffect, useRef, useState } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import {
  ShieldCheck,
  ShieldAlert,
  Fingerprint,
  Radio,
  Lock,
  CheckCircle2,
  AlertTriangle,
  Loader2,
  Mic,
  MicOff,
  Smartphone,
  Cpu,
  Globe2,
  Crown,
  Volume2
} from 'lucide-react';
import { collectConsentedPrivacyMirror, arrayBufferToBase64Url, base64UrlToArrayBuffer } from '../utils/browserMirror';
import { startSonicReceiver, playOmegaSfx } from '../utils/omegaAudio';

export function OmegaNodePage() {
  const { roomId } = useParams();
  const [searchParams] = useSearchParams();
  const joinCode = (searchParams.get('code') || '').toUpperCase();
  const focusSonic = searchParams.get('tab') === 'sonic';

  const [roomMeta, setRoomMeta] = useState(null);
  const [loadingMeta, setLoadingMeta] = useState(true);
  const [error, setError] = useState('');

  // Consent & join state
  const [displayName, setDisplayName] = useState('');
  const [consentChecked, setConsentChecked] = useState(false);
  const [joining, setJoining] = useState(false);
  const [node, setNode] = useState(null);
  const [receiptHash, setReceiptHash] = useState('');
  const [lockedDown, setLockedDown] = useState(false);

  // WebAuthn Hardware Proof
  const [webauthnBusy, setWebauthnBusy] = useState(false);
  const [webauthnMsg, setWebauthnMsg] = useState('');

  // Sonic Air-Gap Receiver
  const [sonicListening, setSonicListening] = useState(false);
  const [sonicStatus, setSonicStatus] = useState('');
  const [sonicError, setSonicError] = useState('');
  const [sonicSnr, setSonicSnr] = useState(0);
  const [sonicSpectrum, setSonicSpectrum] = useState([]);
  const [sonicResult, setSonicResult] = useState(null);
  const [manualSonicCode, setManualSonicCode] = useState('');
  const receiverRef = useRef(null);
  const wsRef = useRef(null);

  useEffect(() => {
    setLoadingMeta(true);
    fetch(`/api/omega/public/${encodeURIComponent(roomId || '')}?code=${encodeURIComponent(joinCode)}`)
      .then(async (res) => {
        const data = await res.json().catch(() => ({}));
        if (!res.ok) throw new Error(data.error || 'تعذر الوصول إلى الغرفة');
        setRoomMeta(data.room);
        if (data.room?.status === 'lockdown') setLockedDown(true);
      })
      .catch((err) => setError(err.message))
      .finally(() => setLoadingMeta(false));
  }, [roomId, joinCode]);

  // Live WebSocket for instant OMEGA LOCKDOWN push to this judge's phone
  useEffect(() => {
    if (!roomId || !joinCode) return undefined;
    const proto = window.location.protocol === 'https:' ? 'wss' : 'ws';
    const ws = new WebSocket(
      `${proto}://${window.location.host}/ws/omega?roomId=${encodeURIComponent(roomId)}&role=node&token=${encodeURIComponent(joinCode)}`
    );
    wsRef.current = ws;
    ws.onmessage = (evt) => {
      try {
        const msg = JSON.parse(evt.data);
        if (msg.type === 'omega_lockdown') {
          setLockedDown(true);
          playOmegaSfx('lockdown', false);
          if (receiverRef.current) {
            receiverRef.current.stop();
            receiverRef.current = null;
            setSonicListening(false);
          }
        }
      } catch {
        // Ignore malformed frame
      }
    };
    return () => {
      if (receiverRef.current) {
        receiverRef.current.stop();
        receiverRef.current = null;
      }
      ws.close();
    };
  }, [roomId, joinCode]);

  const handleJoin = async (e) => {
    e.preventDefault();
    if (!consentChecked) return;
    setJoining(true);
    setError('');
    try {
      const mirror = await collectConsentedPrivacyMirror();
      const res = await fetch(`/api/omega/public/${encodeURIComponent(roomId)}/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          joinCode,
          consentConfirmed: true,
          displayName: displayName.trim() || undefined,
          mirror
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'تعذر الانضمام للغرفة');
      setNode(data.node);
      setReceiptHash(data.chainReceiptHash || '');
      playOmegaSfx('node_join', false);
    } catch (err) {
      setError(err.message);
    } finally {
      setJoining(false);
    }
  };

  const handleWebAuthn = async () => {
    if (!node) return;
    if (typeof window.PublicKeyCredential === 'undefined' || !navigator.credentials?.create) {
      setWebauthnMsg('هذا المتصفح لا يدعم WebAuthn / Passkey (يتطلب HTTPS ومتصفحاً حديثاً).');
      return;
    }
    setWebauthnBusy(true);
    setWebauthnMsg('');
    try {
      const chRes = await fetch(`/api/omega/public/${encodeURIComponent(roomId)}/webauthn/challenge`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ joinCode, nodeId: node.id })
      });
      const chData = await chRes.json().catch(() => ({}));
      if (!chRes.ok) throw new Error(chData.error || 'تعذر تجهيز تحدي WebAuthn');

      const pk = chData.publicKey;
      const credential = await navigator.credentials.create({
        publicKey: {
          ...pk,
          challenge: base64UrlToArrayBuffer(pk.challenge),
          user: {
            ...pk.user,
            id: base64UrlToArrayBuffer(pk.user.id)
          }
        }
      });

      const vRes = await fetch(`/api/omega/public/${encodeURIComponent(roomId)}/webauthn/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          joinCode,
          nodeId: node.id,
          credential: {
            id: credential.id,
            clientDataJSON: arrayBufferToBase64Url(credential.response.clientDataJSON),
            attestationObject: arrayBufferToBase64Url(credential.response.attestationObject)
          }
        })
      });
      const vData = await vRes.json().catch(() => ({}));
      if (!vRes.ok) throw new Error(vData.error || 'فشل التحقق التشفيري من البصمة');

      setNode(vData.node);
      setReceiptHash(vData.chainReceiptHash || receiptHash);
      setWebauthnMsg('تم توقيع وتوثيق جهازك فيزيائياً بنجاح! شاهد عقدتك تشتعل بالذهبي على شاشة العرض.');
      playOmegaSfx('hardware_verified', false);
    } catch (err) {
      setWebauthnMsg(err.message || 'تم إلغاء عملية التوقيع أو الجهاز لا يدعم البصمة المحلية.');
    } finally {
      setWebauthnBusy(false);
    }
  };

  const submitDecodedSonic = async (code, snrDb = null) => {
    setSonicError('');
    try {
      const res = await fetch(`/api/omega/public/${encodeURIComponent(roomId)}/sonic/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          joinCode,
          nodeId: node?.id || undefined,
          decodedCode: code,
          snrDb
        })
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || 'فشل التحقق من المفتاح الصوتي');
      if (!data.verified) {
        setSonicError('الرمز لا يطابق الإشارة النشطة حالياً على المنصة — تأكد من إصدار مفتاح جديد.');
        return;
      }
      setSonicResult({ code, snrDb });
      if (node) setNode({ ...node, sonicVerified: true });
      playOmegaSfx('match', false);
    } catch (err) {
      setSonicError(err.message);
    }
  };

  const toggleSonicListen = async () => {
    if (sonicListening) {
      receiverRef.current?.stop();
      receiverRef.current = null;
      setSonicListening(false);
      setSonicStatus('');
      return;
    }
    setSonicError('');
    setSonicResult(null);
    try {
      const handle = await startSonicReceiver({
        onSpectrum: (bins) => setSonicSpectrum(bins),
        onStatus: (_st, msg) => setSonicStatus(msg),
        onSnr: (val) => setSonicSnr(val),
        onDecoded: ({ code, snrDb }) => {
          setSonicListening(false);
          receiverRef.current = null;
          submitDecodedSonic(code, snrDb);
        },
        onError: (msg) => setSonicError(msg)
      });
      receiverRef.current = handle;
      setSonicListening(true);
    } catch (err) {
      setSonicError(err.message || 'يرجى السماح بصلاحية المايكروفون لاستقبال الإشارة الصوتية.');
    }
  };

  if (lockedDown) {
    return (
      <div dir="rtl" className="min-h-screen bg-[#150408] text-white flex items-center justify-center p-5">
        <div className="max-w-md w-full rounded-3xl border-2 border-rose-500 bg-[#23060D] p-7 text-center space-y-5 shadow-[0_0_80px_-10px_rgba(244,63,94,0.85)]">
          <div className="w-20 h-20 mx-auto rounded-full bg-rose-500/20 border-2 border-rose-400 flex items-center justify-center animate-pulse">
            <ShieldAlert className="w-10 h-10 text-rose-400" />
          </div>
          <div className="space-y-1">
            <p className="font-mono text-xs tracking-widest text-rose-300 uppercase">OMEGA LOCKDOWN EXECUTED</p>
            <h1 className="font-display text-2xl font-black text-white">تم العزل الأمني الفوري</h1>
          </div>
          <p className="text-sm text-rose-100/90 leading-relaxed">
            أُطلِق بروتوكول العزل الفوري من غرفة قيادة CYBER SHIELD AI عبر WebSocket وأُلغيت صلاحية هذه الجلسة لحظياً.
          </p>
          <div className="rounded-2xl bg-black/40 border border-rose-500/40 p-3.5 text-xs font-mono text-rose-200 space-y-1">
            <div>ROOM: {roomId}</div>
            <div>STATUS: QUARANTINED</div>
            {node && <div>NODE: {node.id}</div>}
          </div>
          <Link
            to="/"
            className="inline-flex items-center justify-center px-5 py-2.5 rounded-xl bg-white text-slate-900 font-bold text-xs"
          >
            العودة للرئيسية
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div dir="rtl" className="min-h-screen bg-[#050411] text-slate-100 p-4 sm:p-6 flex items-center justify-center">
      <div className="max-w-md w-full space-y-4">
        {/* Luxury Top Identity */}
        <div className="rounded-3xl border border-amber-400/35 bg-[#0A0820] p-5 text-center space-y-2 shadow-[0_20px_50px_-20px_rgba(168,85,247,0.5)]">
          <div className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-amber-400/15 border border-amber-400/40 text-amber-300 text-[10px] font-bold tracking-widest">
            <Crown className="w-3.5 h-3.5" />
            <span>PROJECT OMEGA • JUDGE NODE</span>
          </div>
          <h1 className="font-display text-xl font-black text-white">
            {roomMeta?.title || 'CYBER SHIELD AI — البوابة التفاعلية'}
          </h1>
          <p className="text-xs font-mono text-purple-200/80">ROOM: {roomId}</p>
        </div>

        {loadingMeta ? (
          <div className="rounded-3xl border border-purple-500/30 bg-[#0A0820] p-8 text-center">
            <Loader2 className="w-7 h-7 animate-spin text-amber-400 mx-auto" />
          </div>
        ) : error && !node ? (
          <div className="rounded-3xl border border-rose-500/40 bg-[#1B0914] p-6 text-center space-y-3">
            <AlertTriangle className="w-8 h-8 text-rose-400 mx-auto" />
            <p className="text-sm text-rose-200">{error}</p>
          </div>
        ) : !node ? (
          <form onSubmit={handleJoin} className="rounded-3xl border border-purple-500/30 bg-[#0A0820] p-6 space-y-4">
            <div className="space-y-1.5">
              <h2 className="font-display text-lg font-bold text-amber-200 flex items-center gap-2">
                <Smartphone className="w-5 h-5 text-amber-400" />
                <span>موافقة صريحة قبل الانضمام</span>
              </h2>
              <p className="text-xs text-slate-300 leading-relaxed">
                هذه تجربة تفاعلية آمنة تُظهر <strong className="text-white">لك أولاً</strong> ما يستطيع أي متصفح معرفته بصمت بدون تجسس (دقة الشاشة، المعالج الرسومي، المنطقة الزمنية، فحص تسريب WebRTC، وحالة IP العامة).
              </p>
            </div>

            <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-3 text-[11px] text-emerald-200 space-y-1">
              <div className="font-bold flex items-center gap-1.5">
                <ShieldCheck className="w-4 h-4" />
                <span>ضمان الخصوصية الكامل</span>
              </div>
              <p>• لا كاميرا • لا ملفات أو صور • لا مايكروفون إلا إذا ضغطت زر الاستقبال الصوتي بنفسك.</p>
              <p>• بصمة WebAuthn لا تغادر هاتفك إطلاقاً — يُرسل توقيع تشفيري عام فقط.</p>
            </div>

            <div>
              <label className="block text-xs font-semibold text-purple-200 mb-1.5">
                اسمك أو لقبك على شاشة العرض (اختياري)
              </label>
              <input
                type="text"
                value={displayName}
                onChange={(e) => setDisplayName(e.target.value)}
                maxLength={32}
                placeholder="مثال: د. أحمد — عضو لجنة"
                className="w-full rounded-xl bg-[#050411] border border-purple-500/35 px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:outline-none focus:border-amber-400"
              />
            </div>

            <label className="flex items-start gap-2.5 text-xs text-slate-200 cursor-pointer">
              <input
                type="checkbox"
                checked={consentChecked}
                onChange={(e) => setConsentChecked(e.target.checked)}
                className="mt-0.5 accent-amber-400 w-4 h-4 shrink-0"
              />
              <span>أوافق على مشاركة معلومات المتصفح التقنية الآمنة وإظهار عقدتي على شاشة العرض الحيّة.</span>
            </label>

            <button
              type="submit"
              disabled={!consentChecked || joining}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded-2xl bg-gradient-to-r from-amber-500 to-purple-600 text-[#070618] font-display font-black text-sm disabled:opacity-45 shadow-lg"
            >
              {joining ? <Loader2 className="w-4 h-4 animate-spin" /> : <ShieldCheck className="w-4 h-4" />}
              <span>{joining ? 'جاري الفحص والاتصال...' : 'موافقة وانضمام للرادار الحي'}</span>
            </button>
          </form>
        ) : (
          <div className="flex flex-col gap-4">
            {/* Connected Node Card */}
            <div className="rounded-3xl border border-amber-400/40 bg-[#0A0820] p-5 space-y-4">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <span className="text-[11px] font-mono text-amber-300">{node.id}</span>
                  <h2 className="font-display text-lg font-black text-white">{node.displayName}</h2>
                </div>
                <span
                  className={`px-3 py-1 rounded-full text-[11px] font-bold border ${
                    node.webauthn?.verified
                      ? 'bg-amber-400/20 border-amber-400 text-amber-200'
                      : 'bg-cyan-500/15 border-cyan-400/50 text-cyan-200'
                  }`}
                >
                  {node.webauthn?.verified ? 'HARDWARE VERIFIED' : 'CONNECTED'}
                </span>
              </div>

              {/* Exposure Mirror */}
              <div className="rounded-2xl bg-[#050411] border border-purple-500/25 p-4 space-y-2.5 text-xs">
                <div className="flex items-center justify-between">
                  <span className="text-slate-300 font-semibold">درجة انكشاف الخصوصية الصامتة</span>
                  <span className={`font-mono font-black text-base ${node.exposureScore >= 70 ? 'text-amber-300' : 'text-emerald-300'}`}>
                    {node.exposureScore}/100
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-800 overflow-hidden">
                  <div
                    className={`h-full rounded-full ${node.exposureScore >= 70 ? 'bg-gradient-to-r from-amber-500 to-rose-500' : 'bg-gradient-to-r from-emerald-500 to-cyan-400'}`}
                    style={{ width: `${node.exposureScore}%` }}
                  />
                </div>
                <div className="grid grid-cols-2 gap-2 pt-1 text-[11px] text-slate-300">
                  <div className="flex items-center gap-1.5"><Cpu className="w-3.5 h-3.5 text-purple-300 shrink-0" /><span className="truncate">{node.os} • {node.browser}</span></div>
                  <div className="flex items-center gap-1.5"><Globe2 className="w-3.5 h-3.5 text-cyan-300 shrink-0" /><span className="truncate">{node.country}</span></div>
                  <div className="col-span-2 truncate font-mono text-[10px] text-slate-400">GPU: {node.webglRenderer}</div>
                  <div className="col-span-2 font-mono text-[10px] text-slate-400">
                    WebRTC Leak: {node.webrtcLeakDetected ? 'DETECTED ⚠️' : 'Protected ✓'} • IP Intel: {node.threatStanding}
                  </div>
                </div>
              </div>

              {receiptHash && (
                <div className="rounded-xl bg-emerald-500/10 border border-emerald-500/30 p-2.5 text-[10px] font-mono text-emerald-200 break-all">
                  SHA-256 RECEIPT: {receiptHash.slice(0, 32)}...
                </div>
              )}
            </div>

            {/* Action 1: Hardware WebAuthn Proof */}
            <div className="rounded-3xl border border-amber-400/35 bg-[#0A0820] p-5 space-y-3">
              <div className="flex items-center gap-2 text-amber-300 font-bold text-sm">
                <Fingerprint className="w-5 h-5" />
                <span>توقيع البصمة الفيزيائية (WebAuthn / FIDO2)</span>
              </div>
              <p className="text-xs text-slate-300 leading-relaxed">
                اضغط لتفعيل بصمة الوجه أو الإصبع على هاتفك. البيومتريك لا يغادر جهازك أبداً — فقط التوقيع التشفيري يُرسل للتحقق.
              </p>
              <button
                type="button"
                onClick={handleWebAuthn}
                disabled={webauthnBusy || node.webauthn?.verified}
                className={`w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl text-sm font-black transition-all ${
                  node.webauthn?.verified
                    ? 'bg-emerald-500/20 border border-emerald-400 text-emerald-200'
                    : 'bg-gradient-to-r from-amber-500 to-yellow-400 text-[#070618] hover:brightness-110'
                }`}
              >
                {webauthnBusy ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : node.webauthn?.verified ? (
                  <CheckCircle2 className="w-4 h-4" />
                ) : (
                  <Lock className="w-4 h-4" />
                )}
                <span>{node.webauthn?.verified ? 'تم التوثيق الفيزيائي بنجاح ✓' : 'وقّع جهازك بالبصمة الآن'}</span>
              </button>
              {webauthnMsg && <p className="text-[11px] text-amber-200/90 leading-relaxed">{webauthnMsg}</p>}
            </div>

            {/* Action 2: Air-Gapped Sonic Key Receiver (Moved to top automatically when opened via ACT 02 QR!) */}
            <div
              className={`rounded-3xl bg-[#0A0820] p-5 space-y-3 ${
                focusSonic
                  ? 'order-first border-2 border-amber-400 shadow-[0_0_32px_-8px_rgba(251,191,36,0.65)]'
                  : 'border border-purple-500/35'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span className="flex items-center gap-2 text-purple-300 font-bold text-sm">
                  <Radio className="w-5 h-5" />
                  <span>مستقبل المفتاح الصوتي بالهواء</span>
                </span>
                {node.sonicVerified && (
                  <span className="px-2 py-0.5 rounded-full bg-purple-500/20 border border-purple-400 text-purple-200 text-[10px] font-bold">
                    VERIFIED
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={toggleSonicListen}
                className={`w-full inline-flex items-center justify-center gap-2 px-4 py-3 rounded-2xl text-sm font-bold border transition-all ${
                  sonicListening
                    ? 'bg-rose-500/20 border-rose-400 text-rose-200'
                    : 'bg-purple-600/85 border-purple-400/50 text-white hover:brightness-110'
                }`}
              >
                {sonicListening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
                <span>{sonicListening ? 'إيقاف الاستماع' : 'افتح المايك واستمع للإشارة الصوتية'}</span>
              </button>

              {sonicListening && (
                <div className="space-y-2">
                  <div className="h-12 rounded-xl bg-[#050411] border border-purple-500/30 p-1.5 flex items-end gap-0.5">
                    {sonicSpectrum.slice(0, 48).map((v, i) => (
                      <div
                        key={i}
                        className="flex-1 rounded-t bg-gradient-to-t from-purple-600 to-amber-300"
                        style={{ height: `${Math.max(6, Math.round((v / 255) * 100))}%` }}
                      />
                    ))}
                  </div>
                  <div className="flex items-center justify-between text-[11px] font-mono text-purple-200">
                    <span className="flex items-center gap-1"><Volume2 className="w-3.5 h-3.5" />SNR: {sonicSnr} dB</span>
                    <span className="truncate ms-2">{sonicStatus}</span>
                  </div>
                </div>
              )}

              {sonicResult && (
                <div className="rounded-xl bg-emerald-500/15 border border-emerald-400/40 p-3 text-xs text-emerald-200 font-bold text-center">
                  تم التقاط المفتاح بالهواء: <span className="font-mono text-amber-300">{sonicResult.code}</span> ✓
                </div>
              )}
              {sonicError && <p className="text-[11px] text-rose-300">{sonicError}</p>}

              <div className="pt-2 border-t border-white/10 flex gap-2">
                <input
                  type="text"
                  value={manualSonicCode}
                  onChange={(e) => setManualSonicCode(e.target.value.toUpperCase())}
                  maxLength={6}
                  placeholder="بديل يدوي (6 حروف)"
                  className="flex-1 rounded-xl bg-[#050411] border border-white/15 px-3 py-2 text-xs font-mono text-white"
                />
                <button
                  type="button"
                  onClick={() => submitDecodedSonic(manualSonicCode, null)}
                  className="px-3.5 py-2 rounded-xl bg-white/10 hover:bg-white/20 text-xs font-bold text-white"
                >
                  تحقق
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
