// @vitest-environment jsdom
import { describe, it, expect } from "vitest";
import { render, screen } from "@testing-library/react";
import { SymptomCard } from "@/components/case/SymptomCard";
import { KeyBadge } from "@/components/case/KeyBadge";

/** Component tests (Testing Library) — pills, banner text, offline badge. */
describe("SymptomCard", () => {
  it("renders symptom pills + severity + duration + follow-up", () => {
    render(
      <SymptomCard
        symptoms={[{ key: "fever", labelHi: "बुखार", labelEn: "Fever" }]}
        severity="MEDIUM"
        durationDays={2}
        followUpQ="क्या खांसी है?"
      />
    );
    expect(screen.getByText("बुखार")).toBeTruthy();
    expect(screen.getByText(/Fever/)).toBeTruthy();
    expect(screen.getByText(/क्या खांसी है/)).toBeTruthy();
  });

  it("shows reprompt state when nothing recognized", () => {
    render(
      <SymptomCard symptoms={[]} severity="LOW" durationDays={null} followUpQ="फिर बोलें?" />
    );
    expect(screen.getByText(/कोई लक्षण नहीं/)).toBeTruthy();
  });
});

describe("KeyBadge", () => {
  it("shows offline Hindi badge when keyless", () => {
    render(
      <KeyBadge
        flags={{ stt: "browser", llm: "local", sarvamConfigured: false, wisprConfigured: false, llmConfigured: false }}
      />
    );
    expect(screen.getByText(/ऑफ़लाइन मोड/)).toBeTruthy();
  });

  it("shows Wispr badge when wispr-backed", () => {
    render(
      <KeyBadge
        flags={{ stt: "wispr", llm: "local", sarvamConfigured: false, wisprConfigured: true, llmConfigured: false }}
      />
    );
    expect(screen.getByText(/Wispr Flow/)).toBeTruthy();
  });

  it("shows provider names when keyed", () => {
    render(
      <KeyBadge
        flags={{ stt: "sarvam", llm: "key-backed", sarvamConfigured: true, wisprConfigured: false, llmConfigured: true }}
      />
    );
    expect(screen.getByText(/sarvam/)).toBeTruthy();
  });
});
