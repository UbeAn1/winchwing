// The winch truck: a heavy ochre-and-jade drum carrier that leads the captive aircraft along the
// haul road. It owns its route progress, heading, wheel and drum spin, and the world position of
// the boom pulley where the line leaves the rig.

import { TRUCK_SCALE } from './config.js';

export function createTruck(route, startS, spec) {
  const truck = {
    s: startS,
    speed: spec.truckSpeed,
    x: 0,
    z: 0,
    heading: 0,
    wheelSpin: 0,
    drumSpin: 0,
    bob: 0,
    beacon: 0,
    dustTimer: 0,
    fx: 0,
    fz: 0,
    rx: 1,
    rz: 0,
  };
  updateTruck(truck, route, 0, { reelEff: 0, surge: false, time: 0 });
  return truck;
}

export function updateTruck(truck, route, dt, motion) {
  truck.s += truck.speed * dt;
  const p = route.pos(truck.s);
  truck.x = p.x;
  truck.z = p.z;
  truck.heading = route.heading(truck.s);
  truck.fx = Math.sin(truck.heading);
  truck.fz = Math.cos(truck.heading);
  truck.rx = Math.cos(truck.heading);
  truck.rz = -Math.sin(truck.heading);
  truck.wheelSpin += (truck.speed * dt) / 0.85;
  const reeling = motion ? motion.reelEff : 0;
  truck.drumSpin += ((reeling || 0) * (motion && motion.surge ? 2.4 : 1.5) + 0.25) * dt;
  truck.bob = Math.sin((motion ? motion.time : 0) * 8.5) * 0.035;
  truck.beacon += dt;
}

/** Local point on the truck: lx right, ly up, lz forward (truck units, scaled by TRUCK_SCALE). */
export function truckLocal(truck, lx, ly, lz, out = {}) {
  out.x = truck.x + (truck.rx * lx + truck.fx * lz) * TRUCK_SCALE;
  out.y = ly * TRUCK_SCALE + truck.bob;
  out.z = truck.z + (truck.rz * lx + truck.fz * lz) * TRUCK_SCALE;
  return out;
}

/** World position of the boom pulley where the winch line leaves the truck. */
export function pulleyPosition(truck, out = {}) {
  return truckLocal(truck, 0, 5.35, -3.15, out);
}

/** World position of a rear wheel contact patch, for dust emission. */
export function wheelPosition(truck, side, out = {}) {
  return truckLocal(truck, side * 1.55, 0.15, -2.6, out);
}
