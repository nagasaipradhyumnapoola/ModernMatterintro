"use client";

import type Lenis from "lenis";
import { ArrowDown, ArrowUpRight, Mail, Phone } from "lucide-react";
import { useCallback, useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from "react";

import { Logo, Wordmark, WORDMARK_IMAGE } from "@/components/brand";
import { LiquidMetalShader } from "@/components/ui/liquid-metal-shader";
import { WalkingCrowd } from "@/components/ui/walking-crowd";
import { sound } from "@/lib/sound";

import { EMAIL, EXCHANGES, PHONE, REMARKS, SAMPLE_URL, SERVICES, TOTAL } from "./content";
import { CrayonRing, CrayonUnderline, MarkFilters, PencilArrow } from "./marks";
import { Menu } from "./menu";

/** Asked for as soon as this file runs, so it downloads while the page is starting. */
const engine = typeof window === "undefined" ? undefined : import("./engine");

const SERVICE_SECONDS = 3.4;
const easeInOut = (k: number) => (k < 0.5 ? 4 * k ** 3 : 1 - (-2 * k + 2) ** 3 / 2);

/** Place on the rolling wheel: one above, in front, one below, or out of sight. */
const placeOf = (i: number, now: number) => (["now", "next", "far", "prev"] as const)[(i - now + SERVICES.length) % SERVICES.length];

export function Stage() {
  const root = useRef<HTMLElement>(null);
  const lenis = useRef<Lenis | null>(null);
  const [ready, setReady] = useState(false);
  /** Pictures for later slides start loading once the page itself is up. */
  const [pictures, setPictures] = useState(false);
  const [scene, setScene] = useState(0);
  const [service, setService] = useState(0);

  /** Settles once the metal is on screen, or cannot be. */
  const [metal] = useState(() => {
    let shown!: () => void;
    const seen = new Promise<void>((r) => (shown = r));
    return { seen, shown };
  });

  const nextService = useCallback(() => setService((n) => (n + 1) % SERVICES.length), []);

  /* ---- the story, after one unseen run-through behind the opening cover ---- */
  useEffect(() => {
    const main = root.current!;
    let gone = false;
    let story: gsap.Context | undefined;
    let stopSmooth: (() => void) | undefined;
    /* Someone who scrolls or taps before the opening is over gets in at once. */
    let eager = false;
    let hurry!: () => void;
    const eagerly = new Promise<void>((r) => (hurry = r));
    const onEager = () => {
      eager = true;
      hurry();
    };
    const signs = ["wheel", "touchstart", "pointerdown", "keydown"] as const;
    signs.forEach((name) => window.addEventListener(name, onEager, { passive: true }));
    const wait = (ms: number) => new Promise<void>((r) => setTimeout(r, ms));
    // Behind the cover the work is done in small steps, so the page answers taps in between.
    const breath = () => new Promise((r) => setTimeout(r));
    // at the top of the page the metal shows behind the wordmark straight away, above the unseen run-through
    if (window.scrollY < 10) main.dataset.opening = "";

    void (async () => {
      const { gsap, Lenis, ScrollTrigger, buildStory, rehearse } = await engine!;
      if (gone) return;
      main.dataset.staged = "";
      void main.offsetHeight; // lays the slides out, which is also what makes the browser fetch their font
      await document.fonts?.ready;
      await breath();
      if (gone) return;

      /* smooth scrolling */
      if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
        const l = new Lenis({ lerp: 0.085, wheelMultiplier: 0.9 });
        lenis.current = l;
        l.on("scroll", ScrollTrigger.update);
        const tick = (time: number) => l.raf(time * 1000);
        gsap.ticker.add(tick);
        gsap.ticker.lagSmoothing(0);
        stopSmooth = () => {
          gsap.ticker.remove(tick);
          l.destroy();
          lenis.current = null;
        };
      }

      ScrollTrigger.config({ ignoreMobileResize: true });
      let timeline!: gsap.core.Timeline;
      const build = () =>
        gsap.context(() => {
          timeline = buildStory(main, {
            onScene: (n) => {
              setScene(n);
              sound.setScene(n);
            },
            onServiceQuarter: nextService,
          });
        }, main);
      story = build();
      ScrollTrigger.refresh();
      setPictures(true);
      // What people see comes first. The run-through keeps the graphics chip busy, which would
      // make the metal stutter while it fades in, so it waits until that is over.
      if (main.dataset.opening === "") {
        main.dataset.resting = "";
        await Promise.race([eagerly, metal.seen.then(() => wait(1100)), wait(2600)]);
        delete main.dataset.resting;
        if (gone) return;
      }
      main.dataset.awake = "";
      await breath();
      if (gone) return;
      // a reload halfway down the page goes straight back to where it was
      if (window.scrollY < 10 && !eager) {
        lenis.current?.stop();
        main.dataset.rehearsing = "";
        await rehearse(timeline, () => gone || eager);
        delete main.dataset.rehearsing;
        if (gone) return;
        story.revert();
        await breath();
        if (gone) return;
        story = build();
        lenis.current?.start();
        await breath();
        if (gone) return;
      } else {
        // No run-through here, so the slides are drawn for the first time now. That takes a moment:
        // the cover stays until it is over, or the first scroll would freeze.
        const frame = () => Promise.race([new Promise((r) => requestAnimationFrame(r)), wait(1000)]);
        for (let i = 0; i < 4 && !gone; i++) await frame();
        if (gone) return;
      }
      signs.forEach((name) => window.removeEventListener(name, onEager));
      setReady(true);
    })();
    return () => {
      gone = true;
      signs.forEach((name) => window.removeEventListener(name, onEager));
      story?.revert();
      stopSmooth?.();
    };
  }, [nextService, metal]);

  const travel = (to: "start" | "end") => {
    const y = to === "start" ? 0 : document.documentElement.scrollHeight - window.innerHeight;
    if (lenis.current) lenis.current.scrollTo(y, { duration: to === "start" ? 3.5 : 2.6, easing: easeInOut });
    else window.scrollTo(0, y);
  };

  // the metal goes back underneath in the same frame as the cover leaves, so nothing jumps
  useLayoutEffect(() => {
    const main = root.current!;
    if (ready && main.dataset.opening === "") main.dataset.opening = "done";
  }, [ready]);

  /* ---- effects on moving pictures get prepared while the wordmark is still being read ---- */
  useEffect(() => {
    if (!ready || window.scrollY > 10) return;
    let gone = false;
    const timer = setTimeout(async () => {
      const { warmUp } = await engine!;
      if (!gone) void warmUp(root.current!, () => gone || window.scrollY > 10);
    }, 300);
    return () => {
      gone = true;
      clearTimeout(timer);
    };
  }, [ready]);

  /* ---- only videos on screen play; the next one starts early, well away from the transition ---- */
  useEffect(() => {
    if (!ready) return; // nothing is visible yet, so leave the connection to the page itself
    const videos = [...root.current!.querySelectorAll<HTMLVideoElement>(".bg video")]; // videos[0] belongs to scene 1
    const start = (video?: HTMLVideoElement) => {
      if (!video) return;
      video.muted = true;
      video.preload = "auto";
      void video.play().catch(() => undefined);
    };
    if (!scene) {
      // The first video hides behind the wordmark's full stop until someone scrolls. Starting it is
      // real work for the graphics chip, so it waits for the first move, or until the opening is over.
      videos.slice(1).forEach((video) => video.pause());
      const begin = () => {
        end();
        start(videos[0]);
      };
      const events = ["scroll", "wheel", "touchstart", "keydown"] as const;
      const timer = setTimeout(begin, 2500);
      const end = () => {
        clearTimeout(timer);
        events.forEach((name) => window.removeEventListener(name, begin));
      };
      events.forEach((name) => window.addEventListener(name, begin, { passive: true }));
      return end;
    }
    start(videos[scene - 1]);
    const timer = setTimeout(() => {
      videos.forEach((video, i) => i !== scene - 1 && i !== scene && video.pause());
      start(videos[scene]);
    }, 900);
    return () => clearTimeout(timer);
  }, [scene, ready]);

  /* ---- services roll by themselves; scrolling on moves them along too ---- */
  useEffect(() => {
    if (scene === 2 || scene === 4) setService(0);
  }, [scene]);
  useEffect(() => {
    if (scene !== 3) return;
    const timer = setTimeout(nextService, SERVICE_SECONDS * 1000);
    return () => clearTimeout(timer);
  }, [scene, service, nextService]);

  /* ---- scroll sound ---- */
  useEffect(() => {
    let y = window.scrollY;
    const onScroll = () => {
      sound.scrolled((window.scrollY - y) / window.innerHeight);
      y = window.scrollY;
    };
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <main ref={root} id="top" data-scene={scene}>
      <div className="metal">
        <LiquidMetalShader className="h-full w-full" pixelRatio={0.6} onDrawn={metal.shown} />
      </div>
      <MarkFilters />

      <div className="track" style={{ height: `${(TOTAL + 1) * 100}svh` }}>
        <div className="stage">
          <div className="veil" />

          <h1 className="intro">
            <span className="sr-only">Modern Matter.</span>
            <Wordmark />
          </h1>

          <div className="win">
            {[1, 2, 3, 4, 5].map((n) => (
              <div key={n} className={`bg bg-${n}`}>
                <video
                  src={`/video/bg${n}.mp4`}
                  poster={pictures ? `/video/bg${n}.webp` : undefined}
                  preload="none"
                  muted
                  loop
                  playsInline
                  tabIndex={-1}
                  aria-hidden="true"
                />
              </div>
            ))}

            <div className="scene load" aria-hidden="true">
              <span className="count">1%</span>
              <span className="loading">LOADING</span>
            </div>

            <div className="scene s-intro">
              <p className="line">
                <span className="line-left">We make your digital</span>{" "}
                <span className="line-gap">
                  <span className="line-word">presence</span>
                  <PencilArrow />
                </span>{" "}
                <span className="line-right">matter.</span>
              </p>
            </div>

            <section className="scene s-services" aria-label="Services">
              <h2 className="sentence">
                <span className="sr-only">One place for {SERVICES.map((s) => s.name).join(", ")}</span>
                <span aria-hidden="true">One place for</span>
                <span className="wheel" aria-hidden="true">
                  {SERVICES.map((s, i) => (
                    <span key={s.file} data-place={placeOf(i, service)}>
                      {s.name}
                    </span>
                  ))}
                </span>
              </h2>
            </section>

            <section className="scene s-product" aria-label="TableAssist">
              <p className="lead">The flagship product we offer</p>
              <h2>TableAssist</h2>
              <p className="body">QR menus, ordering, billing and the kitchen, all in one place for your restaurant.</p>
              <a className="sample" href={SAMPLE_URL} target="_blank" rel="noopener noreferrer">
                <span>See a live sample restaurant</span>
                <ArrowUpRight aria-hidden="true" />
              </a>
              <p className="body aside">Run something else? We&rsquo;ll build what makes it easier.</p>
            </section>

            <section className="scene s-idea" data-drawn={scene === 5} aria-label="Start a project">
              <h2>
                <span className="block">
                  Have an{" "}
                  <span className="word">
                    <span className="pencil idea">idea</span>
                    <CrayonRing />
                  </span>
                  <span className="after-ring">?</span>
                </span>
                <span className="block">
                  Let&rsquo;s make it{" "}
                  <span className="word">
                    <span className="pencil real">real</span>
                    <CrayonUnderline />
                  </span>
                  .
                </span>
              </h2>
              <button type="button" className="go" onClick={() => travel("end")} aria-label="Go to contact details">
                <ArrowDown aria-hidden="true" />
              </button>
            </section>

            <div className="win-dot" />
          </div>

          {SERVICES.map((s, i) => (
            <Pop key={s.file} {...s} order={i} chosen={i === service} onChoose={() => setService(i)} playing={scene === 3} warm={scene >= 2} pictures={pictures} />
          ))}

          <a
            className="brand"
            href="#top"
            aria-label="ModernMatter, back to start"
            onClick={(e) => {
              e.preventDefault();
              travel("start");
            }}
          >
            <Wordmark />
          </a>
          <div className="logo">
            <Logo />
          </div>
          <Menu shown={scene >= 3} />

          <footer>
            <div className="floor" />
            <WalkingCrowd active={scene === 6} prepare={scene >= 3} exchanges={EXCHANGES} remarks={REMARKS} avoid=".contact" />
            <address className="contact">
              <a href={`mailto:${EMAIL}`}>
                <Mail aria-hidden="true" />
                {EMAIL}
              </a>
              <a href={`tel:${PHONE.replace(/\s/g, "")}`}>
                <Phone aria-hidden="true" />
                {PHONE}
              </a>
            </address>
          </footer>

          <p className="hint" aria-hidden="true">
            Scroll
          </p>
        </div>
      </div>

      <SoundButton />
      <div className="cover" data-open={ready} aria-hidden="true" />
      <div className="cover cover-mark" data-open={ready} aria-hidden="true">
        <img src={WORDMARK_IMAGE} alt="" width={2953} height={302} />
      </div>
    </main>
  );
}

/** Floating desktop-style window. All four stay out; the one being named pops forward.
    With a mouse they can be dragged around, or clicked to jump to that service. */
function Pop({
  name, title = name, file, corner, order, chosen, onChoose, playing, warm, pictures,
}: (typeof SERVICES)[number] & { title?: string; order: number; chosen: boolean; onChoose: () => void; playing: boolean; warm: boolean; pictures: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  const wanted = useRef(false);
  const drag = useRef({ x: 0, y: 0, fromX: 0, fromY: 0, scale: 1, moved: false });

  useEffect(() => {
    const video = ref.current!;
    wanted.current = playing;
    video.muted = true;
    if (!playing) return video.pause();
    // one after another: four videos starting in the same instant would freeze the page
    const timer = setTimeout(() => void video.play().catch(() => undefined), order * 180);
    return () => clearTimeout(timer);
  }, [playing, order]);
  useEffect(() => {
    if (!warm) return;
    // a short unseen start while slide 2 is being read, so nothing is left to set up later
    const timer = setTimeout(() => {
      const video = ref.current!;
      video.muted = true;
      video.preload = "auto";
      void video.play().then(() => wanted.current || video.pause()).catch(() => undefined);
    }, 500 + order * 350);
    return () => clearTimeout(timer);
  }, [warm, order]);

  return (
    <div className={`pop pop-${corner}`} aria-hidden="true">
      <div className="pop-lift" data-chosen={chosen}>
        <div
          className="pop-card"
          onPointerDown={(e) => {
            const d = drag.current, el = e.currentTarget;
            d.moved = false;
            if (e.pointerType !== "mouse" || e.button !== 0) return;
            d.scale = el.getBoundingClientRect().width / el.offsetWidth;
            d.fromX = e.clientX - d.x * d.scale;
            d.fromY = e.clientY - d.y * d.scale;
            el.setPointerCapture(e.pointerId);
          }}
          onPointerMove={(e) => {
            const d = drag.current, el = e.currentTarget;
            // browsers capture touches by themselves; a finger should scroll the page, not drag
            if (e.pointerType !== "mouse" || !el.hasPointerCapture(e.pointerId)) return;
            const x = (e.clientX - d.fromX) / d.scale, y = (e.clientY - d.fromY) / d.scale;
            if (Math.hypot(x - d.x, y - d.y) < 4 && !d.moved) return;
            d.moved = true;
            d.x = x;
            d.y = y;
            el.style.translate = `${x}px ${y}px`;
          }}
          onClick={() => {
            if (!drag.current.moved) onChoose();
          }}
        >
          <div className="pop-glow" />
          <div className="pop-body">
            <p>
              <i />
              <i />
              <i />
              <span>{title}</span>
            </p>
            <video ref={ref} src={`/video/${file}.mp4`} poster={pictures ? `/video/${file}.webp` : undefined} preload="none" muted loop playsInline tabIndex={-1} />
          </div>
        </div>
      </div>
    </div>
  );
}

function SoundButton() {
  const on = useSyncExternalStore(sound.subscribe, sound.isOn, () => false);
  const refused = useRef(false);

  /* The first click, tap or key press anywhere turns sound on, unless it was switched off. */
  useEffect(() => {
    const stop = () => {
      window.removeEventListener("click", start);
      window.removeEventListener("keydown", start);
    };
    const start = async (e: Event) => {
      if ((e.target as Element | null)?.closest?.(".sound")) return;
      if (refused.current || sound.on || (await sound.unlock())) stop();
    };
    window.addEventListener("click", start);
    window.addEventListener("keydown", start);
    return stop;
  }, []);

  return (
    <button
      type="button"
      className="sound"
      aria-pressed={on}
      aria-label="Sound"
      title={on ? "Sound on" : "Sound off"}
      onClick={() => {
        refused.current = on;
        if (on) sound.set(false);
        else void sound.unlock();
      }}
    >
      <svg viewBox="0 0 18 12" aria-hidden="true">
        <g>
          <path d="M0 6c3.82-4 5.18-4 9 0s5.18 4 9 0 5.18-4 9 0 5.18 4 9 0" />
        </g>
      </svg>
    </button>
  );
}
