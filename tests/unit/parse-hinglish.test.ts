import { describe, it, expect } from "vitest";
import { parseHinglish, parsePrescription } from "@/lib/parse-hinglish";
import { detectConfirm } from "@/lib/voice";

describe("parseHinglish — symptoms (plan.md §7-Phase 1, ≥14 cases)", () => {
  it("detects bukhar", () => {
    const r = parseHinglish("mujhe tez bukhar hai");
    expect(r.symptoms.map((s) => s.key)).toContain("fever");
  });

  it("detects khansi + sardi together", () => {
    const r = parseHinglish("teen din se khansi aur sardi hai");
    const keys = r.symptoms.map((s) => s.key);
    expect(keys).toContain("cough");
    expect(keys).toContain("cold");
  });

  it("detects sar dard", () => {
    const r = parseHinglish("sar mein bahut dard hai");
    expect(r.symptoms.map((s) => s.key)).toContain("headache");
  });

  it("detects chakkar + BP code-mix", () => {
    const r = parseHinglish("chakkar aa raha hai aur BP high hai");
    const keys = r.symptoms.map((s) => s.key);
    expect(keys).toContain("dizziness");
    expect(keys).toContain("bp");
  });

  it("duration: kal raat se → 1", () => {
    expect(parseHinglish("kal raat se bukhar hai").durationDays).toBe(1);
  });

  it("duration: teen din se → 3 (Hindi word)", () => {
    expect(parseHinglish("teen din se khansi hai").durationDays).toBe(3);
  });

  it("duration: 3 din se → 3 (digit)", () => {
    expect(parseHinglish("3 din se sardi hai").durationDays).toBe(3);
  });

  it("duration: hafte bhar → 7", () => {
    expect(parseHinglish("hafte bhar se dard hai").durationDays).toBe(7);
  });

  it("red flag: chest pain → HIGH + urgent question", () => {
    const r = parseHinglish("seene mein dard hai");
    expect(r.severity).toBe("HIGH");
    expect(r.redFlags.length).toBeGreaterThan(0);
  });

  it("red flag: behosh → HIGH", () => {
    expect(parseHinglish("woh behosh ho gaya").severity).toBe("HIGH");
  });

  it("fever + headache → MEDIUM", () => {
    expect(parseHinglish("bukhar aur sar dard hai").severity).toBe("MEDIUM");
  });

  it("single mild symptom → LOW", () => {
    expect(parseHinglish("halki sardi hai").severity).toBe("LOW");
  });

  it("empty/gibberish → LOW + reprompt question, no crash", () => {
    const r = parseHinglish("aaa hmm");
    expect(r.symptoms).toEqual([]);
    expect(r.severity).toBe("LOW");
    expect(r.followUpQ.length).toBeGreaterThan(0);
  });

  it("follow-up: fever without cough asks about cough", () => {
    const r = parseHinglish("bukhar hai");
    expect(r.followUpQ).toMatch(/खांसी/);
  });

  it("follow-up: cough without fever asks about fever", () => {
    const r = parseHinglish("khansi hai");
    expect(r.followUpQ).toMatch(/बुखार/);
  });
});

describe("QA-02 negation guard — denied symptoms must not register", () => {
  it("bukhar nahi hai → no symptoms", () => {
    const r = parseHinglish("mujhe bukhar nahi hai");
    expect(r.symptoms).toEqual([]);
    expect(r.severity).toBe("LOW");
  });

  it("mixed: bukhar nahi, bas khansi → only cough", () => {
    const r = parseHinglish("bukhar nahi hai, bas khansi hai");
    expect(r.symptoms.map((s) => s.key)).toEqual(["cough"]);
  });

  it("koi khansi nahi → no cough", () => {
    const r = parseHinglish("koi khansi nahi hai");
    expect(r.symptoms.map((s) => s.key)).not.toContain("cough");
  });

  it("no fever (English) → no fever", () => {
    expect(parseHinglish("no fever, only cough").symptoms.map((s) => s.key)).toEqual(["cough"]);
  });
});

describe("QA-03 English + bare durations", () => {
  it("3 days → 3", () => {
    expect(parseHinglish("I have fever since 3 days").durationDays).toBe(3);
  });

  it("since yesterday → 1", () => {
    expect(parseHinglish("fever since yesterday").durationDays).toBe(1);
  });

  it("bare kal → 1", () => {
    expect(parseHinglish("kal bukhar tha").durationDays).toBe(1);
  });
});

describe("QA-01 dose vs tablet-count", () => {
  it("1 goli subah shaam → dose null + needsConfirm (never 1mg)", () => {
    const [item] = parsePrescription("1 goli subah shaam");
    expect(item.dose).toBeNull();
    expect(item.needsConfirm).toBe(true);
  });

  it("bare 650 with goli count and no mg → flagged, not assumed", () => {
    const [item] = parsePrescription("Paracetamol 650 1 goli subah shaam 3 din");
    expect(item.dose).toBeNull();
    expect(item.needsConfirm).toBe(true);
    expect(item.days).toBe(3);
  });
});

describe("parsePrescription — doctor dictation (original suite)", () => {
  it("structures Paracetamol 650 subah-shaam 3 din, no confirm flag", () => {
    const [item] = parsePrescription("Paracetamol 650 subah shaam 3 din");
    expect(item.name).toMatch(/paracetamol/i);
    expect(item.dose).toBe("650mg");
    expect(item.days).toBe(3);
    expect(item.freqHi.length).toBeGreaterThan(0);
    expect(item.needsConfirm).toBe(false);
  });

  it("missing dose/days → needsConfirm, never invented", () => {
    const [item] = parsePrescription("Cetirizine raat ko");
    expect(item.dose).toBeNull();
    expect(item.days).toBeNull();
    expect(item.needsConfirm).toBe(true);
  });

  it("splits multi-drug dictation on aur", () => {
    const items = parsePrescription("Paracetamol 650 subah shaam 3 din aur Cetirizine 10 raat ko 5 din");
    expect(items).toHaveLength(2);
  });
});

describe("detectConfirm — voice gate", () => {
  it("haan/yes → yes", () => {
    expect(detectConfirm("haan sahi hai")).toBe("yes");
    expect(detectConfirm("yes")).toBe("yes");
  });
  it("nahi/no → no", () => {
    expect(detectConfirm("nahi dobara")).toBe("no");
    expect(detectConfirm("no")).toBe("no");
  });
  it("unclear → null (keep listening)", () => {
    expect(detectConfirm("hmm pata nahi")).toBeNull();
  });
});
