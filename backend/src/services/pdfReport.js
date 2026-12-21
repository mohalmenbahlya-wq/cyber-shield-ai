import PDFDocument from 'pdfkit';
import QRCode from 'qrcode';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import reshaper from 'arabic-persian-reshaper';
import bidiFactory from 'bidi-js';

const { ArabicShaper } = reshaper;
const bidi = bidiFactory();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const LOGOS_DIR = path.resolve(__dirname, '../../../frontend/public/logos');
const FONTS_DIR = path.resolve(__dirname, '../assets/fonts');
const ARABIC_FONT_REGULAR = path.join(FONTS_DIR, 'Tajawal-Regular.ttf');
const ARABIC_FONT_BOLD = path.join(FONTS_DIR, 'Tajawal-Bold.ttf');

function shapeArabicVisualLine(line) {
  const clean = String(line || '').replace(/\s+/g, ' ').trim();
  if (!clean) return '';
  try {
    const shaped = ArabicShaper.convertArabic(clean);
    const levels = bidi.getEmbeddingLevels(shaped, 'rtl');
    return bidi.getReorderedString(shaped, levels);
  } catch {
    return clean;
  }
}

function drawArabicWrapped(doc, text, { x = 45, y = null, width = 505, fontSize = 10, bold = false, color = '#0F172A', align = 'right', lineGap = 4 } = {}) {
  const fontName = bold ? 'ArabicBold' : 'ArabicRegular';
  doc.font(fontName).fontSize(fontSize).fillColor(color);
  const startY = y !== null ? y : doc.y;
  const paragraphs = String(text || '').split(/\r?\n/);
  let cursorY = startY;
  const lineHeight = fontSize * 1.48 + lineGap;

  for (const para of paragraphs) {
    const words = para.trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) {
      cursorY += lineHeight * 0.5;
      continue;
    }

    const lines = [];
    let current = words[0];
    for (let i = 1; i < words.length; i += 1) {
      const candidate = `${current} ${words[i]}`;
      if (doc.widthOfString(shapeArabicVisualLine(candidate)) <= width) {
        current = candidate;
      } else {
        lines.push(current);
        current = words[i];
      }
    }
    lines.push(current);

    for (const line of lines) {
      if (cursorY + lineHeight > doc.page.height - 55) {
        doc.addPage();
        doc.font(fontName).fontSize(fontSize).fillColor(color);
        cursorY = 50;
      }
      doc.text(shapeArabicVisualLine(line), x, cursorY, { width, align, lineBreak: false });
      cursorY += lineHeight;
    }
  }

  doc.y = cursorY;
  return cursorY;
}

const SEVERITY_COLORS = {
  Critical: '#DC2626',
  High: '#EA580C',
  Medium: '#D97706',
  Low: '#0284C7',
  Informational: '#0891B2'
};

function ensureSpace(doc, neededHeight = 90) {
  if (doc.y + neededHeight > doc.page.height - 60) {
    doc.addPage();
  }
}

function drawSectionHeading(doc, title) {
  ensureSpace(doc, 48);
  doc.moveDown(0.5);
  doc.font('Helvetica-Bold').fontSize(12).fillColor('#0B1936').text(title);
  const y = doc.y + 3;
  doc.moveTo(45, y).lineTo(doc.page.width - 45, y).lineWidth(1).strokeColor('#06B6D4').stroke();
  doc.moveDown(0.6);
}

