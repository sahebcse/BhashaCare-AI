// @vitest-environment jsdom
import { describe, it, expect, vi } from "vitest";
import { render, screen, act } from "@testing-library/react";
import { SymptomCard } from "@/components/case/SymptomCard";
import { KeyBadge } from "@/components/case/KeyBadge";
import { Toaster } from "@/components/ui/Toaster";
import { toast } from "@/lib/toast";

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
    expect(screen.getAllByText(/Fever/).length).toBeGreaterThan(0);
    expect(screen.getByText(/क्या खांसी है/)).toBeTruthy();
  });

  it("shows reprompt state when nothing recognized", () => {
    render(
      <SymptomCard symptoms={[]} severity="LOW" durationDays={null} followUpQ="फिर बोलें?" />
    );
    expect(screen.getByText(/No symptom recognised/)).toBeTruthy();
  });
});

describe("KeyBadge", () => {
  it("shows offline English badge when keyless (default language is English)", () => {
    render(
      <KeyBadge
        flags={{ stt: "browser", llm: "local", wisprConfigured: false, llmConfigured: false }}
      />
    );
    expect(screen.getByText(/Offline mode/)).toBeTruthy();
  });

  it("shows Wispr badge when wispr-backed", () => {
    render(
      <KeyBadge
        flags={{ stt: "wispr", llm: "local", wisprConfigured: true, llmConfigured: false }}
      />
    );
    expect(screen.getByText(/Wispr Flow/)).toBeTruthy();
  });

  it("shows provider names when keyed (non-wispr engine)", () => {
    render(
      <KeyBadge
        flags={{ stt: "browser", llm: "key-backed", wisprConfigured: false, llmConfigured: true }}
      />
    );
    expect(screen.getByText(/stt:browser/)).toBeTruthy();
  });
});

describe("Toaster", () => {
  it("renders toast() messages so role-gate notices are visible", () => {
    vi.useFakeTimers();
    render(<Toaster />);
    act(() => {
      toast("doctors and helpers only");
    });
    expect(screen.getByText("doctors and helpers only")).toBeTruthy();
    vi.useRealTimers();
  });
});
