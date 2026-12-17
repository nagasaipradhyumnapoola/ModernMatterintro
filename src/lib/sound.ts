/* One audio engine for the whole page.
   - "beds": the looping sound of each background, crossfaded as scenes change
   - "shh": a short brush of filtered noise for every stretch of scroll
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
  private noise!: AudioBuffer;
  private beds = new Map<Bed, GainNode>();
  private scene = 0;
  private travelled = 0;
  private lastShh = 0;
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
      this.noise = this.ctx.createBuffer(1, this.ctx.sampleRate, this.ctx.sampleRate);
      const data = this.noise.getChannelData(0);
      for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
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

  /** Feed every scroll movement in viewport heights; plays a soft "shh" per stretch. */
  scrolled(delta: number) {
    if (!this.ctx || !this.on || this.scene === 0) return;
    this.travelled += Math.abs(delta);
    const now = this.ctx.currentTime;
    const gap = now - this.lastShh;
    if (this.travelled < 0.22 || gap < 0.16) return;
    const pace = Math.min(this.travelled / Math.min(gap, 0.6) / 2.4, 1);
    this.travelled = 0;
    this.lastShh = now;

    const source = this.ctx.createBufferSource();
    source.buffer = this.noise;
    const band = this.ctx.createBiquadFilter();
    band.type = "bandpass";
    band.Q.value = 0.8;
    const top = 3000 + pace * 1600 + Math.random() * 500;
    band.frequency.setValueAtTime(delta > 0 ? top : top * 0.65, now);
    band.frequency.exponentialRampToValueAtTime(delta > 0 ? top * 0.65 : top, now + 0.3);
    const gain = this.ctx.createGain();
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(0.1 + pace * 0.22, now + 0.07);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + 0.34);
    source.connect(band).connect(gain).connect(this.master);
    source.start(now, Math.random() * 0.6, 0.36);
  }
}

export const sound = new SoundEngine();
