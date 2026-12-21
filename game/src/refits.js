// The 18 hangar refits and their stat modifiers. Refits are earned by collecting stage stars
// (36 stages, up to two stars each) and install automatically once their threshold is reached.
// Every refit changes the resolved flight specification in fleet.js.

export const REFITS = [
  {
    id: 'ferrule',
    code: 'R01',
    group: 'TETHER',
    name: 'SWAGED FERRULE',
    effect: 'Swaged ferrule ends: line holds +6% load.',
    mods: { redline: 0.06 },
    unlockAt: 2,
  },
  {
    id: 'spars',
    code: 'R02',
    group: 'FRAME',
    name: 'RIBBED SPARS',
    effect: 'Ribbed wing spars: +10% swing rate.',
    mods: { turn: 0.1 },
    unlockAt: 4,
  },
  {
    id: 'sheave',
    code: 'R03',
    group: 'TETHER',
    name: 'JADE SHEAVE',
    effect: 'Jade-bushed sheave: +12% drum speed.',
    mods: { reel: 0.12 },
    unlockAt: 6,
  },
  {
    id: 'repeater',
    code: 'R04',
    group: 'COCKPIT',
    name: 'TENSION REPEATER',
    effect: 'Tension repeater: +0.25 s overload grace.',
    mods: { grace: 0.25 },
    unlockAt: 8,
  },
  {
    id: 'flaps',
    code: 'R05',
    group: 'FRAME',
    name: 'SALTFOIL FLAPS',
    effect: 'Saltfoil flaps: +12% climb per payout.',
    mods: { climb: 0.12 },
    unlockAt: 10,
  },
  {
    id: 'hook',
    code: 'R06',
    group: 'APPROACH',
    name: 'ARRESTOR HOOK',
    effect: 'Arrestor hook: +5° deck alignment tolerance.',
    mods: { align: 5 },
    unlockAt: 12,
  },
  {
    id: 'drum',
    code: 'R07',
    group: 'TETHER',
    name: 'COPPER BRAKE DRUM',
    effect: 'Copper brake drum: +14% load ceiling, +0.15 s grace.',
    mods: { redline: 0.14, grace: 0.15 },
    unlockAt: 14,
  },
  {
    id: 'skids',
    code: 'R08',
    group: 'HULL',
    name: 'SKID PLATES',
    effect: 'Skid plates: gear-down glide loses 12% less height.',
    mods: { gearDrag: 0.12 },
    unlockAt: 16,
  },
  {
    id: 'vane',
    code: 'R09',
    group: 'COCKPIT',
    name: 'CROSSWIND VANE',
    effect: 'Cockpit vane: wind drift and gust load -30%.',
    mods: { vane: 0.3, windLoad: 0.3 },
    unlockAt: 18,
  },
  {
    id: 'ratchet',
    code: 'R10',
    group: 'WINCH',
    name: 'HIGH-SPEED RATCHET',
    effect: 'Ratchet pawl: +15% surge reel speed.',
    mods: { surge: 0.15 },
    unlockAt: 20,
  },
  {
    id: 'wingtips',
    code: 'R11',
    group: 'FRAME',
    name: 'LONG WINGTIPS',
    effect: 'Long wingtips: +10% glide ratio.',
    mods: { glide: 0.1 },
    unlockAt: 22,
  },
  {
    id: 'wide',
    code: 'R12',
    group: 'APPROACH',
    name: 'WIDE BOGEYS',
    effect: 'Wide bogeys: +25% usable deck width.',
    mods: { width: 0.25 },
    unlockAt: 24,
  },
  {
    id: 'governor',
    code: 'R13',
    group: 'COCKPIT',
    name: 'WINDLASS GOVERNOR',
    effect: 'Windlass governor: line load peaks -20% under surge.',
    mods: { slip: 0.2 },
    unlockAt: 28,
  },
  {
    id: 'pads',
    code: 'R14',
    group: 'HULL',
    name: 'FOAM PADS',
    effect: 'Foam pads: +20% touchdown sink tolerance.',
    mods: { soft: 0.2 },
    unlockAt: 30,
  },
  {
    id: 'rudder',
    code: 'R15',
    group: 'APPROACH',
    name: 'BRINE RUDDER',
    effect: 'Brine rudder: +15% glide turn authority.',
    mods: { glideTurn: 0.15 },
    unlockAt: 34,
  },
  {
    id: 'clutch',
    code: 'R16',
    group: 'WINCH',
    name: 'SLIP CLUTCH',
    effect: 'Slip clutch: line load peaks -12% overall.',
    mods: { slip: 0.12 },
    unlockAt: 36,
  },
  {
    id: 'ballast',
    code: 'R17',
    group: 'HULL',
    name: 'BALLAST TRIM',
    effect: 'Ballast trim: +6% airspeed in every phase.',
    mods: { cruise: 0.06 },
    unlockAt: 40,
  },
  {
    id: 'mistcutter',
    code: 'R18',
    group: 'WINCH',
    name: 'MIST CUTTER TRIM',
    effect: 'Mist cutter trim: +8% glide ratio and +0.1 s grace.',
    mods: { glide: 0.08, grace: 0.1 },
    unlockAt: 50,
  },
];

export const REFIT_IDS = REFITS.map((refit) => refit.id);

export function findRefit(id) {
  return REFITS.find((refit) => refit.id === id) || null;
}

/** Ids of every refit whose star threshold is met. */
export function unlockedRefits(totalStars) {
  return REFITS.filter((refit) => totalStars >= refit.unlockAt).map((refit) => refit.id);
}

/** Refits newly unlocked when moving from `beforeStars` to `afterStars`. */
export function refitsUnlockedBetween(beforeStars, afterStars) {
  return REFITS.filter((refit) => beforeStars < refit.unlockAt && afterStars >= refit.unlockAt);
}

/** Next locked refit and how many stars it needs. */
export function nextRefit(totalStars) {
  let best = null;
  for (const refit of REFITS) {
    if (refit.unlockAt > totalStars && (best === null || refit.unlockAt < best.unlockAt)) best = refit;
  }
  return best;
}

/** Sum the modifiers of a list of installed refit ids into one flat modifier record. */
export function sumRefitMods(refitIds) {
  const mods = {
    redline: 0,
    grace: 0,
    reel: 0,
    surge: 0,
    turn: 0,
    climb: 0,
    glide: 0,
    glideTurn: 0,
    align: 0,
    width: 0,
    soft: 0,
    gearDrag: 0,
    cruise: 0,
    vane: 0,
    windLoad: 0,
    slip: 0,
  };
  if (!refitIds || refitIds.length === 0) return mods;
  const installed = new Set(refitIds);
  for (const refit of REFITS) {
    if (!installed.has(refit.id)) continue;
    for (const key of Object.keys(refit.mods)) {
      mods[key] = (mods[key] || 0) + refit.mods[key];
    }
  }
  return mods;
}