export function generatePassiveScanPdf(scan) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 45,
      bufferPages: true,
      info: {
        Title: `CYBER SHIELD AI - Passive Security Report (${scan.hostname || 'uomus.edu.iq'})`,
        Author: 'CYBER SHIELD AI — Muhaimin Qasim Mohammed Salman',
        Subject: 'Passive Website Security Assessment Report'
      }
    });

    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;

    // 1. Deep Navy Header Banner with CYBER SHIELD AI Branding + University Logos
    doc.rect(0, 0, pageWidth, 112).fill('#040B1E');
    doc.rect(0, 112, pageWidth, 4).fill('#06B6D4');

    doc.font('Helvetica-Bold').fontSize(19).fillColor('#FFFFFF').text('CYBER SHIELD AI', 45, 24);
    doc.font('Helvetica').fontSize(9.5).fillColor('#67E8F9').text('Intelligent Security. Complete Protection.', 45, 48);
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#E2E8F0').text('PASSIVE WEBSITE SECURITY ASSESSMENT REPORT', 45, 68);
    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor('#94A3B8')
      .text('Al-Mustaqbal University • College of Engineering • Cybersecurity Techniques Engineering', 45, 86);

    // Embed exact university & college logos if available
    const univLogoPath = path.join(LOGOS_DIR, 'university-logo.jpg');
    const collegeLogoPath = path.join(LOGOS_DIR, 'college-logo.jpg');
    if (fs.existsSync(univLogoPath)) {
      doc.image(univLogoPath, pageWidth - 155, 20, { fit: [48, 48], align: 'center', valign: 'center' });
    }
    if (fs.existsSync(collegeLogoPath)) {
      doc.image(collegeLogoPath, pageWidth - 98, 20, { fit: [48, 48], align: 'center', valign: 'center' });
    }

    doc.y = 132;

    // 2. Assessment Scope & Metadata Box
    const metaTop = doc.y;
    doc.roundedRect(45, metaTop, pageWidth - 90, 116, 8).fillAndStroke('#F8FAFC', '#CBD5E1');

    const leftX = 58;
    const rightX = 315;
    let rowY = metaTop + 12;

    const metaRow = (label, value, x, y) => {
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#475569').text(label, x, y);
      doc.font('Helvetica').fontSize(9).fillColor('#0F172A').text(String(value ?? 'N/A'), x, y + 11, { width: 225 });
    };

    metaRow('Target Website & Scope', `${scan.finalUrl} (Passive Defensive Audit)`, leftX, rowY);
    metaRow(
      'Defensive Posture Grade',
      scan.postureGrade ? `${scan.postureGrade.grade} (${scan.postureGrade.score}/100) — ${scan.postureGrade.label?.en || ''}` : 'Passive Baseline',
      rightX,
      rowY
    );
    rowY += 32;
    metaRow('Scan Date & Time (UTC)', scan.timestamp, leftX, rowY);
    metaRow('Scan Mode & ID', `${scan.scanType || 'Passive Scan'} (${scan.scanId})`, rightX, rowY);
    rowY += 32;
    metaRow('HTTP Response Metadata', `HTTP ${scan.httpStatus} • ${scan.responseTimeMs} ms • IP: ${scan.resolvedIp}`, leftX, rowY);
    metaRow('Platform Credit', 'CYBER SHIELD AI — Al-Mustaqbal University', rightX, rowY);

    doc.y = metaTop + 128;

    // 3. Severity Classification Summary (No Arbitrary Score)
    drawSectionHeading(doc, '1. Finding Classifications Summary');
    const summary = scan.summary || { critical: 0, high: 0, medium: 0, low: 0, informational: 0, passedControls: 0 };
    const boxes = [
      { label: 'Critical', count: summary.critical, color: SEVERITY_COLORS.Critical },
      { label: 'High', count: summary.high, color: SEVERITY_COLORS.High },
      { label: 'Medium', count: summary.medium, color: SEVERITY_COLORS.Medium },
      { label: 'Low', count: summary.low, color: SEVERITY_COLORS.Low },
      { label: 'Informational', count: summary.informational, color: SEVERITY_COLORS.Informational },
      { label: 'Verified Pass', count: summary.passedControls, color: '#059669' }
    ];

    const boxWidth = (pageWidth - 90 - 5 * 8) / 6;
    const summaryY = doc.y;
    boxes.forEach((b, idx) => {
      const bx = 45 + idx * (boxWidth + 8);
      doc.roundedRect(bx, summaryY, boxWidth, 46, 6).fillAndStroke('#F1F5F9', '#CBD5E1');
      doc.font('Helvetica-Bold').fontSize(15).fillColor(b.color).text(String(b.count ?? 0), bx, summaryY + 8, { width: boxWidth, align: 'center' });
      doc.font('Helvetica-Bold').fontSize(7.5).fillColor('#334155').text(b.label, bx, summaryY + 29, { width: boxWidth, align: 'center' });
    });
    doc.y = summaryY + 58;

    // 4. Verified Findings
    const confirmedFindings = Array.isArray(scan.findings) ? scan.findings : [];
    drawSectionHeading(doc, `2. Verified Findings (${confirmedFindings.length})`);

    if (confirmedFindings.length === 0) {
      doc.font('Helvetica').fontSize(9.5).fillColor('#334155').text('No security header or TLS configuration gaps were detected in the passive response.');
    } else {
      confirmedFindings.forEach((f, idx) => {
        ensureSpace(doc, 118);
        const sevColor = SEVERITY_COLORS[f.severity] || '#0284C7';
        const titleText = f.title?.en || f.title || 'Finding';
        const remText = f.remediation?.en || f.remediation || 'Review security configuration.';

        doc.font('Helvetica-Bold').fontSize(10).fillColor('#0F172A').text(`${idx + 1}. ${titleText}`, 45, doc.y, { continued: true });
        doc.font('Helvetica-Bold').fontSize(9).fillColor(sevColor).text(`  [${f.severity} | ${f.confidence || 'Confirmed'}]`);

        doc.font('Helvetica').fontSize(8.5).fillColor('#475569').text(`Affected URL: ${f.affectedUrl || scan.finalUrl}`);
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#1E293B').text('Technical Evidence:', { continued: true });
        doc.font('Courier').fontSize(8).fillColor('#0F172A').text(` ${f.evidence || 'N/A'}`);
        doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#1E293B').text('Recommended Remediation:', { continued: true });
        doc.font('Helvetica').fontSize(8.5).fillColor('#334155').text(` ${remText}`);
        doc.moveDown(0.5);
      });
    }

    // 5. HTTPS / TLS Certificate Details
    drawSectionHeading(doc, '3. HTTPS / TLS Certificate Inspection');
    if (scan.tls?.available) {
      const tlsLines = [
        `Subject (CN): ${scan.tls.subject}`,
        `Issuer: ${scan.tls.issuer}`,
        `Protocol & Cipher: ${scan.tls.protocol} — ${scan.tls.cipher}`,
        `Chain Trust Verified: ${scan.tls.trusted ? 'Yes' : `No (${scan.tls.authorizationError || 'Untrusted'})`}`,
        `Validity Period: ${scan.tls.validFrom || 'N/A'} to ${scan.tls.validTo || 'N/A'} (${scan.tls.daysRemaining ?? '?'} days remaining)`
      ];
      tlsLines.forEach((line) => {
        ensureSpace(doc, 18);
        doc.font('Helvetica').fontSize(9).fillColor('#1E293B').text(`• ${line}`);
      });
    } else {
      doc.font('Helvetica').fontSize(9).fillColor('#B91C1C').text(`TLS details unavailable: ${scan.tls?.error || 'Unknown error'}`);
    }

    if (scan.dnsEmailAudit) {
      drawSectionHeading(doc, '3B. DNS & Email Anti-Spoofing Audit (Deep Passive)');
      const dnsLines = [
        `Root Domain: ${scan.dnsEmailAudit.rootDomain}`,
        `SPF Record: ${scan.dnsEmailAudit.spf?.present ? `${scan.dnsEmailAudit.spf.strength} (${scan.dnsEmailAudit.spf.record})` : 'Missing'}`,
        `DMARC Policy: ${scan.dnsEmailAudit.dmarc?.present ? `p=${scan.dnsEmailAudit.dmarc.policy} (${scan.dnsEmailAudit.dmarc.record})` : 'Missing'}`,
        `CAA Certificate Authority Records: ${scan.dnsEmailAudit.caa?.present ? scan.dnsEmailAudit.caa.issuers.join(', ') || `${scan.dnsEmailAudit.caa.count} record(s)` : 'None published'}`,
        `MX / NS Count: ${scan.dnsEmailAudit.mxCount ?? 0} MX • ${scan.dnsEmailAudit.nsCount ?? 0} NS`
      ];
      dnsLines.forEach((line) => {
        ensureSpace(doc, 18);
        doc.font('Helvetica').fontSize(8.8).fillColor('#1E293B').text(`• ${line}`);
      });
    }

    // 6. Informational Observations & Verified Controls
    const observations = [
      ...(Array.isArray(scan.observations) ? scan.observations : []),
      ...(Array.isArray(scan.passedControls) ? scan.passedControls : [])
    ];
    drawSectionHeading(doc, `4. Informational Observations & Verified Controls (${observations.length})`);
    observations.forEach((obs) => {
      ensureSpace(doc, 42);
      const titleText = obs.title?.en || obs.title || 'Observation';
      doc.font('Helvetica-Bold').fontSize(9).fillColor('#0F172A').text(`• ${titleText} [${obs.severity || 'Informational'}]`);
      doc.font('Courier').fontSize(8).fillColor('#334155').text(`  Evidence: ${obs.evidence || 'N/A'}`);
      doc.moveDown(0.2);
    });

    // 7. Overall Limitations of the Assessment
    drawSectionHeading(doc, '5. Assessment Scope & Overall Limitations');
    const limitations = [
      'This assessment is strictly a non-intrusive Passive Scan of https://uomus.edu.iq/ only.',
      'Checks are limited to HTTPS availability, TLS certificate metadata, HTTP response headers, cookie attributes, and redirect headers.',
      'No active vulnerability scanning, crawling/spidering, subdomain enumeration, fuzzing, brute-force, or exploitation tests were performed.',
      'Absence of findings in a passive header check does not guarantee immunity against server-side, business-logic, or authenticated application vulnerabilities.',
      'Prepared with CYBER SHIELD AI — Developed by Muhaimin Qasim Mohammed Salman (Al-Mustaqbal University, College of Engineering, Cybersecurity Techniques Engineering).'
    ];
    limitations.forEach((line) => {
      ensureSpace(doc, 24);
      doc.font('Helvetica').fontSize(8.5).fillColor('#334155').text(`• ${line}`);
    });

    // Footer on all buffered pages
    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i += 1) {
      doc.switchToPage(i);
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#64748B')
        .text(
          `CYBER SHIELD AI • Passive Assessment Report (${scan.scanId}) • Page ${i + 1} of ${range.count}`,
          45,
          doc.page.height - 34,
          { align: 'center', width: pageWidth - 90 }
        );
    }

    doc.end();
  });
}

