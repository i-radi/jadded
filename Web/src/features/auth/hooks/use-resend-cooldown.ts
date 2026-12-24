"use client";

import { useEffect, useState } from "react";

/** Seconds left before a code can be re-sent; counts down to zero. */
export function useResendCooldown(initialSeconds = 0) {
  const [seconds, setSeconds] = useState(() => Math.max(0, initialSeconds));

  useEffect(() => {
    if (seconds <= 0) return;
    const timer = setInterval(() => {
      setSeconds((prev) => (prev > 1 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [seconds]);

  return [seconds, setSeconds] as const;
}
