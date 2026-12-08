import { describe, it, expect } from "vitest";
import {
  MOCK_USERS,
  getMockUserById,
  getMockUserByEmail,
  canAccessDoctor,
} from "@/lib/mock-users";

describe("mock users (plan.md §4 — 7 onboarded demo users + 2 finale caregivers)", () => {
  it("seeds 2 doctors, 2 helpers, 3 patients, 2 caregivers", () => {
    expect(MOCK_USERS).toHaveLength(9);
    expect(MOCK_USERS.map((u) => u.role).sort()).toEqual([
      "CAREGIVER",
      "CAREGIVER",
      "DOCTOR",
      "DOCTOR",
      "HELPER",
      "HELPER",
      "PATIENT",
      "PATIENT",
      "PATIENT",
    ]);
  });

  it("looks up by id and email", () => {
    expect(getMockUserById("u-meena")?.role).toBe("PATIENT");
    expect(getMockUserById("u-sharma")?.role).toBe("DOCTOR");
    expect(getMockUserById("u-verma")?.role).toBe("DOCTOR");
    expect(getMockUserById("u-asha")?.role).toBe("HELPER");
    expect(getMockUserById("u-ravi")?.role).toBe("HELPER");
    expect(getMockUserById("u-ramesh")?.role).toBe("PATIENT");
    expect(getMockUserById("u-lakshmi")?.role).toBe("PATIENT");
    expect(getMockUserById("nope")).toBeUndefined();
    expect(getMockUserByEmail("VERMA@DEMO.IN")?.id).toBe("u-verma");
    expect(getMockUserByEmail("nobody@x.in")).toBeUndefined();
  });

  it("gates /doctor to doctors and helpers only", () => {
    expect(canAccessDoctor(getMockUserById("u-sharma"))).toBe(true);
    expect(canAccessDoctor(getMockUserById("u-verma"))).toBe(true);
    expect(canAccessDoctor(getMockUserById("u-asha"))).toBe(true);
    expect(canAccessDoctor(getMockUserById("u-ravi"))).toBe(true);
    expect(canAccessDoctor(getMockUserById("u-meena"))).toBe(false);
    expect(canAccessDoctor(getMockUserById("u-ramesh"))).toBe(false);
    expect(canAccessDoctor(null)).toBe(false);
    expect(canAccessDoctor(undefined)).toBe(false);
  });
});
