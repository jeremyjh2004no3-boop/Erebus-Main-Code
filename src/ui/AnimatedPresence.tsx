import React, { useEffect, useState } from 'react';

/**
 * Keeps a UI panel mounted long enough for its CSS exit animation to play cleanly.
 */
export function useAnimatedPresence<T>(value: T | null | undefined, exitMs = 220): {
  rendered: T | null;
  exiting: boolean;
} {
  const [rendered, setRendered] = useState<T | null>(value ?? null);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    if (value) {
      setRendered(value);
      setExiting(false);
      return;
    }
    if (!rendered) return;
    setExiting(true);
    const id = window.setTimeout(() => {
      setRendered(null);
      setExiting(false);
    }, exitMs);
    return () => window.clearTimeout(id);
  }, [value, exitMs]); // eslint-disable-line react-hooks/exhaustive-deps

  return { rendered, exiting };
}

export function useAnimatedToggle(open: boolean, exitMs = 220): {
  shouldRender: boolean;
  exiting: boolean;
} {
  const [shouldRender, setShouldRender] = useState(open);
  const [exiting, setExiting] = useState(false);

  useEffect(() => {
    if (open) {
      setShouldRender(true);
      setExiting(false);
      return;
    }
    if (!shouldRender) return;
    setExiting(true);
    const id = window.setTimeout(() => {
      setShouldRender(false);
      setExiting(false);
    }, exitMs);
    return () => window.clearTimeout(id);
  }, [open, exitMs]); // eslint-disable-line react-hooks/exhaustive-deps

  return { shouldRender, exiting };
}

interface AnimatedPanelProps {
  open: boolean;
  direction?: 'top' | 'bottom' | 'left' | 'right' | 'modal';
  exitMs?: number;
  className?: string;
  children: React.ReactNode;
}

export const AnimatedPanel: React.FC<AnimatedPanelProps> = ({
  open,
  direction = 'modal',
  exitMs = 220,
  className = '',
  children,
}) => {
  const { shouldRender, exiting } = useAnimatedToggle(open, exitMs);
  if (!shouldRender) return null;
  const animClass = exiting ? `anim-exit-${direction}` : `anim-enter-${direction}`;
  return <div className={`${animClass} ${className}`}>{children}</div>;
};
