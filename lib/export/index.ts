'use client';

import type { AnalysisResult, ReviewDecision } from '@/lib/types';
import { verdictLabel } from '@/lib/engine/scoring';

function download(blob: Blob, filename: string) {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.click();
  URL.revokeObjectURL(url);
}

function baseName(result: AnalysisResult) {
  return result.docName.replace(/\.[a-z]+$/i, '').replace(/[^a-z0-9]+/gi, '-').slice(0, 60);
}

export function exportJson(result: AnalysisResult, decisions: ReviewDecision[]) {
  download(
    new Blob([JSON.stringify({ result, decisions }, null, 2)], { type: 'application/json' }),
    `${baseName(result)}-qualification.json`,
  );
}

function csvCell(v: unknown): string {
  const s = String(v ?? '').replace(/"/g, '""').replace(/\r?\n/g, ' ');
  return `"${s}"`;
}

export function exportCsv(result: AnalysisResult, decisions: ReviewDecision[]) {
  const header = [
    'finding_id', 'criterion', 'category', 'status', 'blocking', 'mandatory',
    'responsible_party', 'activity', 'points', 'confidence', 'page', 'section',
    'quote', 'reason', 'needs_human_review', 'human_review_reason',
    'capability', 'capability_support', 'reviewer_decision', 'reviewer_note',
  ];

  const rows = result.findings.map((f) => {
    const d = decisions.find((x) => x.findingId === f.id);
    return [
      f.id, f.criterion, f.category, f.status, f.blocking, f.modality,
      f.responsibleParty, f.activity, f.points, f.confidence,
      f.evidence.page ?? f.evidence.pageNote ?? '', f.evidence.section ?? '',
      f.evidence.quote, f.reason, f.needsHumanReview, f.humanReviewReason ?? '',
      f.capability?.key ?? '', f.capability?.support ?? '',
      d?.decision ?? '', d?.note ?? '',
    ].map(csvCell).join(',');
  });

  const preamble = [
    `# ${result.docName}`,
    `# Verdict,${verdictLabel(result.verdict)}`,
    `# Score,${result.score}`,
    `# Confidence,${result.confidence}`,
    `# Analysed,${result.analyzedAt}`,
    `# Mode,${result.mode}`,
    '',
  ].join('\n');

  download(new Blob([preamble + header.join(',') + '\n' + rows.join('\n')], { type: 'text/csv;charset=utf-8' }),
    `${baseName(result)}-qualification.csv`);
}

export async function exportPdf(result: AnalysisResult, decisions: ReviewDecision[]) {
  const { default: jsPDF } = await import('jspdf');
  const autoTable = (await import('jspdf-autotable')).default;

  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const M = 40;
  let y = M;

  const verdictColor: [number, number, number] =
    result.verdict === 'STRONG_MATCH' ? [14, 124, 102]
      : result.verdict === 'NON_FIT' ? [192, 39, 31]
        : result.verdict === 'PARTIAL_MATCH' ? [184, 115, 11]
          : [91, 100, 114];

  // Header band
  doc.setFillColor(20, 22, 31);
  doc.rect(0, 0, W, 62, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold').setFontSize(14);
  doc.text('Tender qualification report', M, 28);
  doc.setFont('helvetica', 'normal').setFontSize(9);
  doc.setTextColor(200, 205, 215);
  doc.text(`SDS Manager  ·  ${new Date(result.analyzedAt).toLocaleString()}  ·  ${result.mode === 'FULL' ? 'Full analysis' : 'Rules only'}`, M, 44);
  y = 86;

  // Verdict block
  doc.setTextColor(...verdictColor);
  doc.setFont('helvetica', 'bold').setFontSize(20);
  doc.text(verdictLabel(result.verdict).toUpperCase(), M, y);
  doc.setTextColor(20, 22, 31);
  doc.setFontSize(11);
  doc.text(`${result.score}/100`, W - M, y, { align: 'right' });
  y += 16;
  doc.setFont('helvetica', 'normal').setFontSize(9);
  doc.setTextColor(90, 96, 110);
  doc.text(`Confidence ${Math.round(result.confidence * 100)}%  ·  ${result.docName}`, M, y);
  y += 18;

  doc.setTextColor(20, 22, 31).setFontSize(10);
  const reason = doc.splitTextToSize(result.recommendation, W - M * 2);
  doc.text(reason, M, y);
  y += reason.length * 13 + 12;

  // Overview
  autoTable(doc, {
    startY: y,
    head: [['Tender overview', '']],
    body: Object.entries(result.overview).map(([k, v]) => [
      k.replace(/([A-Z])/g, ' $1').replace(/^./, (c) => c.toUpperCase()), v,
    ]),
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 4 },
    headStyles: { fillColor: [20, 22, 31], fontSize: 9 },
    columnStyles: { 0: { cellWidth: 140, fontStyle: 'bold' } },
    margin: { left: M, right: M },
  });
  y = (doc as any).lastAutoTable.finalY + 18;

  // Flags
  autoTable(doc, {
    startY: y,
    head: [['Blocking checks', 'Result']],
    body: [
      ['Supplier must attend customer site', result.flags.physicalOnSiteRequirement ? 'YES' : 'No'],
      ['Must run on customer infrastructure', result.flags.onPremiseRequirement ? 'YES' : 'No'],
      ['Human review required', result.flags.humanReviewRequired ? 'YES' : 'No'],
    ],
    theme: 'grid',
    styles: { fontSize: 8.5, cellPadding: 4 },
    headStyles: { fillColor: [20, 22, 31], fontSize: 9 },
    margin: { left: M, right: M },
  });
  y = (doc as any).lastAutoTable.finalY + 18;

  const section = (title: string, rows: string[][], head: string[]) => {
    if (!rows.length) return;
    autoTable(doc, {
      startY: y,
      head: [[{ content: title, colSpan: head.length, styles: { fillColor: [20, 22, 31], halign: 'left' } } as any]],
      body: [],
      theme: 'grid',
      margin: { left: M, right: M },
    });
    autoTable(doc, {
      startY: (doc as any).lastAutoTable.finalY,
      head: [head],
      body: rows,
      theme: 'grid',
      styles: { fontSize: 7.6, cellPadding: 3.5, valign: 'top', overflow: 'linebreak' },
      headStyles: { fillColor: [230, 234, 241], textColor: [20, 22, 31], fontSize: 8 },
      columnStyles: { 0: { cellWidth: 96 }, 1: { cellWidth: 42 }, 2: { cellWidth: 46 } },
      margin: { left: M, right: M },
    });
    y = (doc as any).lastAutoTable.finalY + 16;
  };

  const risks = result.findings.filter((f) => f.status === 'NON_MATCH' || (f.status === 'WARNING' && f.points < 0));
  section('Non-matching and risk criteria', risks.map((f) => [
    f.criterion,
    f.evidence.page ? `p.${f.evidence.page}` : 'n/a',
    `${f.modality[0]}${f.modality.slice(1).toLowerCase()} / ${f.responsibleParty.toLowerCase()}`,
    `"${f.evidence.quote}"\n\n${f.reason}`,
  ]), ['Criterion', 'Page', 'Status', 'Evidence and reasoning']);

  const matches = result.findings.filter((f) => f.status === 'MATCH' && f.points > 0);
  section('Matching criteria', matches.map((f) => [
    f.criterion,
    f.evidence.page ? `p.${f.evidence.page}` : 'n/a',
    `+${f.points}`,
    `"${f.evidence.quote}"`,
  ]), ['Criterion', 'Page', 'Points', 'Evidence']);

  const unknown = result.findings.filter((f) => f.status === 'UNKNOWN');
  section('Unknown — requires verification', unknown.map((f) => [
    f.criterion, f.evidence.page ? `p.${f.evidence.page}` : 'n/a', '—', f.reason,
  ]), ['Criterion', 'Page', '', 'Why']);

  const review = result.findings.filter((f) => f.needsHumanReview);
  section('Human review items', review.map((f) => {
    const d = decisions.find((x) => x.findingId === f.id);
    return [
      f.criterion,
      f.evidence.page ? `p.${f.evidence.page}` : 'n/a',
      d ? d.decision.replace('_', '-').toLowerCase() : 'open',
      `${f.humanReviewReason ?? ''}${d?.note ? `\n\nReviewer: ${d.note}` : ''}`,
    ];
  }), ['Criterion', 'Page', 'Decision', 'Why it needs a person']);

  section('Score breakdown', result.scoreBreakdown.map((b) => [
    b.label, '', String(b.points > 0 ? `+${b.points}` : b.points), '',
  ]), ['Item', '', 'Points', '']);

  // Footer with page numbers and the honesty line.
  const pages = doc.getNumberOfPages();
  for (let i = 1; i <= pages; i++) {
    doc.setPage(i);
    doc.setFontSize(7.5).setTextColor(140, 146, 158);
    doc.text(
      'Machine-assisted qualification. Every conclusion is quoted from the source document; none of it replaces a bid manager\'s judgement.',
      M, doc.internal.pageSize.getHeight() - 22,
    );
    doc.text(`${i} / ${pages}`, W - M, doc.internal.pageSize.getHeight() - 22, { align: 'right' });
  }

  doc.save(`${baseName(result)}-qualification.pdf`);
}
