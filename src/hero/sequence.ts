/**
 * Frame-sequence engine for the cinematic hero.
 *
 * - Loads WebP frames in a coarse-to-fine order (every 16th frame first, then 8th, 4th …)
 *   so the full timeline becomes scrubbable within the first few hundred kilobytes and then
 *   sharpens progressively. Any request for a frame that has not arrived yet is answered with
 *   the nearest decoded frame, so the canvas can never show black or a blank.
 * - Frames are kept as decoded HTMLImageElements (compressed in memory, decoded by the browser's
 *   image cache) rather than 240 ImageBitmaps, which would cost ~2 GB at 1080p.
 * - Draws with "object-fit: cover" semantics plus a per-frame horizontal focal point, so the
 *   framing stays intentional on any aspect ratio.
 */

export interface SequenceSource {
  /** e.g. "/media/seq/desktop/" */
  base: string;
  count: number;
  ext: string;
  width: number;
  height: number;
  /** Horizontal focal point (0–1) of a given frame for cover cropping. */
  focalX: (frame: number) => number;
}

type Listener = (loaded: number, total: number) => void;

export class FrameSequence {
  readonly src: SequenceSource;
  private frames: (HTMLImageElement | null)[];
  private loadedCount = 0;
  private listeners: Listener[] = [];
  private aborted = false;
  private canvas: HTMLCanvasElement;
  private ctx: CanvasRenderingContext2D;
  private drawn = -1;
  private drawnKey = "";
  private cssW = 0;
  private cssH = 0;

  constructor(canvas: HTMLCanvasElement, src: SequenceSource) {
    this.src = src;
    this.canvas = canvas;
    const ctx = canvas.getContext("2d", { alpha: false, desynchronized: true });
    if (!ctx) throw new Error("2D canvas unavailable");
    this.ctx = ctx;
    this.frames = new Array(src.count).fill(null);
    this.resize();
  }

  onProgress(fn: Listener) {
    this.listeners.push(fn);
  }

  get loaded() {
    return this.loadedCount;
  }

  /** Coarse-to-fine load order: 0, last, then strides of 16, 8, 4, 2, 1. */
  private order(): number[] {
    const n = this.src.count;
    const seen = new Set<number>();
    const out: number[] = [];
    const push = (i: number) => {
      if (i >= 0 && i < n && !seen.has(i)) {
        seen.add(i);
        out.push(i);
      }
    };
    push(0);
    push(n - 1);
    for (const stride of [16, 8, 4, 2, 1]) {
      for (let i = 0; i < n; i += stride) push(i);
    }
    return out;
  }

  private url(i: number) {
    return `${this.src.base}${String(i).padStart(3, "0")}.${this.src.ext}`;
  }

  private loadOne(i: number): Promise<void> {
    return new Promise((resolve) => {
      const img = new Image();
      img.decoding = "async";
      img.src = this.url(i);
      const done = () => {
        if (this.aborted) return resolve();
        this.frames[i] = img;
        this.loadedCount++;
        for (const l of this.listeners) l(this.loadedCount, this.src.count);
        // A better frame for the current playhead may just have arrived.
        if (this.drawn >= 0) this.redrawIfCloser(i);
        resolve();
      };
      img.decode().then(done, () => {
        // decode() can reject for off-screen images in some engines; fall back to onload.
        if (img.complete && img.naturalWidth) done();
        else {
          img.onload = done;
          img.onerror = () => resolve();
        }
      });
    });
  }

  /** Resolves when the first `minimum` frames of the coarse pass are ready. */
  async load(minimum = 17, concurrency = 6): Promise<void> {
    const queue = this.order();
    let resolveMin: () => void;
    const minReady = new Promise<void>((r) => (resolveMin = r));
    let started = 0;
    const worker = async () => {
      while (queue.length && !this.aborted) {
        const i = queue.shift()!;
        await this.loadOne(i);
        if (++started >= minimum) resolveMin();
      }
      resolveMin();
    };
    for (let k = 0; k < concurrency; k++) void worker();
    return minReady;
  }

  destroy() {
    this.aborted = true;
    this.frames = [];
  }

  /** Nearest decoded frame to `i` (searching outward). */
  private nearest(i: number): number {
    if (this.frames[i]) return i;
    for (let d = 1; d < this.src.count; d++) {
      if (this.frames[i - d]) return i - d;
      if (this.frames[i + d]) return i + d;
    }
    return -1;
  }

