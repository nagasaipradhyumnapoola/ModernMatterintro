"use client";

/* Liquid metal background (21st.dev, @johnmamanao), adapted for this site:
   - the pointer is tracked on window, so it reacts under any content on top
   - the push away from the cursor is softened, removing the pinch at its centre
   - a press sends a ripple through the metal */
import { clsx } from "clsx";
import * as React from "react";

import { clamp } from "@/lib/utils";

import styles from "./liquid-metal-shader-utils/liquid-metal-shader.module.css";
import { startMetal, type MetalMessage, type MetalSettings, type MetalStart } from "./liquid-metal-shader-utils/metal";

export type LiquidMetalShaderProps = Omit<React.ComponentPropsWithoutRef<"div">, "children" | "color"> & {
  baseColor?: string;
  distortion?: number;
  highlightColor?: string;
  interactive?: boolean;
  metalColor?: string;
  /** Called once the metal is on screen, or has turned out not to be possible here. */
  onDrawn?: () => void;
  pixelRatio?: number;
  scale?: number;
  speed?: number;
};

function parseHexColor(value: string, fallback: string) {
  const hex = /^#[0-9a-f]{6}$/i.test(value) ? value : fallback;
  return [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16) / 255) as [number, number, number];
}

function subscribeToReducedMotion(callback: () => void) {
  const media = window.matchMedia("(prefers-reduced-motion: reduce)");
  media.addEventListener("change", callback);
  return () => media.removeEventListener("change", callback);
}
/** Runs once something is on screen. Starting graphics any earlier holds that first picture back. */
function afterFirstPaint(run: () => void) {
  let observer: PerformanceObserver | undefined;
  const go = () => {
    stop();
    run();
  };
  const stop = () => {
    clearTimeout(timer);
    observer?.disconnect();
  };
  const timer = setTimeout(go, 1500); // for browsers that do not report painting
  if (window.PerformanceObserver?.supportedEntryTypes?.includes("paint")) {
    observer = new PerformanceObserver((list) => list.getEntriesByName("first-contentful-paint").length && go());
    observer.observe({ type: "paint", buffered: true });
  }
  return stop;
}
const getReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function LiquidMetalShader({
  baseColor = "#1a1a1a",
  className,
  distortion = 0.6,
  highlightColor = "#ffffff",
  interactive = true,
  metalColor = "#ccd0e2",
  onDrawn,
  pixelRatio = 1,
  scale = 0.92,
  speed = 0.72,
  style,
  ...props
}: LiquidMetalShaderProps) {
  const rootRef = React.useRef<HTMLDivElement>(null);
  const sendRef = React.useRef<(message: MetalMessage) => void>(() => undefined);
  const pixels = clamp(pixelRatio, 0.5, 2);
  const reduceMotion = React.useSyncExternalStore(subscribeToReducedMotion, getReducedMotion, () => false);
  const [webGLAvailable, setWebGLAvailable] = React.useState(true);

  const settings = React.useMemo(
    (): MetalSettings => ({
      base: parseHexColor(baseColor, "#1a1a1a"),
      distortion: clamp(distortion, 0, 1.5),
      highlight: parseHexColor(highlightColor, "#ffffff"),
      interactive,
      metal: parseHexColor(metalColor, "#ccd0e2"),
      reduceMotion,
      scale: clamp(scale, 0.6, 2.4),
      speed: clamp(speed, 0, 1.5),
    }),
    [baseColor, distortion, highlightColor, interactive, metalColor, reduceMotion, scale, speed],
  );
  const settingsRef = React.useRef(settings);
  React.useEffect(() => {
    settingsRef.current = settings;
    sendRef.current({ type: "settings", settings });
  }, [settings]);

  const onDrawnRef = React.useRef(onDrawn);
  React.useEffect(() => {
    onDrawnRef.current = onDrawn;
    if (!webGLAvailable) onDrawn?.();
  }, [onDrawn, webGLAvailable]);

  React.useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let canvas: HTMLCanvasElement | undefined;
    let send: (message: MetalMessage) => void = () => undefined;
    let stop: () => void = () => undefined;
    let gone = false;

    const size = () => {
      const ratio = Math.min(window.devicePixelRatio || 1, pixels);
      return {
        width: Math.max(1, Math.round(root.clientWidth * ratio)),
        height: Math.max(1, Math.round(root.clientHeight * ratio)),
      };
    };
    const begin = (inWorker: boolean) => {
      canvas?.remove();
      canvas = document.createElement("canvas"); // a canvas can only be handed to a worker once
      canvas.className = styles.canvas;
      root.append(canvas);
      const shown = () => {
        root.dataset.drawn = "true";
        onDrawnRef.current?.();
      };
      const start: MetalStart = {
        settings: settingsRef.current,
        ...size(),
        touchOnly: window.matchMedia("(hover: none)").matches,
        hidden: document.hidden,
      };
      if (inWorker) {
        const worker = new Worker(new URL("./liquid-metal-shader-utils/metal.worker.ts", import.meta.url), { type: "module" });
        const offscreen = canvas.transferControlToOffscreen();
        const giveUp = () => {
          worker.terminate();
          if (!gone) begin(false);
        };
        worker.onerror = giveUp;
        worker.onmessage = ({ data }) => (data === "failed" ? giveUp() : data === "drawn" ? shown() : setWebGLAvailable(false));
        worker.postMessage({ type: "start", canvas: offscreen, ...start }, [offscreen]);
        send = (message) => worker.postMessage(message);
        stop = () => worker.terminate();
      } else {
        const off = () => setWebGLAvailable(false);
        const metal = startMetal(canvas, start, { onDrawn: shown, onLost: off, onFailed: off });
        send = metal.send;
        stop = metal.stop;
      }
    };
    setWebGLAvailable(true);
    const cancel = afterFirstPaint(() => begin("transferControlToOffscreen" in HTMLCanvasElement.prototype));
    sendRef.current = (message) => send(message);

    const locate = (e: { clientX: number; clientY: number }) => ({ x: e.clientX / window.innerWidth, y: 1 - e.clientY / window.innerHeight });
    const onMove = (e: { clientX: number; clientY: number }) => send({ type: "pointer", ...locate(e) });
    // Browsers cancel pointer events once a finger starts scrolling; touch events keep coming.
    const onTouch = (e: TouchEvent) => e.touches[0] && onMove(e.touches[0]);
    const onLeave = () => send({ type: "leave" });
    const onPress = (e: PointerEvent) => send({ type: "press", ...locate(e) });
    const onVisible = () => send({ type: "hidden", hidden: document.hidden });

    const observer = new ResizeObserver(() => send({ type: "size", ...size() }));
    observer.observe(root);
    window.addEventListener("pointermove", onMove, { passive: true });
    window.addEventListener("pointerdown", onPress, { passive: true });
    window.addEventListener("touchstart", onTouch, { passive: true });
    window.addEventListener("touchmove", onTouch, { passive: true });
    window.addEventListener("touchend", onLeave, { passive: true });
    window.addEventListener("touchcancel", onLeave, { passive: true });
    document.documentElement.addEventListener("pointerleave", onLeave);
    document.addEventListener("visibilitychange", onVisible);

    return () => {
      gone = true;
      cancel();
      stop();
      canvas?.remove();
      delete root.dataset.drawn;
      observer.disconnect();
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onPress);
      window.removeEventListener("touchstart", onTouch);
      window.removeEventListener("touchmove", onTouch);
      window.removeEventListener("touchend", onLeave);
      window.removeEventListener("touchcancel", onLeave);
      document.documentElement.removeEventListener("pointerleave", onLeave);
      document.removeEventListener("visibilitychange", onVisible);
      sendRef.current = () => undefined;
    };
  }, [pixels]);

  return (
    <div
      ref={rootRef}
      aria-hidden="true"
      className={clsx(styles.root, className)}
      data-slot="liquid-metal-shader"
      data-webgl={webGLAvailable}
      style={{ ...style, "--liquid-metal-base": baseColor, "--liquid-metal-mid": metalColor } as React.CSSProperties}
      {...props}
    />
  );
}

export default LiquidMetalShader;
