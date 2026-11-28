import { describe, it, expect } from "vitest";
import { toast, subscribeToast } from "@/lib/toast";

describe("toast bus", () => {
  it("delivers to subscribers with incrementing ids", () => {
    const seen: string[] = [];
    const unsub = subscribeToast((t) => seen.push(t.text));
    toast("hello");
    toast("world");
    expect(seen).toEqual(["hello", "world"]);
    unsub();
  });

  it("unsubscribed listeners stop receiving", () => {
    const seen: string[] = [];
    const unsub = subscribeToast((t) => seen.push(t.text));
    unsub();
    toast("nope");
    expect(seen).toEqual([]);
  });
});
