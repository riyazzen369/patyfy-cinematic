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

export interface FilmFrame {
  /** Float frame position, 0 .. count-1. */
  f: number;
  /** Overall progress, 0 .. 1 (drives how still the camera gets at the plate). */
  p: number;
  /** Push-in zoom applied on top of the stills. */
  scale: number;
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
uniform float uMix;
uniform vec2 uRes;
uniform vec2 uImg;
uniform float uScale;
uniform vec2 uCam;
uniform float uTime;
uniform float uHeat;
uniform float uFlash;
uniform float uCalm;

float hash(vec2 p){ return fract(sin(dot(p, vec2(12.9898, 78.233))) * 43758.5453); }

vec3 pick(vec2 t){
  vec3 a = texture2D(uA, t).rgb;
  vec3 b = texture2D(uB, t).rgb;
  return mix(a, b, uMix);
}

void main(){
  vec2 uv = vec2(vUv.x, 1.0 - vUv.y);                 // top-left origin
  float r = max(uRes.x / uImg.x, uRes.y / uImg.y);     // object-fit: cover
  vec2 shown = uRes / (uImg * r);
  vec2 start = vec2((1.0 - shown.x) * 0.5, (1.0 - shown.y) * 0.48);
  vec2 t = start + uv * shown;

  vec2 focus = vec2(0.5, 0.48);
  t = focus + (t - focus) / uScale;                    // push-in

  // Cheap depth guess: the middle of the frame is nearer than the edges, so the
  // camera drift slides the subject against its surroundings (parallax).
  float depth = 1.0 - smoothstep(0.0, 0.8, length((uv - vec2(0.5, 0.58)) * vec2(1.0, 0.72)));
  t += uCam * (depth - 0.45);

  // Heat shimmer over the griddle / steam zone.
  float zone = exp(-pow((uv.y - 0.68) / 0.24, 2.0));
  t.x += sin(uv.y * 40.0 + uTime * 6.0 + sin(uv.x * 9.0 + uTime)) * 0.0016 * uHeat * zone;
  t.y += cos(uv.x * 32.0 + uTime * 5.0) * 0.0009 * uHeat * zone;

  t = clamp(t, 0.001, 0.999);
  vec3 col = pick(t);

  // Bloom: soft glow from the brightest highlights (a ring of 6 taps).
  vec3 glow = vec3(0.0);
  float rad = 0.014;
  for (int i = 0; i < 6; i++){
    float a = float(i) * 1.0471976;
    vec3 s = pick(clamp(t + vec2(cos(a), sin(a)) * rad, 0.001, 0.999));
    glow += max(s - 0.5, 0.0);
  }
  col += glow * (0.30 / 6.0) * vec3(1.0, 0.86, 0.66);

  // Warm light flash on impact, strongest near the press.
  float fl = uFlash * (1.0 - smoothstep(0.0, 0.85, length(uv - vec2(0.5, 0.62))));
  col += vec3(1.0, 0.72, 0.40) * fl * 0.30;

  // Flicker + grain.
  col *= 1.0 + 0.014 * sin(uTime * 21.0) + 0.008 * sin(uTime * 47.0 + 1.7);
  float n = hash(gl_FragCoord.xy + fract(uTime) * 91.0) - 0.5;
  col += n * 0.032;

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

/** Frame positions that trigger a one-off moment while the film plays forward. */
const MOMENTS = [
  { f: 10, kind: "land" },   // the ball meets the steel
  { f: 15, kind: "press" },  // the smash press lands
  { f: 19, kind: "sear" },   // crust starts to sing
  { f: 29, kind: "stack" },  // a last puff as the burger is built
] as const;

export class FilmGL {
  static supported(): boolean {
    try {
      const c = document.createElement("canvas");
      const gl = c.getContext("webgl");
      if (!gl) return false;
      const ok = !!(gl.getParameter(gl.VERSION));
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
  private tex = new Map<number, WebGLTexture>();
  private bitmaps: ImageBitmap[] = [];
  private maxPoint = 64;

  private steam: Steam[] = [];
  private sparks: Spark[] = [];
  private lastNow = 0;
  private lastF = -1;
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
      this.tex.clear();
    });
    canvas.addEventListener("webglcontextrestored", () => {
      this.ready = this.init();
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
    for (const n of ["uA", "uB", "uMix", "uRes", "uImg", "uScale", "uCam", "uTime", "uHeat", "uFlash", "uCalm"]) {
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

  setFrames(bitmaps: ImageBitmap[]) {
    this.bitmaps = bitmaps;
    this.tex.forEach((t) => this.gl.deleteTexture(t));
    this.tex.clear();
  }

  /** Forget particles and moments (new run / back to the hero). */
  reset() {
    this.steam.length = 0;
    this.sparks.length = 0;
    this.lastF = -1;
    this.lastNow = 0;
    this.impactAt = -99;
    this.flash = 0;
    this.steamBoost = 0;
  }

  private texture(i: number): WebGLTexture | null {
    const gl = this.gl;
    const hit = this.tex.get(i);
    if (hit) return hit;
    const bmp = this.bitmaps[i];
    if (!bmp) return null;
    const t = gl.createTexture();
    if (!t) return null;
    gl.bindTexture(gl.TEXTURE_2D, t);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
    gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGB, gl.RGB, gl.UNSIGNED_BYTE, bmp);
    this.tex.set(i, t);
    return t;
  }

  /** Upload a window of textures around the playhead, drop the rest (keeps GPU memory small). */
  private keep(center: number) {
    const lo = center - 1;
    const hi = center + 3;
    for (let i = lo; i <= hi; i++) if (i >= 0 && i < this.bitmaps.length) this.texture(i);
    this.tex.forEach((t, i) => {
      if (i < lo - 1 || i > hi + 1) {
        this.gl.deleteTexture(t);
        this.tex.delete(i);
      }
    });
  }

  /** Upload the first frames and draw once so the first real frame is instant. */
  prime() {
    this.keep(0);
  }

  // --- particles -----------------------------------------------------------

  private spawnSteam(n: number, big = false) {
    for (let k = 0; k < n && this.steam.length < MAX_STEAM; k++) {
      const x = 0.5 + (Math.random() - 0.5) * (big ? 0.46 : 0.34);
      this.steam.push({
        x,
        y: 0.80 + Math.random() * 0.07,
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

  private step(dt: number, f: number) {
    // One-off moments while playing forward.
    for (const m of MOMENTS) if (this.lastF < m.f && f >= m.f) this.trigger(m.kind);
    this.lastF = f;
    this.time += dt;
    this.flash = Math.max(0, this.flash - dt * 3.2);
    this.steamBoost = Math.max(0, this.steamBoost - dt * 0.45);

    // Steam: continuous, thicker after the press.
    const rate = 2.5 + (f >= 14 ? 2.5 : 0) + this.steamBoost * 5;
    const spawn = rate * dt;
    const whole = Math.floor(spawn);
    this.spawnSteam(whole + (Math.random() < spawn - whole ? 1 : 0));
    // Embers while the crust cooks.
    if (f >= 19 && f < 31 && Math.random() < dt * 14) this.spawnSparks(1, 0.5, 0.74, 0.2);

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
      const a = Math.sin(Math.min(1, k) * Math.PI) * 0.075 * steamFade;   // faint haze, fades in and out
      put(s.x, s.y, s.size, 0.95 * a, 0.84 * a, 0.70 * a, a);
    }
    for (const s of this.sparks) {
      const k = 1 - s.age / s.life;
      const glow = k * k;
      put(s.x, s.y, s.size * (0.6 + 0.6 * k), 1.0 * glow, (0.55 + 0.3 * s.hot) * glow, 0.18 * glow, 0);
    }
    return n;
  }

  // --- draw ----------------------------------------------------------------

  draw(fr: FilmFrame, dpr: number) {
    if (!this.ready || this.bitmaps.length === 0) return;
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
    if (fr.live) this.step(dt, fr.f);
    else this.lastF = fr.f;

    const n = this.bitmaps.length;
    const i = Math.min(n - 1, Math.max(0, Math.floor(fr.f)));
    const frac = fr.f - i;
    this.keep(i);
    const ta = this.texture(i);
    const tb = this.texture(Math.min(n - 1, i + 1)) ?? ta;
    if (!ta || !tb) return;

    // Camera: handheld drift + slow dolly + impact shake, all easing to rest at the plate.
    const t = this.time;
    const calm = 1 - smooth(0.88, 1, fr.p);
    const since = t - this.impactAt;
    const shake = since < 0.9 ? Math.exp(-since / 0.22) * 0.012 : 0;
    const camX = (0.0035 * (Math.sin(t * 0.9) + 0.5 * Math.sin(t * 2.3 + 1.3)) + 0.02 * (fr.p - 0.5) + shake * Math.sin(since * 41)) * calm;
    const camY = (0.003 * (Math.sin(t * 1.1 + 0.4) + 0.5 * Math.sin(t * 2.9)) + shake * Math.cos(since * 37)) * calm;

    gl.viewport(0, 0, this.canvas.width, this.canvas.height);
    gl.disable(gl.BLEND);
    for (let a = 0; a < 4; a++) gl.disableVertexAttribArray(a);   // clear stale particle arrays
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
    gl.uniform1f(this.u.uMix, frac);              // linear crossfade: no stall at frame boundaries
    gl.uniform2f(this.u.uRes, this.canvas.width, this.canvas.height);
    const ref = this.bitmaps[i];
    gl.uniform2f(this.u.uImg, ref.width, ref.height);
    gl.uniform1f(this.u.uScale, fr.scale);
    gl.uniform2f(this.u.uCam, camX, camY);
    gl.uniform1f(this.u.uTime, t);
    gl.uniform1f(this.u.uHeat, 0.55 + 0.45 * calm);
    gl.uniform1f(this.u.uFlash, this.flash);
    gl.uniform1f(this.u.uCalm, calm);
    gl.drawArrays(gl.TRIANGLES, 0, 3);

    // Particles on top.
    // Steam thins out as the plate lands so the burger stays fully legible.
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

function smooth(a: number, b: number, x: number): number {
  const t = Math.max(0, Math.min(1, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
}
