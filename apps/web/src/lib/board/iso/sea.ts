import type { Hex, Terrain } from '@catan/game-engine';
import { BOARD_RADIUS } from '../viewport';

// The sea is one small shader. It draws one texel per art pixel, tied to the map rather than the
// screen, so waves keep their pixel grid while the map moves and a frame costs very little.

/** Board units per sea pixel. */
export const SEA_PIXEL = 1.5;
const LAND_TEXELS = 384;
/** Coast distances kept in the land texture, in board units. */
const NEAR = -20, SPAN = 127.5;

/** Color of each terrain's cliffs, for reflections. */
const cliffs: Record<Terrain, [number, number, number]> = {
  forest: [66, 74, 50], pasture: [104, 112, 62], field: [156, 110, 58], hill: [186, 92, 60], mountain: [92, 112, 122], desert: [206, 168, 114],
};

const VERTEX = 'attribute vec2 corner; void main() { gl_Position = vec4(corner, 0., 1.); }';

const FRAGMENT = `
precision highp float;
uniform vec2 origin;    // board position of the lower-left texel
uniform float texel;    // board units per texel
uniform float height;   // canvas height in texels
uniform float reach;    // half-width of the land texture in board units
uniform float time;
uniform float evening;  // 0 by day, 1 at dusk
uniform vec4 screen;    // visible board area: left, top, width, height
uniform sampler2D land; // rgb: nearest cliff color, a: distance to the coast

const float TILT = .57735;

float hash(vec2 p) {
  vec3 q = fract(vec3(p.xyx) * .1031);
  q += dot(q, q.yzx + 33.33);
  return fract((q.x + q.y) * q.z);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * (3. - 2. * f);
  return mix(mix(hash(i), hash(i + vec2(1, 0)), f.x), mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
// Thin bright lines where two drifting noise fields cross, like light on a shallow sea floor.
float web(vec2 p, float t) {
  float a = noise(p + vec2(t * .31, t * .17)), b = noise(p * 1.7 - vec2(t * .23, -t * .29) + 7.);
  return smoothstep(.86, 1., 1. - abs(a - b) * 1.6);
}
float dither(vec2 p) {
  vec2 q = mod(p, 4.);
  float a = mod(q.x + q.y * 2., 4.), b = mod(floor(q.x / 2.) + floor(q.y / 2.) * 3., 4.);
  return (a + b * .25) / 4.75 - .5;
}
vec4 coast(vec2 p) {
  vec4 found = texture2D(land, p / (2. * reach) + .5);
  found.a = found.a * ${SPAN.toFixed(1)} + ${NEAR.toFixed(1)};
  // Beyond the texture the distance simply keeps growing.
  vec2 past = max(abs(p) - reach * .98, 0.);
  found.a += length(past);
  return found;
}

vec3 ramp(float depth) {
  // From the beach to open water.
  vec3 sand = mix(vec3(.80, .80, .60), vec3(.45, .40, .42), evening);
  vec3 lagoon = mix(vec3(.40, .80, .73), vec3(.36, .40, .47), evening);
  vec3 surf = mix(vec3(.200, .600, .590), vec3(.205, .285, .390), evening);
  vec3 ocean = mix(vec3(.120, .415, .450), vec3(.130, .205, .310), evening);
  vec3 deep = mix(vec3(.088, .285, .325), vec3(.082, .150, .225), evening);
  vec3 c = mix(sand, lagoon, smoothstep(-2., 10., depth));
  c = mix(c, surf, smoothstep(10., 46., depth));
  c = mix(c, ocean, smoothstep(42., 104., depth));
  return mix(c, deep, smoothstep(100., 330., depth));
}

void main() {
  vec2 cell = vec2(gl_FragCoord.x, height - gl_FragCoord.y);
  vec2 at = origin + cell * texel;
  vec2 p = vec2(at.x, at.y / TILT);
  vec2 art = floor(at / texel + .5);

  // Two swells that cross, and the slope they give the surface.
  float swell = noise(p / vec2(34., 26.) + vec2(time * .16, time * .09));
  float chop = noise(p / vec2(13., 8.) + vec2(-time * .22, time * .30));
  vec2 slope = vec2(swell - .5, chop - .5);

  vec4 shore = coast(p + slope * 3.);
  float d = shore.a;
  float grain = dither(art);

  float depth = d + (swell - .5) * 18. + grain * 13.;
  float open = length(p) - reach * .5;
  // Before the island rises, the water over its bed is a clear lagoon.
  vec3 color = ramp(d < -3. ? 14. : max(0., depth) + max(0., open) * .35);
  color *= 1. + (swell - .5) * .13 + (chop - .5) * .06;

  // Light dancing on the shallows.
  float shallow = 1. - smoothstep(6., 84., d);
  color += web(p / 15., time * 1.5) * shallow * mix(vec3(.20, .22, .15), vec3(.22, .13, .09), evening);

  // The cliffs and trees mirrored in the water in front of them, broken up by ripples.
  float ripple = (chop - .5) * 9. + sin(p.y * .55 + time * 2.4) * 1.6;
  float mirror = 0.; vec3 wall = vec3(0.);
  for (int i = 1; i <= 5; i++) {
    float up = float(i) * 6.;
    vec4 behind = coast(vec2(p.x + ripple * (.3 + float(i) * .12), p.y - up));
    if (behind.a < 0. && mirror == 0.) { mirror = 1. - (up - 6.) / 32.; wall = behind.rgb; }
  }
  if (d > 0.) color = mix(color, wall * mix(vec3(.62, .74, .74), vec3(.62, .44, .46), evening), mirror * (.34 + chop * .32));

  // Shade thrown by the cliffs, long and low at dusk.
  vec2 fall = mix(vec2(13., -3.4), vec2(38., -4.), evening);
  float shade = 0.;
  for (int i = 1; i <= 4; i++) shade += step(coast(p - fall * float(i) * .25 + slope * 2.).a, 0.);
  color *= 1. - min(1., shade * .5) * mix(.34, .42, evening);

  // Foam: a broken line at the rocks, then rings that roll in and fade.
  vec3 foam = mix(vec3(.90, .97, .92), vec3(.86, .70, .68), evening);
  float ragged = noise(p / 6. + vec2(time * .4, -time * .3));
  float lap = 2.6 + sin(time * 1.1 + swell * 9.) * 1.3;
  color = mix(color, foam, step(-3., d) * step(d, lap + ragged * 2.6) * .92);
  float ring = fract((d + time * 3.4 + ragged * 5.) / 17.);
  float line = step(.86, ring) * step(0., d) * step(d, 44.) * step(.40 + d * .010, noise(p / 11. - time * .12));
  color = mix(color, foam, line * (1. - d / 52.) * .74);

  // Small crests on open water, the same marks the flat map uses.
  vec2 crest = vec2(p.x / 17. + time * .08, p.y / 6.5);
  float row = noise(crest + vec2(0., floor(time * .5) * .13));
  float mark = step(.87, row) * step(.56, noise(p / 64. + 4. + time * .03)) * step(34., d);
  color = mix(color, mix(vec3(.36, .66, .66), vec3(.50, .42, .54), evening), mark * .42);

  // Cloud shadows drift across everything.
  float cloud = smoothstep(.52, .72, noise(p / 230. + vec2(time * .022, time * .010)) * .7 + noise(p / 90. + time * .03) * .3 + grain * .05);
  color *= 1. - cloud * mix(.15, .10, evening);

  // Sun on the water: scattered glints by day, a burning path at dusk.
  vec2 view = (at - screen.xy) / screen.zw;
  float glare = exp(-dot((view - vec2(.16, .10)) * vec2(1.5, 1.9), (view - vec2(.16, .10)) * vec2(1.5, 1.9)) * 2.2);
  float spark = step(1. - .016 * glare, hash(art + floor(time * 2.5) * 17.)) * step(.5, chop) * step(10., d);
  color += (1. - evening) * (spark * vec3(.42, .44, .34) + glare * vec3(.035, .05, .04));
  if (evening > 0.) {
    float sky = clamp(1. - view.y * 1.5 + grain * .10, 0., 1.);
    color = mix(color, vec3(.58, .30, .37), sky * sky * .52 * smoothstep(-4., 60., d));
    // The path widens toward the viewer and breaks into scales of light.
    float path = exp(-pow((view.x - .17 - view.y * .12) * (6.4 - view.y * 2.), 2.)) * (1. - view.y * .8);
    float scales = step(.70 - path * .30, noise(vec2(p.x / 12., p.y / 4.) + vec2(time * .45, -time * .32)));
    color += path * scales * vec3(.46, .25, .12) * smoothstep(2., 26., d);
    color += path * vec3(.17, .08, .06);
  }

  // Settle toward the edges of the window so the island holds the eye.
  vec2 edge = view - .5;
  color *= 1. - dot(edge, edge) * mix(.42, .55, evening);

  // Few tones per channel keep it pixel art.
  color = floor(color * 30. + .5 + grain * .9) / 30.;
  gl_FragColor = vec4(color, 1.);
}`;

