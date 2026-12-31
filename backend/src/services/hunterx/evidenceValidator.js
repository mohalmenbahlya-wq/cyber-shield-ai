import { redactSensitiveEvidence, redactHeadersMap } from './scopeAndHttp.js';

// =========================================================================
// HUNTER X — Stage 1: Central Evidence Validation Engine
//
// Canonical 5-Tier Classification:
//   1. Confirmed Vulnerability — proven by reproducible request/response evidence
//   2. Potential Vulnerability — indicator or unverified risk requiring further check
//   3. Informational           — hardening advice / security posture note
//   4. False Positive          — disproven (e.g., SPA Soft-404 baseline match)
//   5. Inconclusive            — verification could not complete (WAF/429/timeout/HEAD-only)
//
// Anti-Promotion Gate guarantees NO unverified indicator, blocked response, or
// header-only unverified CORS/SRI/XSS/SQLi signal is promoted to Confirmed Vulnerability.
// =========================================================================

export const CANONICAL_CLASSIFICATIONS = {
  CONFIRMED: 'Confirmed Vulnerability',
  POTENTIAL: 'Potential Vulnerability',
  INFORMATIONAL: 'Informational',
  FALSE_POSITIVE: 'False Positive',
  INCONCLUSIVE: 'Inconclusive'
};

export function normalizeLegacyClassification(raw) {
  const s = String(raw || '').trim().toLowerCase();
  if (s === 'confirmed' || s === 'confirmed vulnerability') return CANONICAL_CLASSIFICATIONS.CONFIRMED;
  if (s === 'potential' || s === 'potential vulnerability' || s === 'needs manual review') return CANONICAL_CLASSIFICATIONS.POTENTIAL;
  if (s === 'informational' || s === 'info') return CANONICAL_CLASSIFICATIONS.INFORMATIONAL;
  if (s === 'false positive') return CANONICAL_CLASSIFICATIONS.FALSE_POSITIVE;
  if (s === 'inconclusive') return CANONICAL_CLASSIFICATIONS.INCONCLUSIVE;
  return CANONICAL_CLASSIFICATIONS.POTENTIAL;
}

export function buildStructuredEvidence({
  request = null,
  response = null,
  detectionReason = '',
  evidenceText = '',
  evidenceSource = '',
  collectedAt = new Date().toISOString()
}) {
  const safeReq = request
    ? {
        method: String(request.method || 'GET').toUpperCase(),
        url: redactSensitiveEvidence(request.url || ''),
        headers: redactHeadersMap(request.headers || {})
      }
    : null;

  const safeRes = response
    ? {
        status: Number(response.status || 0),
        contentType: String(response.contentType || ''),
        contentLength: Number(response.contentLength || 0),
        latencyMs: Number(response.latencyMs || response.responseTimeMs || 0),
        headers: redactHeadersMap(response.headers || {}),
        bodyHash: response.bodyHash || null,
        redactedExcerpt: redactSensitiveEvidence(String(response.excerpt || '').slice(0, 400))
      }
    : null;

  return {
    request: safeReq,
    response: safeRes,
    detectionReason: redactSensitiveEvidence(detectionReason || ''),
    summary: redactSensitiveEvidence(evidenceText || ''),
    source: String(evidenceSource || 'Unknown Source'),
    collectedAt,
    redactionApplied: true
  };
}

