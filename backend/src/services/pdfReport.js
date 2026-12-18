import PDFDocument from 'pdfkit';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const LOGOS_DIR = path.resolve(__dirname, '../../../frontend/public/logos');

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

    metaRow('University Website & Scope', `${scan.finalUrl} (Root HTTPS Only)`, leftX, rowY);
    metaRow('Institution', 'Al-Mustaqbal University, Babylon, Hilla, Iraq', rightX, rowY);
    rowY += 32;
    metaRow('Scan Date & Time (UTC)', scan.timestamp, leftX, rowY);
    metaRow('Scan Type & ID', `${scan.scanType || 'Passive Scan'} (${scan.scanId})`, rightX, rowY);
    rowY += 32;
    metaRow('HTTP Response Metadata', `HTTP ${scan.httpStatus} • ${scan.responseTimeMs} ms • IP: ${scan.resolvedIp}`, leftX, rowY);
    metaRow('OWASP ZAP Integration', scan.zap?.executed ? 'Executed (Configured)' : 'Not Used (Passive Baseline Only)', rightX, rowY);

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
