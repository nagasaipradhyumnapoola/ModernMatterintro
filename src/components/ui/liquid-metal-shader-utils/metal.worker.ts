import { startMetal, type MetalMessage, type MetalStart } from "./metal";

let metal: ReturnType<typeof startMetal> = null;

self.onmessage = ({ data }: MessageEvent<MetalMessage | ({ type: "start"; canvas: OffscreenCanvas } & MetalStart)>) => {
  if (data.type !== "start") return metal?.send(data);
  metal = startMetal(data.canvas, data, () => self.postMessage("lost"));
  if (!metal) self.postMessage("failed");
};
