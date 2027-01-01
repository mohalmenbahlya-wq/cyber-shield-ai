import {
  EVIDENCE_CLASSIFICATIONS,
  getOfficialDossier,
  listOfficials
} from './iraqIntegrityDb.js';
import { runCyberShieldAiChat } from './aiEngine.js';

// =========================================================================
// IRAQ INTEGRITY AI — Neutral, Source-Grounded Public Records Analysis Engine
//
// STRICT ANTI-DEFAMATION & EVIDENTIARY INTEGRITY POLICY:
// - NEVER classifies any official as "corrupt" based on AI or isolated reports.
// - NEVER generates accusation scores, integrity scores, or defamation lists.
// - Strictly separates all 5 evidentiary categories:
//   verified_fact | published_allegation | audit_indicator | pending_case | final_judicial_ruling
// - Always surfaces official published responses/clarifications alongside records.
// - Cross-links profiles ONLY on actual shared verified metadata (institution,
//   party/bloc, or shared published source URLs).
// =========================================================================

const CLASS_LABEL_MAP = Object.fromEntries(EVIDENCE_CLASSIFICATIONS.map((c) => [c.id, c]));

export function computeCrossDossierCorrelations(targetDossier, allPublishedDossiers = []) {
  const links = [];
  if (!targetDossier) return links;

  const targetSources = new Set((targetDossier.sources || []).map((s) => s.url).filter(Boolean));
  const targetInst = (targetDossier.institutionAr || '').trim().toLowerCase();
  const targetParty = (targetDossier.partyOrBlocAr || '').trim().toLowerCase();

  for (const other of allPublishedDossiers) {
    if (!other || other.id === targetDossier.id) continue;
    const reasonsAr = [];
    const reasonsEn = [];

    if (targetInst && other.institutionAr && other.institutionAr.trim().toLowerCase() === targetInst) {
      reasonsAr.push(`انتماء مشترك لنفس المؤسسة الحكومية (${targetDossier.institutionAr})`);
      reasonsEn.push(`Shared government institution (${targetDossier.institutionEn || targetDossier.institutionAr})`);
    }
    if (targetParty && other.partyOrBlocAr && other.partyOrBlocAr.trim().toLowerCase() === targetParty) {
      reasonsAr.push(`انتماء منشور لنفس الكتلة/الحزب (${targetDossier.partyOrBlocAr})`);
      reasonsEn.push(`Published affiliation with same bloc/party (${targetDossier.partyOrBlocEn || targetDossier.partyOrBlocAr})`);
    }
    const otherSources = (other.sources || []).map((s) => s.url).filter(Boolean);
    const sharedSourceUrls = otherSources.filter((u) => targetSources.has(u));
    if (sharedSourceUrls.length > 0) {
      reasonsAr.push(`ورود الاسمين في ${sharedSourceUrls.length} مصدر منشور مشترك`);
      reasonsEn.push(`Co-referenced in ${sharedSourceUrls.length} shared published source(s)`);
    }

    if (reasonsAr.length > 0) {
      links.push({
        relatedOfficialId: other.id,
        fullNameAr: other.fullNameAr,
        fullNameEn: other.fullNameEn,
        category: other.category,
        isCurrent: other.isCurrent,
        reasonsAr,
        reasonsEn,
        sharedSourceUrls
      });
    }
  }
  return links.slice(0, 12);
}

