/* Yükleme ekranının arkasındaki noktalı ışık efekti (WebGL).
 * Yarım ton (halftone) bal peteği nokta ızgarası; ışık kıvrık bir yüzeye düşüyormuş gibi gezer.
 * Yavaş cihazda kendiliğinden kare hızını ve çözünürlüğü düşürür. WebGL yoksa hiçbir şey çizmez. */

const VS = 'attribute vec2 p;void main(){gl_Position=vec4(p,0.,1.);}'

const FS = `
precision highp float;
uniform vec2 uRes; uniform float uDpr, uTime, uIntro, uResolve, uSp;
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vnoise(vec2 p){ vec2 i = floor(p), f = fract(p); vec2 u = f * f * (3. - 2. * f);
  return mix(mix(h21(i), h21(i + vec2(1, 0)), u.x), mix(h21(i + vec2(0, 1)), h21(i + vec2(1, 1)), u.x), u.y); }
float fbm(vec2 p){ float v = 0., a = .5; for (int k = 0; k < 3; k++){ v += a * vnoise(p); p = p * 2.03 + 17.1; a *= .5; } return v; }
float light(vec2 uv, float t){
  vec2 p = uv * .9;
  float n = fbm(p * .75 + vec2(t * .03, -t * .025));
  float ang = .85 + .5 * sin(t * .07);
  float s = dot(p, vec2(cos(ang), sin(ang))) * 1.15 + 1.1 * n - t * .14;
  float band = .5 + .5 * sin(s * 3.14159);
  return smoothstep(.3, .97, band) * (.55 + .45 * smoothstep(.2, .8, band));
}
void main(){
  vec2 px = gl_FragCoord.xy / uDpr; px.y = uRes.y - px.y;
  float t = uTime;
  vec2 q = px + vec2(3.2 * sin(px.y * .017 + t * .55) + 2. * sin((px.x + px.y) * .011 - t * .4), 2.6 * cos(px.x * .015 - t * .5));
  float sp = uSp, rh = sp * .8660254;
  float j0 = floor(q.y / rh);
  vec2 bij = vec2(0.); float bd = 1e9;
  for (int k = 0; k < 2; k++){
    float j = j0 + float(k); float off = mod(j, 2.) * .5;
    float i = floor(q.x / sp - off + .5);
    vec2 c = vec2((i + off) * sp, j * rh);
    float d = length(q - c);
    if (d < bd){ bd = d; bij = vec2(i, j); }
  }
  float off0 = mod(bij.y, 2.) * .5;
  vec2 uv = vec2((bij.x + off0) * sp, bij.y * rh) / uRes.y;
  float L = light(uv, t);
  float tri = mod(bij.x + bij.y * 2., 3.);
  vec3 tint = tri < .5 ? vec3(.95, .955, .965) : (tri < 1.5 ? vec3(.87, .885, .91) : vec3(.79, .81, .85));
  float rnd = h21(bij + 3.7);
  float vis = uIntro;
  if (uResolve >= 0.) vis *= clamp(1. - (uResolve - rnd * .55) / .3, 0., 1.);
  float r = sp * .5 * mix(.34, .66, L) * (.92 + .16 * rnd);
  float m = 1. - smoothstep(r - .75, r + .75, bd);
  float e = min(min(px.x, uRes.x - px.x), min(px.y, uRes.y - px.y)) / (min(uRes.x, uRes.y) * .14);
  float vig = .45 + .55 * smoothstep(0., 1., e);
  vec3 col = vec3(.114, .114, .122) + vec3(.07) * L * vig * uIntro;
  col += tint * .8 * m * (.2 + .8 * L) * vig * vis;
  gl_FragColor = vec4(col, 1.);
}`

export interface DotField {
  /** Veriler geldi: noktalar tek tek sönmeye başlar. */
  resolve(): void
  /** Animasyonu durdurur ve WebGL kaynaklarını bırakır. */
  destroy(): void
}

