// WINCHWING — shared tuning, palette and scale constants. One place for every number that shapes
// the look and feel of the salt-pan flight game: logical resolution, fonts, salt-morning palette,
// tension bands, camera rig and the scale table (12 sorties x 4 winds x 3 airframes x 10 line
// settings = 1,440 flights; 36 stages, 18 refits, 20 feats).

export const VIEW = { width: 1280, height: 720 };

/** Fixed simulation step, in seconds. */
export const STEP = 1 / 60;

/** How many flights, stages, refits and feats exist in the winch ledger. */
export const SCALE = {
  sorties: 12,
  winds: 4,
  airframes: 3,
  lineSettings: 10,
  flights: 1440,
  stages: 36,
  refits: 18,
  feats: 20,
};

export const SCALE_STRING =
  '12 SORTIES x 4 WINDS x 3 AIRFRAMES x 10 LINE SETTINGS = 1,440 FLIGHTS · 36 STAGES · 18 REFITS · 20 FEATS';
export const SCALE_STRING_ASCII =
  '12 SORTIES x 4 WINDS x 3 AIRFRAMES x 10 LINE SETTINGS = 1,440 FLIGHTS · 36 STAGES · 18 REFITS · 20 FEATS';

export const STORAGE_KEY = 'winchwing.profile.v1';

export const FONTS = {
  display: '"Bahnschrift", "DIN Alternate", "Franklin Gothic Medium", "Segoe UI", sans-serif',
  body: '"Segoe UI", "Trebuchet MS", system-ui, sans-serif',
  mono: '"Cascadia Mono", "Consolas", "Lucida Console", monospace',
};

/** Salt-morning palette: blue-grey haze, bone salt, jade brine, ochre copper. */
export const PALETTE = {
  skyTop: '#456a80',
  skyMid: '#7fa2ad',
  skyLow: '#c6d3c9',
  horizon: '#f4ecd7',
  sun: '#fff6dc',
  sunGlow: '#f7e3b4',
  cloudLight: '#f6f1e3',
  cloudShade: '#b9cbce',
  ridgeFar: '#93a8ae',
  ridgeMid: '#6c8792',
  ridgeNear: '#4d6975',
  ridgeSun: '#c8a273',
  ridgeSunSoft: '#b58d61',
  snow: '#eef2ea',
  haze: '#ece8d6',
  salt: '#e8e2d0',
  saltWarm: '#ded1b7',
  saltPaleJade: '#d5e0d4',
  saltShade: '#bfc5b8',
  saltCrack: '#aeb4a6',
  brine: '#6fa999',
  brineDeep: '#4b857b',
  brineGlint: '#d8ede2',
  brineEdge: '#f2ecd9',
  road: '#b98a58',
  roadDark: '#8b6037',
  roadLight: '#d3a974',
  copper: '#b26a42',
  copperLight: '#d49c63',
  copperDark: '#7d4b30',
  copperDeep: '#5f3a27',
  bench: '#c88f58',
  jade: '#2e9382',
  jadeBright: '#5fe0c0',
  jadeDeep: '#1e6b61',
  jadeSoft: '#a8d7cb',
  ochre: '#d08a3e',
  ochreBright: '#f2b05a',
  ochreDark: '#8b5a2b',
  rust: '#a85a32',
  cream: '#f5f0e0',
  bone: '#efe9da',
  ink: '#132128',
  inkSoft: '#1c3038',
  inkGlass: 'rgba(15, 31, 38, 0.82)',
  inkGlassSoft: 'rgba(15, 31, 38, 0.62)',
  hudText: '#f3eedf',
  hudDim: '#a9bcc0',
  hudJade: '#63e2c2',
  hudOchre: '#f2b05a',
  hudRed: '#ff6b52',
  hudBlue: '#8fc4d6',
  plateLine: 'rgba(238, 230, 208, 0.24)',
  glassShine: 'rgba(255, 255, 255, 0.07)',
};

/** Tension gauge and line physics tuning. */
export const TENSION = {
  gaugeMax: 120,
  sweetLow: 45,
  sweetHigh: 82,
  caution: 82,
  slackBelow: 28,
  base: 16,
  speedLoad: 72,
  refSpeed: 40,
  refLength: 120,
  lengthExponent: 1.08,
  surgeLoad: 5,
  steerLoad: 7,
  reelLoad: 10,
};

/** Elevation curve of the captive line: payout lifts the kite-plane. */
export const LINE_ARC = {
  elevLow: 0.22,
  elevHigh: 0.54,
  azLimit: 1.02,
  swingFactor: 0.72,
  swingShortBonus: 0.22,
  glideSpeedFactor: 0.89,
  trimSlow: 0.82,
  trimFast: 1.14,
  brakeSpeed: 0.76,
  gearSpeed: 0.93,
};

/** Deck and barge geometry. */
export const DECK = {
  halfLength: 74,
  halfWidth: 10,
  height: 2.4,
  lateral: 46,
  canalWidth: 18,
  touchdownProbe: 1.0,
  crashAltitude: 0.9,
};

/** The winch truck is drawn a little larger than life so its cab, drum and boom read from the chase camera. */
export const TRUCK_SCALE = 1.32;

/** Chase camera rig. */
export const CAMERA = {
  back: 49,
  up: 8.1,
  pitch: 0.128,
  fovY: (38 * Math.PI) / 180,
  near: 0.6,
  followRate: 4.2,
  biasRate: 2.4,
  maxBias: 0.3,
  rollGain: 0.05,
};

/** Scoring, rating and stage thresholds. */
export const SCORING = {
  ringBase: 100,
  bullsEyeRadius: 3.6,
  bullsEyeBonus: 40,
  sweetRingBonus: 30,
  cleanReleaseBonus: 500,
  landingFeather: 700,
  landingGood: 420,
  landingRough: 160,
  ratingPar: 0.72,
  ratingS: 1.3,
  ratingA: 1.12,
  ratingB: 0.92,
  ratingC: 0.7,
};
