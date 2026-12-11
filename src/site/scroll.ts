import { gsap } from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";

/** One scroll driver for desktop. Touch and reduced-motion browsing use the browser's own scroll. */
export function createScrollNavigation(motion: boolean, landscape: string) {
  let lenis: Lenis | null = null;
  let pending: AbortController | null = null;
  const reduced = matchMedia("(prefers-reduced-motion: reduce)");

  if (motion) {
    const profiles = gsap.matchMedia();
    profiles.add(`${landscape} and (hover: hover) and (pointer: fine) and (prefers-reduced-motion: no-preference)`, () => {
      const instance = new Lenis({ autoRaf: false, lerp: 0.13, wheelMultiplier: 0.95, syncTouch: false });
      lenis = instance;
      instance.on("scroll", ScrollTrigger.update);
      const tick = (seconds: number) => {
        // A native jump (keyboard focus, a restored position, or a ScrollTrigger seek)
        // takes precedence over the remaining wheel momentum.
        if (instance.isScrolling === "smooth" && Math.abs(instance.actualScroll - instance.animatedScroll) > 3) instance.reset();
        instance.raf(seconds * 1000);
      };
      gsap.ticker.add(tick);
      document.documentElement.dataset.smooth = "lenis";
      return () => {
        gsap.ticker.remove(tick);
        instance.destroy();
        lenis = null;
        delete document.documentElement.dataset.smooth;
      };
    });
  }

  return (target: HTMLElement, after?: () => void) => {
    pending?.abort();
    const request = new AbortController();
    pending = request;
    const { signal } = request;
    const complete = () => {
      if (signal.aborted) return;
      request.abort();
      after?.();
    };
    const distance = Math.abs(target.getBoundingClientRect().top);

    if (lenis) {
      lenis.scrollTo(target, {
        immediate: distance > 7 * innerHeight,
        duration: gsap.utils.clamp(0.55, 1.15, 0.45 + distance / 2600),
        easing: (progress) => 1 - (1 - progress) ** 4,
        onComplete: complete,
      });
      return;
    }

    // Long jumps should land on the selected chapter without rushing through every scene.
    if (!motion || reduced.matches || distance > 3 * innerHeight) {
      target.scrollIntoView({ behavior: "instant", block: "start" });
      requestAnimationFrame(complete);
      return;
    }

    // Short touch scrolls wait for arrival. If lazy content moves the destination mid-flight,
    // correct its position at scroll end, unless the visitor has taken over the scroll.
    const margin = parseFloat(getComputedStyle(target).scrollMarginTop) || 0;
    const arrived = () => {
      const top = target.getBoundingClientRect().top + scrollY - margin;
      const limit = document.documentElement.scrollHeight - innerHeight;
      if (Math.abs(scrollY - gsap.utils.clamp(0, Math.max(0, limit), top)) <= 3) complete();
    };
    const finish = () => {
      if (signal.aborted) return;
      arrived();
      if (signal.aborted) return;
      target.scrollIntoView({ behavior: "instant", block: "start" });
      requestAnimationFrame(complete);
    };
    const abort = () => request.abort();
    window.addEventListener("wheel", abort, { passive: true, signal });
    window.addEventListener("touchstart", abort, { passive: true, signal });
    window.addEventListener("scrollend", finish, { once: true, signal });
    const timeout = window.setTimeout(finish, 1450);
    signal.addEventListener("abort", () => clearTimeout(timeout), { once: true });
    target.scrollIntoView({ behavior: "smooth", block: "start" });
    requestAnimationFrame(arrived);
  };
}
