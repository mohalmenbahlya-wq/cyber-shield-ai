import React, { useState } from 'react';
import { Router, CheckCircle2, AlertTriangle } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiPost } from '../utils/api';
import { SimulatedBadge } from '../components/SimulatedBadge';

export function RouterSecurityPage() {
  const { lang, t } = useApp();
  const [config, setConfig] = useState({
    encryption: 'WPA3',
    defaultPasswordChanged: true,
    wpsDisabled: true,
    upnpDisabled: false,
    remoteAdminDisabled: true,
    firmwareUpdated: false
  });
  const [report, setReport] = useState(null);

  const evaluateRouter = async (e) => {
    e?.preventDefault();
    const res = await apiPost('/router/audit', config);
    setReport(res);
  };

  const toggles = [
    { key: 'defaultPasswordChanged', en: 'Default Admin Password Changed', ar: 'تم تغيير كلمة مرور المسؤول الافتراضية' },
    { key: 'wpsDisabled', en: 'WPS Disabled', ar: 'تعطيل ميزة WPS' },
    { key: 'upnpDisabled', en: 'UPnP Disabled', ar: 'تعطيل ميزة UPnP' },
    { key: 'remoteAdminDisabled', en: 'WAN Remote Management Disabled', ar: 'إغلاق الإدارة عن بُعد عبر الإنترنت' },
    { key: 'firmwareUpdated', en: 'Firmware Updated to Latest Release', ar: 'تحديث الفيرموير لآخر إصدار' }
  ];

  return (
    <div className="space-y-6">
      <div>
        <div className="flex items-center gap-3 flex-wrap">
          <h1 className="font-display text-2xl sm:text-3xl font-bold flex items-center gap-2.5">
            <Router className="w-7 h-7 text-cyan-400" />
            <span>{t.nav.routerSecurity}</span>
          </h1>
          <SimulatedBadge />
        </div>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
          {lang === 'ar'
            ? 'قيّم إعدادات الراوتر المنزلي أو المؤسسي واحصل على خطة تحصين عملية.'
            : 'Evaluate wireless and gateway hardening controls to compute a transparent configuration posture score.'}
        </p>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        <form onSubmit={evaluateRouter} className="lg:col-span-6 glass-panel rounded-2xl p-6 space-y-4">
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-slate-500 dark:text-cyan-300/80 mb-2">
              {lang === 'ar' ? 'بروتوكول التشفير اللاسلكي' : 'Wireless Encryption Standard'}
            </label>
            <select
              value={config.encryption}
              onChange={(e) => setConfig({ ...config, encryption: e.target.value })}
              className="w-full px-3.5 py-2.5 rounded-xl bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-cyan-400/25 text-sm"
            >
              <option value="WPA3">WPA3-SAE (Recommended)</option>
              <option value="WPA2-AES">WPA2-PSK (AES)</option>
              <option value="WEP">WEP / Legacy TKIP (Weak)</option>
            </select>
          </div>

          <div className="space-y-2.5">
            {toggles.map((item) => (
              <label
                key={item.key}
                className="flex items-center justify-between gap-3 p-3 rounded-xl border border-slate-200 dark:border-white/10 cursor-pointer hover:border-cyan-400/40"
              >
                <span className="text-xs sm:text-sm font-medium">{item[lang]}</span>
                <input
                  type="checkbox"
                  checked={config[item.key]}
                  onChange={(e) => setConfig({ ...config, [item.key]: e.target.checked })}
                  className="w-4 h-4 accent-cyan-500"
                />
              </label>
            ))}
          </div>

          <button
            type="submit"
            className="w-full py-3 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-semibold text-sm shadow-glow-blue hover:brightness-110"
          >
            {lang === 'ar' ? 'حساب درجة أمان الراوتر' : 'Calculate Hardening Score'}
          </button>
        </form>

        <div className="lg:col-span-6 space-y-4">
          {report ? (
            <>
              <div className="hybrid-navy-surface rounded-2xl p-6 flex items-center justify-between">
                <div>
                  <div className="text-xs font-mono text-cyan-300 uppercase">ROUTER HARDENING SCORE</div>
                  <div className="text-3xl font-display font-bold text-white mt-1">{report.score} / 100</div>
                  <div className="text-xs text-slate-300 mt-1">
                    {lang === 'ar' ? `مستوى الخطر التقديري: ${report.riskLevel}` : `Configuration Risk Level: ${report.riskLevel.toUpperCase()}`}
                  </div>
                </div>
                <SimulatedBadge />
              </div>

              <div className="glass-panel rounded-2xl p-5 space-y-2.5">
                {report.findings.map((f) => (
                  <div key={f.key} className="flex items-start gap-2.5 text-xs sm:text-sm p-2.5 rounded-xl bg-slate-100/70 dark:bg-white/5">
                    {f.pass ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
                    ) : (
                      <AlertTriangle className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                    )}
                    <span>{f.message[lang]}</span>
                  </div>
                ))}
              </div>
            </>
          ) : (
            <div className="glass-panel rounded-2xl p-8 text-center text-sm text-slate-500 dark:text-slate-400">
              {lang === 'ar'
                ? 'اضبط خيارات الراوتر ثم اضغط على زر الحساب لعرض التوصيات.'
                : 'Adjust your router settings on the left and click Calculate Hardening Score to view tailored recommendations.'}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
