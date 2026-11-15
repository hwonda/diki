'use client';

import { useEffect, useRef } from 'react';

const LADDER_CHARS = ' .·:-=+*%#@';
const CELL_WIDE = 12;
const CELL_NARROW = 10;
const CELL_ASPECT = 0.72;
const MAX_COLS = 140;
const MAX_ROWS = 80;
const FPS = 24;
const STILL_TIME = 120;
const TRAIL_COUNT = 16;
const TRAIL_EVERY = 0.06;
const RIPPLE_COUNT = 6;
const CALM_COUNT = 6;
const POINTER_IDLE = 0.9;
const CALM_CAP = '0.6';
const ALPHA = { light: [0.1, 0.44], dark: [0.08, 0.42] };
const FONT_FAMILY = 'ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

const VERTEX = `#version 300 es
in vec2 aPos;
void main() { gl_Position = vec4(aPos, 0.0, 1.0); }`;

// 1단계: 글자 칸마다 밀도(r), 마우스로 밝아진 정도(g), 반짝임용 난수(b)를 계산한다
const FIELD = `#version 300 es
precision highp float;
uniform vec2 uView;
uniform vec2 uCell;
uniform float uTime;
uniform int uDark;
uniform vec3 uPointer;
uniform vec4 uTrail[${ TRAIL_COUNT }];
uniform vec4 uRipple[${ RIPPLE_COUNT }];
uniform vec4 uCalm[${ CALM_COUNT }];
uniform int uCalmCount;
out vec4 outColor;

float hash(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  float a = mix(mix(hash(i), hash(i + vec3(1, 0, 0)), f.x), mix(hash(i + vec3(0, 1, 0)), hash(i + vec3(1, 1, 0)), f.x), f.y);
  float b = mix(mix(hash(i + vec3(0, 0, 1)), hash(i + vec3(1, 0, 1)), f.x), mix(hash(i + vec3(0, 1, 1)), hash(i + vec3(1, 1, 1)), f.x), f.y);
  return mix(a, b, f.z);
}
float fbm(vec3 p, int octaves) {
  float amp = 0.5;
  float sum = 0.0;
  float total = 0.0;
  for (int i = 0; i < octaves; i++) {
    sum += amp * noise(p);
    total += amp;
    p = p * 2.03 + vec3(1.7, 9.2, 3.1);
    amp *= 0.5;
  }
  return sum / total;
}
// 밝은 화면: 좌표를 두 번 비튼 구름
float nebula(vec2 uv, float t) {
  vec3 p = vec3(uv * 1.5, t * 0.6);
  vec2 q = vec2(fbm(p + vec3(0.0, 0.0, t), 3), fbm(p + vec3(5.2, 1.3, -t), 3));
  vec3 warped = p + vec3(3.2 * q, 0.0);
  vec2 r = vec2(fbm(warped + vec3(1.7, 9.2, t * 1.4), 3), fbm(warped + vec3(8.3, 2.8, -t), 3));
  return smoothstep(0.2, 0.82, fbm(p + vec3(2.8 * r, 0.0), 4));
}
// 어두운 화면: 안개 속을 지나가며 쌓인 밀도
float fog(vec2 uv, float t) {
  vec3 origin = vec3(uv * 2.5, 0.0);
  vec3 dir = normalize(vec3(0.14, 0.06, 1.0));
  float through = 1.0;
  for (int i = 0; i < 9; i++) {
    vec3 q = origin + dir * (0.35 + float(i) * 0.42) + vec3(t * 1.1, t * 0.35, t * 0.5);
    float d = max(fbm(q, 3) - 0.36, 0.0) * 2.6 * mix(1.15, 0.7, smoothstep(0.0, 1.0, uv.y));
    if (d > 0.0) through *= exp(-d * 0.42);
  }
  return 1.0 - through;
}
void main() {
  vec2 cell = floor(gl_FragCoord.xy);
  vec2 c = (cell + 0.5) * uCell;
  vec2 push = vec2(0.0);
  float lift = 0.0;

  // 마우스 둘레: 무늬가 밀려나고 밝아진다
  vec2 fromPointer = c - uPointer.xy;
  float near = exp(-dot(fromPointer, fromPointer) / 12100.0) * uPointer.z;
  push += normalize(fromPointer + 1e-4) * near * 34.0;
  lift += near * 0.5;

  // 지나간 자리마다 고리가 퍼지며 사라진다
  for (int i = 0; i < ${ TRAIL_COUNT }; i++) {
    vec4 tr = uTrail[i];
    if (tr.w <= 0.0) continue;
    float dist = length(c - tr.xy);
    float radius = 14.0 + tr.z * 150.0;
    float band = exp(-pow((dist - radius) / 20.0, 2.0)) * exp(-tr.z / 0.75);
    lift += band * 0.42;
    push += normalize(c - tr.xy + 1e-4) * band * 8.0;
  }

  // 누르면 큰 동심원이 퍼진다
  for (int i = 0; i < ${ RIPPLE_COUNT }; i++) {
    vec4 rp = uRipple[i];
    if (rp.w <= 0.0) continue;
    float dist = length(c - rp.xy);
    float radius = rp.z * 380.0;
    float width = 26.0 + rp.z * 12.0;
    float band = exp(-pow((dist - radius) / width, 2.0)) * exp(-rp.z / 1.5);
    float inner = exp(-pow((dist - radius * 0.62) / (width * 0.8), 2.0)) * exp(-rp.z / 0.9) * 0.45;
    lift += (band + inner) * 0.85;
    push += normalize(c - rp.xy + 1e-4) * band * 14.0;
  }

  vec2 uv = (c - push) / uView.y;
  float t = uTime * 3.2 * (uDark == 1 ? 0.022 : 0.028);
  float density = uDark == 1 ? fog(uv, t) : nebula(uv, t);

  // 글이 있는 영역과 그 둘레는 잔잔하게: 마우스를 가져가도 굵은 글자가 나오지 않는다
  float calm = 1.0;
  for (int i = 0; i < ${ CALM_COUNT }; i++) {
    if (i >= uCalmCount) break;
    vec4 box = uCalm[i];
    vec2 outside = max(max(box.xy - c, c - box.zw), 0.0);
    calm = min(calm, mix(0.1, 1.0, smoothstep(0.0, 110.0, length(outside))));
  }
  density *= calm;
  lift *= mix(0.35, 1.0, calm);
  // 잔잔한 구역 안에서는 밀도와 밝기의 합에 상한을 둬서 굵은 글자(% # @) 단계까지 올라가지 못하게 한다
  float cap = mix(${ CALM_CAP }, 1.0, calm);
  density = min(density, cap);
  lift = min(lift, max(cap - density, 0.0));

  // 칸마다 고정된 난수를 7초에 한 번 바꾼다
  float sparkle = fract(sin(dot(cell + floor(uTime / 7.0) * 17.0, vec2(127.1, 311.7))) * 43758.5453);
  outColor = vec4(clamp(density, 0.0, 1.0), clamp(lift, 0.0, 1.0), sparkle, 1.0);
}`;

