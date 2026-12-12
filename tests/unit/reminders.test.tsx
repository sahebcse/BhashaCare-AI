// @vitest-environment jsdom
import { describe, it, expect, vi, beforeEach } from "vitest";
import { render, screen, act, fireEvent, waitFor } from "@testing-library/react";
import RemindersPage from "@/app/reminders/page";
import * as MockUserBar from "@/components/layout/MockUserBar";
import * as MockAuth from "@/lib/mock-auth";

const REMINDERS = [
  { id: "r1", medicine: "Metformin 500", doseLine: "x", times: ["08:00", "20:00"], stockDays: 12 },
];

describe("patient reminders + dose-ack (P0-2)", () => {
  beforeEach(() => {
    vi.spyOn(MockUserBar, "useMockUser").mockReturnValue({
      user: { id: "u-meena", name: "Meena", nameHi: "म", role: "PATIENT", lang: "hi", email: "p@d.in" },
      ready: true,
      select: () => {},
      selectByEmail: () => null,
      clear: () => {},
    });
    vi.spyOn(MockAuth, "authHeaders").mockReturnValue({ "x-user-id": "u-meena" });
  });

  it("lists slots and acks Taken via PATCH", async () => {
    const calls: { url: string; init?: RequestInit }[] = [];
    vi.stubGlobal(
      "fetch",
      vi.fn(async (url: string, init?: RequestInit) => {
        calls.push({ url, init });
        if (init?.method === "PATCH") return { ok: true, json: async () => ({ ok: true }) } as Response;
        return { ok: true, json: async () => REMINDERS } as Response;
      })
    );
    render(<RemindersPage />);
    await waitFor(() => expect(screen.getAllByText("Metformin 500").length).toBe(2));
    const taken = screen.getAllByText(/Taken/);
    expect(taken.length).toBeGreaterThan(0);
    await act(async () => {
      fireEvent.click(taken[0]);
    });
    const patch = calls.find((c) => c.init?.method === "PATCH");
    expect(patch?.url).toContain("/api/reminders/r1");
    expect(JSON.parse(String(patch?.init?.body)).status).toBe("taken");
    vi.unstubAllGlobals();
  });

  it("non-patients see the gate, not reminders", async () => {
    vi.spyOn(MockUserBar, "useMockUser").mockReturnValueOnce({
      user: { id: "u-sharma", name: "Dr", nameHi: "डॉ", role: "DOCTOR", lang: "hi", email: "d@d.in" },
      ready: true,
      select: () => {},
      selectByEmail: () => null,
      clear: () => {},
    });
    vi.stubGlobal("fetch", vi.fn(async () => ({ ok: true, json: async () => [] }) as Response));
    render(<RemindersPage />);
    await waitFor(() => expect(screen.getByText(/not found/i)).toBeTruthy());
    vi.unstubAllGlobals();
  });
});
