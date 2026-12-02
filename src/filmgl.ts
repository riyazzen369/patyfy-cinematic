/**
 * Real-time WebGL renderer for the making film.
 *
 * The 37 stills are the "plates"; this layer makes them move like footage:
 *  - handheld camera drift + sideways parallax (cheap centre-weighted depth)
 *  - impact shake and a warm light flash on the press
 *  - heat shimmer over the griddle, bloom on the highlights, flicker, film grain
 *  - live steam, embers and sparks drawn as GPU point sprites
 *
 * Nothing here downloads anything: it is code only. If WebGL is unavailable the
 * caller keeps using its 2D canvas path (see FilmGL.supported()).
 */

/** Total film length in seconds. */
export const FILM_SECONDS = 6.0;
/** The eight key stills (frame numbers in public/images/make/seq): hold, drop, raw ball, smash, sear, melt, stack, plate. */
export const KEY_FRAMES = [0, 5, 9, 14, 19, 24, 29, 34];
/** When each key still takes over (seconds). Transitions are centred on these times. */
export const KEY_STARTS = [0, 0.72, 1.48, 2.35, 3.18, 3.95, 4.63, 5.3];
/** Which caption (0..6) each key belongs to: the raw ball shares "The drop". */
export const KEY_CAPTION = [0, 1, 1, 2, 3, 4, 5, 6];
/** Length of the zoom-through / smoke dissolve between two stills. */
export const TRANSITION = 0.42;
/** Caption start times derived from the keys (first key of each caption). */
export const CAPTION_STARTS = KEY_CAPTION.reduce<number[]>((acc, c, k) => {
  if (acc[c] === undefined) acc[c] = KEY_STARTS[k];
  return acc;
}, []);

/**
 * Vertical direction of the transition out of each still: +1 = the picture slides DOWN (new shot
 * drops in from above: the drop, the press), -1 = it slides UP (the burger comes together and rises).
 */
const SLIDE_DIR = [1, 1, 1, -1, -1, -1, -1];
/** How far (in image heights) a transition travels; kept inside the zoom-through overscan. */
const SLIDE = 0.055;

/** Slow camera move over each still: [scale from, scale to, pan from x,y, pan to x,y]. */
const CAMERA: ReadonlyArray<readonly [number, number, number, number, number, number]> = [
  [1.05, 1.13, 0.0, 0.006, 0.0, -0.004],
  [1.07, 1.14, 0.008, 0.014, -0.004, -0.014],   // the drop: the frame tilts down with the falling ball
  [1.06, 1.13, -0.008, 0.012, 0.004, -0.012],
  [1.07, 1.14, 0.004, 0.006, -0.006, -0.002],
  [1.06, 1.13, -0.006, 0.0, 0.006, 0.004],
  [1.07, 1.14, 0.006, -0.004, -0.004, 0.004],
  [1.06, 1.12, -0.004, -0.012, 0.004, 0.012],   // the stack rises
  [1.1, 1.03, 0.004, -0.016, 0.0, 0.0],   // the plate settles to a calm, centred rest
];

export interface FilmFrame {
  /** Film time in seconds, 0 .. FILM_SECONDS. */
  t: number;
  /** True while the film plays (advances particles + spawns bursts). */
  live: boolean;
}
const VERT = `
attribute vec2 aP;
varying vec2 vUv;
void main(){ vUv = aP * 0.5 + 0.5; gl_Position = vec4(aP, 0.0, 1.0); }
`;

const FRAG = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif
varying vec2 vUv;
uniform sampler2D uA;
uniform sampler2D uB;
uniform float uTr;        // 0 = only A on screen, 0..1 = transition A -> B
uniform float uBlur;      // radial motion blur during the transition
uniform vec2 uRes;
uniform vec2 uImg;
uniform float uScaleA;
uniform float uScaleB;
uniform vec2 uPanA;
uniform vec2 uPanB;
uniform vec2 uCam;        // handheld drift + impact shake (parallax)
uniform float uTime;
uniform float uHeat;
uniform float uFlash;

float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }
float vnoise(vec2 p){
  vec2 i = floor(p); vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash(i), hash(i + vec2(1.0, 0.0)), f.x),
             mix(hash(i + vec2(0.0, 1.0)), hash(i + vec2(1.0, 1.0)), f.x), f.y);
}
float fbm(vec2 p){ return vnoise(p) * 0.55 + vnoise(p * 2.1 + 3.7) * 0.3 + vnoise(p * 4.3 + 9.1) * 0.15; }

