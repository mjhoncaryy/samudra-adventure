'use client';

import 'lenis/dist/lenis.css';
import { useEffect, useRef } from 'react';
import { usePathname } from 'next/navigation';
import Lenis from 'lenis';
import { gsap } from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const STICKY_HEADER_OFFSET = -88;

/**
 * Site-wide smooth wheel & anchor scrolling powered by Lenis,
 * frame-synced with GSAP ScrollTrigger while preserving native
 * `position: sticky`, touch momentum, nested scroll containers,
 * and `prefers-reduced-motion: reduce`.
 */
export function SmoothScroll() {
  const pathname = usePathname();
  const lenisRef = useRef<Lenis | null>(null);
  const firstRenderRef = useRef(true);
  const isPopStateRef = useRef(false);

  useEffect(() => {
    const media = window.matchMedia('(prefers-reduced-motion: reduce)');
    let lenis: Lenis | null = null;
    let tick: ((time: number) => void) | null = null;

    const teardown = () => {
      if (tick) {
        gsap.ticker.remove(tick);
        tick = null;
      }
      if (lenis) {
        lenis.destroy();
        lenis = null;
      }
      lenisRef.current = null;
    };

    const setup = () => {
      teardown();
      if (media.matches) return;

      lenis = new Lenis({
        lerp: 0.09,
        wheelMultiplier: 1,
        smoothWheel: true,
        syncTouch: false,
        orientation: 'vertical',
        gestureOrientation: 'vertical',
        allowNestedScroll: true,
        anchors: { offset: STICKY_HEADER_OFFSET },
        prevent: (node) =>
          node.closest('.leaflet-popup-content, [data-lenis-prevent]') !== null,
      });

      lenisRef.current = lenis;
      lenis.on('scroll', ScrollTrigger.update);

      tick = (time: number) => {
        lenis?.raf(time * 1000);
      };
      gsap.ticker.add(tick);
      gsap.ticker.lagSmoothing(0);
    };

    const onPopState = () => {
      isPopStateRef.current = true;
    };

    setup();
    media.addEventListener('change', setup);
    window.addEventListener('popstate', onPopState);

    return () => {
      media.removeEventListener('change', setup);
      window.removeEventListener('popstate', onPopState);
      teardown();
    };
  }, []);

  useEffect(() => {
    if (firstRenderRef.current) {
      firstRenderRef.current = false;
      return;
    }

    const lenis = lenisRef.current;
    const wasPopState = isPopStateRef.current;
    isPopStateRef.current = false;

    const rafId = window.requestAnimationFrame(() => {
      if (!lenis) {
        ScrollTrigger.refresh();
        return;
      }

      lenis.resize();

      const hash = window.location.hash;
      if (hash && hash.length > 1) {
        let targetId = hash.slice(1);
        try {
          targetId = decodeURIComponent(targetId);
        } catch {
          // Keep raw hash segment if percent-decoding fails.
        }
        const target = document.getElementById(targetId);
        if (target) {
          lenis.scrollTo(target, { offset: STICKY_HEADER_OFFSET });
          ScrollTrigger.refresh();
          return;
        }
      }

      if (!wasPopState) {
        lenis.scrollTo(0, { immediate: true, force: true });
      }
      ScrollTrigger.refresh();
    });

    return () => window.cancelAnimationFrame(rafId);
  }, [pathname]);

  return null;
}
