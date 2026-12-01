"use client";

import { useEffect, useRef, useState } from "react";

/** Grava `value` com atraso (debounce). `save` deve devolver uma Promise. */
export function useAutosave<T>(value: T, dirty: boolean, save: (v: T) => Promise<void>, delay = 1000) {
  const [status, setStatus] = useState<"idle" | "pending" | "saving" | "saved" | "error">("idle");
  const saveRef = useRef(save);
  useEffect(() => {
    saveRef.current = save;
  }, [save]);

  useEffect(() => {
    if (!dirty) return;
    const t1 = setTimeout(() => setStatus("pending"), 0);
    const t2 = setTimeout(async () => {
      setStatus("saving");
      try {
        await saveRef.current(value);
        setStatus("saved");
      } catch {
        setStatus("error");
      }
    }, delay);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [value, dirty, delay]);

  return status;
}
