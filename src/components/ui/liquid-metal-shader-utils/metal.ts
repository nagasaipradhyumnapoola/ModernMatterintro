/* The drawing half of the liquid metal. It knows nothing about the page, so it can run in a
   background worker: starting up graphics can take over a second, and this way the page never waits for it. */
import { clamp } from "@/lib/utils";

export type MetalSettings = {
  base: [number, number, number];
  distortion: number;
  highlight: [number, number, number];
  interactive: boolean;
  metal: [number, number, number];
  reduceMotion: boolean;
  scale: number;
  speed: number;
};
export type MetalStart = { settings: MetalSettings; width: number; height: number; touchOnly: boolean; hidden: boolean };
/** Positions run 0 to 1 from the bottom left. */
export type MetalMessage =
  | { type: "settings"; settings: MetalSettings }
  | { type: "size"; width: number; height: number }
  | { type: "pointer" | "press"; x: number; y: number }
  | { type: "leave" }
  | { type: "hidden"; hidden: boolean };

const vertexShaderSource = `
attribute vec2 a_position;
varying vec2 v_uv;
void main() {
  v_uv = a_position * 0.5 + 0.5;
  gl_Position = vec4(a_position, 0.0, 1.0);
}
`;

const fragmentShaderSource = `
#ifdef GL_FRAGMENT_PRECISION_HIGH
precision highp float;
#else
precision mediump float;
#endif

varying vec2 v_uv;
uniform vec2 u_resolution;
uniform vec2 u_pointer;
uniform float u_pointer_strength;
uniform vec2 u_drag; // smoothed cursor velocity
uniform vec3 u_press; // xy position, z seconds since press
uniform float u_time;
uniform float u_distortion;
uniform float u_scale;
uniform vec3 u_base;
uniform vec3 u_metal;
uniform vec3 u_highlight;
// 256x256 random values. Phone graphics chips lose precision in hash math, which
// breaks the metal into hard shards; reading noise from an image avoids that and is cheaper.
uniform sampler2D u_noise;

float noise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  vec2 u = f * f * (3.0 - 2.0 * f);
  // the image's own smoothing blends the four corners, one read instead of four hashes
  return texture2D(u_noise, (i + u + 0.5) / 256.0).r;
}

float fbm(vec2 p) {
  float value = 0.0;
  float weight = 0.52;
  mat2 rotation = mat2(0.80, -0.60, 0.60, 0.80);
  for (int octave = 0; octave < 4; octave++) {
    value += noise(p) * weight;
    p = rotation * p * 2.03 + 17.17;
    weight *= 0.5;
  }
  return value;
}

float liquidField(vec2 p, float time) {
  vec2 drift = vec2(time * 0.045, -time * 0.032);
  vec2 firstWarp = vec2(
    fbm(p * 0.72 + drift),
    fbm(p * 0.76 + vec2(5.2, 1.3) - drift.yx)
  );
  vec2 secondWarp = vec2(
    fbm(p * 0.78 + firstWarp * 2.7 + vec2(1.7, 9.2) + drift * 1.3),
    fbm(p * 0.74 + firstWarp * 2.5 + vec2(8.3, 2.8) - drift * 1.1)
  );
  return fbm(p * 0.68 + secondWarp * (2.75 * u_distortion));
}

void main() {
  float aspect = u_resolution.x / max(u_resolution.y, 1.0);
  vec2 toPlane = vec2(aspect, 1.0) * u_scale;
  vec2 p = (v_uv - 0.5) * toPlane;

  vec2 delta = p - (u_pointer - 0.5) * toPlane;
  float near = exp(-dot(delta, delta) * 9.0) * u_pointer_strength;
  float wide = exp(-dot(delta, delta) * 3.2) * u_pointer_strength;
  // the metal parts around the cursor and is pulled along behind it
  p += delta / (length(delta) + 0.09) * near * u_distortion * 0.3;
  p -= u_drag * toPlane * wide;

  vec2 away = p - (u_press.xy - 0.5) * toPlane;
  float reach = length(away);
  float ring = exp(-pow((reach - u_press.z * 0.75) * 7.0, 2.0)) * exp(-u_press.z * 1.9);
  p += away / (reach + 0.08) * ring * 0.26;

  float field = liquidField(p, u_time);
  // dark metal turns to silver near the cursor and along a press ripple
  field += near * 0.15 + wide * 0.05 + ring * 0.14;
  // mostly near-black metal; silver only where the surface folds up, white only on the crests
  float shadow = smoothstep(0.22, 0.46, field);
  float silver = smoothstep(0.43, 0.65, field);
  float specular = smoothstep(0.55, 0.72, field);
  vec3 color = mix(vec3(0.0), u_base, shadow);
  color = mix(color, u_metal, silver * 0.88);
  color = mix(color, u_highlight, specular * 0.94);

  float softReflection = smoothstep(0.0, 0.13, 0.13 - abs(field - 0.54));
  color = mix(color, u_highlight, softReflection * 0.22);
  color += (texture2D(u_noise, (gl_FragCoord.xy + floor(u_time * 12.0) * vec2(37.0, 17.0)) / 256.0).r - 0.5) * 0.012;

  float vignette = 1.0 - smoothstep(0.48, 1.08, length((v_uv - 0.5) * vec2(0.82, 1.0)));
  color *= 0.76 + vignette * 0.24;
  gl_FragColor = vec4(clamp(color, 0.0, 1.0), 1.0);
}
`;