const vec2 FOCUS = vec2(0.5, 0.48);

// Image coordinate for this pixel at a given push-in, pan and parallax depth.
vec2 coord(vec2 base, float scale, vec2 pan, float depth){
  vec2 t = FOCUS + (base - FOCUS) / scale;
  return t + pan + uCam * (depth - 0.45);
}

// One texture, with optional radial blur toward the focus (the "zoom-through" smear).
vec3 grab(sampler2D tex, vec2 base, float scale, vec2 pan, float depth){
  if (uBlur > 0.002) {
    vec3 acc = vec3(0.0);
    for (int i = 0; i < 7; i++){
      float k = (float(i) / 6.0 - 0.5) * uBlur;
      acc += texture2D(tex, clamp(coord(base, scale * (1.0 + k), pan, depth), 0.001, 0.999)).rgb;
    }
    return acc * (1.0 / 7.0);
  }
  return texture2D(tex, clamp(coord(base, scale, pan, depth), 0.001, 0.999)).rgb;
}

void main(){
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);                 // top-left origin
  float r = max(uRes.x / uImg.x, uRes.y / uImg.y);     // object-fit: cover
  vec2 shown = uRes / (uImg * r);
  vec2 start = vec2((1.0 - shown.x) * 0.5, (1.0 - shown.y) * 0.48);
  vec2 base = start + uv * shown;

  // Heat shimmer over the griddle / steam zone.
  float zone = exp(-pow((uv.y - 0.68) / 0.24, 2.0));
  base.x += sin(uv.y * 40.0 + uTime * 6.0 + sin(uv.x * 9.0 + uTime)) * 0.0016 * uHeat * zone;
  base.y += cos(uv.x * 32.0 + uTime * 5.0) * 0.0009 * uHeat * zone;

  // Cheap depth guess: the middle is nearer than the edges, so camera drift slides it (parallax).
  float depth = 1.0 - smoothstep(0.0, 0.8, length((uv - vec2(0.5, 0.58)) * vec2(1.0, 0.72)));

  vec3 col = grab(uA, base, uScaleA, uPanA, depth);
  float edge = 0.0;
  if (uTr > 0.0005) {
    vec3 b = grab(uB, base, uScaleB, uPanB, depth);
    // Smoke-shaped dissolve: B is revealed through drifting smoke, not a flat fade.
    float n = fbm(uv * vec2(1.6, 2.4) + vec2(uTime * 0.15, -uTime * 0.55));
    float m = smoothstep(n - 0.3, n + 0.3, uTr * 1.6 - 0.3);
    col = mix(col, b, m);
    edge = m * (1.0 - m) * 4.0;
  } else {
    // Bloom: soft glow from the brightest highlights (only while no transition is running).
    vec3 glow = vec3(0.0);
    for (int i = 0; i < 3; i++){
      float a = float(i) * 2.0943951 + 0.5;
      vec3 s = texture2D(uA, clamp(coord(base + vec2(cos(a), sin(a)) * 0.014, uScaleA, uPanA, depth), 0.001, 0.999)).rgb;
      glow += max(s - 0.5, 0.0);
    }
    col += glow * (0.30 / 3.0) * vec3(1.0, 0.86, 0.66);
  }

  // Warm light on the dissolve edge and on impact.
  col += vec3(1.0, 0.62, 0.30) * edge * 0.10;
  float fl = uFlash * (1.0 - smoothstep(0.0, 0.85, length(uv - vec2(0.5, 0.62))));
  col += vec3(1.0, 0.72, 0.40) * fl * 0.30;

  // Flicker + grain.
  col *= 1.0 + 0.014 * sin(uTime * 21.0) + 0.008 * sin(uTime * 47.0 + 1.7);
  float g = hash(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5;
  col += g * 0.032;

  gl_FragColor = vec4(col, 1.0);
}
`;

const PVERT = `
attribute vec2 aPos;
attribute float aSize;
attribute vec4 aCol;
uniform float uDpr;
varying vec4 vCol;
void main(){
  vCol = aCol;
  gl_Position = vec4(aPos.x * 2.0 - 1.0, 1.0 - aPos.y * 2.0, 0.0, 1.0);
  gl_PointSize = aSize * uDpr;
}
`;

const PFRAG = `
precision mediump float;
varying vec4 vCol;
void main(){
  float d = length(gl_PointCoord - 0.5) * 2.0;
  float a = exp(-d * d * 3.4) * (1.0 - smoothstep(0.8, 1.0, d));
  gl_FragColor = vCol * a;                // premultiplied: alpha 0 => additive spark
}
`;

interface Steam { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; grow: number; seed: number }
interface Spark { x: number; y: number; vx: number; vy: number; age: number; life: number; size: number; hot: number }

const MAX_STEAM = 36;
const MAX_SPARK = 120;
const STRIDE = 7;

/** One-off moments (film seconds) that fire while the film plays forward. */
const MOMENTS = [
  { t: 1.66, kind: "land" },   // the raw ball meets the steel
  { t: 2.47, kind: "press" },  // the smash press lands (punches through the transition)
  { t: 3.3, kind: "sear" },   // crust starts to sing
  { t: 4.8, kind: "stack" },   // a last puff as the burger is built
] as const;

const smooth = (a: number, b: number, x: number): number => {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};
const clamp01 = (x: number): number => Math.max(0, Math.min(1, x));

export class FilmGL {
  static supported(): boolean {
    try {
      const c = document.createElement("canvas");
      const gl = c.getContext("webgl");
      if (!gl) return false;
      const ok = !!gl.getParameter(gl.VERSION);
      gl.getExtension("WEBGL_lose_context")?.loseContext();
      return ok;
    } catch {
      return false;
    }
  }

  static create(canvas: HTMLCanvasElement): FilmGL | null {
    if (!FilmGL.supported()) return null;
    const gl = canvas.getContext("webgl", {
      alpha: false,
      antialias: false,
      depth: false,
      stencil: false,
      powerPreference: "high-performance",
    });
    if (!gl) return null;
    const film = new FilmGL(canvas, gl);
    return film.ready ? film : null;
  }

  ready = false;
  private canvas: HTMLCanvasElement;
  private gl: WebGLRenderingContext;
  private prog!: WebGLProgram;
  private pprog!: WebGLProgram;
  private quad!: WebGLBuffer;
  private pbuf!: WebGLBuffer;
  private u: Record<string, WebGLUniformLocation | null> = {};
  private pu: Record<string, WebGLUniformLocation | null> = {};
  private tex: WebGLTexture[] = [];
  private keys: ImageBitmap[] = [];
  private maxPoint = 64;

  private steam: Steam[] = [];
  private sparks: Spark[] = [];
  private lastNow = 0;
  private lastT = -1;
  private time = 0;
  private impactAt = -99;
  private flash = 0;
  private steamBoost = 0;
  private pdata = new Float32Array((MAX_STEAM + MAX_SPARK) * STRIDE);

  private constructor(canvas: HTMLCanvasElement, gl: WebGLRenderingContext) {
    this.canvas = canvas;
    this.gl = gl;
    canvas.addEventListener("webglcontextlost", (e) => {
      e.preventDefault();
      this.ready = false;
      this.tex = [];
    });
    canvas.addEventListener("webglcontextrestored", () => {
      this.ready = this.init();
      if (this.ready) this.uploadAll();
      this.lastNow = 0;
    });
    this.ready = this.init();
  }

  private compile(type: number, src: string): WebGLShader | null {
    const gl = this.gl;
    const s = gl.createShader(type);
    if (!s) return null;
    gl.shaderSource(s, src);
    gl.compileShader(s);
    return gl.getShaderParameter(s, gl.COMPILE_STATUS) ? s : null;
  }

  private link(v: string, f: string): WebGLProgram | null {
    const gl = this.gl;
    const vs = this.compile(gl.VERTEX_SHADER, v);
    const fs = this.compile(gl.FRAGMENT_SHADER, f);
    if (!vs || !fs) return null;
    const p = gl.createProgram();
    if (!p) return null;
    gl.attachShader(p, vs);
    gl.attachShader(p, fs);
    gl.linkProgram(p);
    return gl.getProgramParameter(p, gl.LINK_STATUS) ? p : null;
  }

  private init(): boolean {
    const gl = this.gl;
    const prog = this.link(VERT, FRAG);
    const pprog = this.link(PVERT, PFRAG);
    if (!prog || !pprog) return false;
    this.prog = prog;
    this.pprog = pprog;
    for (const n of ["uA", "uB", "uTr", "uBlur", "uRes", "uImg", "uScaleA", "uScaleB", "uPanA", "uPanB", "uCam", "uTime", "uHeat", "uFlash"]) {
      this.u[n] = gl.getUniformLocation(prog, n);
    }
    this.pu.uDpr = gl.getUniformLocation(pprog, "uDpr");
    const quad = gl.createBuffer();
    const pbuf = gl.createBuffer();
    if (!quad || !pbuf) return false;
    this.quad = quad;
    this.pbuf = pbuf;
    gl.bindBuffer(gl.ARRAY_BUFFER, quad);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const range = gl.getParameter(gl.ALIASED_POINT_SIZE_RANGE) as Float32Array | null;
    this.maxPoint = range && range[1] ? range[1] : 64;
    return true;
  }

  /** The eight key stills. They are uploaded to the GPU right away, so nothing uploads mid-play. */
  setKeys(bitmaps: ImageBitmap[]) {
    this.keys = bitmaps;
    this.tex.forEach((t) => this.gl.deleteTexture(t));
    this.tex = [];
    this.uploadAll();
  }

  /** Same as setKeys, but uploads one texture per task so no single long task blocks the page. */
  async setKeysAsync(bitmaps: ImageBitmap[]) {
    this.keys = bitmaps;
    this.tex.forEach((t) => this.gl.deleteTexture(t));
    this.tex = [];
    for (const bmp of bitmaps) {
      await new Promise<void>((r) => setTimeout(r, 0));
      this.uploadOne(bmp);
    }
  }

  private uploadOne(bmp: ImageBitmap) {
    const gl = this.gl;
    const t = gl.createTexture();
    if (!t) return;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, bmp);
    this.tex.push(t);
  }

  private uploadAll() {
    const gl = this.gl;
    this.tex = [];
    for (const bmp of this.keys) {
      const t = gl.createTexture();
      if (!t) continue;
      gl.bindTexture(gl.TEXTURE_2D, t);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, bmp);
      this.tex.push(t);
    }
  }

  /** Forget particles and moments (new run / back to the hero). */
  reset() {
    this.steam.length = 0;
    this.sparks.length = 0;
    this.lastT = -1;
    this.lastNow = 0;
    this.impactAt = -99;
    this.flash = 0;
    this.steamBoost = 0;
  }

  // --- particles -----------------------------------------------------------

  private spawnSteam(n: number, big = false) {
    for (let k = 0; k < n && this.steam.length < MAX_STEAM; k++) {
      const x = 0.5 + (Math.random() - 0.5) * (big ? 0.46 : 0.34);
      this.steam.push({
        x,
        y: 0.8 + Math.random() * 0.07,
        vx: (Math.random() - 0.5) * 0.02,
        vy: -(0.05 + Math.random() * 0.05) * (big ? 1.5 : 1),
        age: 0,
        life: 1.8 + Math.random() * 1.1,
        size: 80 + Math.random() * 60,
        grow: 70 + Math.random() * 60,
        seed: Math.random() * 6.28,
      });
    }
  }

  private spawnSparks(n: number, x: number, y: number, speed: number) {
    for (let k = 0; k < n && this.sparks.length < MAX_SPARK; k++) {
      const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4;
      const v = speed * (0.35 + Math.random() * 0.65);
      this.sparks.push({
        x: x + (Math.random() - 0.5) * 0.1,
        y,
        vx: Math.cos(a) * v,
        vy: Math.sin(a) * v,
        age: 0,
        life: 0.6 + Math.random() * 1.1,
        size: 2 + Math.random() * 3.2,
        hot: Math.random(),
      });
    }
  }

  private trigger(kind: (typeof MOMENTS)[number]["kind"]) {
    if (kind === "land") {
      this.spawnSteam(8, true);
      this.spawnSparks(16, 0.5, 0.72, 0.5);
      this.steamBoost = Math.max(this.steamBoost, 0.6);
    } else if (kind === "press") {
      this.impactAt = this.time;
      this.flash = 1;
      this.spawnSteam(14, true);
      this.spawnSparks(46, 0.5, 0.7, 0.85);
      this.steamBoost = 1.4;
    } else if (kind === "sear") {
      this.spawnSparks(20, 0.5, 0.72, 0.55);
      this.steamBoost = Math.max(this.steamBoost, 1);
    } else {
      this.spawnSteam(6);
      this.steamBoost = Math.max(this.steamBoost, 0.7);
    }
  }

  private step(dt: number, ft: number) {
    for (const m of MOMENTS) if (this.lastT < m.t && ft >= m.t) this.trigger(m.kind);
    this.lastT = ft;
    this.time += dt;
    this.flash = Math.max(0, this.flash - dt * 3.2);
    this.steamBoost = Math.max(0, this.steamBoost - dt * 0.45);

    const rate = 2.5 + (ft >= 2.35 ? 2.5 : 0) + this.steamBoost * 5;
    const spawn = rate * dt;
    const whole = Math.floor(spawn);
    this.spawnSteam(whole + (Math.random() < spawn - whole ? 1 : 0));
    if (ft >= 3.18 && ft < 4.7 && Math.random() < dt * 14) this.spawnSparks(1, 0.5, 0.74, 0.2);

    for (let i = this.steam.length - 1; i >= 0; i--) {
      const s = this.steam[i];
      s.age += dt;
      if (s.age >= s.life) { this.steam.splice(i, 1); continue; }
      s.x += (s.vx + Math.sin(s.age * 1.6 + s.seed) * 0.012) * dt;
      s.y += s.vy * dt;
      s.size += s.grow * dt;
    }
    for (let i = this.sparks.length - 1; i >= 0; i--) {
      const s = this.sparks[i];
      s.age += dt;
      if (s.age >= s.life) { this.sparks.splice(i, 1); continue; }
      s.vy += 0.95 * dt;
      s.x += s.vx * dt;
      s.y += s.vy * dt;
    }
  }

  private packParticles(steamFade: number): number {
    const d = this.pdata;
    let n = 0;
    const put = (x: number, y: number, size: number, r: number, g: number, b: number, a: number) => {
      const o = n * STRIDE;
      d[o] = x; d[o + 1] = y; d[o + 2] = Math.min(size, this.maxPoint);
      d[o + 3] = r; d[o + 4] = g; d[o + 5] = b; d[o + 6] = a;
      n++;
    };
    for (const s of this.steam) {
      const k = s.age / s.life;
      const a = Math.sin(Math.min(1, k) * Math.PI) * 0.075 * steamFade;
      put(s.x, s.y, s.size, 0.95 * a, 0.84 * a, 0.70 * a, a);
    }
    for (const s of this.sparks) {
      const k = 1 - s.age / s.life;
      const glow = k * k;
      put(s.x, s.y, s.size * (0.6 + 0.6 * k), 1.0 * glow, (0.55 + 0.3 * s.hot) * glow, 0.18 * glow, 0);
    }
    return n;
  }

  // --- camera --------------------------------------------------------------

  /** Slow push-in/pan for key `k` at film time `t`, continuous across its whole on-screen span. */
  private camera(k: number, t: number): { scale: number; x: number; y: number } {
    const c = CAMERA[k];
    const a = k === 0 ? 0 : KEY_STARTS[k] - TRANSITION / 2;
    const b = k === KEY_STARTS.length - 1 ? FILM_SECONDS : KEY_STARTS[k + 1] + TRANSITION / 2;
    let u = clamp01((t - a) / (b - a));
    if (k === KEY_STARTS.length - 1) u = 1 - Math.pow(1 - u, 3);   // settle softly onto the plate
    return { scale: c[0] + (c[1] - c[0]) * u, x: c[2] + (c[4] - c[2]) * u, y: c[3] + (c[5] - c[3]) * u };
  }

  // --- draw ----------------------------------------------------------------

  draw(fr: FilmFrame, dpr: number) {
    if (!this.ready || this.tex.length === 0) return;
    const gl = this.gl;
    if (gl.isContextLost()) return;

    const now = performance.now();
    let dt = 0;
    if (fr.live) {
      dt = this.lastNow ? Math.min(0.05, (now - this.lastNow) / 1000) : 0;
      this.lastNow = now;
    } else {
      this.lastNow = 0;
    }
    if (fr.live) this.step(dt, fr.t);
    else this.lastT = fr.t;

    const t = fr.t;
    const last = KEY_STARTS.length - 1;
    // Which two stills are on screen, and how far through the transition we are.
    // A stays on screen until its transition has finished (the window is centred on the next key's start).
    let a = 0;
    for (let k = 1; k <= last; k++) if (t >= KEY_STARTS[k] + TRANSITION / 2) a = k;
    let tr = 0;
    let b = a;
    if (a < last) {
      const raw = (t - (KEY_STARTS[a + 1] - TRANSITION / 2)) / TRANSITION;
      if (raw > 0) { tr = clamp01(raw); b = a + 1; }
    }
    // Ease the transition (soft in, soft out) so there is no snap at either end.
    const e = tr * tr * tr * (tr * (tr * 6 - 15) + 10);
    const camA = this.camera(a, t);
    const camB = this.camera(b, t);
    if (b !== a) {
      // Vertical slide: the old shot leaves in the scene's direction, the new one arrives from behind it.
      const dir = SLIDE_DIR[a] ?? 0;
      camA.y -= dir * SLIDE * e;
      camB.y += dir * SLIDE * (1 - e);
    }
    // Zoom-through: the old shot pushes in and away, the new shot settles in from slightly closer.
    const scaleA = camA.scale * (1 + 0.18 * e * e);
    const scaleB = camB.scale * (1 + 0.15 * (1 - e) * (1 - e));
    const blur = 0.05 * Math.sin(Math.PI * e);

    // Handheld drift + impact shake, easing to rest at the plate.
    const tm = this.time;
    const calm = 1 - smooth(0.9 * FILM_SECONDS, FILM_SECONDS, t);
    const since = tm - this.impactAt;
    const shake = since < 0.9 ? Math.exp(-since / 0.22) * 0.012 : 0;
    const camX = (0.0035 * (Math.sin(tm * 0.9) + 0.5 * Math.sin(tm * 2.3 + 1.3)) + shake * Math.sin(since * 41)) * calm;
    const camY = (0.003 * (Math.sin(tm * 1.1 + 0.4) + 0.5 * Math.sin(tm * 2.9)) + shake * Math.cos(since * 37)) * calm;

    const ta = this.tex[a];
    const tb = this.tex[b] ?? ta;
    const ref = this.keys[a];
    if (!ta || !ref) return;

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.disable(gl.BLEND);
    for (let i = 0; i < 4; i++) gl.disableVertexAttribArray(i);   // clear stale particle arrays
    gl.useProgram(this.prog);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.quad);
    const loc = gl.getAttribLocation(this.prog, "aP");
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    gl.activeTexture(gl.TEXTURE0);
    gl.bindTexture(gl.TEXTURE_2D, ta);
    gl.activeTexture(gl.TEXTURE1);
    gl.bindTexture(gl.TEXTURE_2D, tb);
    gl.uniform1i(this.u.uA, 0);
    gl.uniform1i(this.u.uB, 1);
    gl.uniform1f(this.u.uTr, tr > 0 ? e : 0);
    gl.uniform1f(this.u.uBlur, blur);
    gl.uniform2f(this.u.uRes, this.canvas.width, this.canvas.height);
    gl.uniform2f(this.u.uImg, ref.width, ref.height);
    gl.uniform1f(this.u.uScaleA, scaleA);
    gl.uniform1f(this.u.uScaleB, scaleB);
    gl.uniform2f(this.u.uPanA, camA.x, camA.y);
    gl.uniform2f(this.u.uPanB, camB.x, camB.y);
    gl.uniform2f(this.u.uCam, camX, camY);
    gl.uniform1f(this.u.uTime, tm);
    gl.uniform1f(this.u.uHeat, 0.55 + 0.45 * calm);
    gl.uniform1f(this.u.uFlash, this.flash);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Particles on top. Steam thins out as the plate lands so the burger stays fully legible.
    const count = this.packParticles(0.18 + 0.82 * calm);
    if (count > 0) {
      gl.enable(gl.BLEND);
      gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
      gl.useProgram(this.pprog);
      gl.bindBuffer(gl.ARRAY_BUFFER, this.pbuf);
      gl.bufferData(gl.ARRAY_BUFFER, this.pdata.subarray(0, count * STRIDE), gl.DYNAMIC_DRAW);
      const bytes = STRIDE * 4;
      const aPos = gl.getAttribLocation(this.pprog, "aPos");
      const aSize = gl.getAttribLocation(this.pprog, "aSize");
      const aCol = gl.getAttribLocation(this.pprog, "aCol");
      gl.enableVertexAttribArray(aPos);
      gl.vertexAttribPointer(aPos, 2, gl.FLOAT, false, bytes, 0);
      gl.enableVertexAttribArray(aSize);
      gl.vertexAttribPointer(aSize, 1, gl.FLOAT, false, bytes, 8);
      gl.enableVertexAttribArray(aCol);
      gl.vertexAttribPointer(aCol, 4, gl.FLOAT, false, bytes, 12);
      gl.uniform1f(this.pu.uDpr, dpr);
      gl.drawArrays(gl.POINTS, 0, count);
      gl.disable(gl.BLEND);
      gl.disableVertexAttribArray(aPos);
      gl.disableVertexAttribArray(aSize);
      gl.disableVertexAttribArray(aCol);
    }
  }
}
