import { startMetal, type MetalMessage, type MetalStart } from "./metal";

let metal: ReturnType<typeof startMetal> | undefined;

self.onmessage = ({ data }: MessageEvent<MetalMessage | ({ type: "start"; canvas: OffscreenCanvas } & MetalStart)>) => {
  if (data.type !== "start") return metal?.send(data);
  metal = startMetal(data.canvas, data, {
    onDrawn: () => self.postMessage("drawn"),
    onLost: () => self.postMessage("lost"),
    onFailed: () => self.postMessage("failed"),
  });
};