function createProgram(gl: WebGLRenderingContext) {
  const program = gl.createProgram();
  if (!program) return null;
  for (const [type, source] of [
    [gl.VERTEX_SHADER, vertexShaderSource],
    [gl.FRAGMENT_SHADER, fragmentShaderSource],
  ] as const) {
    const shader = gl.createShader(type);
    if (!shader) return null;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
    gl.deleteShader(shader);
  }
  gl.linkProgram(program);
  return program; // whether it worked is asked later: asking makes everything wait until it is done
}

export type MetalEvents = { onDrawn: () => void; onLost: () => void; /** This browser cannot draw it here. */ onFailed: () => void };

export function startMetal(canvas: HTMLCanvasElement | OffscreenCanvas, start: MetalStart, events: MetalEvents) {
  let metal: ReturnType<typeof runMetal> | undefined;
  let timer: ReturnType<typeof setTimeout> | undefined;
  const early: MetalMessage[] = [];

  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, stencil: false }) as WebGLRenderingContext | null;
  const program = gl && createProgram(gl);
  if (gl && program) {
    // the graphics chip prepares the shader on its own; look in now and then instead of holding it up
    const parallel = gl.getExtension("KHR_parallel_shader_compile");
    const look = () => {
      if (parallel && !gl.isContextLost() && !gl.getProgramParameter(program, parallel.COMPLETION_STATUS_KHR)) {
        timer = setTimeout(look, 16);
      } else if (gl.getProgramParameter(program, gl.LINK_STATUS)) {
        metal = runMetal(canvas, gl, program, start, events);
        early.forEach(metal.send);
      } else events.onFailed();
    };
    timer = setTimeout(look);
  } else timer = setTimeout(events.onFailed);

  return {
    send: (message: MetalMessage) => void (metal ? metal.send(message) : early.push(message)),
    stop() {
      clearTimeout(timer);
      metal?.stop();
    },
  };
}

