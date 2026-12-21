import React, { useEffect, useMemo, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import {
  Globe2,
  Search,
  Loader2,
  FileDown,
  Radio,
  MapPin,
  Building2,
  Network,
  Wifi,
  ShieldAlert,
  Database,
  Hash,
  Clock,
  ShieldCheck,
  AlertTriangle,
  Radar,
  ChevronDown,
  ChevronUp
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiPost } from '../utils/api';
import { downloadJsonReport } from '../utils/downloadReport';

const STATUS_BADGE = {
  safe: 'bg-emerald-500/15 text-emerald-300 border-emerald-400/35',
  info: 'bg-sky-500/15 text-sky-300 border-sky-400/35',
  warning: 'bg-amber-500/15 text-amber-300 border-amber-400/35',
  danger: 'bg-rose-500/15 text-rose-300 border-rose-400/40',
  muted: 'bg-slate-500/15 text-slate-300 border-slate-400/30'
};

function buildTableRows(result) {
  if (!result) return [];
  const isPrivate = result.scope === 'private-reserved';
  const geoSource = result.sources?.find((s) => s.name.includes('ipwho') || s.name.includes('ASN & Geo'));
  const dshield = result.sources?.find((s) => s.name.includes('DShield'));
  const feodo = result.sources?.find((s) => s.name.includes('Feodo'));
  const otx = result.sources?.find((s) => s.name.includes('AlienVault OTX'));

  const countryVal = isPrivate
    ? { ar: 'شبكة داخلية خاصة', en: 'Private Local Network' }
    : result.geolocation?.country
    ? { ar: result.geolocation.country, en: result.geolocation.country }
    : { ar: 'غير متوفر', en: 'Unavailable' };

  const ispVal = isPrivate
    ? { ar: 'غير مطبّق (نطاق محلي)', en: 'N/A (Local Scope)' }
    : result.geolocation?.isp || dshield?.asName
    ? { ar: result.geolocation?.isp || dshield?.asName, en: result.geolocation?.isp || dshield?.asName }
    : { ar: 'غير متوفر', en: 'Unavailable' };

  const asnVal = isPrivate
    ? { ar: 'غير مطبّق (RFC 1918)', en: 'N/A (RFC 1918)' }
    : result.geolocation?.asn
    ? { ar: result.geolocation.asn, en: result.geolocation.asn }
    : { ar: 'غير متوفر', en: 'Unavailable' };

  const connReachable = geoSource?.status === 'reachable' || dshield?.status !== 'unavailable';
  const connVal = isPrivate
    ? { ar: 'عنوان خاص محلي', en: 'Private / Local' }
    : connReachable
    ? {
        ar: result.reverseDns?.length ? `Reachable (${result.reverseDns[0]})` : 'Reachable',
        en: result.reverseDns?.length ? `Reachable (${result.reverseDns[0]})` : 'Reachable'
      }
    : { ar: 'غير متاح حالياً', en: 'Unavailable' };

  let dshieldResult = { ar: 'غير متاح', en: 'Unavailable' };
  let dshieldLevel = 'muted';
  let dshieldStatus = { ar: 'غير متاح', en: 'Unavailable' };
  if (isPrivate) {
    dshieldResult = { ar: 'غير مطبّق', en: 'Not Applicable' };
    dshieldStatus = { ar: 'خاص', en: 'Private' };
    dshieldLevel = 'info';
  } else if (dshield && dshield.status !== 'unavailable') {
    const rep = Number(dshield.reports || 0);
    dshieldResult = { ar: `${rep.toLocaleString('en-US')} بلاغات`, en: `${rep.toLocaleString('en-US')} reports` };
    if (rep >= 100) {
      dshieldLevel = 'danger';
      dshieldStatus = { ar: 'مرتفع', en: 'High' };
    } else if (rep > 0) {
      dshieldLevel = 'warning';
      dshieldStatus = { ar: 'متوسط', en: 'Medium' };
    } else {
      dshieldLevel = 'safe';
      dshieldStatus = { ar: 'منخفض', en: 'Low' };
    }
  }

  let feodoResult = { ar: 'غير متاح', en: 'Unavailable' };
  let feodoLevel = 'muted';
  let feodoStatus = { ar: 'غير متاح', en: 'Unavailable' };
  if (isPrivate) {
    feodoResult = { ar: 'غير مطبّق', en: 'Not Applicable' };
    feodoStatus = { ar: 'خاص', en: 'Private' };
    feodoLevel = 'info';
  } else if (feodo && feodo.status !== 'unavailable') {
    if (feodo.status === 'listed-c2') {
      feodoResult = { ar: 'مدرج (Botnet C2)', en: 'Listed (Botnet C2)' };
      feodoLevel = 'danger';
      feodoStatus = { ar: 'خطر مؤكد', en: 'High Risk' };
    } else {
      feodoResult = { ar: 'Not Listed', en: 'Not Listed' };
      feodoLevel = 'safe';
      feodoStatus = { ar: 'غير مدرج', en: 'Not Listed' };
    }
  }

  const baseRows = [
    {
      id: 'ip',
      icon: Hash,
      label: { ar: 'عنوان IP', en: 'IP Address' },
      value: { ar: `${result.ip} (${result.ipVersion})`, en: `${result.ip} (${result.ipVersion})` },
      desc: {
        ar: 'العنوان الرقمي الذي تم فحصه وتحديد إصداره',
        en: 'The target IP address evaluated in this lookup'
      },
      status: { ar: 'مكتمل', en: 'Completed' },
      level: 'safe'
    },
    {
      id: 'country',
      icon: MapPin,
      label: { ar: 'الدولة', en: 'Country' },
      value: countryVal,
      desc: {
        ar: 'الموقع الجغرافي المسجل لهذا العنوان على الإنترنت',
        en: 'Registered geographic location for this IP'
      },
      status: { ar: 'معلومات', en: 'Info' },
      level: 'info'
    },
    {
      id: 'isp',
      icon: Building2,
      label: { ar: 'الشركة / المزود', en: 'Organization / ISP' },
      value: ispVal,
      desc: {
        ar: 'مزود خدمة الإنترنت أو الشركة المالكة للعنوان',
        en: 'Internet service provider or organization owning this IP'
      },
      status: { ar: 'معلومات', en: 'Info' },
      level: 'info'
    },
    {
      id: 'asn',
      icon: Network,
      label: { ar: 'ASN', en: 'ASN' },
      value: asnVal,
      desc: {
        ar: 'رقم الشبكة المستقلة المسؤول عن توجيه حركة هذا العنوان',
        en: 'Autonomous System Number responsible for routing this IP'
      },
      status: { ar: 'معلومات', en: 'Info' },
      level: 'info'
    },
    {
      id: 'connectivity',
      icon: Wifi,
      label: { ar: 'الاتصال', en: 'Connectivity' },
      value: connVal,
      desc: {
        ar: 'يوضح إمكانية الاستعلام العام عن العنوان وسجل rDNS إن وجد',
        en: 'Shows public lookup reachability and reverse DNS if present'
      },
      status: isPrivate ? { ar: 'خاص', en: 'Private' } : connReachable ? { ar: 'متاح', en: 'Available' } : { ar: 'غير متاح', en: 'Unavailable' },
      level: isPrivate ? 'info' : connReachable ? 'safe' : 'warning'
    },
    {
      id: 'dshield',
      icon: ShieldAlert,
      label: { ar: 'DShield', en: 'DShield' },
      value: dshieldResult,
      desc: {
        ar: 'عدد البلاغات الأمنية المسجلة في شبكة مستشعرات SANS ISC',
        en: 'Sensor attack reports observed in SANS ISC DShield telemetry'
      },
      status: dshieldStatus,
      level: dshieldLevel
    },
    {
      id: 'feodo',
      icon: Database,
      label: { ar: 'Feodo Tracker', en: 'Feodo Tracker' },
      value: feodoResult,
      desc: {
        ar: 'فحص ما إذا كان العنوان مدرجاً ضمن خوادم البرمجيات الخبيثة C2',
        en: 'Checks whether the IP appears on abuse.ch Botnet C2 blocklist'
      },
      status: feodoStatus,
      level: feodoLevel
    }
  ];

  if (!isPrivate && otx) {
    const pulses = Number(otx.pulses || 0);
    const otxAvailable = otx.status !== 'unavailable';
    baseRows.push({
      id: 'otx',
      icon: Radar,
      label: { ar: 'AlienVault OTX', en: 'AlienVault OTX' },
      value: !otxAvailable
        ? { ar: 'غير متاح', en: 'Unavailable' }
        : { ar: `${pulses} نبضة تهديد`, en: `${pulses} threat pulses` },
      desc: {
        ar: 'عدد تقارير ونبضات التهديدات العالمية المرتبطة بهذا العنوان في AlienVault OTX',
        en: 'Global threat intelligence pulses referencing this IP in AlienVault OTX'
      },
      status: !otxAvailable
        ? { ar: 'غير متاح', en: 'Unavailable' }
        : pulses >= 5
          ? { ar: 'مرتفع', en: 'High' }
          : pulses > 0
            ? { ar: 'ملاحظة', en: 'Observed' }
            : { ar: 'سليم', en: 'Clean' },
      level: !otxAvailable ? 'muted' : pulses >= 5 ? 'danger' : pulses > 0 ? 'warning' : 'safe'
    });
  }

  return baseRows;
}

function buildSecuritySummary(result, rows) {
  if (!result) return null;
  if (result.scope === 'private-reserved') {
    return {
      level: 'info',
      ar: `العنوان ${result.ip} هو عنوان شبكة محلية خاصة (Private/Reserved)، ولا يُستخدم على الإنترنت العام؛ لذلك لا يُفحص في قواعد التهديدات الخارجية.`,
      en: `${result.ip} is a private/reserved local network address and is not routed on the public internet, so external threat feeds are not applicable.`
    };
  }
  const hasDanger = rows.some((r) => r.level === 'danger');
  const hasWarning = rows.some((r) => r.level === 'warning');
  if (hasDanger) {
    return {
      level: 'danger',
      ar: `تنبيه أمني: العنوان ${result.ip} لديه مؤشرات نشاط مشبوه أو إدراج في قوائم التهديدات الخارجية (DShield / Feodo Tracker). يُوصى بمراجعة سجلات الجدار الناري وتقييد الاتصال به عند اللزوم.`,
      en: `Security Alert: ${result.ip} has significant threat telemetry or blocklist matches in public feeds. Review firewall logs and restrict untrusted connections.`
    };
  }
  if (hasWarning) {
    return {
      level: 'warning',
      ar: `ملخص التحليل: رُصدت بعض البلاغات المحدودة أو تعذّر الوصول لأحد المصادر لـ ${result.ip}. يُنصح بمراقبة السجلات المحلية والتحقق الدوري.`,
      en: `Summary: Limited sensor reports or partial source unavailability observed for ${result.ip}. Continue monitoring local logs.`
    };
  }
  return {
    level: 'safe',
    ar: `النتيجة النهائية مطمئنة مبدئياً: العنوان ${result.ip} لم تُسجّل عليه بلاغات في DShield وغير مدرج في قائمة Feodo Tracker لخوادم التحكم الخبيثة، مع بقاء المراقبة الأمنية المعتادة ضرورية.`,
    en: `Overall Assessment: ${result.ip} has zero DShield reports and is not listed on the Feodo Tracker C2 blocklist in this live lookup.`
  };
}

export function IpReputationPage() {
  const { lang, t } = useApp();
  const [searchParams] = useSearchParams();
  const [ip, setIp] = useState(() => searchParams.get('ip') || '');
  const [result, setResult] = useState(null);
  const [loading, setLoading] = useState(false);
  const [pdfLoading, setPdfLoading] = useState(false);
  const [error, setError] = useState('');
  const [showRawSources, setShowRawSources] = useState(false);

  useEffect(() => {
    const qIp = searchParams.get('ip');
    if (qIp && qIp.trim() && qIp !== ip) {
      setIp(qIp.trim());
    }
  }, [searchParams]);

  const rows = useMemo(() => buildTableRows(result), [result]);
  const summary = useMemo(() => buildSecuritySummary(result, rows), [result, rows]);

  const handleCheck = async (e) => {
    e?.preventDefault();
    setError('');
    if (!ip.trim()) {
      setError(lang === 'ar' ? 'يرجى إدخال عنوان IP للفحص.' : 'Please enter an IPv4 or IPv6 address.');
      return;
    }
    setLoading(true);
    try {
      const res = await apiPost('/tools/ip-reputation', { ip: ip.trim() });
      setResult(res);
    } catch (err) {
      setError(err.message || 'IP reputation lookup failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleExportPdf = async () => {
    if (!result) return;
    setPdfLoading(true);
    setError('');
    try {
      const payload = {
        ip: result.ip,
        ipVersion: result.ipVersion,
        analyzedAt: result.analyzedAt,
        summaryEn: summary?.en || '',
        rows: rows.map((r) => ({
          labelEn: r.label.en,
          valueEn: r.value.en,
          descEn: r.desc.en,
          statusEn: r.status.en
        }))
      };
      const res = await fetch('/api/tools/ip-reputation/pdf', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ report: payload })
      });
      if (!res.ok) throw new Error('PDF export failed.');
      const blob = await res.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `CyberShieldAI-IP-Report-${result.ip}.pdf`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
    } catch (err) {
      setError(err.message || 'Failed to download PDF.');
    } finally {
      setPdfLoading(false);
    }
  };

  const handleExportJson = () => {
    if (!result) return;
    downloadJsonReport(`ip-security-report-${result.ip}`, {
      reportTitle: lang === 'ar' ? 'تقرير تحليل أمان عنوان IP' : 'IP Security Analysis Report',
      analyzedAt: result.analyzedAt,
      ip: result.ip,
      ipVersion: result.ipVersion,
      scope: result.scope,
      table: rows.map((r) => ({
        check: r.label[lang],
        result: r.value[lang],
        explanation: r.desc[lang],
        status: r.status[lang]
      })),
      summary: summary?.[lang],
      rawSources: result.sources
    });
  };

  const formattedTime = result?.analyzedAt
    ? new Date(result.analyzedAt).toLocaleString(lang === 'ar' ? 'ar-IQ' : 'en-US', {
        year: 'numeric',
        month: 'short',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
      })
    : '';

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="font-display text-2xl sm:text-3xl font-bold flex items-center gap-2.5">
            <Globe2 className="w-7 h-7 text-cyan-400" />
            <span>{lang === 'ar' ? 'AI IP ANALYSIS — فاحص أمان وسمعة IP' : 'AI IP ANALYSIS — IP Reputation Checker'}</span>
          </h1>
          <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/35 bg-emerald-500/10 px-2.5 py-1 text-[11px] font-semibold text-emerald-600 dark:text-emerald-300">
            <Radio className="w-3 h-3 animate-pulse" />
            <span>{lang === 'ar' ? 'استعلام مباشر SANS + Feodo + OTX + ASN' : 'LIVE SANS + FEODO + OTX + ASN'}</span>
          </span>
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
          {lang === 'ar'
            ? 'تحليل فوري لبيانات أي عنوان IP وعرض النتائج في تقرير جدولي مبسط وواضح باللغة العربية والإنكليزية.'
            : 'Real-time IP security analysis presented in a clear, structured bilingual assessment table.'}
        </p>
      </div>

      {/* Search Form */}
      <form onSubmit={handleCheck} className="glass-panel rounded-2xl p-6 space-y-4">
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={ip}
            onChange={(e) => setIp(e.target.value)}
            placeholder="8.8.8.8"
            className="flex-1 px-4 py-3 rounded-xl bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-cyan-400/25 font-mono text-sm"
            dir="ltr"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-6 py-3 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-semibold text-sm hover:brightness-110 disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Search className="w-4 h-4" />}
            <span>{loading ? t.common.loading : lang === 'ar' ? 'فحص العنوان' : 'Analyze IP'}</span>
          </button>
        </div>

        <div className="flex flex-wrap gap-2 text-xs">
          {['8.8.8.8', '1.1.1.1', '192.168.1.1'].map((sample) => (
            <button
              key={sample}
              type="button"
              onClick={() => setIp(sample)}
              className="px-2.5 py-1 rounded-lg bg-slate-200/70 dark:bg-white/5 font-mono text-[11px] hover:border-cyan-400/40 border border-transparent"
              dir="ltr"
            >
              {sample}
            </button>
          ))}
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-500">
            {error}
          </div>
        )}
      </form>

      {/* Luxury Dark Navy Report Table */}
      {result && (
        <div className="rounded-3xl border border-sky-300/25 bg-gradient-to-br from-[#040B1E]/95 via-[#071430]/95 to-[#081A3D]/95 backdrop-blur-2xl shadow-2xl shadow-blue-950/50 overflow-hidden text-slate-100">
          {/* Table Header Bar */}
          <div className="px-5 sm:px-7 py-5 border-b border-cyan-400/20 flex flex-col lg:flex-row lg:items-center justify-between gap-4 bg-[#030919]/70">
            <div className="space-y-1">
              <h2 className="font-display text-xl sm:text-2xl font-bold bg-gradient-to-r from-sky-300 via-cyan-200 to-slate-100 bg-clip-text text-transparent">
                {lang === 'ar' ? 'تقرير تحليل أمان عنوان IP' : 'IP Security Analysis Report'}
              </h2>
              <div className="flex flex-wrap items-center gap-3 text-xs text-slate-300">
                <span className="inline-flex items-center gap-1.5 font-mono text-cyan-300">
                  <Clock className="w-3.5 h-3.5" />
                  <span>{lang === 'ar' ? `تاريخ ووقت الفحص: ${formattedTime}` : `Scan Time: ${formattedTime}`}</span>
                </span>
              </div>
            </div>

            <div className="flex flex-wrap gap-2.5 shrink-0">
              <button
                type="button"
                onClick={handleExportPdf}
                disabled={pdfLoading}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 text-white text-xs font-semibold shadow-glow hover:brightness-110 disabled:opacity-60"
              >
                {pdfLoading ? <Loader2 className="w-4 h-4 animate-spin" /> : <FileDown className="w-4 h-4" />}
                <span>{lang === 'ar' ? 'تصدير PDF' : 'Export PDF'}</span>
              </button>
              <button
                type="button"
                onClick={handleExportJson}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-sky-300/30 bg-white/5 text-slate-100 text-xs font-semibold hover:bg-white/10"
              >
                <FileDown className="w-4 h-4 text-cyan-300" />
                <span>{lang === 'ar' ? 'تصدير JSON' : 'Export JSON'}</span>
              </button>
            </div>
          </div>

          {/* Desktop Professional Table */}
          <div className="hidden md:block overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="border-b border-cyan-400/20 bg-[#051029]/90 text-xs uppercase tracking-wider text-sky-300">
                  <th className="py-3.5 px-6 text-start font-semibold">
                    {lang === 'ar' ? 'اسم الفحص' : 'Check Name'}
                  </th>
                  <th className="py-3.5 px-6 text-start font-semibold">
                    {lang === 'ar' ? 'النتيجة' : 'Result'}
                  </th>
                  <th className="py-3.5 px-6 text-start font-semibold">
                    {lang === 'ar' ? 'شرح النتيجة' : 'Explanation'}
                  </th>
                  <th className="py-3.5 px-6 text-start font-semibold">
                    {lang === 'ar' ? 'حالة الأمان' : 'Security Status'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-cyan-400/10">
                {rows.map((row) => {
                  const Icon = row.icon;
                  return (
                    <tr key={row.id} className="hover:bg-cyan-400/[0.04] transition-colors">
                      <td className="py-4 px-6 font-semibold text-slate-100 whitespace-nowrap">
                        <div className="flex items-center gap-2.5">
                          <span className="w-8 h-8 rounded-lg bg-cyan-500/10 border border-cyan-400/25 flex items-center justify-center shrink-0">
                            <Icon className="w-4 h-4 text-cyan-300" />
                          </span>
                          <span>{row.label[lang]}</span>
                        </div>
                      </td>
                      <td className="py-4 px-6 font-mono text-xs sm:text-sm text-sky-200 font-semibold">
                        {row.value[lang]}
                      </td>
                      <td className="py-4 px-6 text-xs sm:text-sm text-slate-300 leading-relaxed">
                        {row.desc[lang]}
                      </td>
                      <td className="py-4 px-6 whitespace-nowrap">
                        <span className={`inline-flex items-center px-3 py-1 rounded-full border text-xs font-semibold ${STATUS_BADGE[row.level]}`}>
                          {row.status[lang]}
                        </span>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Mobile Responsive Cards View */}
          <div className="md:hidden divide-y divide-cyan-400/15">
            {rows.map((row) => {
              const Icon = row.icon;
              return (
                <div key={row.id} className="p-4 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-2 font-semibold text-sm text-white">
                      <span className="w-7 h-7 rounded-lg bg-cyan-500/15 border border-cyan-400/25 flex items-center justify-center shrink-0">
                        <Icon className="w-3.5 h-3.5 text-cyan-300" />
                      </span>
                      <span>{row.label[lang]}</span>
                    </div>
                    <span className={`px-2.5 py-0.5 rounded-full border text-[11px] font-semibold ${STATUS_BADGE[row.level]}`}>
                      {row.status[lang]}
                    </span>
                  </div>
                  <div className="font-mono text-xs text-sky-200 bg-[#020817]/70 px-3 py-1.5 rounded-lg border border-white/10">
                    {row.value[lang]}
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">{row.desc[lang]}</p>
                </div>
              );
            })}
          </div>

          {/* Security Summary Below Table */}
          {summary && (
            <div className="p-5 sm:p-6 border-t border-cyan-400/20 bg-[#030A1C]/80">
              <div
                className={`rounded-2xl border p-4 flex items-start gap-3 text-xs sm:text-sm leading-relaxed ${
                  summary.level === 'danger'
                    ? 'border-rose-400/35 bg-rose-500/10 text-rose-200'
                    : summary.level === 'warning'
                    ? 'border-amber-400/35 bg-amber-500/10 text-amber-200'
                    : 'border-cyan-400/30 bg-cyan-500/10 text-slate-100'
                }`}
              >
                {summary.level === 'danger' || summary.level === 'warning' ? (
                  <AlertTriangle className="w-5 h-5 text-amber-400 shrink-0 mt-0.5" />
                ) : (
                  <ShieldCheck className="w-5 h-5 text-emerald-400 shrink-0 mt-0.5" />
                )}
                <div>
                  <div className="font-display font-bold text-sky-200 mb-0.5">
                    {lang === 'ar' ? 'الملخص الأمني النهائي' : 'Final Security Summary'}
                  </div>
                  <p>{summary[lang]}</p>
                </div>
              </div>

              {/* Collapsible Raw Source Telemetry Details */}
              {Array.isArray(result.sources) && result.sources.length > 0 && (
                <div className="mt-3 pt-3 border-t border-cyan-400/15">
                  <button
                    type="button"
                    onClick={() => setShowRawSources((v) => !v)}
                    className="inline-flex items-center gap-1.5 text-xs font-semibold text-cyan-300 hover:text-cyan-200"
                  >
                    <span>
                      {lang === 'ar'
                        ? `التفاصيل التقنية للمصادر (${result.sources.length})`
                        : `Raw Threat Feed Telemetry (${result.sources.length})`}
                    </span>
                    {showRawSources ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                  </button>
                  {showRawSources && (
                    <div className="grid sm:grid-cols-2 gap-2 mt-2.5">
                      {result.sources.map((src) => (
                        <div key={src.name} className="rounded-xl border border-cyan-400/15 bg-white/[0.03] px-3 py-2 text-[11px]">
                          <div className="font-bold text-sky-200 flex items-center justify-between gap-2">
                            <span>{src.name}</span>
                            <span className="font-mono text-[10px] text-cyan-300 uppercase">{src.status}</span>
                          </div>
                          <div className="text-slate-300 mt-0.5 break-words">{src.detail}</div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