/** Distance from a point to the nearest edge of a pointy-top hex centred on the origin. Negative inside. */
function hexDistance(x: number, y: number) {
  const half = Math.sqrt(3) / 2, ax = Math.abs(x), ay = Math.abs(y);
  const inside = Math.max(ax, ax / 2 + ay * half) - half;
  if (inside <= 0) return inside;
  // Outside, measure to the closest point on the nearest side.
  let best = Infinity;
  for (let corner = 0; corner < 6; corner++) {
    const a = Math.PI / 3 * corner + Math.PI / 6, b = a + Math.PI / 3;
    const x1 = Math.cos(a), y1 = Math.sin(a), dx = Math.cos(b) - x1, dy = Math.sin(b) - y1;
    const t = Math.max(0, Math.min(1, (x - x1) * dx + (y - y1) * dy));
    best = Math.min(best, Math.hypot(x - x1 - dx * t, y - y1 - dy * t));
  }
  return best;
}

function landTexture(hexes: readonly Hex[]) {
  const reach = (Math.max(...hexes.map(({ x, y }) => Math.max(Math.abs(x), Math.abs(y)))) + 1) * BOARD_RADIUS + 130;
  const data = new Uint8Array(LAND_TEXELS ** 2 * 4);
  for (let row = 0; row < LAND_TEXELS; row++) for (let column = 0; column < LAND_TEXELS; column++) {
    const x = ((column + .5) / LAND_TEXELS * 2 - 1) * reach / BOARD_RADIUS;
    const y = ((row + .5) / LAND_TEXELS * 2 - 1) * reach / BOARD_RADIUS;
    let near = hexes[0]!, distance = Infinity;
    for (const hex of hexes) {
      const dx = x - hex.x, dy = y - hex.y;
      // Skip the exact measurement when this hex cannot be the nearest.
      if (Math.hypot(dx, dy) - 1 >= distance) continue;
      const d = hexDistance(dx, dy);
      if (d < distance) { distance = d; near = hex; }
    }
    const at = (row * LAND_TEXELS + column) * 4;
    data.set(cliffs[near.terrain], at);
    data[at + 3] = Math.max(0, Math.min(255, (distance * BOARD_RADIUS - NEAR) / SPAN * 255));
  }
  return { reach, data };
}

