// Route geometry: a gently winding haul road across the salt pan, sampled every four metres.
// The winch truck and the recovery barge both follow this spline; rings, brine canal, road
// ribbon and terrain props are all placed in route coordinates (s = along, lateral = right).

export function createRoute(seed, length = 5400, step = 4) {
  const phase = seed * 0.37;
  const omega = seed * 0.11;
  function heading(s) {
    return (
      0.12 +
      0.16 * Math.sin(s * 0.0014 + phase) +
      0.085 * Math.sin(s * 0.0031 + phase * 1.9 + 1.1) +
      0.03 * Math.sin(s * 0.0069 + phase * 2.3 + omega)
    );
  }

  const count = Math.floor(length / step) + 1;
  const xs = new Float64Array(count);
  const zs = new Float64Array(count);
  for (let i = 1; i < count; i += 1) {
    const mid = (i - 0.5) * step;
    const h = heading(mid);
    xs[i] = xs[i - 1] + Math.sin(h) * step;
    zs[i] = zs[i - 1] + Math.cos(h) * step;
  }

  function pos(s) {
    if (s <= 0) {
      const h = heading(0);
      return { x: xs[0] + Math.sin(h) * s, z: zs[0] + Math.cos(h) * s };
    }
    if (s >= length) {
      const h = heading(length);
      const extra = s - length;
      return { x: xs[count - 1] + Math.sin(h) * extra, z: zs[count - 1] + Math.cos(h) * extra };
    }
    const f = s / step;
    const i = Math.floor(f);
    const t = f - i;
    return { x: xs[i] + (xs[i + 1] - xs[i]) * t, z: zs[i] + (zs[i + 1] - zs[i]) * t };
  }

  function fwd(s) {
    const h = heading(s);
    return { x: Math.sin(h), z: Math.cos(h) };
  }

  function right(s) {
    const h = heading(s);
    return { x: Math.cos(h), z: -Math.sin(h) };
  }

  function left(s) {
    const h = heading(s);
    return { x: -Math.cos(h), z: Math.sin(h) };
  }

  /** World point at route distance s, offset `lateral` metres to the right of the road. */
  function point(s, lateral = 0) {
    const h = heading(s);
    const p = pos(s);
    return { x: p.x + Math.cos(h) * lateral, z: p.z - Math.sin(h) * lateral };
  }

  return { seed, length, step, heading, pos, fwd, right, left, point };
}
