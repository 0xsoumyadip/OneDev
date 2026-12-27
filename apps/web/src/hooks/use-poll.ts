import { useEffect, useRef } from "react";

/**
 * Runs `callback` on an interval while `active` is true. The latest callback is
 * always used, so callers can pass inline functions without resetting the timer.
 */
export function usePoll(
  callback: () => void | Promise<void>,
  active: boolean,
  intervalMs = 2500,
): void {
  const callbackRef = useRef(callback);

  useEffect(() => {
    callbackRef.current = callback;
  });

  useEffect(() => {
    if (!active) return;

    const timer = window.setInterval(() => {
      void callbackRef.current();
    }, intervalMs);

    return () => window.clearInterval(timer);
  }, [active, intervalMs]);
}
