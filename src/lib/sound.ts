/* One audio engine for the whole page.
   - "beds": the looping sound of each background, crossfaded as scenes change
   - "hush": one soft, continuous rush of air that swells with scroll speed
     and sighs away when the page stops
   Browsers only allow audio after a click, tap or key press, so nothing is
   created until unlock() is called from one. */

const BEDS = ["bg1", "bg2", "bg3", "bg4", "bg5", "crowd"] as const;
type Bed = (typeof BEDS)[number];

/** Scene number to bed. Scene 0 (the opening) is silent on purpose. */
const SCENE_BED: (Bed | null)[] = [null, "bg1", "bg2", "bg3", "bg4", "bg5", "crowd"];
const BED_LEVEL: Record<Bed, number> = { bg1: 0.6, bg2: 0.6, bg3: 0.6, bg4: 0.5, bg5: 0.65, crowd: 0.7 };

class SoundEngine {
  private ctx: AudioContext | null = null;
  private master!: GainNode;
  private air!: GainNode;
  private airTone!: BiquadFilterNode;
  private airPan!: StereoPannerNode;
  private release = 0;
  private lastMove = 0;
  private speed = 0;
  private beds = new Map<Bed, GainNode>();
  private scene = 0;
  private listeners = new Set<() => void>();
  on = false;

  subscribe = (fn: () => void) => {
    this.listeners.add(fn);
    return () => void this.listeners.delete(fn);
  };
  isOn = () => this.on;

  /** Call from a user gesture. Resolves true once audio is really running. */
  async unlock() {
    if (!this.ctx) {
      this.ctx = new AudioContext();
      this.master = this.ctx.createGain();
      this.master.gain.value = 0;
      this.master.connect(this.ctx.destination);
      this.startAir();
      document.addEventListener("visibilitychange", () => {
        if (!this.ctx || !this.on) return;
        void (document.hidden ? this.ctx.suspend() : this.ctx.resume());
      });
      void this.load();
    }
    // resume() can stay pending without a valid gesture, so do not wait on it forever
    await Promise.race([this.ctx.resume(), new Promise((r) => setTimeout(r, 300))]);
    if (this.ctx.state !== "running") return false;
    this.set(true);
    return true;
  }

  set(on: boolean) {
    if (!this.ctx) return;
    this.on = on;
    this.master.gain.setTargetAtTime(on ? 1 : 0, this.ctx.currentTime, on ? 0.35 : 0.12);
    this.listeners.forEach((fn) => fn());
  }

  /** A loop of soft pink noise, always running, silent until the page scrolls. */
  private startAir() {
    const ctx = this.ctx!;
    const rate = ctx.sampleRate, fade = Math.round(rate * 0.25), length = rate * 4;
    const raw = new Float32Array(length + fade);
    // pink noise (Paul Kellet's filter): warmer and breathier than white noise
    let b0 = 0, b1 = 0, b2 = 0, peak = 0;
    for (let i = 0; i < raw.length; i++) {
      const white = Math.random() * 2 - 1;
      b0 = 0.99765 * b0 + white * 0.099046;
      b1 = 0.963 * b1 + white * 0.2965164;
      b2 = 0.57 * b2 + white * 1.0526913;
      raw[i] = b0 + b1 + b2 + white * 0.1848;
      peak = Math.max(peak, Math.abs(raw[i]));
    }
    const buffer = ctx.createBuffer(1, length, rate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < length; i++) {
      // the start is cross-faded with the extra tail, so the loop has no seam
      const mix = i < fade ? i / fade : 1;
      data[i] = (raw[i] * mix + (i < fade ? raw[length + i] * (1 - mix) : 0)) / peak;
    }
    const source = ctx.createBufferSource();
    source.buffer = buffer;
    source.loop = true;
    const low = ctx.createBiquadFilter();
    low.type = "highpass";
    low.frequency.value = 160;
    this.airTone = ctx.createBiquadFilter();
    this.airTone.type = "lowpass";
    this.airTone.frequency.value = 500;
    this.airTone.Q.value = 0.9;
    this.air = ctx.createGain();
    this.air.gain.value = 0;
    this.airPan = ctx.createStereoPanner();
    source.connect(low).connect(this.airTone).connect(this.air).connect(this.airPan).connect(this.master);
    source.start();
  }

  private async load() {
    const ctx = this.ctx!;
    await Promise.all(
      BEDS.map(async (name) => {
        try {
          const res = await fetch(`/audio/${name}.mp3`);
          const buffer = await ctx.decodeAudioData(await res.arrayBuffer());
          const gain = ctx.createGain();
          gain.gain.value = 0;
          const source = ctx.createBufferSource();
          source.buffer = buffer;
          source.loop = true;
          // trim the silent padding MP3 adds at both ends, so the loop has no gap
          source.loopStart = 0.03;
          source.loopEnd = buffer.duration - 0.05;
          source.connect(gain).connect(this.master);
          source.start(0, 0.03);
          this.beds.set(name, gain);
          this.mix();
        } catch (error) {
          console.warn(`Sound "${name}" did not load`, error);
        }
      }),
    );
  }

  private mix() {
    if (!this.ctx) return;
    const active = SCENE_BED[this.scene];
    for (const [name, gain] of this.beds)
      gain.gain.setTargetAtTime(name === active ? BED_LEVEL[name] : 0, this.ctx.currentTime, 0.45);
  }

  setScene(scene: number) {
    if (scene === this.scene) return;
    this.scene = scene;
    this.mix();
  }

  /** Feed every scroll movement in viewport heights. Faster scrolling means a louder, brighter hush. */
  scrolled(delta: number) {
    if (!this.ctx || !this.on || !this.air) return;
    const ctx = this.ctx, now = ctx.currentTime;
    if (this.scene === 0) {
      this.air.gain.setTargetAtTime(0, now, 0.2);
      return;
    }
    const dt = Math.max(now - this.lastMove, 1 / 120);
    this.lastMove = now;
    // screens per second, smoothed so single jumpy frames do not pop
    const instant = Math.min(Math.abs(delta) / dt, 6);
    this.speed += (instant - this.speed) * (dt > 0.25 ? 1 : 0.25);
    const pace = Math.min(this.speed / 2.2, 1);

    // swell in gently ("huu") and open up towards "shh" as the pace rises
    this.air.gain.setTargetAtTime(0.05 + Math.sqrt(pace) * 0.2, now, 0.12);
    this.airTone.frequency.setTargetAtTime(420 + pace * pace * 2600, now, 0.18);
    this.airPan.pan.setTargetAtTime(delta > 0 ? 0.12 : -0.12, now, 0.4);

    // once scrolling stops, let the air sigh away instead of cutting off
    clearTimeout(this.release);
    this.release = window.setTimeout(() => {
      const t = ctx.currentTime;
      this.speed = 0;
      this.air.gain.setTargetAtTime(0, t, 0.32);
      this.airTone.frequency.setTargetAtTime(380, t, 0.45);
    }, 90);
  }
}

export const sound = new SoundEngine();
