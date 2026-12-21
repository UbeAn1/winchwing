// The 20 WINCHWING feats. Each feat is a named achievement checked from a completed sortie's
// summary (the debrief record) plus the entrant's running ledger totals. The debrief and the
// hangar both read this table, so a feat is displayed and tested from the same source.

export const FEATS = [
  {
    id: 'firstLine',
    code: 'F01',
    name: 'FIRST LINE',
    desc: 'Set a winchwing down on the recovery barge.',
    check: (s) => s.landed,
  },
  {
    id: 'threader',
    code: 'F02',
    name: 'THREADER',
    desc: 'Thread five rings without a miss in one line run.',
    check: (s) => s.bestChain >= 5,
  },
  {
    id: 'cleanRelease',
    code: 'F03',
    name: 'CLEAN RELEASE',
    desc: 'Finish a line run with every ring and no overload.',
    check: (s) => s.releaseCause === 'clean',
  },
  {
    id: 'tensionPilot',
    code: 'F04',
    name: 'TENSION PILOT',
    desc: 'Hold the needle in the jade band for 25 seconds in a sortie.',
    check: (s) => s.sweetSeconds >= 25,
  },
  {
    id: 'featherDeck',
    code: 'F05',
    name: 'FEATHER DECK',
    desc: 'Land settled and aligned: a feather-grade barge touchdown.',
    check: (s) => s.landed && s.landing && s.landing.quality === 'feather',
  },
  {
    id: 'snapSaved',
    code: 'F06',
    name: 'SNAP SAVED',
    desc: 'Recover on the barge after the line parts under load.',
    check: (s) => s.landed && s.releaseCause === 'snap',
  },
  {
    id: 'crosswindDeck',
    code: 'F07',
    name: 'CROSSWIND DECK',
    desc: 'Complete a sortie with the crosswind setting.',
    check: (s) => s.landed && s.windId === 'cross',
  },
  {
    id: 'galeHand',
    code: 'F08',
    name: 'GALE HAND',
    desc: 'Complete a sortie in the salt gale.',
    check: (s) => s.landed && s.windId === 'gale',
  },
  {
    id: 'copperOx',
    code: 'F09',
    name: 'COPPER OX',
    desc: 'Complete a sortie on the OXEN T-9 airframe.',
    check: (s) => s.landed && s.airframeId === 'oxen',
  },
  {
    id: 'saltPipit',
    code: 'F10',
    name: 'SALT PIPIT',
    desc: 'Complete a sortie on the WREN L-2 airframe.',
    check: (s) => s.landed && s.airframeId === 'wren',
  },
  {
    id: 'longHaul',
    code: 'F11',
    name: 'LONG HAUL',
    desc: 'Complete a sortie on the LONG HAUL 14 line setting.',
    check: (s) => s.landed && s.lineId === 'long14',
  },
  {
    id: 'perfectTether',
    code: 'F12',
    name: 'PERFECT TETHER',
    desc: 'Thread every ring of a sortie.',
    check: (s) => s.ringTotal > 0 && s.ringsPassed === s.ringTotal,
  },
  {
    id: 'surgeSurgeon',
    code: 'F13',
    name: 'SURGE SURGEON',
    desc: 'Use winch surge for 8 seconds and still release clean.',
    check: (s) => s.surgeSeconds >= 8 && s.releaseCause === 'clean',
  },
  {
    id: 'deadCentre',
    code: 'F14',
    name: 'DEAD CENTRE',
    desc: 'Pass a ring within 3.6 m of its core.',
    check: (s) => s.bullsEye >= 1,
  },
  {
    id: 'saltRunner',
    code: 'F15',
    name: 'SALT RUNNER',
    desc: 'Complete three different sorties.',
    check: (s) => s.uniqueSorties >= 3,
  },
  {
    id: 'copperStepper',
    code: 'F16',
    name: 'COPPER STEPPER',
    desc: 'Complete sortie 04 or any later sortie.',
    check: (s) => s.landed && s.sortieIndex >= 4,
  },
  {
    id: 'highBench',
    code: 'F17',
    name: 'HIGH BENCH',
    desc: 'Complete a sortie after climbing past 70 m on the line.',
    check: (s) => s.landed && s.maxAlt >= 70,
  },
  {
    id: 'chainArchitect',
    code: 'F18',
    name: 'CHAIN ARCHITECT',
    desc: 'Reach a chain of eight rings in one line run.',
    check: (s) => s.bestChain >= 8,
  },
  {
    id: 'bargeRegular',
    code: 'F19',
    name: 'BARGE REGULAR',
    desc: 'Set down on the barge five times.',
    check: (s) => s.totalLandings >= 5,
  },
  {
    id: 'saltCrown',
    code: 'F20',
    name: 'SALT CROWN',
    desc: 'Complete sortie 12, the Salt Crown finale.',
    check: (s) => s.landed && s.sortieIndex === 12,
  },
];

export const FEAT_IDS = FEATS.map((feat) => feat.id);

export function findFeat(id) {
  return FEATS.find((feat) => feat.id === id) || null;
}

/** Evaluate every feat against a sortie summary; returns the ids earned (new or old). */
export function evaluateFeats(summary) {
  const earned = [];
  for (const feat of FEATS) {
    let ok = false;
    try {
      ok = Boolean(feat.check(summary));
    } catch {
      ok = false;
    }
    if (ok) earned.push(feat.id);
  }
  return earned;
}