export async function analyzeOfficialWithIntegrityAi({ officialId, lang = 'ar', enableLlmSummary = true } = {}) {
  const dossier = await getOfficialDossier(officialId, { includeUnpublished: false });
  if (!dossier) {
    const err = new Error('Published official dossier not found.');
    err.statusCode = 404;
    throw err;
  }

  // Build strict 5-tier evidentiary breakdown (zero accusation scores!)
  const breakdown = {};
  for (const c of EVIDENCE_CLASSIFICATIONS) {
    breakdown[c.id] = {
      id: c.id,
      labelAr: c.ar,
      labelEn: c.en,
      count: 0,
      items: []
    };
  }
  for (const rec of dossier.records || []) {
    const key = breakdown[rec.evidenceClassification] ? rec.evidenceClassification : 'verified_fact';
    breakdown[key].count += 1;
    breakdown[key].items.push({
      id: rec.id,
      sectionType: rec.sectionType,
      titleAr: rec.titleAr,
      titleEn: rec.titleEn,
      sourceName: rec.sourceName,
      sourceUrl: rec.sourceUrl,
      publishedAt: rec.publishedAt
    });
  }

  // Cross-file correlation strictly across published profiles
  const publishedCards = await listOfficials({ reviewStatus: 'published' });
  const peerDossiers = await Promise.all(
    publishedCards
      .filter((c) => c.id !== dossier.id)
      .slice(0, 25)
      .map((c) => getOfficialDossier(c.id, { includeUnpublished: false }))
  );
  const correlations = computeCrossDossierCorrelations(dossier, peerDossiers.filter(Boolean));

  const officialResponsesCount = (dossier.sections?.officialResponses || []).length;
  const totalSources = (dossier.sources || []).length;

  let narrativeAr = '';
  let narrativeEn = '';
  let aiUsed = false;

  if (enableLlmSummary && process.env.GEMINI_API_KEY) {
    try {
      const neutralPayload = {
        name: dossier.fullNameAr,
        status: dossier.isCurrent ? 'مسؤول حالي' : 'مسؤول سابق',
        position: dossier.currentPositionAr,
        tenure: `${dossier.tenureStart || 'غير محدد'} → ${dossier.tenureEnd || (dossier.isCurrent ? 'حتى الآن' : 'غير محدد')}`,
        dataStatus: dossier.dataStatus,
        countsByEvidenceType: Object.fromEntries(Object.values(breakdown).map((b) => [b.labelAr, b.count])),
        officialResponsesCount,
        totalSources,
        correlationsCount: correlations.length
      };
      const prompt = `أنت محلل وثائق عامة محايد في وحدة IRAQ INTEGRITY.
القواعد الإلزامية المطلقة:
1. يُمنع منعاً باتاً وصف أي شخصية بأنها "فاسدة" أو إصدار أي تقييم/درجة اتهام أو تشهير.
2. ميّز بصراحة بين: معلومة موثقة، ادعاء منشور، مؤشر يحتاج إلى تدقيق، قضية قيد النظر، وقرار قضائي نهائي.
3. لا تختلق أي معلومة أو مصدر غير موجود في البيانات التالية.
4. اذكر ردود وتوضيحات الشخصية المنشورة إن وُجدت، ووضح ما ينقص من مصادر.
البيانات المنشورة فقط: ${JSON.stringify(neutralPayload)}
قدّم ملخصاً موضوعياً محايداً من 3 إلى 4 نقاط قصيرة.`;
      const reply = await runCyberShieldAiChat({ message: prompt, lang: lang === 'en' ? 'en' : 'ar', history: [] });
      if (reply?.reply) {
        // Hard post-filter: reject any output accidentally using defamatory verdict labels
        if (!/\bفاسد\b|\bفاسدة\b|corrupt official|guilty verdict/i.test(reply.reply)) {
          narrativeAr = reply.reply;
          aiUsed = true;
        }
      }
    } catch {
      aiUsed = false;
    }
  }

  if (!narrativeAr) {
    narrativeAr = [
      `• حالة الملف: ${dossier.fullNameAr} (${dossier.isCurrent ? 'منصب حالي' : 'منصب سابق'}${dossier.tenureStart ? ` — منذ ${dossier.tenureStart}` : ''}${dossier.tenureEnd ? ` حتى ${dossier.tenureEnd}` : ''})، وحالة توثيق البيانات: ${dossier.dataStatus === 'verified' ? 'موثقة' : dossier.dataStatus === 'needs_review' ? 'تحتاج تحققاً' : 'غير متوفرة'}.`,
      `• التوزيع الدليلي للسجلات (${(dossier.records || []).length} سجل و${totalSources} مصدر): ${breakdown.verified_fact.count} معلومة موثقة، ${breakdown.published_allegation.count} ادعاء منشور، ${breakdown.audit_indicator.count} مؤشر يحتاج تدقيقاً، ${breakdown.pending_case.count} قضية قيد النظر، ${breakdown.final_judicial_ruling.count} قرار قضائي نهائي.`,
      `• التوازن وحق الرد: يحتوي الملف على ${officialResponsesCount} رد/توضيح منشور من الشخصية، و${correlations.length} ارتباط مؤسسي/مصدري مع ملفات أخرى في الدليل.`,
      '• تنويه قانوني: هذا الملخص تحليلي محايد مبني على الوثائق المضافة فقط ولا يمثل حكماً قضائياً أو اتهاماً أو درجة تقييم.'
    ].join('\n');
  }

  narrativeEn = [
    `• Profile Status: ${dossier.fullNameEn || dossier.fullNameAr} (${dossier.isCurrent ? 'Current Officeholder' : 'Former Officeholder'}), data status: ${dossier.dataStatus}.`,
    `• Evidentiary Breakdown (${(dossier.records || []).length} records, ${totalSources} sources): ${breakdown.verified_fact.count} Verified Fact(s), ${breakdown.published_allegation.count} Published Allegation(s), ${breakdown.audit_indicator.count} Audit Indicator(s), ${breakdown.pending_case.count} Pending Case(s), ${breakdown.final_judicial_ruling.count} Final Judicial Ruling(s).`,
    `• Right of Reply & Links: ${officialResponsesCount} published official response(s)/clarification(s); ${correlations.length} factual institutional/source correlation(s).`,
    '• Neutrality Notice: Strictly evidence-attributed summary; no automated corruption classification or accusation scoring is performed.'
  ].join('\n');

  return {
    officialId: dossier.id,
    analyzedAt: new Date().toISOString(),
    aiUsed,
    neutralityPolicy: {
      noAccusationScore: true,
      noCorruptionLabeling: true,
      distinguishesFiveEvidentiaryTiers: true
    },
    evidenceBreakdown: Object.values(breakdown),
    officialResponsesCount,
    totalSources,
    correlations,
    summary: { ar: narrativeAr, en: narrativeEn }
  };
}