export function generateTargetLinkPdf(session) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 45,
      bufferPages: true,
      info: {
        Title: `CYBER SHIELD AI - Target Link Intelligence (${session.id})`,
        Author: 'CYBER SHIELD AI — Muhaimin Qasim Mohammed Salman',
        Subject: 'Consented Device Diagnostics Session Report'
      }
    });

    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;

    doc.rect(0, 0, pageWidth, 108).fill('#040B1E');
    doc.rect(0, 108, pageWidth, 4).fill('#38BDF8');

    doc.font('Helvetica-Bold').fontSize(18).fillColor('#FFFFFF').text('CYBER SHIELD AI', 45, 22);
    doc.font('Helvetica').fontSize(9.5).fillColor('#7DD3FC').text('TARGET LINK INTELLIGENCE — CONSENTED DEVICE REPORT', 45, 46);
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#E2E8F0').text(`Session: ${session.label} (${session.id})`, 45, 66);
    doc.font('Helvetica').fontSize(8.5).fillColor('#94A3B8').text(`Created: ${session.createdAt} • Status: ${session.status}`, 45, 84);

    const univLogoPath = path.join(LOGOS_DIR, 'university-logo.png');
    const collegeLogoPath = path.join(LOGOS_DIR, 'college-logo.png');
    if (fs.existsSync(univLogoPath)) {
      doc.image(univLogoPath, pageWidth - 155, 20, { fit: [48, 48], align: 'center', valign: 'center' });
    }
    if (fs.existsSync(collegeLogoPath)) {
      doc.image(collegeLogoPath, pageWidth - 98, 20, { fit: [48, 48], align: 'center', valign: 'center' });
    }

    doc.y = 128;

    const submissions = Array.isArray(session.submissions) ? session.submissions : [];
    drawSectionHeading(doc, `Consented Device Submissions (${submissions.length})`);

    if (submissions.length === 0) {
      doc.font('Helvetica').fontSize(9.5).fillColor('#334155').text('No consented device submissions recorded for this session yet.');
    } else {
      submissions.forEach((sub, idx) => {
        ensureSpace(doc, 130);
        doc.font('Helvetica-Bold').fontSize(10).fillColor('#0F172A').text(`${idx + 1}. Submission ${sub.submissionId} — ${sub.receivedAt}`);
        const lines = [
          `Public IP: ${sub.publicIp} (${sub.country}, ${sub.region})`,
          `ISP: ${sub.isp}`,
          `Device / OS / Browser: ${sub.deviceType} | ${sub.os} | ${sub.browser}`,
          `Screen & Connection: ${sub.screenResolution} | ${sub.connectionInfo}`,
          `Opened At: ${sub.openedAt}`,
          `GPS (Explicit Opt-In): ${sub.gps ? `${sub.gps.latitude}, ${sub.gps.longitude} (±${sub.gps.accuracyMeters ?? '?'}m)` : 'Not shared'}`,
          `Battery (Explicit Opt-In): ${sub.battery ? `${sub.battery.levelPercent}% (${sub.battery.charging ? 'Charging' : 'Discharging'})` : 'Not shared / Unsupported'}`
        ];
        lines.forEach((ln) => {
          doc.font('Helvetica').fontSize(8.5).fillColor('#334155').text(`  • ${ln}`);
        });
        doc.moveDown(0.5);
      });
    }

    drawSectionHeading(doc, 'Privacy & Explicit Consent Notice');
    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor('#475569')
      .text(
        'All technical telemetry in this report was collected strictly after explicit user consent. Precise GPS and Battery metrics were only included when separately enabled and permitted by the visitor.'
      );

    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i += 1) {
      doc.switchToPage(i);
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#64748B')
        .text(`CYBER SHIELD AI • Target Link Report (${session.id}) • Page ${i + 1} of ${range.count}`, 45, doc.page.height - 34, {
          align: 'center',
          width: pageWidth - 90
        });
    }

    doc.end();
  });
}

export function generateIpReputationPdf(report) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 45,
      bufferPages: true,
      info: {
        Title: `CYBER SHIELD AI - IP Security Analysis Report (${report.ip})`,
        Author: 'CYBER SHIELD AI — Muhaimin Qasim Mohammed Salman',
        Subject: 'IP Reputation & Security Analysis Report'
      }
    });

    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;

    // Deep Navy Header Banner
    doc.rect(0, 0, pageWidth, 108).fill('#040B1E');
    doc.rect(0, 108, pageWidth, 4).fill('#38BDF8');

    doc.font('Helvetica-Bold').fontSize(18).fillColor('#FFFFFF').text('CYBER SHIELD AI', 45, 22);
    doc.font('Helvetica').fontSize(9.5).fillColor('#7DD3FC').text('AI IP ANALYSIS — IP SECURITY REPORT', 45, 46);
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#E2E8F0').text(`Target IP: ${report.ip} (${report.ipVersion || 'IP'})`, 45, 66);
    doc.font('Helvetica').fontSize(8.5).fillColor('#94A3B8').text(`Scan Date (UTC): ${report.analyzedAt}`, 45, 84);

    const univLogoPath = path.join(LOGOS_DIR, 'university-logo.png');
    const collegeLogoPath = path.join(LOGOS_DIR, 'college-logo.png');
    if (fs.existsSync(univLogoPath)) {
      doc.image(univLogoPath, pageWidth - 155, 20, { fit: [48, 48], align: 'center', valign: 'center' });
    }
    if (fs.existsSync(collegeLogoPath)) {
      doc.image(collegeLogoPath, pageWidth - 98, 20, { fit: [48, 48], align: 'center', valign: 'center' });
    }

    doc.y = 128;

    drawSectionHeading(doc, 'IP Security Analysis Findings Table');

    const rows = Array.isArray(report.rows) ? report.rows : [];
    rows.forEach((row, idx) => {
      ensureSpace(doc, 54);
      const y = doc.y;
      doc.roundedRect(45, y, pageWidth - 90, 44, 6).fillAndStroke(idx % 2 === 0 ? '#F8FAFC' : '#F1F5F9', '#CBD5E1');
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor('#0F172A').text(`${row.labelEn}`, 56, y + 8, { width: 130 });
      doc.font('Courier-Bold').fontSize(9).fillColor('#0369A1').text(`${row.valueEn}`, 190, y + 8, { width: 135 });
      doc.font('Helvetica').fontSize(8.5).fillColor('#334155').text(`${row.descEn}`, 330, y + 8, { width: 130 });
      doc.font('Helvetica-Bold').fontSize(8.5).fillColor('#0F172A').text(`${row.statusEn}`, 466, y + 14, { width: 75, align: 'right' });
      doc.y = y + 50;
    });

    drawSectionHeading(doc, 'Security Summary');
    doc.font('Helvetica').fontSize(9.5).fillColor('#1E293B').text(report.summaryEn || 'IP analysis completed.');
    doc.moveDown(0.5);
    doc
      .font('Helvetica')
      .fontSize(8)
      .fillColor('#64748B')
      .text('Generated by CYBER SHIELD AI — Al-Mustaqbal University, College of Engineering, Cybersecurity Techniques Engineering.');

    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i += 1) {
      doc.switchToPage(i);
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#64748B')
        .text(`CYBER SHIELD AI • IP Security Report (${report.ip}) • Page ${i + 1} of ${range.count}`, 45, doc.page.height - 34, {
          align: 'center',
          width: pageWidth - 90
        });
    }

    doc.end();
  });
}

