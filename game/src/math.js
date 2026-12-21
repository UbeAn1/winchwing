// Small numeric helpers shared by flight, camera and drawing code: clamping, exponential damping,
// angle wrapping and directional deltas. Keeping angle maths here avoids sign bugs between the
// simulation and the 2.5D projection.

export function clamp(value, low, high) {
  return value < low ? low : value > high ? high : value;
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function invLerp(a, b, v) {
  return b === a ? 0 : (v - a) / (b - a);
}

export function smoothstep(edge0, edge1, value) {
  const t = clamp((value - edge0) / (edge1 - edge0), 0, 1);
  return t * t * (3 - 2 * t);
}

/** Frame-rate independent exponential approach of `current` toward `target`. */
export function damp(current, target, rate, dt) {
  return current + (target - current) * (1 - Math.exp(-rate * dt));
}

export function moveToward(current, target, maxDelta) {
  if (Math.abs(target - current) <= maxDelta) return target;
  return current + Math.sign(target - current) * maxDelta;
}

/** Wrap an angle to (-PI, PI]. */
export function wrapAngle(angle) {
  let a = angle;
  while (a > Math.PI) a -= Math.PI * 2;
  while (a <= -Math.PI) a += Math.PI * 2;
  return a;
}

/** Signed shortest rotation from `from` to `to`, in radians. */
export function angleDelta(from, to) {
  return wrapAngle(to - from);
}

/** Rotate `current` toward `target` by at most `maxStep` radians, taking the short way round. */
export function turnToward(current, target, maxStep) {
  const delta = angleDelta(current, target);
  if (Math.abs(delta) <= maxStep) return wrapAngle(target);
  return wrapAngle(current + Math.sign(delta) * maxStep);
}

export function deg(radians) {
  return (radians * 180) / Math.PI;
}

export function rad(degrees) {
  return (degrees * Math.PI) / 180;
}

export function roundTo(value, digits) {
  const m = 10 ** digits;
  return Math.round(value * m) / m;
}

export function formatInt(value) {
  return Math.round(value).toLocaleString('en-US');
}
