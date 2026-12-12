/**
 * Prescription-pad text (finale): the compounder's pad, written up.
 * Same content feeds the printable pad AND the "copy for WhatsApp" share
 * text, so the medicine shop and the relative always see identical words.
 */

export interface PadSymptom {
  key: string;
  labelHi: string;
  labelEn: string;
}

export interface PadItem {
  name: string;
  dose: string | null;
  freqHi: string;
  freqEn?: string;
  days: number | null;
}

export interface PadData {
  patientName: string;
  doctorName: string | null;
  caseId: string;
  date: string;
  lang: string;
  symptoms: PadSymptom[];
  transcript: string;
  items: PadItem[];
  instructions: string;
  advice?: string[];
}

/** Plain-text pad for clipboard/WhatsApp sharing (Unicode, no markup). */
export function buildPadText(p: PadData): string {
  const lines: string[] = [];
  lines.push("BhashaCare — Bolkar Ilaaj");
  lines.push(`Patient: ${p.patientName}`);
  lines.push(`Doctor: ${p.doctorName ?? "—"}`);
  lines.push(`Date: ${p.date} · Case ${p.caseId}`);
  lines.push("");
  lines.push("Symptoms spoken by patient:");
  if (p.symptoms.length === 0) {
    lines.push(`- ${p.transcript}`);
  } else {
    for (const s of p.symptoms) lines.push(`- ${s.labelEn} (${s.labelHi})`);
  }
  lines.push("");
  lines.push("Prescription (Rx):");
  p.items.forEach((it, i) => {
    const dose = it.dose ? ` ${it.dose}` : "";
    const days = it.days !== null && it.days !== undefined ? `, ${it.days} days` : "";
    lines.push(`${i + 1}. ${it.name}${dose} — ${it.freqEn ?? it.freqHi}${days}`);
  });
  if (p.instructions) {
    lines.push("");
    lines.push(`Instructions: ${p.instructions}`);
  }
  const advice = p.advice ?? [];
  if (advice.length > 0) {
    lines.push("");
    lines.push("Doctor's advice:");
    advice.forEach((a) => lines.push(`- ${a}`));
  }
  lines.push("");
  lines.push("Listen to dosage audio in the BhashaCare app (My Prescriptions).");
  return lines.join("\n");
}