// 2단계: 칸의 값에 맞는 글자를 글자판에서 골라 찍는다
const DRAW = `#version 300 es
precision highp float;
uniform sampler2D uField;
uniform sampler2D uAtlas;
uniform vec2 uCellPx;
uniform ivec2 uGrid;
uniform float uLevels;
uniform vec3 uTones[3];
uniform vec3 uHighlight;
uniform vec2 uAlpha;
out vec4 outColor;
void main() {
  vec2 f = gl_FragCoord.xy;
  ivec2 cell = min(ivec2(floor(f / uCellPx)), uGrid - 1);
  vec4 field = texelFetch(uField, cell, 0);
  float density = clamp(field.r + field.g, 0.0, 1.0);
  float level = floor(pow(density, 1.2) * (uLevels - 1.0) + 0.5);
  if (level < 0.5) { outColor = vec4(0.0); return; }
  vec2 local = fract(f / uCellPx);
  float glyph = texture(uAtlas, vec2((level + local.x) / uLevels, 1.0 - local.y)).r;
  bool crest = field.r > 0.8 && field.b > 0.88;
  if (crest) {
    float alpha = clamp(glyph * mix(uAlpha.x, uAlpha.y, density) * 1.25, 0.0, 1.0);
    outColor = vec4(uHighlight * alpha, alpha);
    return;
  }
  // 옅은 곳부터 gray5 → gray4 → gray3, 마우스가 닿은 곳은 gray3
  vec3 tone = mix(uTones[0], uTones[1], smoothstep(0.2, 0.55, field.r));
  tone = mix(tone, uTones[2], smoothstep(0.55, 0.9, field.r));
  tone = mix(tone, uTones[2], clamp(field.g * 4.0, 0.0, 1.0));
  outColor = vec4(tone * glyph, glyph);
}`;

