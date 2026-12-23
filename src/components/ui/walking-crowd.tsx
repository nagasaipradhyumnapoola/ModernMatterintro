"use client";

/* Hand-drawn crowd for the footer. Based on the crowd in the 21st.dev
   "cold-email-crowd-hero" (@floodesign); only the people were kept.
   Drawings: Open Peeps, CC0. Drawn on one canvas so dozens of people stay smooth.
   Now and then two neighbours stop, turn to each other and talk. Clicking
   someone makes them say something too. */
import { clsx } from "clsx";
import { useEffect, useRef } from "react";

import { clamp } from "@/lib/utils";

const SPRITES = Array.from({ length: 20 }, (_, i) => `/crowd/${String(i + 1).padStart(2, "0")}.webp`); // drawn from assets/crowd-svg
const RATIO = 324 / 240;

/** Back to front. Sizes and offsets are fractions of the front row's height. */
const ROWS = [
  { scale: 0.62, drop: -0.34, shade: 0.66, pace: 0.6, share: 0.3 },
  { scale: 0.8, drop: -0.06, shade: 0.38, pace: 0.8, share: 0.35 },
  { scale: 1, drop: 0.22, shade: 0, pace: 1, share: 0.35 },
];

type Person = {
  row: number; sprite: number; x: number; dir: 1 | -1; speed: number; phase: number;
  move: number; face: number; hop: number; lift: number; talking: boolean; lit: number;
};
type Talk = { people: Person[]; bubbles: HTMLDivElement[]; at: number; step: number };

export type Exchange = [string, string];

