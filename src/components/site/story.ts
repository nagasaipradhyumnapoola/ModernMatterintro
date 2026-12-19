import gsap from "gsap";

import { DOT, WORDMARK_RATIO } from "@/components/brand";
import { clamp } from "@/lib/utils";

/** Length of the whole story, in screens of scroll. Every time below uses the same unit. */
export const TOTAL = 19.6;
/** Where each scene takes over: 0 opening, 1 loading, 2 intro, 3 services, 4 TableAssist, 5 idea, 6 footer. */
const SCENES = [0, 0.8, 4.4, 8.9, 13.45, 16, 18.35];
/** While scroll is in this range, each quarter of it moves the services along by one. */
const SERVICE_SPAN = [10.1, 12.6] as const;

/* Growing from a dot to a full window is about 30x. At a steady pace that looks like
   an explosion and then a crawl, so size is eased by ratio: each bit of scroll
   multiplies it by the same amount, like a camera moving in. */
const ZOOM = 26;
const soften = gsap.parseEase("sine.inOut");
const zoomIn = (k: number) => (ZOOM ** soften(k) - 1) / (ZOOM - 1);
const zoomOut = (k: number) => 1 - zoomIn(1 - k);

const sceneAt = (t: number) => SCENES.filter((start) => t >= start).length - 1;