// 글자를 가로로 늘어놓은 글자판. 검은 바탕에 흰 글자로 그려 글자 모양이 또렷하게 찍히게 한다
function drawGlyphs(cellW: number, cellH: number, fontPx: number, chars: string[]) {
  const canvas = document.createElement('canvas');
  canvas.width = cellW * chars.length;
  canvas.height = cellH;
  const ctx = canvas.getContext('2d', { willReadFrequently: true });
  if (!ctx) return null;
  ctx.fillStyle = '#000';
  ctx.fillRect(0, 0, canvas.width, canvas.height);
  ctx.font = `${ fontPx }px ${ FONT_FAMILY }`;
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillStyle = '#fff';
  chars.forEach((ch, i) => ctx.fillText(ch, cellW * (i + 0.5), cellH * 0.54));
  return { canvas, ctx };
}

// 이 기기 글꼴에서 잉크가 적은 글자부터 많은 글자 순으로 줄 세운다
function measureLadder(): string[] {
  const chars = Array.from(LADDER_CHARS);
  const sheet = drawGlyphs(24, 32, 26, chars);
  if (!sheet) return chars;
  const inked = chars.map((ch, i) => {
    const data = sheet.ctx.getImageData(24 * i, 0, 24, 32).data;
    let ink = 0;
    for (let k = 0; k < data.length; k += 4) ink += data[k];
    return { ch, ink };
  });
  return [' ', ...inked.filter((item) => item.ch !== ' ').sort((a, b) => a.ink - b.ink).map((item) => item.ch)];
}

function readColor(name: string): [number, number, number] {
  const probe = document.createElement('span');
  probe.style.color = `var(${ name })`;
  probe.style.position = 'absolute';
  document.body.append(probe);
  const parts = getComputedStyle(probe).color.match(/[\d.]+/g) ?? ['0', '0', '0'];
  probe.remove();
  return [Number(parts[0]) / 255, Number(parts[1]) / 255, Number(parts[2]) / 255];
}

