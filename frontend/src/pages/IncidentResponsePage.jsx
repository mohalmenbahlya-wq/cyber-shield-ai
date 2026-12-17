import React, { useState } from 'react';
import { ShieldCheck, Send, Loader2, FileDown, CheckSquare } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { apiPost } from '../utils/api';
import { downloadJsonReport, downloadTextReport } from '../utils/downloadReport';

export function IncidentResponsePage() {
  const { lang, t } = useApp();
  const [incidentType, setIncidentType] = useState('phishing');
  const [severity, setSeverity] = useState('High');
  const [assets, setAssets] = useState('');
  const [summary, setSummary] = useState('');
  const [question, setQuestion] = useState('');
  const [result, setResult] = useState(null);
  const [checkedSteps, setCheckedSteps] = useState({});
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleGenerate = async (e) => {
    e?.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = await apiPost('/tools/incident-assistant', {
        incidentType,
        severity,
        assets,
        summary,
        question,
        lang
      });
      setResult(res);
      setCheckedSteps({});
    } catch (err) {
      setError(err.message || 'Incident assistant request failed.');
    } finally {
      setLoading(false);
    }
  };

  const exportMarkdown = () => {
    if (!result) return;
    const lines = [
      `# CYBER SHIELD AI — Incident Response Documentation`,
      `- **Generated At**: ${result.generatedAt}`,
      `- **Incident Type**: ${result.title[lang]}`,
      `- **Severity**: ${result.severity}`,
      `- **Affected Assets**: ${result.assets}`,
      `- **Engine**: ${result.engineMode}`,
      '',
      `## Incident Summary`,
      result.summary,
      '',
      ...(result.aiNarrative ? ['## Analyst Guidance', result.aiNarrative, ''] : []),
      '## Response Checklist',
      ...result.phases.flatMap((p) => [
        `### ${p.name[lang]}`,
        ...p.steps.map((st, idx) => `- [${checkedSteps[`${p.id}-${idx}`] ? 'x' : ' '}] ${st}`)
      ])
    ].join('\n');
    downloadTextReport(`incident-report-${result.incidentType}.md`, lines);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-2xl sm:text-3xl font-bold flex items-center gap-2.5">
          <ShieldCheck className="w-7 h-7 text-cyan-400" />
          <span>{lang === 'ar' ? 'مساعد الاستجابة للحوادث' : 'Incident Response Assistant'}</span>
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-300 mt-1">
          {lang === 'ar'
            ? 'مساعد تفاعلي لتشخيص الحوادث الأمنية وبناء خطة احتواء واستئصال وفق NIST SP 800-61 وتنزيل ملف التوثيق.'
            : 'Interactive triage assistant generating NIST SP 800-61 containment, eradication, and documentation playbooks.'}
        </p>
      </div>

      <form onSubmit={handleGenerate} className="glass-panel rounded-2xl p-6 space-y-4">
        <div className="grid sm:grid-cols-3 gap-3">
          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              {lang === 'ar' ? 'نوع الحادث' : 'Incident Type'}
            </label>
            <select
              value={incidentType}
              onChange={(e) => setIncidentType(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-cyan-400/20 text-sm"
            >
              <option value="phishing">{lang === 'ar' ? 'تصيد إلكتروني' : 'Phishing / Credential Leak'}</option>
              <option value="malware">{lang === 'ar' ? 'برمجية خبيثة / فدية' : 'Malware / Ransomware'}</option>
              <option value="bruteforce">{lang === 'ar' ? 'تخمين دخول / اختراق حساب' : 'Brute Force / Unauthorized Access'}</option>
              <option value="ddos">{lang === 'ar' ? 'هجوم حجب خدمة DDoS' : 'DDoS / Service Disruption'}</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              {lang === 'ar' ? 'درجة الخطورة' : 'Severity'}
            </label>
            <select
              value={severity}
              onChange={(e) => setSeverity(e.target.value)}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-cyan-400/20 text-sm"
            >
              <option value="Critical">Critical</option>
              <option value="High">High</option>
              <option value="Medium">Medium</option>
              <option value="Low">Low</option>
            </select>
          </div>

          <div>
            <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
              {lang === 'ar' ? 'الأصول المتأثرة' : 'Affected Assets'}
            </label>
            <input
              type="text"
              value={assets}
              onChange={(e) => setAssets(e.target.value)}
              placeholder={lang === 'ar' ? 'مثال: بريد الموظفين / خادم الويب' : 'e.g., Mail server / Web portal'}
              className="w-full px-3 py-2.5 rounded-xl bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-cyan-400/20 text-sm"
            />
          </div>
        </div>

        <textarea
          rows={2}
          value={summary}
          onChange={(e) => setSummary(e.target.value)}
          placeholder={lang === 'ar' ? 'وصف مختصر للأحداث أو المؤشرات المرصودة...' : 'Brief description of observed alerts or indicators...'}
          className="w-full p-3 rounded-xl bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-cyan-400/20 text-sm"
        />

        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            placeholder={lang === 'ar' ? 'سؤال إضافي للمساعد (اختياري)...' : 'Optional specific analyst question...'}
            className="flex-1 px-4 py-2.5 rounded-xl bg-slate-100 dark:bg-navy-900 border border-slate-200 dark:border-cyan-400/20 text-sm"
          />
          <button
            type="submit"
            disabled={loading}
            className="inline-flex items-center justify-center gap-2 px-6 py-2.5 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-white font-semibold text-sm hover:brightness-110 disabled:opacity-60"
          >
            {loading ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
            <span>{loading ? t.common.loading : lang === 'ar' ? 'إنشاء خطة الاستجابة والتوثيق' : 'Generate Response Playbook'}</span>
          </button>
        </div>

        {error && (
          <div className="rounded-xl border border-rose-500/35 bg-rose-500/10 px-4 py-3 text-xs sm:text-sm text-rose-500">
            {error}
          </div>
        )}
      </form>

      {result && (
        <div className="space-y-4">
          <div className="hybrid-navy-surface rounded-2xl p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div>
              <div className="text-xs font-mono text-cyan-300">
                {result.engineMode} • {result.severity}
              </div>
              <h2 className="font-display text-xl font-bold text-white mt-0.5">{result.title[lang]}</h2>
            </div>
            <div className="flex gap-2">
              <button type="button" onClick={exportMarkdown} className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-white/10 border border-cyan-400/30 text-xs font-semibold text-white">
                <FileDown className="w-4 h-4" /> MD
              </button>
              <button
                type="button"
                onClick={() => downloadJsonReport(`incident-${result.incidentType}`, result)}
                className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-gradient-to-r from-blue-600 to-cyan-500 text-xs font-semibold text-white"
              >
                <FileDown className="w-4 h-4" /> JSON
              </button>
            </div>
          </div>

          {result.aiNarrative && (
            <div className="glass-panel rounded-2xl p-5 text-xs sm:text-sm leading-relaxed border-cyan-400/30">
              {result.aiNarrative}
            </div>
          )}

          <div className="grid md:grid-cols-3 gap-4">
            {result.phases.map((phase) => (
              <div key={phase.id} className="glass-panel rounded-2xl p-5 space-y-3">
                <h3 className="font-display font-bold text-sm sm:text-base flex items-center gap-2 text-blue-600 dark:text-cyan-300">
                  <CheckSquare className="w-4 h-4" />
                  <span>{phase.name[lang]}</span>
                </h3>
                <div className="space-y-2">
                  {phase.steps.map((st, idx) => {
                    const key = `${phase.id}-${idx}`;
                    return (
                      <label key={key} className="flex items-start gap-2.5 text-xs sm:text-sm cursor-pointer">
                        <input
                          type="checkbox"
                          checked={Boolean(checkedSteps[key])}
                          onChange={(e) => setCheckedSteps((prev) => ({ ...prev, [key]: e.target.checked }))}
                          className="mt-0.5 accent-cyan-500"
                        />
                        <span className={checkedSteps[key] ? 'line-through opacity-60' : ''}>{st}</span>
                      </label>
                    );
                  })}
                </div>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
