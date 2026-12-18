export function revealBelowFold(element: HTMLElement | null, visibleShare = 0.6) {
  if (!element) return;
  if (element.getBoundingClientRect().top < window.innerHeight * visibleShare) return;
  const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  element.scrollIntoView({ block: "start", behavior: reduce ? "auto" : "smooth" });
}