export function validateCandidateEvidence(candidate, { primaryBlocked = false, primaryGateState = 'Unknown' } = {}) {
  const rulesPassed = [];
  const rulesFailed = [];
  const validationLog = [];

  const structuredEvidence = buildStructuredEvidence({
    request: candidate.requestEvidence || (candidate.url ? { method: candidate.requestMethod || 'GET', url: candidate.url, headers: candidate.requestHeaders || {} } : null),
    response: candidate.responseEvidence || null,
    detectionReason: candidate.detectionReason || candidate.impact?.en || candidate.title?.en || '',
    evidenceText: candidate.evidence || '',
    evidenceSource: candidate.evidenceSource || '',
    collectedAt: candidate.collectedAt || new Date().toISOString()
  });

  validationLog.push(`Detected by '${candidate.moduleId}' at ${structuredEvidence.collectedAt}`);

  // Rule 1: Mandatory Evidence Summary + Source
  const hasSummary = structuredEvidence.summary.trim().length >= 8 && Boolean(candidate.evidenceSource);
  if (hasSummary) rulesPassed.push('evidence_present');
  else rulesFailed.push('evidence_missing');

  // Rule 2: Structured Request/Response Binding (or verified DNS/TLS protocol evidence)
  const isProtocolCheck = candidate.moduleId === 'dns_email_authenticity' || candidate.moduleId === 'tls_ssl';
  const hasReqResBinding = Boolean(
    isProtocolCheck ||
      (structuredEvidence.request?.url && structuredEvidence.response && structuredEvidence.response.status > 0)
  );
  if (hasReqResBinding) rulesPassed.push('request_response_bound');
  else rulesFailed.push('missing_request_response_binding');

  // Rule 3: Explicit Detection Reason
  const hasDetectionReason = structuredEvidence.detectionReason.trim().length >= 10;
  if (hasDetectionReason) rulesPassed.push('detection_reason_documented');
  else rulesFailed.push('detection_reason_missing');

  // Rule 4: Safe Reproducible Verification Step
  const hasRepro = Boolean(candidate.safeVerification && String(candidate.safeVerification).trim().length >= 6);
  if (hasRepro) rulesPassed.push('reproducible_verification_present');
  else rulesFailed.push('reproducible_verification_missing');

  // Rule 5: Anti-Promotion & Classification Decision Tree
  let finalClass = normalizeLegacyClassification(candidate.suggestedClassification);
  let confidenceScore = 50;

  if (candidate.soft404Candidate) {
    finalClass = CANONICAL_CLASSIFICATIONS.FALSE_POSITIVE;
    confidenceScore = 95;
    rulesPassed.push('soft404_false_positive_filtered');
    validationLog.push('Matched SPA Soft-404 baseline → classified as False Positive.');
  } else if (candidate.inconclusiveReason || (primaryBlocked && !isProtocolCheck && finalClass === CANONICAL_CLASSIFICATIONS.CONFIRMED)) {
    finalClass = CANONICAL_CLASSIFICATIONS.INCONCLUSIVE;
    confidenceScore = 25;
    rulesFailed.push('blocked_or_incomplete_verification');
    validationLog.push(
      candidate.inconclusiveReason
        ? `Verification incomplete: ${candidate.inconclusiveReason} → classified as Inconclusive.`
        : `Target gate restricted (${primaryGateState}) → cannot confirm; classified as Inconclusive.`
    );
  } else if (!hasSummary) {
    finalClass = CANONICAL_CLASSIFICATIONS.INCONCLUSIVE;
    confidenceScore = 20;
    validationLog.push('Insufficient evidence → classified as Inconclusive.');
  } else if (candidate.indicatorOnly || candidate.requiresManualVerification) {
    if (finalClass === CANONICAL_CLASSIFICATIONS.CONFIRMED) {
      finalClass = CANONICAL_CLASSIFICATIONS.POTENTIAL;
      rulesFailed.push('anti_promotion_indicator_only');
      validationLog.push('Anti-Promotion Gate: indicator-only signal cannot be Confirmed → downgraded to Potential Vulnerability.');
    }
    confidenceScore = finalClass === CANONICAL_CLASSIFICATIONS.INFORMATIONAL ? 80 : 55;
  } else if (finalClass === CANONICAL_CLASSIFICATIONS.CONFIRMED) {
    if (!hasReqResBinding || !hasRepro || !hasDetectionReason) {
      finalClass = CANONICAL_CLASSIFICATIONS.POTENTIAL;
      rulesFailed.push('anti_promotion_missing_proof_fields');
      confidenceScore = 45;
      validationLog.push('Anti-Promotion Gate: missing structured request/response binding, detection reason, or reproduction step → downgraded to Potential Vulnerability.');
    } else {
      confidenceScore = 92;
      rulesPassed.push('confirmed_reproducible_evidence');
      validationLog.push('All Evidence Validation rules passed → Confirmed Vulnerability.');
    }
  } else if (finalClass === CANONICAL_CLASSIFICATIONS.POTENTIAL) {
    confidenceScore = hasReqResBinding ? 60 : 45;
    validationLog.push('Evidence supports Potential Vulnerability requiring further authorized verification.');
  } else if (finalClass === CANONICAL_CLASSIFICATIONS.INFORMATIONAL) {
    confidenceScore = 85;
    validationLog.push('Verified Informational / Hardening posture observation.');
  } else if (finalClass === CANONICAL_CLASSIFICATIONS.INCONCLUSIVE) {
    confidenceScore = 25;
    validationLog.push('Unable to conclusively verify within safe passive boundaries.');
  }

  return {
    classification: finalClass,
    confidenceScore,
    structuredEvidence,
    detectionReason: structuredEvidence.detectionReason,
    rulesPassed,
    rulesFailed,
    validationLog
  };
}