function runMetal(canvas: HTMLCanvasElement | OffscreenCanvas, gl: WebGLRenderingContext, program: WebGLProgram, start: MetalStart, { onDrawn, onLost }: MetalEvents) {
  const buffer = gl.createBuffer();

  let { settings, hidden } = start;
  const { touchOnly } = start; // phones have no cursor, so the metal drifts as if a slow finger were moving over it

  const at = (name: string) => gl.getUniformLocation(program, name);
  const u = {
    base: at("u_base"), distortion: at("u_distortion"), highlight: at("u_highlight"), metal: at("u_metal"),
    pointer: at("u_pointer"), strength: at("u_pointer_strength"), drag: at("u_drag"), press: at("u_press"),
    resolution: at("u_resolution"), scale: at("u_scale"), time: at("u_time"),
  };
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  const position = gl.getAttribLocation(program, "a_position");
  gl.enableVertexAttribArray(position);
  gl.vertexAttribPointer(position, 2, gl.FLOAT, false, 0, 0);

  const values = new Uint8Array(256 * 256);
  // the same fixed pattern on every visit (the original hash), so the metal always looks the same
  const fract = (v: number) => v - Math.floor(v);
  for (let y = 0; y < 256; y++)
    for (let x = 0; x < 256; x++) {
      let px = fract(x * 123.34), py = fract(y * 345.45);
      const d = px * (px + 34.345) + py * (py + 34.345);
      px += d;
      py += d;
      values[y * 256 + x] = Math.floor(fract(px * py) * 256);
    }
  const texture = gl.createTexture();
  gl.bindTexture(gl.TEXTURE_2D, texture);
  gl.pixelStorei(gl.UNPACK_ALIGNMENT, 1);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.LUMINANCE, 256, 256, 0, gl.LUMINANCE, gl.UNSIGNED_BYTE, values);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.REPEAT);
  gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.REPEAT);
  gl.uniform1i(at("u_noise"), 0);

  let frame = 0;
  let elapsed = 0;
  let drawn = false;
  let last = performance.now();
  const pointer = { x: 0.5, y: 0.5, strength: 0, cx: 0.5, cy: 0.5, cs: 0, dx: 0, dy: 0, seen: false };
  const press = { x: 0.5, y: 0.5, t: 99 };

  const resize = (width: number, height: number) => {
    if (canvas.width === width && canvas.height === height) return;
    canvas.width = width;
    canvas.height = height;
    gl.viewport(0, 0, width, height);
  };

  const draw = (now: number) => {
    frame = 0;
    // the metal moves slowly: ~60 draws a second on computers, ~30 on phones,
    // which leaves the phone's graphics chip free for scrolling and the videos
    if (now - last < (touchOnly ? 28 : 12) && !settings.reduceMotion) {
      frame = requestAnimationFrame(draw);
      return;
    }
    const s = settings;
    const dt = clamp((now - last) / 1000, 0, 0.05);
    last = now;
    if (!s.reduceMotion) elapsed += dt * s.speed;
    press.t = Math.min(press.t + dt, 99);
    if (touchOnly && pointer.strength < 1) {
      pointer.x = 0.5 + 0.42 * Math.sin(elapsed * 0.62);
      pointer.y = 0.5 + 0.44 * Math.sin(elapsed * 0.43 + 1.2);
      pointer.strength = 0.2; // on a narrow screen a stronger glow would whiten the whole width
    }
    const ease = 1 - Math.exp(-dt * (pointer.strength < 1 ? 1.6 : 7));
    const lag = 1 - Math.exp(-dt * 3.2);
    // distance between the cursor and where the metal has caught up to
    pointer.dx += (clamp(pointer.x - pointer.cx, -0.3, 0.3) * 1.3 - pointer.dx) * lag;
    pointer.dy += (clamp(pointer.y - pointer.cy, -0.3, 0.3) * 1.3 - pointer.dy) * lag;
    pointer.cx += (pointer.x - pointer.cx) * ease;
    pointer.cy += (pointer.y - pointer.cy) * ease;
    pointer.cs += ((s.interactive && !s.reduceMotion ? pointer.strength : 0) - pointer.cs) * ease;

    gl.uniform2f(u.resolution, canvas.width, canvas.height);
    gl.uniform2f(u.pointer, pointer.cx, pointer.cy);
    gl.uniform1f(u.strength, pointer.cs);
    gl.uniform2f(u.drag, pointer.dx, pointer.dy);
    gl.uniform3f(u.press, press.x, press.y, press.t);
    gl.uniform1f(u.time, elapsed);
    gl.uniform1f(u.distortion, s.distortion);
    gl.uniform1f(u.scale, s.scale);
    gl.uniform3fv(u.base, s.base);
    gl.uniform3fv(u.metal, s.metal);
    gl.uniform3fv(u.highlight, s.highlight);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
    if (!drawn) {
      drawn = true;
      onDrawn();
    }
    if (!s.reduceMotion && !hidden) frame = requestAnimationFrame(draw);
  };
  const invalidate = () => {
    if (frame) return;
    last = performance.now();
    frame = requestAnimationFrame(draw);
  };
  const stop = () => {
    cancelAnimationFrame(frame);
    frame = 0;
  };

  const lost = (e: Event) => {
    e.preventDefault();
    stop();
    onLost();
  };
  canvas.addEventListener("webglcontextlost", lost);
  resize(start.width, start.height);
  gl.viewport(0, 0, canvas.width, canvas.height);
  invalidate();

  return {
    send(message: MetalMessage) {
      switch (message.type) {
        case "settings":
          settings = message.settings;
          return invalidate();
        case "size":
          resize(message.width, message.height);
          return invalidate();
        case "hidden":
          hidden = message.hidden;
          return invalidate();
        case "leave":
          pointer.strength = 0;
          return;
        case "press":
          if (!settings.interactive || settings.reduceMotion) return;
          press.x = message.x;
          press.y = message.y;
          press.t = 0;
          return;
        case "pointer":
          pointer.x = message.x;
          pointer.y = message.y;
          pointer.strength = 1;
          if (!pointer.seen && !touchOnly) {
            // start under the cursor instead of sliding in from the centre
            pointer.seen = true;
            pointer.cx = pointer.x;
            pointer.cy = pointer.y;
          }
      }
    },
    stop() {
      stop();
      canvas.removeEventListener("webglcontextlost", lost);
      gl.deleteBuffer(buffer);
      gl.deleteProgram(program);
    },
  };
}
