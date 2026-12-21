// Chase camera rig and 2.5D perspective projection. The camera trails the aircraft at a fixed
// pitch and height, eases toward its flight heading, and leans a little toward the winch truck so
// the rig stays in frame through hard swings. Points project into the 1280x720 logical frame.

import { CAMERA, VIEW } from '../config.js';
import { clamp, angleDelta, wrapAngle, damp } from '../math.js';

export function createCameraState() {
  const cam = {
    yaw: 0,
    yawFinal: 0,
    yawBias: 0,
    pitch: CAMERA.pitch,
    roll: 0,
    x: 0,
    y: 30,
    z: 0,
    f: VIEW.height / 2 / Math.tan(CAMERA.fovY / 2),
    fx: 0,
    fy: 0,
    fz: 1,
    rx: 1,
    ry: 0,
    rz: 0,
    ux: 0,
    uy: 1,
    uz: 0,
    horizonY: 240,
    s: 0,
  };
  aimCamera(cam, 0, CAMERA.pitch);
  return cam;
}

/** Set camera basis vectors from yaw and downward pitch. */
export function aimCamera(cam, yaw, pitch) {
  const sy = Math.sin(yaw);
  const cy = Math.cos(yaw);
  const cp = Math.cos(pitch);
  const sp = Math.sin(pitch);
  cam.yawFinal = yaw;
  cam.pitch = pitch;
  cam.f = VIEW.height / 2 / Math.tan(CAMERA.fovY / 2);
  cam.fx = sy * cp;
  cam.fy = -sp;
  cam.fz = cy * cp;
  cam.rx = cy;
  cam.ry = 0;
  cam.rz = -sy;
  // up = forward x right
  cam.ux = cam.fy * cam.rz - cam.fz * cam.ry;
  cam.uy = cam.fz * cam.rx - cam.fx * cam.rz;
  cam.uz = cam.fx * cam.ry - cam.fy * cam.rx;
  cam.horizonY = VIEW.height / 2 - cam.f * Math.tan(pitch);
}

export function updateCamera(cam, world, dt, snap = false) {
  const aircraft = world.aircraft;
  const truck = world.truck;
  const targetYaw = aircraft.heading;
  if (snap) {
    cam.yaw = targetYaw;
  } else {
    cam.yaw = wrapAngle(cam.yaw + angleDelta(cam.yaw, targetYaw) * (1 - Math.exp(-CAMERA.followRate * dt)));
  }
  const bearingTruck = Math.atan2(truck.x - aircraft.x, truck.z - aircraft.z);
  const biasTarget = clamp(angleDelta(cam.yaw, bearingTruck) * 0.34, -CAMERA.maxBias, CAMERA.maxBias);
  cam.yawBias = snap ? biasTarget : damp(cam.yawBias, biasTarget, CAMERA.biasRate, dt);
  const yaw = cam.yaw + cam.yawBias;
  aimCamera(cam, yaw, CAMERA.pitch);
  cam.x = aircraft.x - Math.sin(yaw) * CAMERA.back;
  cam.z = aircraft.z - Math.cos(yaw) * CAMERA.back;
  cam.y = Math.max(aircraft.y + CAMERA.up, 2.6);
  const rollTarget = -aircraft.bank * CAMERA.rollGain;
  cam.roll = snap ? rollTarget : damp(cam.roll, rollTarget, 4.2, dt);
  const backDist = world.phase === 'tether' ? aircraft.alongBack : 120;
  cam.s = truck.s - backDist;
  return cam;
}

export function projectPoint(cam, x, y, z) {
  const dx = x - cam.x;
  const dy = y - cam.y;
  const dz = z - cam.z;
  const cz = dx * cam.fx + dy * cam.fy + dz * cam.fz;
  if (cz <= 0.32) return null;
  const cx = dx * cam.rx + dy * cam.ry + dz * cam.rz;
  const cy = dx * cam.ux + dy * cam.uy + dz * cam.uz;
  const scale = cam.f / cz;
  return {
    x: VIEW.width / 2 + cx * scale,
    y: VIEW.height / 2 - cy * scale,
    depth: cz,
    scale,
  };
}

/** Project a direction on the celestial sphere (azimuth from +Z toward +X, elevation up). */
export function projectSkyDir(cam, azimuth, elevation) {
  const ce = Math.cos(elevation);
  const dx = Math.sin(azimuth) * ce;
  const dy = Math.sin(elevation);
  const dz = Math.cos(azimuth) * ce;
  const cz = dx * cam.fx + dy * cam.fy + dz * cam.fz;
  const cx = dx * cam.rx + dy * cam.ry + dz * cam.rz;
  const cy = dx * cam.ux + dy * cam.uy + dz * cam.uz;
  const scale = cam.f / Math.max(cz, 0.05);
  return { x: VIEW.width / 2 + cx * scale, y: VIEW.height / 2 - cy * scale, depth: cz };
}
