"use client";

import { useEffect, useState } from "react";
import { subscribeToast, type ToastMsg } from "@/lib/toast";

/** Bottom toast stack (plan.md §2 ui/*). Auto-dismisses, screen-reader announced. */
export function Toaster() {
  const [items, setItems] = useState<ToastMsg[]>([]);

  useEffect(() => {
    return subscribeToast((t) => {
      setItems((prev) => [...prev.slice(-2), t]);
      setTimeout(() => {
        setItems((prev) => prev.filter((x) => x.id !== t.id));
      }, 4000);
    });
  }, []);

  if (items.length === 0) return null;
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 bottom-4 z-50 mx-auto flex w-full max-w-md flex-col items-center gap-2 px-4"
    >
      {items.map((t) => (
        <div
          key={t.id}
          className="w-full rounded-xl bg-slate-900 px-4 py-3 text-center text-sm font-semibold text-white shadow-lg"
        >
          {t.text}
        </div>
      ))}
    </div>
  );
}
