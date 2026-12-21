// Motion helpers. Everything here decorates content that is already complete in the server render:
// numbers render at their real value, rows render in place, and nothing waits for a scroll position
// to become visible. All of it stops for people who ask their system for less motion.
import { useEffect, useRef, useState } from 'react';

export function prefersReducedMotion(): boolean {
  return typeof window === 'undefined' || typeof window.matchMedia !== 'function' || window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/** False on the server and until mount; then true unless the visitor prefers reduced motion. */
export function useMotionOK(): boolean {
  const [ok, setOk] = useState(false);
  useEffect(() => {
    const mq = typeof window.matchMedia === 'function' ? window.matchMedia('(prefers-reduced-motion: reduce)') : null;
    const update = () => setOk(!mq?.matches);
    update();
    mq?.addEventListener?.('change', update);
    return () => mq?.removeEventListener?.('change', update);
  }, []);
  return ok;
}

/** Runs `cb` once, the first time the element is on screen. */
export function useFirstView<T extends Element>(cb: () => void, threshold = 0.3) {
  const ref = useRef<T>(null);
  const cbRef = useRef(cb);
  cbRef.current = cb;
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof IntersectionObserver === 'undefined') return;
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        io.disconnect();
        cbRef.current();
      }
    }, { threshold });
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);
  return ref;
}

/**
 * A number that rolls up to its value when it first comes into view. The server render and any
 * visitor without motion see the final value; screen readers always get the final value.
 */
export function CountUp({ value, decimals = 0, duration = 1300, className }: { value: number; decimals?: number; duration?: number; className?: string }) {
  const [shown, setShown] = useState(value);
  const raf = useRef(0);
  const ref = useFirstView<HTMLSpanElement>(() => {
    if (prefersReducedMotion()) return;
    const t0 = performance.now();
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / duration);
      setShown(value * (1 - Math.pow(1 - k, 3)));
      if (k < 1) raf.current = requestAnimationFrame(tick);
    };
    raf.current = requestAnimationFrame(tick);
  });
  useEffect(() => () => cancelAnimationFrame(raf.current), []);
  const final = value.toFixed(decimals);
  return (
    <span ref={ref} className={className}>
      <span aria-hidden="true">{shown.toFixed(decimals)}</span>
      <span className="sk-visually-hidden">{final}</span>
    </span>
  );
}

/**
 * Children of the returned element rise into place, one after another, the first time it is seen.
 * Only position and focus change; every child stays fully visible throughout.
 */
export function useRise<T extends HTMLElement>(threshold = 0.2) {
  const ref = useRef<T>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || prefersReducedMotion() || typeof IntersectionObserver === 'undefined') return;
    const r = el.getBoundingClientRect();
    if (r.top < window.innerHeight * 0.9) return; // already on screen at load: leave it alone
    Array.from(el.children).forEach((c, i) => (c as HTMLElement).style.setProperty('--rise-i', String(i)));
    el.dataset.rise = 'armed';
    const io = new IntersectionObserver((entries) => {
      if (entries.some((e) => e.isIntersecting)) {
        el.dataset.rise = 'in';
        io.disconnect();
      }
    }, { threshold, rootMargin: '0px 0px -6% 0px' });
    io.observe(el);
    return () => io.disconnect();
  }, [threshold]);
  return ref;
}
