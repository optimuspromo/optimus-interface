// Hook global de créditos do usuário.
// Faz polling no /me e mantém um store compartilhado entre componentes.
// Atualizações otimistas são propagadas via refresh() ou setCreditos().

import { useEffect, useState } from "react";
import { fetchMe } from "@/lib/me";
import { auth } from "@/lib/auth";

type Listener = (v: number | null) => void;

let current: number | null = null;
const listeners = new Set<Listener>();
let pollTimer: ReturnType<typeof setInterval> | null = null;
let inflight: Promise<void> | null = null;

function emit() {
  for (const l of listeners) l(current);
}

async function refresh(): Promise<void> {
  if (!auth.getToken()) {
    current = null;
    emit();
    return;
  }
  if (inflight) return inflight;
  inflight = (async () => {
    try {
      const me = await fetchMe();
      if (me && Number.isFinite(me.creditos)) {
        current = Number(me.creditos);
        emit();
      }
    } finally {
      inflight = null;
    }
  })();
  return inflight;
}

function setCreditos(v: number | null) {
  current = v;
  emit();
}

function ensurePolling() {
  if (pollTimer || typeof window === "undefined") return;
  pollTimer = setInterval(() => {
    refresh();
  }, 15000);
}

export function useCreditos() {
  const [value, setValue] = useState<number | null>(current);

  useEffect(() => {
    listeners.add(setValue);
    ensurePolling();
    refresh();
    return () => {
      listeners.delete(setValue);
    };
  }, []);

  return {
    creditos: value,
    refresh,
    setCreditos,
  };
}

export const creditosStore = { refresh, setCreditos, get: () => current };
