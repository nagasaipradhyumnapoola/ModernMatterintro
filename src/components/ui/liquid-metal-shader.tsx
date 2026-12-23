"use client";

/* Liquid metal background (21st.dev, @johnmamanao), adapted for this site:
   - the pointer is tracked on window, so it reacts under any content on top
   - the push away from the cursor is softened, removing the pinch at its centre
   - a press sends a ripple through the metal */
import * as React from "react";

import { clamp, cn } from "@/lib/utils";

import styles from "./liquid-metal-shader-utils/liquid-metal-shader.module.css";
import { startMetal, type MetalMessage, type MetalSettings, type MetalStart } from "./liquid-metal-shader-utils/metal";

export type LiquidMetalShaderProps = Omit<React.ComponentPropsWithoutRef<"div">, "children" | "color"> & {
  baseColor?: string;
  distortion?: number;
  highlightColor?: string;
  interactive?: boolean;
  metalColor?: string;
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
const getReducedMotion = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;

export function LiquidMetalShader({
  baseColor = "#1a1a1a",
  className,
  distortion = 0.6,
  highlightColor = "#ffffff",
  interactive = true,
  metalColor = "#ccd0e2",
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

  React.useEffect(() => {
    const root = rootRef.current;
    if (!root) return;
    let canvas!: HTMLCanvasElement;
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
        worker.onmessage = ({ data }) => (data === "failed" ? giveUp() : setWebGLAvailable(false));
        worker.postMessage({ type: "start", canvas: offscreen, ...start }, [offscreen]);
        send = (message) => worker.postMessage(message);
        stop = () => worker.terminate();
      } else {
        const metal = startMetal(canvas, start, () => setWebGLAvailable(false));
        send = (message) => metal?.send(message);
        stop = () => metal?.stop();
        if (!metal) setWebGLAvailable(false);
      }
    };
    setWebGLAvailable(true);
    begin("transferControlToOffscreen" in HTMLCanvasElement.prototype);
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
      stop();
      canvas.remove();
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
      className={cn(styles.root, className)}
      data-slot="liquid-metal-shader"
      data-webgl={webGLAvailable}
      style={{ ...style, "--liquid-metal-base": baseColor, "--liquid-metal-mid": metalColor } as React.CSSProperties}
      {...props}
    />
  );
}

export default LiquidMetalShader;
