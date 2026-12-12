/**
 * Minimal single-page PDF builder for boot-time demo reports (no deps).
 * Latin-only text (Helvetica/WinAnsi) — hospital reports in English.
 * Returns base64, ready for the reports.data column / data: URLs.
 */
export function buildPdfReport(title: string, lines: string[]): string {
  const esc = (s: string) =>
    s.replace(/\\/g, "\\\\").replace(/\(/g, "\\(").replace(/\)/g, "\\)");
  const textOps = [`(${esc(title)}) Tj`, "/F1 12 Tf", ...lines.map((l) => `T* (${esc(l)}) Tj`)].join(
    "\n"
  );
  const content = `BT\n/F1 18 Tf\n50 770 Td\n20 TL\n${textOps}\nET\n`;
  const objects: string[] = [
    "<< /Type /Catalog /Pages 2 0 R >>",
    "<< /Type /Pages /Kids [3 0 R] /Count 1 >>",
    "<< /Type /Page /Parent 2 0 R /MediaBox [0 0 612 792] /Resources << /Font << /F1 4 0 R >> >> /Contents 5 0 R >>",
    "<< /Type /Font /Subtype /Type1 /BaseFont /Helvetica >>",
    `<< /Length ${Buffer.byteLength(content, "latin1")} >>\nstream\n${content}endstream`,
  ];
  let out = "%PDF-1.4\n";
  const offsets: number[] = [];
  objects.forEach((body, i) => {
    offsets.push(Buffer.byteLength(out, "latin1"));
    out += `${i + 1} 0 obj\n${body}\nendobj\n`;
  });
  const xrefPos = Buffer.byteLength(out, "latin1");
  out += `xref\n0 ${objects.length + 1}\n0000000000 65535 f \n`;
  for (const off of offsets) out += `${String(off).padStart(10, "0")} 00000 n \n`;
  out += `trailer\n<< /Size ${objects.length + 1} /Root 1 0 R >>\nstartxref\n${xrefPos}\n%%EOF`;
  return Buffer.from(out, "latin1").toString("base64");
}

/** The two hardcoded past reports for Meena Devi (judged end-to-end). */
export function meenaReports(): { name: string; data: string; size: number }[] {
  const cbc = buildPdfReport("CBC BLOOD TEST REPORT", [
    "CityCare Diagnostics, Patna",
    "Patient: Meena Devi | Age: 34 | Date: 02-Dec-2026",
    "",
    "Hemoglobin: 11.2 g/dL (Low)",
    "WBC: 11200 /uL (High)",
    "Platelets: 185000 /uL (Normal)",
    "ESR: 32 mm/hr (High)",
    "",
    "Impression: Bacterial infection likely.",
    "Advised: Physician review with this report.",
  ]);
  const xray = buildPdfReport("CHEST X-RAY REPORT", [
    "CityCare Diagnostics, Patna",
    "Patient: Meena Devi | Date: 04-Dec-2026",
    "",
    "Findings: Mild bronchial markings.",
    "No consolidation. No pleural effusion.",
    "Cardiac silhouette normal.",
    "",
    "Impression: No acute infiltrate.",
    "Advised: Correlate clinically.",
  ]);
  return [
    { name: "CBC-blood-test.pdf", data: cbc, size: Buffer.from(cbc, "base64").length },
    { name: "chest-xray-report.pdf", data: xray, size: Buffer.from(xray, "base64").length },
  ];
}