export function generateUsbInspectionPdf(report) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 45,
      bufferPages: true,
      info: {
        Title: `CYBER SHIELD AI - USB Device Security Report (${report.inspectionId || 'USB'})`,
        Author: 'CYBER SHIELD AI — Muhaimin Qasim Mohammed Salman',
        Subject: 'USB Device Security & Compromise Indicators Assessment'
      }
    });

    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;

    doc.rect(0, 0, pageWidth, 112).fill('#040B1E');
    doc.rect(0, 112, pageWidth, 4).fill('#38BDF8');

    doc.font('Helvetica-Bold').fontSize(18).fillColor('#FFFFFF').text('CYBER SHIELD AI', 45, 22);
    doc.font('Helvetica').fontSize(9.5).fillColor('#7DD3FC').text('USB DEVICE SECURITY INSPECTOR — REAL HARDWARE REPORT', 45, 45);
    doc.font('Helvetica-Bold').fontSize(11).fillColor('#E2E8F0').text(`Device: ${report.device?.name || 'Connected Device'} (${report.device?.osVersion || ''})`, 45, 65);
    doc.font('Helvetica').fontSize(8.5).fillColor('#94A3B8').text(`Inspection ID: ${report.inspectionId} • Transport: ${report.transport} • Date: ${report.analyzedAt}`, 45, 84);

    const univLogoPath = path.join(LOGOS_DIR, 'university-logo.png');
    const collegeLogoPath = path.join(LOGOS_DIR, 'college-logo.png');
    if (fs.existsSync(univLogoPath)) {
      doc.image(univLogoPath, pageWidth - 155, 20, { fit: [48, 48], align: 'center', valign: 'center' });
    }
    if (fs.existsSync(collegeLogoPath)) {
      doc.image(collegeLogoPath, pageWidth - 98, 20, { fit: [48, 48], align: 'center', valign: 'center' });
    }

    doc.y = 132;

    drawSectionHeading(doc, 'Device Identity & Security Posture');
    const dev = report.device || {};
    const m = report.metrics || {};
    const metaLines = [
      `Device Name / Model: ${dev.name || 'Unknown'} (${dev.model || 'N/A'})`,
      `Platform & OS: ${String(report.platform || '').toUpperCase()} — ${dev.osVersion || 'Unknown'} (Patch/Build: ${dev.securityPatch || 'N/A'})`,
      `Serial (Masked): ${dev.serialMasked || 'N/A'} • Boot/Integrity: ${dev.verifiedBootState || 'Unknown'} • Crypto: ${dev.cryptoState || 'Unknown'}`,
      `Metrics: 3rd-Party Apps: ${m.thirdPartyAppsCount ?? 0} | Sideloaded: ${m.sideloadedAppsCount ?? 0} | Stalkerware Hits: ${m.stalkerwareMatchesCount ?? 0} | User CA/Profiles: ${m.userCaCertsCount ?? 0}`
    ];
    metaLines.forEach((ln) => {
      doc.font('Helvetica').fontSize(8.5).fillColor('#1E293B').text(`• ${ln}`);
    });

    const counts = report.summary?.counts || {};
    drawSectionHeading(
      doc,
      `Verified Findings (Critical: ${counts.critical || 0}, High: ${counts.high || 0}, Medium: ${counts.medium || 0}, Low: ${counts.low || 0}, Pass: ${counts.pass || 0})`
    );

    const findings = Array.isArray(report.findings) ? report.findings : [];
    findings.forEach((f, idx) => {
      ensureSpace(doc, 95);
      const sevLabel = String(f.severity || 'info').toUpperCase();
      const sevColor = SEVERITY_COLORS[sevLabel] || '#0284C7';
      doc.font('Helvetica-Bold').fontSize(9.5).fillColor(sevColor).text(`${idx + 1}. [${sevLabel}] ${f.title?.en || f.id}`);
      if (f.evidence) {
        doc.font('Courier').fontSize(8).fillColor('#475569').text(`   Evidence: ${f.evidence}`);
      }
      if (f.description?.en) {
        doc.font('Helvetica').fontSize(8.5).fillColor('#334155').text(`   Detail: ${f.description.en}`);
      }
      if (f.remediation?.en) {
        doc.font('Helvetica-Oblique').fontSize(8.5).fillColor('#0F766E').text(`   Remediation: ${f.remediation.en}`);
      }
      doc.moveDown(0.45);
    });

    drawSectionHeading(doc, 'Assessment Scope & Limitations');
    doc
      .font('Helvetica')
      .fontSize(8.5)
      .fillColor('#475569')
      .text(report.limitations?.en || 'Read-only USB security inspection report. Does not guarantee detection of kernel-level zero-day implants.');

    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i += 1) {
      doc.switchToPage(i);
      doc
        .font('Helvetica')
        .fontSize(8)
        .fillColor('#64748B')
        .text(`CYBER SHIELD AI • USB Security Report (${report.inspectionId}) • Page ${i + 1} of ${range.count}`, 45, doc.page.height - 34, {
          align: 'center',
          width: pageWidth - 90
        });
    }

    doc.end();
  });
}

/**
 * Generates an official Arabic RTL PDF security report for CYBER SHIELD AI – PASSWORD SECURITY LAB.
 * NEVER accepts, stores, or prints the user's raw password.
 */