export function createDotField(canvas: HTMLCanvasElement, reduceMotion: boolean): DotField | null {
  const gl = canvas.getContext('webgl', { antialias: false, premultipliedAlpha: false })
  if (!gl) return null
  const compile = (type: number, src: string) => {
    const s = gl.createShader(type)!
    gl.shaderSource(s, src); gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) throw new Error(gl.getShaderInfoLog(s) || 'shader')
    return s
  }
  let prog: WebGLProgram
  try {
    prog = gl.createProgram()!
    gl.attachShader(prog, compile(gl.VERTEX_SHADER, VS)); gl.attachShader(prog, compile(gl.FRAGMENT_SHADER, FS)); gl.linkProgram(prog)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) throw new Error(gl.getProgramInfoLog(prog) || 'link')
  } catch { return null }
  gl.useProgram(prog)
  const buf = gl.createBuffer()
  gl.bindBuffer(gl.ARRAY_BUFFER, buf)
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
  const loc = gl.getAttribLocation(prog, 'p')
  gl.enableVertexAttribArray(loc); gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0)
  const U = Object.fromEntries(['uRes', 'uDpr', 'uTime', 'uIntro', 'uResolve', 'uSp'].map(n => [n, gl.getUniformLocation(prog, n)]))

  // Kalite: zayıf cihaz baştan hafif başlar; ilk karelerde hız ölçülür, gerekirse düşürülür
  const nav = navigator as Navigator & { deviceMemory?: number }
  const weak = (nav.hardwareConcurrency || 8) <= 4 || (nav.deviceMemory || 8) <= 4
  let scale = weak ? .75 : 1, frameGap = weak ? 32 : 0
  let W = 0, H = 0, dpr = 1, raf = 0, lastDraw = 0, resolveAt = 0
  const samples: number[] = []
  const t0 = performance.now()

  const measure = () => {
    dpr = Math.min(window.devicePixelRatio || 1, 1.5) * scale
    W = window.innerWidth; H = window.innerHeight
    canvas.width = Math.round(W * dpr); canvas.height = Math.round(H * dpr)
    gl.viewport(0, 0, canvas.width, canvas.height)
  }
  const draw = (now: number) => {
    const t = (now - t0) / 1000
    gl.uniform2f(U.uRes, W, H); gl.uniform1f(U.uDpr, dpr); gl.uniform1f(U.uTime, t + 4)
    gl.uniform1f(U.uIntro, reduceMotion ? 1 : Math.min(t / 1.4, 1))
    gl.uniform1f(U.uResolve, resolveAt ? (now - resolveAt) / 1000 : -1)
    gl.uniform1f(U.uSp, W < 650 ? 5.5 : 6.5)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }
  const loop = (now: number) => {
    const gap = now - lastDraw
    if (gap >= frameGap) {
      if (lastDraw && samples.length < 90) {
        samples.push(gap)
        if (samples.length === 90) {
          const sorted = samples.slice(30).sort((a, b) => a - b), med = sorted[sorted.length >> 1]
          if (med > 40 && scale > .6) { scale = .6; frameGap = 32; measure() }
          else if (med > 22) frameGap = 32
        }
      }
      lastDraw = now; draw(now)
    }
    raf = requestAnimationFrame(loop)
  }
  const onResize = () => { measure(); if (reduceMotion) draw(t0 + 2500) }

  measure()
  window.addEventListener('resize', onResize)
  if (reduceMotion) draw(t0 + 2500); else raf = requestAnimationFrame(loop)

  return {
    resolve() { if (!resolveAt) resolveAt = performance.now() },
    destroy() {
      cancelAnimationFrame(raf)
      window.removeEventListener('resize', onResize)
      gl.deleteBuffer(buf); gl.deleteProgram(prog)
      gl.getExtension('WEBGL_lose_context')?.loseContext()
    },
  }
}
