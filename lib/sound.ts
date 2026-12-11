import type { WeaponId } from "./weapons";

// Web Audio based sound board: low latency, overlapping shots, and no
// missing-file errors (hit / hurt / beep sounds are synthesised).
// Browsers only allow audio after a user gesture, so call unlock() from a
// click/tap handler (the page does this on the first pointerdown).

const GUN_FILES: Record<WeaponId, string> = {
  pistol: "/pistol.mp3",
  sniper: "/sniper.mp3",
  shotgun: "/shotgun.mp3",
};

class SoundBoard {
  private ctx: AudioContext | null = null;
  private buffers = new Map<WeaponId, AudioBuffer>();
  private loading = false;

  unlock() {
    if (typeof window === "undefined") return;
    if (!this.ctx) {
      const Ctx = window.AudioContext ?? (window as unknown as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
      if (!Ctx) return;
      this.ctx = new Ctx();
    }
    if (this.ctx.state === "suspended") void this.ctx.resume();
    void this.load();
  }

  private async load() {
    if (this.loading || !this.ctx) return;
    this.loading = true;
    const ctx = this.ctx;
    await Promise.all(
      (Object.keys(GUN_FILES) as WeaponId[]).map(async (id) => {
        try {
          const res = await fetch(GUN_FILES[id]);
          const data = await res.arrayBuffer();
          this.buffers.set(id, await ctx.decodeAudioData(data));
        } catch {
          // Missing/undecodable file: fall back to a synthesised shot.
        }
      })
    );
  }

  gun(id: WeaponId, volume = 1) {
    const ctx = this.ctx;
    if (!ctx) return;
    const buffer = this.buffers.get(id);
    if (buffer) {
      const src = ctx.createBufferSource();
      const gain = ctx.createGain();
      gain.gain.value = volume;
      src.buffer = buffer;
      src.connect(gain).connect(ctx.destination);
      src.start();
    } else {
      this.noiseBurst(0.12, volume * 0.6);
    }
  }

  /** Confirmation "tick" when your shot lands. */
  hit(headshot = false) {
    this.tone(headshot ? 1600 : 1100, 0.07, "square", 0.25);
    if (headshot) setTimeout(() => this.tone(2100, 0.06, "square", 0.2), 60);
  }

  /** Low thump when you get hit. */
  hurt() {
    this.tone(110, 0.25, "sine", 0.7, 50);
  }

  beep(high = false) {
    this.tone(high ? 1320 : 660, 0.12, "sine", 0.35);
  }

  private tone(freq: number, seconds: number, type: OscillatorType, volume: number, endFreq?: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const t = ctx.currentTime;
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    if (endFreq) osc.frequency.exponentialRampToValueAtTime(endFreq, t + seconds);
    gain.gain.setValueAtTime(volume, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + seconds);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + seconds);
  }

  private noiseBurst(seconds: number, volume: number) {
    const ctx = this.ctx;
    if (!ctx) return;
    const buffer = ctx.createBuffer(1, Math.floor(ctx.sampleRate * seconds), ctx.sampleRate);
    const data = buffer.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = (Math.random() * 2 - 1) * (1 - i / data.length);
    const src = ctx.createBufferSource();
    const gain = ctx.createGain();
    gain.gain.value = volume;
    src.buffer = buffer;
    src.connect(gain).connect(ctx.destination);
    src.start();
  }
}

export const sounds = new SoundBoard();

export function vibrate(pattern: number | number[]) {
  try {
    navigator.vibrate?.(pattern);
  } catch {}
}