export function generatePasswordSecurityPdf(report = {}) {
  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 45,
      bufferPages: true,
      info: {
        Title: 'CYBER SHIELD AI — Arabic Password Security Lab Report',
        Author: 'CYBER SHIELD AI — Muhaimin Qasim Mohammed Salman',
        Subject: 'Password Security Assessment Report (Zero Password Stored)'
      }
    });

    if (fs.existsSync(ARABIC_FONT_REGULAR)) doc.registerFont('ArabicRegular', ARABIC_FONT_REGULAR);
    if (fs.existsSync(ARABIC_FONT_BOLD)) doc.registerFont('ArabicBold', ARABIC_FONT_BOLD);

    const hasArabicFonts = fs.existsSync(ARABIC_FONT_REGULAR) && fs.existsSync(ARABIC_FONT_BOLD);
    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;
    const contentWidth = pageWidth - 90;

    // 1. Luxury Obsidian / Navy / Electric Blue Header Banner
    doc.rect(0, 0, pageWidth, 122).fill('#040818');
    doc.rect(0, 122, pageWidth, 4).fill('#38BDF8');

    const eaglePath = path.join(LOGOS_DIR, 'cyber-shield-official-crest.png');
    if (fs.existsSync(eaglePath)) {
      doc.image(eaglePath, 45, 22, { fit: [66, 66], align: 'center', valign: 'center' });
    }

    if (hasArabicFonts) {
      drawArabicWrapped(doc, 'CYBER SHIELD AI — مختبر أمان كلمات المرور', {
        x: 125,
        y: 22,
        width: pageWidth - 170,
        fontSize: 16,
        bold: true,
        color: '#FFFFFF',
        align: 'right',
        lineGap: 2
      });
      drawArabicWrapped(doc, 'تقرير الفحص الأمني لكلمة المرور (تقرير عربي معتمد)', {
        x: 125,
        y: 52,
        width: pageWidth - 170,
        fontSize: 11.5,
        bold: true,
        color: '#38BDF8',
        align: 'right',
        lineGap: 2
      });
      drawArabicWrapped(doc, 'سياسة الخصوصية: لم يتم تضمين أو حفظ كلمة المرور الأصلية في هذا التقرير أو في الخادم.', {
        x: 125,
        y: 78,
        width: pageWidth - 170,
        fontSize: 9,
        bold: false,
        color: '#CBD5E1',
        align: 'right',
        lineGap: 1
      });
    } else {
      doc.font('Helvetica-Bold').fontSize(16).fillColor('#FFFFFF').text('CYBER SHIELD AI — PASSWORD SECURITY LAB', 125, 32);
    }

    // 2. Summary Result Card
    const cardTop = 140;
    const ratingLevel = Number(report.rating?.level ?? 0);
    const badgeColor =
      ratingLevel >= 4 ? '#059669' : ratingLevel === 3 ? '#0284C7' : ratingLevel === 2 ? '#D97706' : ratingLevel === 1 ? '#EA580C' : '#DC2626';

    doc.roundedRect(45, cardTop, contentWidth, 118, 10).fillAndStroke('#F8FAFC', '#CBD5E1');
    doc.rect(pageWidth - 53, cardTop, 8, 118).fill(badgeColor);

    const inspectedAt = report.analyzedAt ? new Date(report.analyzedAt) : new Date();
    const dateStr = Number.isNaN(inspectedAt.getTime())
      ? new Date().toISOString().slice(0, 16).replace('T', ' ')
      : inspectedAt.toISOString().slice(0, 16).replace('T', ' ') + ' UTC';

    const ratingAr = report.rating?.labelAr || 'غير محدد';
    const riskAr = report.rating?.riskAr || 'متوسط';
    const score = Number(report.score ?? 0);
    const length = Number(report.length ?? 0);

    const breachObj = report.breach || {};
    let breachSummaryAr = 'لم يُنفذ فحص التسريبات أو الخدمة غير متاحة حالياً.';
    if (breachObj.status === 'pwned' && Number(breachObj.count) > 0) {
      breachSummaryAr = `تنبيه حرج: ظهرت كلمة المرور في تسريبات حقيقية (${Number(breachObj.count).toLocaleString('en-US')} مرة) عبر Have I Been Pwned.`;
    } else if (breachObj.status === 'clean') {
      breachSummaryAr = 'لم يُعثر عليها في قواعد التسريبات المعروفة عبر فحص Have I Been Pwned (k-Anonymity).';
    } else if (breachObj.status === 'unavailable') {
      breachSummaryAr = 'تعذر الاتصال بخدمة Have I Been Pwned وقت الفحص (الفحص غير متاح حالياً).';
    }

    if (hasArabicFonts) {
      drawArabicWrapped(doc, `نتيجة الفحص: ${ratingAr} (${score}/100)  |  مستوى الخطورة: ${riskAr}`, {
        x: 56,
        y: cardTop + 14,
        width: contentWidth - 26,
        fontSize: 12.5,
        bold: true,
        color: badgeColor,
        align: 'right'
      });
      drawArabicWrapped(doc, `تاريخ ووقت الفحص: ${dateStr}  |  طول كلمة المرور: ${length} خانة  |  محرك التحليل: zxcvbn`, {
        x: 56,
        y: cardTop + 42,
        width: contentWidth - 26,
        fontSize: 9.5,
        bold: false,
        color: '#334155',
        align: 'right'
      });
      drawArabicWrapped(doc, `حالة فحص التسريبات: ${breachSummaryAr}`, {
        x: 56,
        y: cardTop + 64,
        width: contentWidth - 26,
        fontSize: 9.5,
        bold: true,
        color: breachObj.status === 'pwned' ? '#DC2626' : '#0F172A',
        align: 'right'
      });
    }

    doc.y = cardTop + 132;

    const drawArabicHeading = (title) => {
      if (doc.y + 42 > doc.page.height - 55) doc.addPage();
      drawArabicWrapped(doc, title, {
        x: 45,
        y: doc.y + 4,
        width: contentWidth,
        fontSize: 12,
        bold: true,
        color: '#0B1936',
        align: 'right',
        lineGap: 2
      });
      const lineY = doc.y + 1;
      doc.moveTo(45, lineY).lineTo(pageWidth - 45, lineY).lineWidth(1.2).strokeColor('#38BDF8').stroke();
      doc.y = lineY + 8;
    };

    if (hasArabicFonts) {
      drawArabicHeading('ملخص التقييم الأمني');
      drawArabicWrapped(doc, report.plainSummaryAr || 'تم تقييم كلمة المرور باستخدام محرك zxcvbn وتحليل الأنماط العربية والعالمية.', {
        x: 45,
        width: contentWidth,
        fontSize: 10,
        color: '#1E293B',
        align: 'right'
      });
      doc.y += 6;

      const sims = Array.isArray(report.crackSimulation) ? report.crackSimulation : [];
      if (sims.length > 0) {
        drawArabicHeading('محاكاة زمن التخمين التوضيحية (وفق افتراضات معلنة)');
        for (const sc of sims) {
          drawArabicWrapped(doc, `• ${sc.titleAr}: ${sc.displayAr} — (${sc.assumptionAr})`, {
            x: 45,
            width: contentWidth,
            fontSize: 9.2,
            color: '#334155',
            align: 'right',
            lineGap: 3
          });
        }
        doc.y += 6;
      }

      const issues = Array.isArray(report.issues) ? report.issues : [];
      drawArabicHeading(`أسباب الضعف والمخاطر المكتشفة (${issues.length})`);
      if (issues.length === 0) {
        drawArabicWrapped(doc, 'لم يتم اكتشاف نقاط ضعف واضحة في بنية كلمة المرور وفق الفحوصات المنجزة.', {
          x: 45,
          width: contentWidth,
          fontSize: 9.5,
          color: '#059669',
          align: 'right'
        });
      } else {
        issues.forEach((iss, idx) => {
          drawArabicWrapped(doc, `${idx + 1}. [${iss.riskAr || 'تنبيه'}] ${iss.problemAr}`, {
            x: 45,
            width: contentWidth,
            fontSize: 10,
            bold: true,
            color: iss.severity === 'critical' ? '#DC2626' : '#0F172A',
            align: 'right',
            lineGap: 2
          });
          if (iss.whyAr) {
            drawArabicWrapped(doc, `لماذا تعتبر مشكلة؟ ${iss.whyAr}`, {
              x: 45,
              width: contentWidth - 10,
              fontSize: 9.2,
              color: '#475569',
              align: 'right',
              lineGap: 2
            });
          }
          if (iss.fixAr) {
            drawArabicWrapped(doc, `طريقة الإصلاح: ${iss.fixAr}`, {
              x: 45,
              width: contentWidth - 10,
              fontSize: 9.2,
              bold: true,
              color: '#0369A1',
              align: 'right',
              lineGap: 4
            });
          }
        });
      }
      doc.y += 6;

      const recs = Array.isArray(report.recommendationsAr) ? report.recommendationsAr : [];
      if (recs.length > 0) {
        drawArabicHeading('التوصيات الأمنية العملية');
        recs.forEach((rec, idx) => {
          drawArabicWrapped(doc, `${idx + 1}. ${rec}`, {
            x: 45,
            width: contentWidth,
            fontSize: 9.5,
            color: '#0F172A',
            align: 'right',
            lineGap: 3
          });
        });
      }
    }

    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i += 1) {
      doc.switchToPage(i);
      if (hasArabicFonts) {
        drawArabicWrapped(
          doc,
          `CYBER SHIELD AI — مختبر أمان كلمات المرور • جامعة المستقبل • صفحة ${i + 1} من ${range.count}`,
          {
            x: 45,
            y: doc.page.height - 34,
            width: contentWidth,
            fontSize: 8,
            color: '#64748B',
            align: 'center',
            lineGap: 0
          }
        );
      }
    }

    doc.end();
  });
}