export interface SeaView { left: number; top: number; width: number; height: number }

/** Start the sea on a canvas. Returns null where WebGL is unavailable. */
export function createSea(canvas: HTMLCanvasElement, hexes: readonly Hex[]) {
  const gl = canvas.getContext('webgl', { alpha: false, antialias: false, depth: false, powerPreference: 'low-power' });
  if (!gl) return null;
  const compile = (type: number, source: string) => {
    const shader = gl.createShader(type)!;
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    if (!gl.getShaderParameter(shader, gl.COMPILE_STATUS)) console.warn('Sea shader:', gl.getShaderInfoLog(shader));
    return shader;
  };
  const program = gl.createProgram()!;
  gl.attachShader(program, compile(gl.VERTEX_SHADER, VERTEX));
  gl.attachShader(program, compile(gl.FRAGMENT_SHADER, FRAGMENT));
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    console.warn('Could not start the sea shader:', gl.getProgramInfoLog(program));
    return null;
  }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(program, 0, 'corner');
  gl.vertexAttribPointer(gl.getAttribLocation(program, 'corner'), 2, gl.FLOAT, false, 0, 0);

  const { reach, data } = landTexture(hexes);
  gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
  gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, false);
  gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, LAND_TEXELS, LAND_TEXELS, 0, gl.RGBA, gl.UNSIGNED_BYTE, data);
  for (const [key, value] of [
    [gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR],
    [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE],
  ] as const) gl.texParameteri(gl.TEXTURE_2D, key, value);

  const uniform = (name: string) => gl.getUniformLocation(program, name);
  const places = Object.fromEntries(['origin', 'texel', 'height', 'reach', 'time', 'evening', 'screen'].map((name) => [name, uniform(name)]));

  return {
    /** Paint the part of the sea in view, and return where the canvas belongs in board units. */
    draw(view: SeaView, seconds: number, evening: boolean): SeaView {
      // Snap to whole art pixels, with one spare on each side.
      const left = Math.floor(view.left / SEA_PIXEL) - 1, top = Math.floor(view.top / SEA_PIXEL) - 1;
      const columns = Math.min(4096, Math.ceil(view.width / SEA_PIXEL) + 3), rows = Math.min(4096, Math.ceil(view.height / SEA_PIXEL) + 3);
      if (canvas.width !== columns || canvas.height !== rows) { canvas.width = columns; canvas.height = rows; }
      gl.viewport(0, 0, columns, rows);
      gl.uniform2f(places.origin!, left * SEA_PIXEL, top * SEA_PIXEL);
      gl.uniform1f(places.texel!, SEA_PIXEL);
      gl.uniform1f(places.height!, rows);
      gl.uniform1f(places.reach!, reach);
      gl.uniform1f(places.time!, seconds % 3600);
      gl.uniform1f(places.evening!, evening ? 1 : 0);
      gl.uniform4f(places.screen!, view.left, view.top, view.width, view.height);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
      return { left: left * SEA_PIXEL, top: top * SEA_PIXEL, width: columns * SEA_PIXEL, height: rows * SEA_PIXEL };
    },
    destroy() { gl.getExtension('WEBGL_lose_context')?.loseContext(); },
  };
}