/** One scrubbed timeline for the whole page. Run it inside gsap.context, which can undo it. */
export function buildStory(
  root: HTMLElement,
  { onScene, onServiceQuarter }: { onScene: (scene: number) => void; onServiceQuarter: () => void },
) {
  const $ = (s: string) => root.querySelector<HTMLElement>(s)!;
  const stage = $(".stage"), win = $(".win"), intro = $(".intro"), brand = $(".brand"), logo = $(".logo"), menu = $(".menu");
  const count = $(".count");
  count.textContent = "1%";

  /* Positions are measured, never hard-coded, and measured again on resize. */
  const measure = () => {
    const W = stage.clientWidth, head = $(".veil").offsetHeight;
    const pad = clamp(W * 0.028, 18, 44);
    const small = clamp(W * 0.2, 178, 320), smallH = small / WORDMARK_RATIO;
    const mark = clamp(head * 0.62, 40, 64) / logo.offsetWidth;
    /** Window transform that puts it exactly over the full stop of a wordmark at x, y. */
    const onDot = (x: number, y: number, w: number, h: number) => ({
      x: x + DOT.x * w - win.offsetLeft,
      y: y + DOT.y * h - win.offsetTop,
      scaleX: (DOT.w * w) / win.offsetWidth,
      scaleY: (DOT.h * h) / win.offsetHeight,
    });
    /* About | Services sits in the middle of the top bar. On a phone the wordmark and the
       logo leave too little room between them, so it drops just under the bar instead. */
    const brandRight = pad + small, logoLeft = W - pad - logo.offsetWidth * mark;
    const room = (logoLeft - brandRight - menu.offsetWidth) / 2;
    const inRow = room >= 14;
    const menuX = W / 2 - menu.offsetWidth / 2 > brandRight + 14 && W / 2 + menu.offsetWidth / 2 < logoLeft - 14 ? W / 2 : (brandRight + logoLeft) / 2;
    const menuAt = inRow ? { x: menuX, y: head / 2 } : { x: W / 2, y: head + menu.offsetHeight / 2 - 4 };
    stage.style.setProperty("--menu-bottom", `${menuAt.y + menu.offsetHeight / 2}px`);
    return {
      menuAt,
      introDot: onDot(intro.offsetLeft, intro.offsetTop, intro.offsetWidth, intro.offsetHeight),
      brandDot: onDot(pad, head / 2 - smallH / 2, small, smallH),
      brandBig: { x: W / 2, y: win.offsetTop + win.offsetHeight * 0.38, scale: 1 },
      brandSmall: { x: pad + small / 2, y: head / 2, scale: small / brand.offsetWidth },
      logoMid: { x: W / 2, y: win.offsetTop + win.offsetHeight / 2, scale: 1 },
      logoTop: { x: W / 2, y: head / 2, scale: mark },
      logoCorner: { x: W - pad - (logo.offsetWidth * mark) / 2, y: head / 2, scale: mark },
    };
  };
  let g = measure();
  /** Tween vars that read the latest measurements each time the timeline refreshes. */
  const pose = (key: keyof typeof g): gsap.TweenVars =>
    Object.fromEntries(Object.keys(g[key]).map((p) => [p, () => (g[key] as Record<string, number>)[p]]));

  gsap.set([brand, logo, menu], { xPercent: -50, yPercent: -50 });
  gsap.set(win, { transformOrigin: "0 0" });

  let quarter = 0;
  const tl = gsap.timeline({
    defaults: { ease: "sine.inOut", immediateRender: false },
    onUpdate: () => {
      const t = tl.time(), scene = sceneAt(t);
      onScene(scene);
      const span = SERVICE_SPAN[1] - SERVICE_SPAN[0];
      const q = clamp(Math.floor(((t - SERVICE_SPAN[0]) / span) * 4), 0, 3);
      if (scene === 3 && q > quarter) onServiceQuarter();
      quarter = q;
    },
    scrollTrigger: {
      trigger: root.querySelector(".track"),
      start: "top top",
      end: "bottom bottom",
      scrub: 0.9,
      invalidateOnRefresh: true,
      onRefreshInit: () => void (g = measure()),
    },
  });

  /* Scroll drives these, so eases stay gentle: a strong ease turns steady scrolling into
     a jump followed by a crawl. */
  const enter = (target: string, at: number, duration = 0.7, y = 40) =>
    tl.fromTo(target, { autoAlpha: 0, y }, { autoAlpha: 1, y: 0, duration, stagger: 0.1, ease: "sine.out" }, at);
  const leave = (target: string, at: number, duration = 0.5, y = -30) =>
    tl.fromTo(target, { autoAlpha: 1, y: 0 }, { autoAlpha: 0, y, duration, ease: "sine.in" }, at);
  const move = (target: HTMLElement, from: keyof typeof g, to: keyof typeof g, at: number) =>
    tl.fromTo(target, pose(from), { ...pose(to), duration: 1 }, at);
  const background = (n: number, at: number) => {
    tl.fromTo(`.bg-${n}`, { autoAlpha: 0, scale: 1.1 }, { autoAlpha: 1, scale: 1, duration: 1.1 }, at);
    // once covered, the old video no longer needs drawing
    tl.fromTo(`.bg-${n - 1}`, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.02, ease: "none" }, at + 1.12);
  };

  // 0: opening. The window grows out of the wordmark's full stop.
  const now = { immediateRender: true };
  tl.fromTo(win, pose("introDot"), { x: 0, y: 0, scaleX: 1, scaleY: 1, duration: 1.4, ease: zoomIn, ...now }, 0.05);
  tl.fromTo(".win-dot", { opacity: 1 }, { opacity: 0, duration: 0.5, ...now }, 0.45);
  tl.fromTo(intro, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.6, ease: "sine.inOut", ...now }, 0.35);
  tl.fromTo(".hint", { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.15, ...now }, 0.04);

  // 1: loading, 1 to 100
  tl.fromTo(logo, { ...pose("logoMid"), autoAlpha: 0 }, { ...pose("logoMid"), autoAlpha: 1, duration: 0.45 }, 1.35);
  enter(".load > *", 1.45, 0.45, 14);
  const counter = { n: 1 };
  let shown = 1;
  tl.fromTo(counter, { n: 1 }, {
    n: 100, duration: 1.85, ease: "none",
    onUpdate: () => {
      const n = Math.round(counter.n);
      if (n !== shown) count.textContent = `${(shown = n)}%`;
    },
  }, 1.75);
  leave(".load > *", 3.7, 0.4, 0);

  // 2: logo rises clear of the middle first, then the big wordmark and the line under it
  move(logo, "logoMid", "logoTop", 3.85);
  background(2, 3.9);
  tl.fromTo(brand,
    { ...pose("brandBig"), y: () => g.brandBig.y + 44, autoAlpha: 0 },
    { ...pose("brandBig"), autoAlpha: 1, duration: 0.75, ease: "sine.out" }, 4.6);
  enter(".line", 4.95, 0.7, 30);

  // It first reads "We make your digital matter." Then "presence" is written below, an arrow
  // points at the gap, the gap opens, and only then does the word rise into it.
  const left = $(".line-left"), gap = $(".line-gap"), right = $(".line-right");
  const closed = (el: HTMLElement) => () => {
    const sameLine = (a: HTMLElement, b: HTMLElement) => Math.abs(a.offsetTop - b.offsetTop) < 8;
    const half = (gap.offsetWidth + parseFloat(getComputedStyle(gap).fontSize) * 0.25) / 2;
    if (!sameLine(gap, right)) return 0;
    if (el === right) return -half;
    return sameLine(left, gap) ? half : 0;
  };
  gsap.set(left, { x: closed(left) });
  gsap.set(right, { x: closed(right) });
  const written = { yPercent: 145, rotation: -4, scale: 0.86, autoAlpha: 1 };
  tl.fromTo(".line-word", { ...written, yPercent: 175, autoAlpha: 0 }, { ...written, duration: 0.4, ease: "sine.out" }, 6.2);
  tl.fromTo(".mark-arrow", { autoAlpha: 0 }, { autoAlpha: 1, duration: 0.05, ease: "none" }, 6.5);
  tl.fromTo(".mark-arrow path", { strokeDashoffset: 1.02 }, { strokeDashoffset: 0, duration: 0.3, stagger: 0.15 }, 6.5);
  tl.fromTo(".mark-arrow", { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.2 }, 7.05);
  tl.fromTo(left, { x: closed(left) }, { x: 0, duration: 0.5 }, 7.1);
  tl.fromTo(right, { x: closed(right) }, { x: 0, duration: 0.5 }, 7.1);
  tl.fromTo(".line-word", { ...written }, { yPercent: 0, rotation: 0, scale: 1, autoAlpha: 1, duration: 0.5 }, 7.4);

  // 3: wordmark to the left corner, logo to the right, services roll
  leave(".line", 8.3, 0.45);
  move(brand, "brandBig", "brandSmall", 8.45);
  move(logo, "logoTop", "logoCorner", 8.45);
  background(3, 8.45);
  enter(".s-services > *", 9.2, 0.6);
  tl.fromTo(menu, { ...pose("menuAt"), y: () => g.menuAt.y - 10, autoAlpha: 0 }, { ...pose("menuAt"), autoAlpha: 1, duration: 0.6, ease: "sine.out" }, 9.15);
  tl.fromTo(".pop",
    { autoAlpha: 0, y: 60, scale: 0.9 },
    { autoAlpha: 1, y: 0, scale: 1, duration: 0.65, stagger: 0.1, ease: "sine.out" }, 9.35);
  tl.fromTo(".pop",
    { autoAlpha: 1, y: 0, scale: 1 },
    { autoAlpha: 0, y: -40, scale: 0.94, duration: 0.45, stagger: 0.05, ease: "sine.in" }, 12.6);
  leave(".s-services > *", 12.7);

  // 4: TableAssist
  background(4, 12.95);
  enter(".s-product > *", 13.45);
  leave(".s-product > *", 15.1, 0.4);

  // 5: the idea
  background(5, 15.5);
  enter(".s-idea > *", 16);
  leave(".s-idea > *", 17.55, 0.45);

  // 6: the window closes back into the full stop and people arrive
  tl.fromTo(win, { x: 0, y: 0, scaleX: 1, scaleY: 1 }, { ...pose("brandDot"), duration: 1.2, ease: zoomOut }, 17.8);
  tl.fromTo(".win-dot", { opacity: 0 }, { opacity: 1, duration: 0.4 }, 18.4);
  tl.fromTo(win, { autoAlpha: 1 }, { autoAlpha: 0, duration: 0.03, ease: "none" }, 18.98);
  tl.fromTo(".floor", { opacity: 0 }, { opacity: 1, duration: 0.8 }, 18);
  tl.fromTo(".crowd", { autoAlpha: 0, yPercent: 40 }, { autoAlpha: 1, yPercent: 0, duration: 1.1, ease: "sine.out" }, 18.1);
  enter(".contact > *", 18.7, 0.6, 24);
  tl.set({}, {}, TOTAL);

  return tl;
}

/** Moments that draw something new, most expensive first in case time runs out. */
const FIRST_DRAWS = [0.2, 0.6, 0.9, 9.8, 10.2, 4.4, 4.9, 16.6, 13.7, 18.6, 1.6, 6.7, 18.3, 15.8, 19.5];

/** Browsers prepare each visual effect the first time it is drawn, which freezes the page
    for a moment. This draws them all behind the opening cover, so scrolling
    waits far less. Time is capped: nobody should sit in front of a cover.
    Give it a spare timeline and throw that away after: it jumps about and leaves traces. */
export async function rehearse(tl: gsap.core.Timeline, cancelled: () => boolean) {
  const frame = () => new Promise<number>((r) => requestAnimationFrame(r));
  const until = performance.now() + 1300;
  let last = await frame();
  for (const t of FIRST_DRAWS) {
    tl.time(t, true);
    // two quick frames in a row mean this moment is drawn and nothing is still being prepared
    for (let quick = 0, n = 0; quick < 2 && n < 5; n++) {
      const now = await frame();
      quick = now - last < 26 ? quick + 1 : 0;
      last = now;
    }
    if (cancelled() || last > until) break;
  }
}
