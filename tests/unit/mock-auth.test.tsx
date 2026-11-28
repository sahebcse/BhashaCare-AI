/**
 * @vitest-environment jsdom
 * Reactive mock session store (no reload needed after sign-in).
 */
import { describe, it, expect, beforeEach } from "vitest";
import { signInAs, signOut, signInByEmail } from "@/lib/mock-auth";
import { useMockUser } from "@/lib/mock-auth";
import { renderHook, act } from "@testing-library/react";

describe("mock-auth store", () => {
  beforeEach(() => {
    window.localStorage.clear();
    signOut();
  });

  it("signInAs persists + reads back", () => {
    const u = signInAs("u-verma");
    expect(u?.role).toBe("DOCTOR");
    expect(window.localStorage.getItem("bhasha-user")).toBe("u-verma");
  });

  it("unknown id signs out (null)", () => {
    signInAs("u-meena");
    expect(signInAs("ghost")).toBeNull();
  });

  it("signInByEmail matches case-insensitively", () => {
    expect(signInByEmail("VERMA@demo.in")?.id).toBe("u-verma");
    expect(signInByEmail("nobody@x.in")).toBeNull();
  });

  it("useMockUser hook reacts to sign-in without reload", () => {
    const { result } = renderHook(() => useMockUser());
    expect(result.current.user).toBeNull();
    act(() => {
      result.current.select("u-asha");
    });
    expect(result.current.user?.id).toBe("u-asha");
    act(() => {
      result.current.clear();
    });
    expect(result.current.user).toBeNull();
  });
});
