/** Minimal toast bus (no deps) — Toaster renders, anyone can `toast()`. */

export interface ToastMsg {
  id: number;
  text: string;
}

type Listener = (t: ToastMsg) => void;

const listeners = new Set<Listener>();
let n = 0;

export function toast(text: string): void {
  const msg: ToastMsg = { id: ++n, text };
  listeners.forEach((l) => l(msg));
}

export function subscribeToast(l: Listener): () => void {
  listeners.add(l);
  return () => {
    listeners.delete(l);
  };
}