export function generateIraqCtiPdf(overview, activeFilters = {}) {
  return new Promise((resolve, reject) => {
    const hasArabicFonts = fs.existsSync(ARABIC_FONT_REGULAR) && fs.existsSync(ARABIC_FONT_BOLD);
    const doc = new PDFDocument({
      size: 'A4',
      margin: 45,
      bufferPages: true,
      info: {
        Title: 'CYBER SHIELD AI - Iraq Cyber Threat Intelligence Executive Brief',
        Author: 'CYBER SHIELD AI — Al-Mustaqbal University',
        Subject: 'Iraq Cyber Threat Intelligence Report (Evidence-Based)'
      }
    });

    if (hasArabicFonts) {
      doc.registerFont('ArabicRegular', ARABIC_FONT_REGULAR);
      doc.registerFont('ArabicBold', ARABIC_FONT_BOLD);
    }

    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;
    const contentWidth = pageWidth - 90;

    // 1. Royal Deep Purple / Navy Header with Gold Accent + Official University Logos
    doc.rect(0, 0, pageWidth, 114).fill('#09071A');
    doc.rect(0, 114, pageWidth, 4).fill('#F59E0B');

    const univLogoPath = path.join(LOGOS_DIR, 'university-logo.jpg');
    const collegeLogoPath = path.join(LOGOS_DIR, 'college-logo.jpg');
    if (fs.existsSync(univLogoPath)) {
      doc.image(univLogoPath, 45, 22, { fit: [46, 46], align: 'center', valign: 'center' });
    }
    if (fs.existsSync(collegeLogoPath)) {
      doc.image(collegeLogoPath, 100, 22, { fit: [46, 46], align: 'center', valign: 'center' });
    }

    if (hasArabicFonts) {
      drawArabicWrapped(doc, 'التقرير التنفيذي لاستخبارات التهديدات السيبرانية في العراق', {
        x: 160,
        y: 22,
        width: pageWidth - 205,
        fontSize: 14.5,
        bold: true,
        color: '#FFFFFF',
        align: 'right',
        lineGap: 2
      });
      drawArabicWrapped(doc, 'CYBER SHIELD AI — خريطة التهديدات السيبرانية الوطنية (بيانات حقيقية وموثقة)', {
        x: 160,
        y: 52,
        width: pageWidth - 205,
        fontSize: 9.5,
        color: '#FCD34D',
        align: 'right',
        lineGap: 2
      });
      drawArabicWrapped(doc, 'جامعة المستقبل • كلية الهندسة • قسم هندسة تقنيات الأمن السيبراني', {
        x: 160,
        y: 74,
        width: pageWidth - 205,
        fontSize: 8.5,
        color: '#C4B5FD',
        align: 'right',
        lineGap: 2
      });
    } else {
      doc.font('Helvetica-Bold').fontSize(15).fillColor('#FFFFFF').text('IRAQ CYBER THREAT INTELLIGENCE BRIEF', 160, 26);
      doc.font('Helvetica').fontSize(9.5).fillColor('#FCD34D').text('CYBER SHIELD AI — Evidence-Based CTI Report', 160, 52);
    }

    doc.y = 132;

    const metrics = overview?.metrics || {};
    const sources = Array.isArray(overview?.sources) ? overview.sources : [];
    const threatTypes = Array.isArray(overview?.threatTypes) ? overview.threatTypes : [];
    const records = Array.isArray(overview?.records) ? overview.records : [];
    const liveSources = sources.filter((s) => s.status === 'live').length;
    const generatedIso = new Date().toISOString().replace('T', ' ').slice(0, 19) + ' UTC';

    // 2. Executive KPI Summary Strip (4 Real Boxes)
    const kpiTop = doc.y;
    const kpiGap = 8;
    const kpiW = (contentWidth - kpiGap * 3) / 4;
    const kpis = [
      { label: 'تنبيهات عالمية (KEV)', value: String(metrics.globalAdvisories ?? 0), border: '#6366F1', bg: '#EEF2FF', color: '#312E81' },
      { label: 'عناوين IP مشبوهة', value: String(metrics.suspiciousIps ?? 0), border: '#D97706', bg: '#FFFBEB', color: '#92400E' },
      { label: 'مؤشرات التهديد للعراق', value: String(metrics.iraqThreatIndicators ?? 0), border: '#9333EA', bg: '#FAF5FF', color: '#581C87' },
      { label: 'حوادث مؤكدة بالعراق', value: String(metrics.verifiedIraqIncidents ?? 0), border: '#E11D48', bg: '#FFF1F2', color: '#881337' }
    ];

    kpis.forEach((box, idx) => {
      const bx = 45 + idx * (kpiW + kpiGap);
      doc.roundedRect(bx, kpiTop, kpiW, 60, 7).fillAndStroke(box.bg, box.border);
      doc.font('Helvetica-Bold').fontSize(18).fillColor(box.color).text(box.value, bx, kpiTop + 10, { width: kpiW, align: 'center' });
      if (hasArabicFonts) {
        drawArabicWrapped(doc, box.label, {
          x: bx + 4,
          y: kpiTop + 36,
          width: kpiW - 8,
          fontSize: 8.2,
          bold: true,
          color: '#334155',
          align: 'center',
          lineGap: 0
        });
      }
    });

    doc.y = kpiTop + 72;

    const drawArabicHeading = (title) => {
      if (doc.y + 44 > doc.page.height - 55) doc.addPage();
      if (hasArabicFonts) {
        drawArabicWrapped(doc, title, {
          x: 45,
          y: doc.y + 4,
          width: contentWidth,
          fontSize: 11.5,
          bold: true,
          color: '#1E1B4B',
          align: 'right',
          lineGap: 2
        });
      } else {
        doc.font('Helvetica-Bold').fontSize(11.5).fillColor('#1E1B4B').text(title, 45, doc.y + 4);
      }
      const lineY = doc.y + 1;
      doc.moveTo(45, lineY).lineTo(pageWidth - 45, lineY).lineWidth(1.2).strokeColor('#A855F7').stroke();
      doc.y = lineY + 8;
    };

    if (hasArabicFonts) {
      drawArabicWrapped(
        doc,
        `تاريخ إصدار التقرير: ${generatedIso}  |  المصادر المتصلة فعلياً: ${liveSources} من ${sources.length || 3}  |  إجمالي السجلات المطابقة: ${metrics.filteredTotal ?? records.length}`,
        {
          x: 45,
          width: contentWidth,
          fontSize: 8.8,
          bold: true,
          color: '#475569',
          align: 'right',
          lineGap: 3
        }
      );

      const filterSummaryParts = [];
      if (activeFilters.governorate && activeFilters.governorate !== 'all') filterSummaryParts.push(`المحافظة: ${activeFilters.governorate}`);
      if (activeFilters.attributionScope && activeFilters.attributionScope !== 'all') filterSummaryParts.push(`الإسناد: ${activeFilters.attributionScope}`);
      if (activeFilters.classification && activeFilters.classification !== 'all') filterSummaryParts.push(`التصنيف: ${activeFilters.classification}`);
      if (activeFilters.threatType && activeFilters.threatType !== 'all') filterSummaryParts.push(`نوع التهديد: ${activeFilters.threatType}`);
      if (activeFilters.search) filterSummaryParts.push(`بحث: ${activeFilters.search}`);
      if (filterSummaryParts.length > 0) {
        drawArabicWrapped(doc, `الفلاتر المطبّقة في هذا التقرير: ${filterSummaryParts.join(' • ')}`, {
          x: 45,
          width: contentWidth,
          fontSize: 8.5,
          color: '#6D28D9',
          align: 'right',
          lineGap: 3
        });
      }
      doc.y += 4;

      // 3. Connected Threat Intelligence Feeds
      drawArabicHeading('1. حالة مصادر استخبارات التهديدات الحقيقية');
      for (const src of sources) {
        const statusAr =
          src.status === 'live'
            ? `متصل ومباشر (${src.recordsCount || 0} سجل)`
            : src.status === 'api_key_required'
              ? 'يحتاج مفتاح API في متغيرات الخادم'
              : src.status === 'rate_limited'
                ? 'تم بلوغ حد الطلبات المؤقت'
                : 'غير متصل حالياً';
        const synced = src.lastSyncedAt ? String(src.lastSyncedAt).slice(0, 16).replace('T', ' ') : 'غير متوفر';
        drawArabicWrapped(doc, `• ${src.sourceName}: ${statusAr} — آخر مزامنة: ${synced}`, {
          x: 45,
          width: contentWidth,
          fontSize: 9.2,
          color: src.status === 'live' ? '#065F46' : '#64748B',
          align: 'right',
          lineGap: 3
        });
      }
      doc.y += 4;

      // 4. Detected Threat Types
      if (threatTypes.length > 0) {
        drawArabicHeading('2. أبرز أنواع التهديدات المرصودة');
        for (const item of threatTypes.slice(0, 8)) {
          const label = item.typeAr ? `${item.type} — ${item.typeAr}` : item.type;
          drawArabicWrapped(doc, `• ${label}: ${item.count} سجل`, {
            x: 45,
            width: contentWidth,
            fontSize: 9.2,
            color: '#1E293B',
            align: 'right',
            lineGap: 2.5
          });
        }
        doc.y += 4;
      }

      // 5. Verified Records List (Top 15)
      drawArabicHeading(`3. أحدث السجلات والمؤشرات الموثقة (عرض ${Math.min(records.length, 15)} من ${records.length})`);
      if (records.length === 0) {
        drawArabicWrapped(
          doc,
          'لا توجد سجلات مطابقة للفلاتر المحددة حالياً. لا تقوم المنصة باختلاق أي حوادث أو مواقع جغرافية غير موثقة.',
          { x: 45, width: contentWidth, fontSize: 9.2, color: '#475569', align: 'right' }
        );
      } else {
        records.slice(0, 15).forEach((rec, idx) => {
          const sev = rec.severity ? `الخطورة: ${rec.severity}` : 'الخطورة: غير متوفر';
          const conf = Number.isFinite(Number(rec.confidenceScore)) ? `الثقة: ${rec.confidenceScore}%` : '';
          const dt = rec.observedAt ? String(rec.observedAt).slice(0, 10) : 'غير متوفر';
          drawArabicWrapped(
            doc,
            `${idx + 1}. ${rec.title || rec.indicatorValue} [${rec.classification || 'Threat Intelligence'}]`,
            {
              x: 45,
              width: contentWidth,
              fontSize: 9.4,
              bold: true,
              color: '#0F172A',
              align: 'right',
              lineGap: 2
            }
          );
          drawArabicWrapped(
            doc,
            `المؤشر: ${rec.indicatorValue || 'N/A'}  |  النوع: ${rec.threatType || 'N/A'}  |  المصدر: ${rec.source || 'N/A'}  |  ${sev}  |  ${conf}  |  التاريخ: ${dt}`,
            {
              x: 45,
              width: contentWidth - 8,
              fontSize: 8.3,
              color: '#475569',
              align: 'right',
              lineGap: 4
            }
          );
        });
      }
      doc.y += 4;

      // 6. Strict Attribution Policy
      drawArabicHeading('4. منهجية الشفافية والفصل الصارم في الإسناد الجغرافي');
      drawArabicWrapped(
        doc,
        overview?.attributionPolicy?.ar ||
          'تلتزم منصة CYBER SHIELD AI بعدم اختلاق أي حوادث أو إسقاطها على المحافظات العراقية الـ 18 ما لم يتوفر دليل استهداف صريح وموثق، مع فصل كامل بين عناوين IP العراقية والتنبيهات العالمية والحوادث المؤكدة.',
        {
          x: 45,
          width: contentWidth,
          fontSize: 9,
          color: '#334155',
          align: 'right',
          lineGap: 3
        }
      );
    }

    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i += 1) {
      doc.switchToPage(i);
      if (hasArabicFonts) {
        drawArabicWrapped(
          doc,
          `CYBER SHIELD AI — خريطة التهديدات السيبرانية في العراق • جامعة المستقبل • صفحة ${i + 1} من ${range.count}`,
          {
            x: 45,
            y: doc.page.height - 34,
            width: contentWidth,
            fontSize: 8,
            color: '#64748B',
            align: 'center',
            lineGap: 0
          }
        );
      }
    }

    doc.end();
  });
}

