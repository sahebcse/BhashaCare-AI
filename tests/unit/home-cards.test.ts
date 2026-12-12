import { describe, it, expect } from "vitest";
import {
  homeCardsFor,
  showCallsNav,
  showFamilyNav,
  showAshaNav,
  canAccessDoctor,
  canAccessFamily,
  canAccessAsha,
  getMockUserById,
} from "@/lib/mock-users";

describe("role-sanitized home + nav (each role sees only its doors)", () => {
  it("doctors get only the queue — never the symptom mic", () => {
    expect(homeCardsFor("DOCTOR")).toEqual(["queue"]);
  });

  it("helpers get queue + ASHA board", () => {
    expect(homeCardsFor("HELPER")).toEqual(["queue", "asha"]);
  });

  it("caregivers get family board + prescriptions", () => {
    expect(homeCardsFor("CAREGIVER")).toEqual(["family", "listen"]);
  });

  it("patients get intake + prescriptions, no staff doors", () => {
    expect(homeCardsFor("PATIENT")).toEqual(["speak", "listen"]);
  });

  it("logged-out visitors get patient path + staff entry (via login)", () => {
    expect(homeCardsFor(undefined)).toEqual(["speak", "listen", "queue"]);
  });

  it("nav: calls are patient-only", () => {
    expect(showCallsNav(getMockUserById("u-meena"))).toBe(true);
    expect(showCallsNav(getMockUserById("u-sharma"))).toBe(false);
    expect(showCallsNav(getMockUserById("u-asha"))).toBe(false);
    expect(showCallsNav(getMockUserById("u-rohan"))).toBe(false);
    expect(showCallsNav(null)).toBe(false);
  });

  it("nav: family board is caregiver-only", () => {
    expect(showFamilyNav(getMockUserById("u-rohan"))).toBe(true);
    expect(showFamilyNav(getMockUserById("u-sharma"))).toBe(false);
    expect(showFamilyNav(getMockUserById("u-asha"))).toBe(false);
    expect(showFamilyNav(getMockUserById("u-meena"))).toBe(false);
    expect(showFamilyNav(undefined)).toBe(false);
  });

  it("nav: ASHA board is helper-only", () => {
    expect(showAshaNav(getMockUserById("u-asha"))).toBe(true);
    expect(showAshaNav(getMockUserById("u-sharma"))).toBe(false);
    expect(showAshaNav(getMockUserById("u-meena"))).toBe(false);
    expect(showAshaNav(null)).toBe(false);
  });

  it("page/API guards are unchanged (deep links keep working)", () => {
    expect(canAccessDoctor(getMockUserById("u-asha"))).toBe(true);
    expect(canAccessFamily(getMockUserById("u-sharma"))).toBe(true);
    expect(canAccessAsha(getMockUserById("u-sharma"))).toBe(true);
  });
});
