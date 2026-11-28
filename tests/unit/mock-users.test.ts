import { describe, it, expect } from "vitest";
import {
  MOCK_USERS,
  getMockUserById,
  canAccessDoctor,
} from "@/lib/mock-users";

describe("mock users (plan.md §4)", () => {
  it("seeds exactly 3 users: patient, doctor, helper", () => {
    expect(MOCK_USERS).toHaveLength(3);
    expect(MOCK_USERS.map((u) => u.role).sort()).toEqual([
      "DOCTOR",
      "HELPER",
      "PATIENT",
    ]);
  });

  it("looks up by id", () => {
    expect(getMockUserById("u-meena")?.role).toBe("PATIENT");
    expect(getMockUserById("u-sharma")?.role).toBe("DOCTOR");
    expect(getMockUserById("u-asha")?.role).toBe("HELPER");
    expect(getMockUserById("nope")).toBeUndefined();
  });

  it("gates /doctor to doctors and helpers only", () => {
    expect(canAccessDoctor(getMockUserById("u-sharma"))).toBe(true);
    expect(canAccessDoctor(getMockUserById("u-asha"))).toBe(true);
    expect(canAccessDoctor(getMockUserById("u-meena"))).toBe(false);
    expect(canAccessDoctor(null)).toBe(false);
    expect(canAccessDoctor(undefined)).toBe(false);
  });
});
