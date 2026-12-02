import { useEffect, useState } from 'react';

/**
 * True once the window is scrolled past `enterAt`; drops back to false only
 * below `exitAt`. The gap (hysteresis) keeps the flag from flickering when the
 * browser nudges the scroll position around the threshold.
 */
export function useScrolled(enterAt = 40, exitAt = 16): boolean {
  const [scrolled, setScrolled] = useState(
    () => typeof window !== 'undefined' && window.scrollY > enterAt,
  );

  useEffect(() => {
    let frame = 0;
    const update = () => {
      frame = 0;
      const y = window.scrollY;
      setScrolled((previous) =>
        y > enterAt ? true : y < exitAt ? false : previous,
      );
    };
    const onScroll = () => {
      if (frame === 0) frame = requestAnimationFrame(update);
    };

    window.addEventListener('scroll', onScroll, { passive: true });
    update();
    return () => {
      window.removeEventListener('scroll', onScroll);
      if (frame !== 0) cancelAnimationFrame(frame);
    };
  }, [enterAt, exitAt]);

  return scrolled;
}
