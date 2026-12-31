import { CANONICAL_CLASSIFICATIONS } from './evidenceValidator.js';

// =========================================================================
// HUNTER X — Stage 1: Ground-Truth Accuracy Metrics Calculator
//
// Computes real Precision, Recall, False Positive Rate (FPR), False Negative
// Rate (FNR), and F1 Score against local training labs with known ground truth.
// Never assumes or fabricates 100% accuracy without measured confusion counts.
// =========================================================================

const VULN_CLASSES = new Set([
  CANONICAL_CLASSIFICATIONS.CONFIRMED,
  CANONICAL_CLASSIFICATIONS.POTENTIAL
]);

export function computeAccuracyMetrics({
  groundTruthVulnerabilities = [], // [{ idPattern: RegExp|string, expectedClass?: string, label: string }]
  groundTruthNonVulnerabilities = [], // [{ idPattern: RegExp|string, label: string }] (must NOT be flagged Confirmed/Potential)
  observedItems = []
}) {
  const matches = (id, pattern) =>
    pattern instanceof RegExp ? pattern.test(id) : String(id || '').includes(String(pattern));

  const reportedVulns = observedItems.filter((item) => VULN_CLASSES.has(item.classification));
  const matchedReportedIds = new Set();

  let tp = 0;
  let fn = 0;
  const truePositiveDetails = [];
  const falseNegativeDetails = [];

  for (const gt of groundTruthVulnerabilities) {
    const hit = reportedVulns.find((item) => {
      if (!matches(item.id, gt.idPattern)) return false;
      if (gt.expectedClass && item.classification !== gt.expectedClass) return false;
      return true;
    });
    if (hit) {
      tp += 1;
      matchedReportedIds.add(hit.id);
      truePositiveDetails.push({ label: gt.label, matchedId: hit.id, classification: hit.classification });
    } else {
      fn += 1;
      falseNegativeDetails.push({ label: gt.label, expectedClass: gt.expectedClass || 'Confirmed/Potential' });
    }
  }

  let tn = 0;
  let fp = 0;
  const trueNegativeDetails = [];
  const falsePositiveDetails = [];

  for (const safeCase of groundTruthNonVulnerabilities) {
    const badHit = reportedVulns.find((item) => matches(item.id, safeCase.idPattern));
    if (badHit) {
      fp += 1;
      matchedReportedIds.add(badHit.id);
      falsePositiveDetails.push({ label: safeCase.label, unexpectedId: badHit.id, classification: badHit.classification });
    } else {
      tn += 1;
      trueNegativeDetails.push({ label: safeCase.label });
    }
  }

  // Any extra reported vulnerability not accounted for in groundTruthVulnerabilities counts as FP!
  for (const item of reportedVulns) {
    if (!matchedReportedIds.has(item.id)) {
      fp += 1;
      falsePositiveDetails.push({ label: `Unexpected finding: ${item.titleEn}`, unexpectedId: item.id, classification: item.classification });
    }
  }

  const round4 = (n) => (Number.isFinite(n) ? Number(n.toFixed(4)) : null);
  const precision = tp + fp > 0 ? round4(tp / (tp + fp)) : null;
  const recall = tp + fn > 0 ? round4(tp / (tp + fn)) : null;
  const falsePositiveRate = fp + tn > 0 ? round4(fp / (fp + tn)) : null;
  const falseNegativeRate = fn + tp > 0 ? round4(fn / (fn + tp)) : null;
  const f1Score = precision !== null && recall !== null && precision + recall > 0
    ? round4((2 * precision * recall) / (precision + recall))
    : null;

  return {
    counts: { tp, fp, fn, tn },
    precision,
    recall,
    falsePositiveRate,
    falseNegativeRate,
    f1Score,
    details: {
      truePositives: truePositiveDetails,
      falseNegatives: falseNegativeDetails,
      trueNegatives: trueNegativeDetails,
      falsePositives: falsePositiveDetails
    }
  };
}