  private wanted = 0;
  private redrawIfCloser(arrived: number) {
    if (Math.abs(arrived - this.wanted) < Math.abs(this.drawn - this.wanted)) {
      this.draw(this.wanted, true);
    }
  }

  resize() {
    const dpr = Math.min(window.devicePixelRatio || 1, 2);
    const w = this.canvas.clientWidth || window.innerWidth;
    const h = this.canvas.clientHeight || window.innerHeight;
    this.cssW = w;
    this.cssH = h;
    // Never allocate more canvas pixels than the source can fill after cover scaling.
    const coverScale = Math.max(w / this.src.width, h / this.src.height);
    const scale = Math.min(dpr, Math.max(1, 1 / coverScale));
    this.canvas.width = Math.round(w * scale);
    this.canvas.height = Math.round(h * scale);
    this.ctx.imageSmoothingEnabled = true;
    this.ctx.imageSmoothingQuality = "high";
    this.drawnKey = "";
    if (this.drawn >= 0) this.draw(this.wanted, true);
  }

  /** Draw frame `f` (float allowed). Returns the frame actually drawn. */
  draw(f: number, force = false): number {
    const target = Math.max(0, Math.min(this.src.count - 1, Math.round(f)));
    this.wanted = target;
    const i = this.nearest(target);
    if (i < 0) return -1;
    const key = `${i}`;
    if (!force && key === this.drawnKey) return i;
    const img = this.frames[i]!;
    const cw = this.canvas.width;
    const ch = this.canvas.height;
    const s = Math.max(cw / this.src.width, ch / this.src.height);
    const dw = this.src.width * s;
    const dh = this.src.height * s;
    const fx = this.src.focalX(target);
    const dx = Math.min(0, Math.max(cw - dw, cw / 2 - dw * fx));
    const dy = (ch - dh) / 2;
    this.ctx.drawImage(img, dx, dy, dw, dh);
    this.drawn = i;
    this.drawnKey = key;
    return i;
  }

  get viewport() {
    return { w: this.cssW, h: this.cssH };
  }
}

/* ─── Sources ──────────────────────────────────────────────────────── */

const smooth = (a: number, b: number, t: number) => {
  const x = Math.max(0, Math.min(1, (t - a) / (b - a)));
  return x * x * (3 - 2 * x);
};

export const DESKTOP: SequenceSource = {
  base: "/media/seq/desktop/",
  count: 240,
  ext: "webp",
  width: 1920,
  height: 1080,
  // Centre on the passenger window; drift right during the dissolve to keep the aircraft
  // in frame when a narrow landscape viewport crops the sides.
  focalX: (f) => 0.5 + 0.14 * smooth(124, 170, f),
};

export const MOBILE: SequenceSource = {
  base: "/media/seq/mobile/",
  count: 240,
  ext: "webp",
  width: 810,
  height: 1080,
  // The portrait crop is art-directed at encode time (scripts/prepare-assets.sh).
  focalX: () => 0.5,
};

/* ─── Geometry (shared by layout, tests and chrome) ───────────────── */
import footage from "./footage-map.json";

/** Viewport x (px) of a source-space x fraction (0–1) at `frame`, under cover scaling. */
export function viewX(src: SequenceSource, W: number, H: number, frame: number, sx: number): number {
  const s = Math.max(W / src.width, H / src.height);
  const dw = src.width * s;
  const dx = Math.min(0, Math.max(W - dw, W / 2 - dw * src.focalX(frame)));
  return dx + sx * dw;
}

/** Aircraft nose (including winglet tip), 0–1 of source width, measured from the footage. */
export const noseAt = (frame: number): number | null => (footage.nose as (number | null)[])[Math.round(frame)] ?? null;

/** Smoothed mean luminance (0–1) of the header band behind the logo and navigation. */
export const headerLuma = (frame: number): number => {
  const f = Math.max(0, Math.min(239, Math.round(frame)));
  return (footage.luma.navL[f] + footage.luma.navR[f]) / 2;
};

/** 0 = dark footage behind the bottom chrome (use light ink), 1 = bright (use dark ink). */
export const bottomTone = (frame: number): 0 | 1 => (footage.tone.bottom as (0 | 1)[])[Math.max(0, Math.min(239, Math.round(frame)))];

/** Window surround (outer edge) and glass edges in the opening frame, 0–1 of source width. */
export const WINDOW = { outerL: 0.331, outerR: 0.669, glassL: 0.395, glassR: 0.604 } as const;
/** Left edge of the window glass while "Beyond Borders" is on screen (frames ~25–60). */
export const BORDERS_GLASS_L = { frame: 45, sx: 0.285 } as const;