export function WalkingCrowd({
  active,
  prepare,
  exchanges,
  remarks,
  avoid,
  className,
}: {
  active: boolean;
  /** Turn true shortly before the crowd is needed, to get its drawings ready. */
  prepare: boolean;
  exchanges: Exchange[];
  /** Said by anyone who gets clicked. */
  remarks: string[];
  /** Selector of content that speech bubbles must not cover. */
  avoid?: string;
  className?: string;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const activeRef = useRef(active);
  const wakeRef = useRef<() => void>(() => undefined);
  const prepareRef = useRef<() => void>(() => undefined);

  useEffect(() => {
    activeRef.current = active;
    if (active) wakeRef.current();
  }, [active]);
  useEffect(() => {
    if (prepare) prepareRef.current();
  }, [prepare]);

  useEffect(() => {
    const root = rootRef.current!;
    const canvas = root.querySelector("canvas")!;
    const g = canvas.getContext("2d")!;
    const bubbleEls = [...root.querySelectorAll<HTMLDivElement>("[data-bubble]")];
    const calm = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let W = 0, H = 0, dpr = 1, unit = 300;
    let people: Person[] = [];
    let sheets: HTMLCanvasElement[][] = []; // [sprite][shade level], level 0 = fully lit
    let frame = 0, last = 0, clock = 0, nextTalk = 0.9, turn = 0, remark = 0;
    let disposed = false, loading = false;
    const talks: Talk[] = [];
    const pointer = { x: 0, target: 0 };

    /** A drawing nobody else in this row is using, so no twins stand side by side. */
    const castFor = (row: number, cast: Person[]) => {
      const used = new Set(cast.filter((p) => p.row === row).map((p) => p.sprite));
      const left = SPRITES.map((_, i) => i).filter((i) => !used.has(i));
      return left.length ? left[Math.floor(Math.random() * left.length)] : Math.floor(Math.random() * SPRITES.length);
    };

    const build = (anywhere: boolean, row: number, cast: Person[]): Person => {
      const dir = Math.random() < 0.5 ? 1 : -1;
      const w = (unit * ROWS[row].scale) / RATIO;
      return {
        row, dir, sprite: castFor(row, cast),
        x: anywhere ? Math.random() * W : dir > 0 ? -w : W + w,
        speed: (16 + Math.random() * 30) * ROWS[row].pace, phase: Math.random() * 6.28,
        move: 1, face: dir, hop: 0, lift: 0, talking: false, lit: 0,
      };
    };

    const size = () => {
      const w = root.clientWidth, h = root.clientHeight;
      if (!w || (w === W && h === H)) return;
      const firstTime = !W;
      dpr = Math.min(window.devicePixelRatio || 1, 2);
      people.forEach((p) => (p.x *= w / (W || w)));
      W = w; H = h;
      unit = clamp(H * 0.44, 230, 430);
      canvas.width = W * dpr;
      canvas.height = H * dpr;
      const total = clamp(Math.round(W / 34), 18, 46);
      if (firstTime || Math.abs(people.length - total) > 5) {
        people = [];
        ROWS.forEach((r, row) => {
          const n = Math.round(total * r.share);
          // spread evenly with jitter, so the opening frame has no bald patches
          for (let i = 0; i < n; i++) people.push({ ...build(true, row, people), x: ((i + Math.random() * 0.8) / n) * W });
        });
        talks.length = 0;
        bubbleEls.forEach((b) => (b.dataset.open = "false"));
      }
    };

    const loadSprites = async () => {
      if (loading) return;
      loading = true;
      const h = Math.round(430 * Math.min(window.devicePixelRatio || 1, 1.5)), w = Math.round(h / RATIO);
      // fetch all at once, but unpack one per idle moment, so scrolling never waits for this
      const files = SPRITES.map((src) => fetch(src).then((r) => r.blob()).catch(() => null));
      const idle = () =>
        new Promise<void>((r) => ("requestIdleCallback" in window ? requestIdleCallback(() => r(), { timeout: 120 }) : setTimeout(r, 24)));
      for (const file of files) {
        const blob = await file;
        if (!blob) continue;
        // unpacked away from the page's main thread, already at the right size
        const img = await createImageBitmap(blob, { resizeWidth: w, resizeHeight: h, resizeQuality: "high" }).catch(() => null);
        await idle();
        if (disposed) return;
        if (!img) continue;
        sheets.push(
          [0, ROWS[1].shade, ROWS[0].shade].map((shade) => {
            const c = document.createElement("canvas");
            c.width = w; c.height = h;
            const s = c.getContext("2d")!;
            s.drawImage(img, 0, 0, w, h);
            if (shade) {
              s.globalCompositeOperation = "source-atop";
              s.fillStyle = `rgba(10,10,13,${shade})`;
              s.fillRect(0, 0, w, h);
            }
            return c;
          }),
        );
        img.close();
      }
      wake();
    };

    const heightOf = (p: Person) => unit * ROWS[p.row].scale;
    const topOf = (p: Person) => H + ROWS[p.row].drop * unit - heightOf(p) - p.lift;
    const drawX = (p: Person) => p.x - pointer.x * (8 + p.row * 12);

    /* ---- talking ---- */
    type Box = { l: number; r: number; t: number; b: number };
    const hits = (a: Box, b: Box) => a.l < b.r + 10 && a.r > b.l - 10 && a.t < b.b + 10 && a.b > b.t - 10;
    const boxOf = (p: Person, el: HTMLElement, raise: number): Box => {
      const w = el.offsetWidth, h = el.offsetHeight, x = clamp(drawX(p), w / 2 + 14, W - w / 2 - 14);
      const b = topOf(p) + heightOf(p) * 0.02 - raise;
      return { l: x - w / 2, r: x + w / 2, t: b - h, b };
    };
    const blocked = (): Box[] => {
      const base = root.getBoundingClientRect();
      const boxes = talks.flatMap((t) => t.bubbles.map((el) => el.getBoundingClientRect()));
      const content = avoid ? document.querySelector(avoid)?.getBoundingClientRect() : undefined;
      return [...boxes, ...(content ? [content] : [])].map((r) => ({
        l: r.left - base.left, r: r.right - base.left, t: r.top - base.top, b: r.bottom - base.top,
      }));
    };
    const place = (p: Person, el: HTMLElement, box: Box) => {
      el.style.transform = `translate3d(${box.l.toFixed(1)}px,${box.t.toFixed(1)}px,0)`;
      const gap = topOf(p) + heightOf(p) * 0.02 - box.b;
      el.style.setProperty("--tail-x", `${clamp(drawX(p) - box.l, 22, box.r - box.l - 22).toFixed(1)}px`);
      el.style.setProperty("--tail-h", `${(gap + 10).toFixed(1)}px`);
    };
    const free = () => bubbleEls.filter((b) => !talks.some((t) => t.bubbles.includes(b)));

    const speak = (speakers: Person[], lines: string[]) => {
      const els = free().slice(0, lines.length);
      if (els.length < lines.length) return false;
      els.forEach((el, i) => (el.firstElementChild!.textContent = lines[i]));
      const taken = blocked();
      const boxes: Box[] = [];
      // the opener sits higher than the answer whenever the two would touch
      const last = speakers.length - 1;
      for (let i = last; i >= 0; i--) {
        let box = boxOf(speakers[i], els[i], 0);
        if (boxes[last] && i !== last && hits(box, boxes[last]))
          box = boxOf(speakers[i], els[i], box.b - boxes[last].t + 12);
        if (box.t < 8 || taken.some((t) => hits(box, t))) return false;
        boxes[i] = box;
      }
      els.forEach((el, i) => place(speakers[i], el, boxes[i]));
      speakers.forEach((p, i) => {
        p.talking = true;
        const other = speakers[1 - i];
        if (other) p.dir = other.x > p.x ? 1 : -1;
      });
      talks.push({ people: speakers, bubbles: els, at: clock, step: 0 });
      return true;
    };

    const startExchange = () => {
      const near = people.filter((p) => p.row > 0 && !p.talking && p.x > W * 0.06 && p.x < W * 0.94);
      for (let tries = 0; tries < 14 && near.length > 1; tries++) {
        const a = near[Math.floor(Math.random() * near.length)];
        const b = near.find((p) => {
          const d = Math.abs(p.x - a.x);
          return p !== a && d > unit * 0.36 && d < unit * 1.1;
        });
        if (b && speak([a, b], exchanges[turn % exchanges.length])) {
          turn++;
          return true;
        }
      }
      return false;
    };

    const runTalks = () => {
      for (let i = talks.length - 1; i >= 0; i--) {
        const t = talks[i], age = clock - t.at, pair = t.people.length > 1;
        if (t.step === 0 && age > 0.35) {
          t.step = 1;
          t.bubbles[0].dataset.open = "true";
          t.people[0].hop = 1;
        }
        if (t.step === 1 && age > 1.7) {
          t.step = 2;
          if (pair) {
            t.bubbles[1].dataset.open = "true";
            t.people[1].hop = 1;
          }
        }
        const end = pair ? 5.2 : 2.8;
        if (t.step === 2 && age > end) {
          t.step = 3;
          t.bubbles.forEach((b) => (b.dataset.open = "false"));
          t.people.forEach((p) => (p.talking = false));
        }
        if (t.step === 3 && age > end + 0.35) talks.splice(i, 1);
      }
      if (clock > nextTalk) nextTalk = clock + (startExchange() ? (W > 1000 ? 3 : 5.6) : 0.4);
    };

    /* ---- drawing ---- */
    const tick = (now: number) => {
      frame = 0;
      if (disposed) return;
      const dt = clamp((now - last) / 1000, 0, 0.05);
      last = now;
      clock += dt;
      pointer.x += (pointer.target - pointer.x) * Math.min(1, dt * 4);
      runTalks();

      g.setTransform(dpr, 0, 0, dpr, 0, 0);
      g.clearRect(0, 0, W, H);
      for (let row = 0; row < ROWS.length; row++) {
        const cast = people.filter((p) => p.row === row).sort((a, b) => a.lit - b.lit);
        for (const p of cast) {
          const w = heightOf(p) / RATIO;
          p.move += ((p.talking ? 0 : 1) - p.move) * Math.min(1, dt * 5);
          p.lit += ((p.talking ? 1 : 0) - p.lit) * Math.min(1, dt * 6);
          p.face += (p.dir - p.face) * Math.min(1, dt * 14);
          p.hop = Math.max(0, p.hop - dt * 2.1);
          if (!calm) p.x += p.dir * p.speed * p.move * dt;
          if (p.x < -w || p.x > W + w) Object.assign(p, build(false, row, people));
          const step = calm ? 0 : Math.sin(clock * (4.2 + p.speed * 0.05) + p.phase);
          p.lift = calm ? 0 : Math.abs(step) * 4 * p.move + Math.sin(p.hop * Math.PI) * 16;

          const sheet = sheets[p.sprite % sheets.length];
          const h = heightOf(p), x = drawX(p), y = topOf(p);
          g.save();
          g.translate(x, y + h);
          g.rotate(step * 0.012 * p.move);
          // turning around: squeeze a little, never down to a sliver
          g.scale(Math.sign(p.face || 1) * Math.max(Math.abs(p.face), 0.55), 1);
          g.drawImage(sheet[2 - row], -w / 2, -h, w, h);
          if (row < 2 && p.lit > 0.02) {
            g.globalAlpha = p.lit;
            g.drawImage(sheet[0], -w / 2, -h, w, h);
          }
          g.restore();
        }
        if (row < 2) {
          // dark haze between rows: adds depth and hides where the drawings end
          const bottom = H + ROWS[row].drop * unit;
          const haze = g.createLinearGradient(0, bottom - unit * 0.34, 0, bottom - unit * 0.04);
          haze.addColorStop(0, "rgba(6,6,8,0)");
          haze.addColorStop(1, "rgba(6,6,8,1)");
          g.fillStyle = haze;
          g.fillRect(0, bottom - unit * 0.34, W, H);
        }
      }
      if (activeRef.current && !document.hidden) frame = requestAnimationFrame(tick);
    };

    const wake = () => {
      size();
      if (!sheets.length) return void loadSprites();
      if (frame || !W) return;
      last = performance.now();
      frame = requestAnimationFrame(tick);
    };
    wakeRef.current = wake;
    prepareRef.current = () => void loadSprites();

    const onMove = (e: PointerEvent) => {
      if (e.pointerType === "mouse") pointer.target = e.clientX / window.innerWidth - 0.5;
    };
    const onClick = (e: MouseEvent) => {
      if (!activeRef.current || (e.target as Element).closest("a,button")) return;
      const base = root.getBoundingClientRect(), x = e.clientX - base.left, y = e.clientY - base.top;
      const hit = [...people]
        .sort((a, b) => b.row - a.row)
        .find((p) => !p.talking && Math.abs(drawX(p) - x) < heightOf(p) * 0.26 && y > topOf(p) + heightOf(p) * 0.06);
      if (hit) {
        hit.hop = 1;
        if (speak([hit], [remarks[remark % remarks.length]])) remark++;
      }
    };
    const observer = new ResizeObserver(() => {
      size();
      if (activeRef.current) wake();
    });
    observer.observe(root);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("click", onClick);
    document.addEventListener("visibilitychange", () => activeRef.current && !disposed && wake());

    return () => {
      disposed = true;
      cancelAnimationFrame(frame);
      observer.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("click", onClick);
      sheets = [];
    };
  }, [avoid, exchanges, remarks]);

  return (
    <div ref={rootRef} aria-hidden="true" className={clsx("crowd", className)}>
      <canvas />
      {Array.from({ length: 5 }, (_, i) => (
        <div key={i} data-bubble data-open="false" className="bubble">
          <span />
        </div>
      ))}
    </div>
  );
}