export async function generateOmegaDossierPdf({ verifyCode, verifyUrl, hmacSignature, reportPayload }) {
  let qrPngBuffer = null;
  if (verifyUrl) {
    try {
      qrPngBuffer = await QRCode.toBuffer(String(verifyUrl), {
        type: 'png',
        width: 190,
        margin: 1,
        color: { dark: '#0B0920', light: '#FFFFFF' }
      });
    } catch {
      qrPngBuffer = null;
    }
  }

  return new Promise((resolve, reject) => {
    const doc = new PDFDocument({
      size: 'A4',
      margin: 42,
      bufferPages: true,
      info: {
        Title: `CYBER SHIELD AI - PROJECT OMEGA Dossier (${verifyCode})`,
        Author: 'CYBER SHIELD AI — Al-Mustaqbal University',
        Subject: 'HMAC-SHA256 Signed Cryptographic Verification Dossier'
      }
    });

    const hasArabicFonts = fs.existsSync(ARABIC_FONT_REGULAR) && fs.existsSync(ARABIC_FONT_BOLD);
    if (hasArabicFonts) {
      doc.registerFont('ArabicRegular', ARABIC_FONT_REGULAR);
      doc.registerFont('ArabicBold', ARABIC_FONT_BOLD);
    }

    const chunks = [];
    doc.on('data', (chunk) => chunks.push(chunk));
    doc.on('end', () => resolve(Buffer.concat(chunks)));
    doc.on('error', reject);

    const pageWidth = doc.page.width;
    const contentWidth = pageWidth - 84;
    const metrics = reportPayload?.metrics || {};
    const events = Array.isArray(reportPayload?.eventsSummary) ? reportPayload.eventsSummary : [];

    // Obsidian / Royal Purple / Gold Header
    doc.rect(0, 0, pageWidth, 120).fill('#070618');
    doc.rect(0, 120, pageWidth, 4).fill('#F59E0B');
    doc.rect(0, 124, pageWidth, 2).fill('#A855F7');

    // Optional University Logos
    try {
      const uniLogo = path.join(LOGOS_DIR, 'university-logo.png');
      const colLogo = path.join(LOGOS_DIR, 'college-logo.png');
      if (fs.existsSync(uniLogo)) doc.image(uniLogo, 42, 24, { fit: [56, 56] });
      if (fs.existsSync(colLogo)) doc.image(colLogo, pageWidth - 98, 24, { fit: [56, 56] });
    } catch {
      // Non-fatal logo omission
    }

    doc.font('Helvetica-Bold').fontSize(20).fillColor('#FDE68A').text('PROJECT OMEGA', 110, 26, {
      width: pageWidth - 220,
      align: 'center'
    });
    doc.font('Helvetica-Bold').fontSize(10).fillColor('#C4B5FD').text('CYBER SHIELD AI • SIGNED FORENSIC DOSSIER', 110, 52, {
      width: pageWidth - 220,
      align: 'center'
    });
    if (hasArabicFonts) {
      drawArabicWrapped(doc, 'ملف الأدلة الجنائية الرقمي الموقّع تشفيرياً — بروتوكول السيادة الرقمية', {
        x: 90,
        y: 74,
        width: pageWidth - 180,
        fontSize: 11,
        bold: true,
        color: '#FFFFFF',
        align: 'center',
        lineGap: 0
      });
    }

    doc.y = 144;

    // QR Verification Seal Box
    const sealY = 142;
    doc.roundedRect(42, sealY, contentWidth, 108, 10).fill('#F8FAFC');
    doc.roundedRect(42, sealY, contentWidth, 108, 10).lineWidth(1.2).strokeColor('#7C3AED').stroke();
    if (qrPngBuffer) {
      doc.image(qrPngBuffer, 54, sealY + 10, { fit: [88, 88] });
    }
    if (hasArabicFonts) {
      drawArabicWrapped(doc, 'ختم التحقق التشفيري الرسمي (HMAC-SHA256)', {
        x: 152,
        y: sealY + 12,
        width: contentWidth - 122,
        fontSize: 11,
        bold: true,
        color: '#4C1D95',
        align: 'right',
        lineGap: 2
      });
    }
    doc.font('Helvetica-Bold').fontSize(13).fillColor('#0F172A').text(String(verifyCode || ''), 152, sealY + 36, {
      width: contentWidth - 122,
      align: 'right'
    });
    doc.font('Helvetica').fontSize(7.8).fillColor('#334155').text(`Root SHA-256: ${String(reportPayload?.rootHash || '').slice(0, 48)}...`, 152, sealY + 58, {
      width: contentWidth - 122,
      align: 'right'
    });
    doc.font('Helvetica').fontSize(7.5).fillColor('#6D28D9').text(`HMAC-SHA256: ${String(hmacSignature || '').slice(0, 48)}...`, 152, sealY + 72, {
      width: contentWidth - 122,
      align: 'right'
    });
    doc.font('Helvetica').fontSize(7.2).fillColor('#0369A1').text(`Verify URL: ${String(verifyUrl || '')}`, 152, sealY + 86, {
      width: contentWidth - 122,
      align: 'right'
    });

    doc.y = sealY + 128;

    const kpiItems = [
      { label: 'العقد المتصلة', value: String(metrics.totalNodes || 0), color: '#0891B2' },
      { label: 'توثيق WebAuthn', value: String(metrics.hardwareVerifiedNodes || 0), color: '#D97706' },
      { label: 'مصادقة صوتية', value: String(metrics.sonicVerifiedNodes || 0), color: '#7C3AED' },
      { label: 'انتحالات مكتشفة', value: String(metrics.impostorsCaught || 0), color: '#DC2626' }
    ];
    const cardW = (contentWidth - 24) / 4;
    const kpiTop = doc.y;
    kpiItems.forEach((item, idx) => {
      const cx = 42 + idx * (cardW + 8);
      doc.roundedRect(cx, kpiTop, cardW, 56, 8).fill('#0F172A');
      doc.font('Helvetica-Bold').fontSize(18).fillColor(item.color).text(item.value, cx, kpiTop + 10, {
        width: cardW,
        align: 'center'
      });
      if (hasArabicFonts) {
        drawArabicWrapped(doc, item.label, {
          x: cx + 4,
          y: kpiTop + 34,
          width: cardW - 8,
          fontSize: 8.5,
          bold: true,
          color: '#E2E8F0',
          align: 'center',
          lineGap: 0
        });
      }
    });
    doc.y = kpiTop + 74;

    if (hasArabicFonts) {
      drawArabicWrapped(
        doc,
        `حالة الغرفة: ${String(reportPayload?.status || 'active').toUpperCase()}  |  سلامة سلسلة الكتل SHA-256: ${reportPayload?.chainValid ? 'سليمة 100% وغير متلاعب بها' : `مخترقة عند الكتلة رقم ${reportPayload?.corruptedIndex}`}  |  إجمالي الكتل: ${reportPayload?.totalBlocks || 0}`,
        { x: 42, width: contentWidth, fontSize: 9.5, bold: true, color: reportPayload?.chainValid ? '#065F46' : '#B91C1C', align: 'right', lineGap: 3 }
      );
      doc.y += 6;
      drawArabicWrapped(doc, `تاريخ الإصدار: ${String(reportPayload?.issuedAt || '').replace('T', ' ').slice(0, 19)} UTC`, {
        x: 42,
        width: contentWidth,
        fontSize: 8.8,
        color: '#475569',
        align: 'right'
      });
      doc.y += 10;

      drawArabicWrapped(doc, 'سجل سلسلة الأدلة التشفيرية (SHA-256 Hash-Chain Ledger)', {
        x: 42,
        width: contentWidth,
        fontSize: 11.5,
        bold: true,
        color: '#1E1B4B',
        align: 'right',
        lineGap: 3
      });
      doc.moveTo(42, doc.y).lineTo(pageWidth - 42, doc.y).lineWidth(1).strokeColor('#F59E0B').stroke();
      doc.y += 8;

      events.forEach((ev) => {
        ensureSpace(doc, 32);
        const rowY = doc.y;
        doc.roundedRect(42, rowY, contentWidth, 26, 5).fill(ev.index % 2 === 0 ? '#F8FAFC' : '#F1F5F9');
        doc.font('Helvetica-Bold').fontSize(8.2).fillColor('#4C1D95').text(`#${ev.index}  ${ev.eventType}`, 50, rowY + 8, {
          width: 220,
          align: 'left'
        });
        doc.font('Helvetica').fontSize(7.8).fillColor('#334155').text(`Actor: ${ev.actor}`, 275, rowY + 8, {
          width: 115,
          align: 'left'
        });
        doc.font('Helvetica').fontSize(7.5).fillColor('#0369A1').text(`${ev.hashPrefix}...`, 392, rowY + 8, {
          width: contentWidth - 358,
          align: 'right'
        });
        doc.y = rowY + 31;
      });
    }

    const range = doc.bufferedPageRange();
    for (let i = range.start; i < range.start + range.count; i += 1) {
      doc.switchToPage(i);
      if (hasArabicFonts) {
        drawArabicWrapped(
          doc,
          `CYBER SHIELD AI — PROJECT OMEGA • جامعة المستقبل • رمز التحقق ${verifyCode} • صفحة ${i + 1} من ${range.count}`,
          { x: 42, y: doc.page.height - 34, width: contentWidth, fontSize: 8, color: '#64748B', align: 'center', lineGap: 0 }
        );
      }
    }

    doc.end();
  });
}
