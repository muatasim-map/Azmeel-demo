/**
 * Motion language. Three tiers, each with its own weight and character:
 *  - signature: the film, the flights, the boarding pass. Long, expo/power4 – heavy, cinematic.
 *  - support:   things settling into place around a signature moment. Medium, power3.
 *  - micro:     feedback to a hand (hover, focus, toggle). Short, power2 – never decorative.
 * Scroll-scrubbed sequences use "none" (the scroll is the easing) or a scrub of 0.6–0.8.
 */
export const M = {
  signature: { duration: 1.2, ease: "expo.out" },
  support: { duration: 0.75, ease: "power3.out" },
  micro: { duration: 0.3, ease: "power2.out" },
  stagger: { tight: 0.05, base: 0.08 },
} as const;
