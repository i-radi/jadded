import { useEffect, useState } from 'react'

/** Seconds left, ticking down to 0 (used by the "resend code" buttons). */
export function useCountdown(initialSeconds: number) {
  const [seconds, setSeconds] = useState<number>(initialSeconds)

  useEffect(() => {
    if (seconds <= 0) return
    const timer = setInterval(() => {
      setSeconds((prev) => (prev > 0 ? prev - 1 : 0))
    }, 1000)
    return () => clearInterval(timer)
  }, [seconds])

  return [seconds, setSeconds] as const
}
