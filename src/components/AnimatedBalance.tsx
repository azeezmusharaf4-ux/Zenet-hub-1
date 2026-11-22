import React, { useEffect, useState, useRef } from 'react';

export interface AnimatedBalanceProps {
  /** The authoritative balance amount in NGN */
  value: number;
  /** Whether the balance is currently loading from Firestore */
  isLoading?: boolean;
  /** Currency symbol prefix, defaults to ₦ */
  prefix?: string;
  /** Optional suffix, e.g. ' NGN' */
  suffix?: string;
  /** Number of decimal places to format (0 or 2) */
  decimals?: number;
  /** Duration of count-up animation in milliseconds (default 900ms for snappy response) */
  duration?: number;
  /** Custom CSS classes */
  className?: string;
  /** Starting number for animation when value first appears (default 1) */
  startFrom?: number;
}

/**
 * AnimatedBalance
 *
 * Smoothly animates the customer's wallet balance from 1 (or previous balance)
 * up to their actual balance. Purely visual: does not alter wallet state or database.
 *
 * Example: ₦1 → ₦100 → ₦1,000 → ₦5,000 → ₦10,000
 *
 * Features:
 * - Instant loading skeleton/shimmer state when loading (no flash of ₦0)
 * - Snappy, 60fps requestAnimationFrame easing
 * - Exact real balance displayed upon completion
 * - Strict safety: Never changes underlying wallet amount
 */
export const AnimatedBalance: React.FC<AnimatedBalanceProps> = ({
  value,
  isLoading = false,
  prefix = '₦',
  suffix = '',
  decimals = 0,
  duration = 900,
  className = '',
  startFrom = 1
}) => {
  const safeValue = typeof value === 'number' && !isNaN(value) && value >= 0 ? value : 0;
  
  // Track currently animated number
  const [displayValue, setDisplayValue] = useState<number>(() => {
    if (isLoading) return 0;
    // If mounted with valid balance > 1, start at startFrom (1) to animate up
    return safeValue > 1 ? startFrom : safeValue;
  });

  const prevValueRef = useRef<number>(displayValue);
  const animFrameRef = useRef<number | null>(null);
  const hasAnimatedInitialRef = useRef<boolean>(false);

  useEffect(() => {
    // If still loading and value is 0, do not animate yet
    if (isLoading && safeValue <= 0) {
      return;
    }

    if (animFrameRef.current !== null) {
      cancelAnimationFrame(animFrameRef.current);
      animFrameRef.current = null;
    }

    const prev = prevValueRef.current;
    const target = safeValue;

    // If zero balance, display immediately
    if (target === 0) {
      setDisplayValue(0);
      prevValueRef.current = 0;
      hasAnimatedInitialRef.current = true;
      return;
    }

    // Determine starting point:
    // If first time appearing (> 1), start at startFrom (1) as requested (₦1 -> ... -> ₦actual)
    // If value updated from an existing positive balance, smoothly count up from previous balance
    let from = prev;
    if (!hasAnimatedInitialRef.current || prev <= 0) {
      from = target > 1 ? startFrom : 0;
      hasAnimatedInitialRef.current = true;
    }

    if (from === target) {
      setDisplayValue(target);
      prevValueRef.current = target;
      return;
    }

    const startTime = performance.now();
    const animDuration = Math.max(400, Math.min(1200, duration));

    // Fast ease-out cubic curve: rapidly rises then smoothly settles on exact balance
    const easeOutCubic = (t: number): number => 1 - Math.pow(1 - t, 3);

    const step = (now: number) => {
      const elapsed = now - startTime;
      const progress = Math.min(elapsed / animDuration, 1);
      const eased = easeOutCubic(progress);

      if (progress >= 1) {
        setDisplayValue(target);
        prevValueRef.current = target;
        animFrameRef.current = null;
      } else {
        const current = from + (target - from) * eased;
        setDisplayValue(decimals > 0 ? Number(current.toFixed(decimals)) : Math.round(current));
        animFrameRef.current = requestAnimationFrame(step);
      }
    };

    animFrameRef.current = requestAnimationFrame(step);

    return () => {
      if (animFrameRef.current !== null) {
        cancelAnimationFrame(animFrameRef.current);
        animFrameRef.current = null;
      }
    };
  }, [safeValue, isLoading, duration, decimals, startFrom]);

  // If loading and balance not yet available, show sleek shimmer placeholder instead of ₦0
  if (isLoading && safeValue <= 0) {
    return (
      <span className={`inline-flex items-center gap-1 select-none ${className}`} aria-label="Loading wallet balance...">
        <span className="font-extrabold">{prefix}</span>
        <span className="inline-block w-12 sm:w-16 h-[0.9em] rounded-md bg-current opacity-25 animate-pulse" />
        {suffix && <span>{suffix}</span>}
      </span>
    );
  }

  // Format string with correct locale and decimals
  const formattedNumber = decimals > 0
    ? displayValue.toLocaleString('en-NG', { minimumFractionDigits: decimals, maximumFractionDigits: decimals })
    : displayValue.toLocaleString('en-NG');

  return (
    <span className={`inline-flex items-baseline ${className}`}>
      <span>{prefix}</span>
      <span>{formattedNumber}</span>
      {suffix && <span>{suffix}</span>}
    </span>
  );
};