// 글자로 그린 흐르는 구름 배경. 마우스 둘레는 밀려나며 밝아지고, 지나간 자리에는 고리가 퍼지며, 누르면 큰 동심원이 퍼진다
export default function AsciiBackground() {
  const ref = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const gl = canvas.getContext('webgl2', { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, stencil: false, powerPreference: 'low-power' });
    if (!gl) return;

    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type);
      if (!shader) return null;
      gl.shaderSource(shader, source);
      gl.compileShader(shader);
      return gl.getShaderParameter(shader, gl.COMPILE_STATUS) ? shader : null;
    };
    const build = (fragment: string) => {
      const program = gl.createProgram();
      const vs = compile(gl.VERTEX_SHADER, VERTEX);
      const fs = compile(gl.FRAGMENT_SHADER, fragment);
      if (!program || !vs || !fs) return null;
      gl.attachShader(program, vs);
      gl.attachShader(program, fs);
      gl.bindAttribLocation(program, 0, 'aPos');
      gl.linkProgram(program);
      return gl.getProgramParameter(program, gl.LINK_STATUS) ? program : null;
    };
    const fieldProgram = build(FIELD);
    const drawProgram = build(DRAW);
    if (!fieldProgram || !drawProgram) return;
    const fieldAt = (name: string) => gl.getUniformLocation(fieldProgram, name);
    const drawAt = (name: string) => gl.getUniformLocation(drawProgram, name);

    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);

    const fieldTexture = gl.createTexture();
    const atlasTexture = gl.createTexture();
    const frameBuffer = gl.createFramebuffer();
    const ladder = measureLadder();
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    let width = 0;
    let height = 0;
    let cols = 0;
    let rows = 0;
    let dark = false;
    let tones = new Float32Array(9);
    let highlight = readColor('--primary');
    let stopped = false;
    let frame = 0;
    let lastFrame = -1e9;
    const startedAt = performance.now();
    const seconds = () => (performance.now() - startedAt) / 1000;
    const pointer = { x: -1e4, y: -1e4, at: -1e9 };
    const trail: { x: number; y: number; t: number }[] = [];
    const ripples: { x: number; y: number; t: number }[] = [];
    let lastTrailAt = -1e9;
    const trailData = new Float32Array(4 * TRAIL_COUNT);
    const rippleData = new Float32Array(4 * RIPPLE_COUNT);
    const calmData = new Float32Array(4 * CALM_COUNT);

    const readTheme = () => {
      dark = document.documentElement.classList.contains('dark');
      tones = new Float32Array([...readColor('--gray5'), ...readColor('--gray4'), ...readColor('--gray3')]);
      highlight = readColor('--primary');
    };

    const setSampling = (filter: number) => {
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, filter);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
      gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    };

    const resize = () => {
      width = window.innerWidth;
      height = window.innerHeight;
      const ratio = Math.min(window.devicePixelRatio || 1, 2);
      const cell = width >= 768 ? CELL_WIDE : CELL_NARROW;
      cols = Math.max(8, Math.min(MAX_COLS, Math.floor(width / (cell * CELL_ASPECT))));
      rows = Math.max(8, Math.min(MAX_ROWS, Math.floor(height / cell)));
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);

      gl.bindTexture(gl.TEXTURE_2D, fieldTexture);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA8, cols, rows, 0, gl.RGBA, gl.UNSIGNED_BYTE, null);
      setSampling(gl.NEAREST);
      gl.bindFramebuffer(gl.FRAMEBUFFER, frameBuffer);
      gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, fieldTexture, 0);
      gl.bindFramebuffer(gl.FRAMEBUFFER, null);

      const glyphW = Math.max(4, Math.round((width / cols) * ratio));
      const glyphH = Math.max(4, Math.round((height / rows) * ratio));
      const sheet = drawGlyphs(glyphW, glyphH, Math.round((height / rows) * ratio * 0.86), ladder);
      if (!sheet) return;
      gl.bindTexture(gl.TEXTURE_2D, atlasTexture);
      gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.R8, gl.RED, gl.UNSIGNED_BYTE, sheet.canvas);
      setSampling(gl.LINEAR);
    };

    // data-ascii-calm 이 붙은 영역 위는 무늬를 옅게 한다
    const readCalm = () => {
      const boxes = Array.from(document.querySelectorAll('[data-ascii-calm]')).slice(0, CALM_COUNT).map((el) => el.getBoundingClientRect());
      calmData.fill(0);
      boxes.forEach((box, i) => calmData.set([box.left, height - box.bottom, box.right, height - box.top], 4 * i));
      return boxes.length;
    };

    const render = (time: number) => {
      if (stopped) return;
      const calmCount = readCalm();
      gl.bindFramebuffer(gl.FRAMEBUFFER, frameBuffer);
      gl.viewport(0, 0, cols, rows);
      gl.useProgram(fieldProgram);
      gl.uniform2f(fieldAt('uView'), width, height);
      gl.uniform2f(fieldAt('uCell'), width / cols, height / rows);
      gl.uniform1f(fieldAt('uTime'), time);
      gl.uniform1i(fieldAt('uDark'), dark ? 1 : 0);
      gl.uniform3f(fieldAt('uPointer'), pointer.x, height - pointer.y, Math.exp(-Math.max(0, time - pointer.at) / POINTER_IDLE));
      trailData.fill(0);
      trail.forEach((point, i) => trailData.set([point.x, height - point.y, Math.max(0, time - point.t), 1], 4 * i));
      gl.uniform4fv(fieldAt('uTrail'), trailData);
      rippleData.fill(0);
      ripples.forEach((point, i) => rippleData.set([point.x, height - point.y, Math.max(0, time - point.t), 1], 4 * i));
      gl.uniform4fv(fieldAt('uRipple'), rippleData);
      gl.uniform4fv(fieldAt('uCalm'), calmData);
      gl.uniform1i(fieldAt('uCalmCount'), calmCount);
      gl.disable(gl.BLEND);
      gl.drawArrays(gl.TRIANGLES, 0, 3);

      gl.bindFramebuffer(gl.FRAMEBUFFER, null);
      gl.viewport(0, 0, canvas.width, canvas.height);
      gl.useProgram(drawProgram);
      gl.activeTexture(gl.TEXTURE0);
      gl.bindTexture(gl.TEXTURE_2D, fieldTexture);
      gl.uniform1i(drawAt('uField'), 0);
      gl.activeTexture(gl.TEXTURE1);
      gl.bindTexture(gl.TEXTURE_2D, atlasTexture);
      gl.uniform1i(drawAt('uAtlas'), 1);
      gl.uniform2f(drawAt('uCellPx'), canvas.width / cols, canvas.height / rows);
      gl.uniform2i(drawAt('uGrid'), cols, rows);
      gl.uniform1f(drawAt('uLevels'), ladder.length);
      gl.uniform3fv(drawAt('uTones'), tones);
      gl.uniform3fv(drawAt('uHighlight'), highlight);
      gl.uniform2fv(drawAt('uAlpha'), dark ? ALPHA.dark : ALPHA.light);
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };

    const renderNow = () => render(reduced ? STILL_TIME : seconds());

    const loop = (now: number) => {
      frame = requestAnimationFrame(loop);
      if (document.hidden || now - lastFrame < (1000 / FPS) - 2) return;
      lastFrame = now;
      render(seconds());
    };

    const onMove = (e: PointerEvent) => {
      const time = seconds();
      pointer.x = e.clientX;
      pointer.y = e.clientY;
      pointer.at = time;
      if (time - lastTrailAt < TRAIL_EVERY) return;
      lastTrailAt = time;
      trail.push({ x: e.clientX, y: e.clientY, t: time });
      if (trail.length > TRAIL_COUNT) trail.shift();
    };
    const onDown = (e: PointerEvent) => {
      ripples.push({ x: e.clientX, y: e.clientY, t: seconds() });
      if (ripples.length > RIPPLE_COUNT) ripples.shift();
    };
    const onResize = () => {
      resize();
      renderNow();
    };
    const onScroll = () => {
      if (reduced) renderNow();
    };
    const onLost = (e: Event) => {
      e.preventDefault();
      stopped = true;
      cancelAnimationFrame(frame);
    };
    const themeObserver = new MutationObserver(() => {
      readTheme();
      renderNow();
    });

    readTheme();
    resize();
    renderNow();
    themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    window.addEventListener('resize', onResize);
    window.addEventListener('scroll', onScroll, { passive: true });
    canvas.addEventListener('webglcontextlost', onLost);
    if (!reduced) {
      window.addEventListener('pointermove', onMove, { passive: true });
      window.addEventListener('pointerdown', onDown, { passive: true });
      frame = requestAnimationFrame(loop);
    }
    return () => {
      stopped = true;
      cancelAnimationFrame(frame);
      themeObserver.disconnect();
      window.removeEventListener('resize', onResize);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('pointermove', onMove);
      window.removeEventListener('pointerdown', onDown);
      canvas.removeEventListener('webglcontextlost', onLost);
    };
  }, []);

  return <canvas ref={ref} aria-hidden="true" className="pointer-events-none fixed inset-0 -z-10 size-full" />;
}
