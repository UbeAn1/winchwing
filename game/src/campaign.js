// Campaign ledger: the persistent local profile (36 stage stars, 20 feats, 1,440-flight log,
// best sortie ratings), plus applyRun() which folds a finished sortie into the ledger and
// reports which feats and refits were newly unlocked. Storage failures are tolerated silently.

import { STORAGE_KEY, SCALE } from './config.js';
import { STAGES } from './sorties.js';
import { evaluateFeats, findFeat } from './feats.js';
import { unlockedRefits, refitsUnlockedBetween, REFITS } from './refits.js';
import { RATING_ORDER } from './scoring.js';

export function createEmptyProfile() {
  return {
    version: 1,
    stages: {},
    sorties: {},
    feats: {},
    log: {},
    cleared: {},
    airframes: {},
    totals: { flights: 0, landings: 0, snaps: 0, landedSnaps: 0 },
    mute: false,
    lastPlayed: 0,
  };
}

function normalizeProfile(raw) {
  const base = createEmptyProfile();
  if (!raw || typeof raw !== 'object') return base;
  return {
    ...base,
    ...raw,
    stages: raw.stages && typeof raw.stages === 'object' ? raw.stages : {},
    sorties: raw.sorties && typeof raw.sorties === 'object' ? raw.sorties : {},
    feats: raw.feats && typeof raw.feats === 'object' ? raw.feats : {},
    log: raw.log && typeof raw.log === 'object' ? raw.log : {},
    cleared: raw.cleared && typeof raw.cleared === 'object' ? raw.cleared : {},
    airframes: raw.airframes && typeof raw.airframes === 'object' ? raw.airframes : {},
    totals: { ...base.totals, ...(raw.totals || {}) },
    mute: Boolean(raw.mute),
  };
}

export function loadProfile() {
  try {
    const stored = window.localStorage.getItem(STORAGE_KEY);
    if (!stored) return createEmptyProfile();
    return normalizeProfile(JSON.parse(stored));
  } catch {
    return createEmptyProfile();
  }
}

export function saveProfile(profile) {
  try {
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(profile));
  } catch {
    // Private windows or blocked storage: progress lasts for this visit only.
  }
}

export function totalStars(profile) {
  let sum = 0;
  for (const stage of STAGES) sum += Math.min(2, profile.stages[stage.id] || 0);
  return sum;
}

export function stageStars(profile, stageId) {
  return Math.min(2, profile.stages[stageId] || 0);
}

export function stagesWithAnyStar(profile) {
  let n = 0;
  for (const stage of STAGES) if ((profile.stages[stage.id] || 0) > 0) n += 1;
  return n;
}

export function unlockedRefitIds(profile) {
  return unlockedRefits(totalStars(profile));
}

export function featsUnlockedCount(profile) {
  return Object.keys(profile.feats).length;
}

export function uniqueSortiesCleared(profile) {
  return Object.keys(profile.cleared).length;
}

export function flightLogCount(profile) {
  return Math.min(SCALE.flights, Object.keys(profile.log).length);
}

export function nextStarMilestone(profile) {
  const stars = totalStars(profile);
  let next = null;
  for (const refit of REFITS) {
    if (refit.unlockAt > stars && (next === null || refit.unlockAt < next.unlockAt)) next = refit;
  }
  return next;
}

/**
 * Fold a scored sortie summary into the profile in place. Returns:
 *   { newFeats (feat records), newRefits (refit records), prevStars, newStars, summary }
 * The summary is completed with running totals first, so feat checks can read both this run
 * and the ledger.
 */
export function applyRun(profile, summary) {
  const prevStars = totalStars(profile);
  const prevBest = profile.sorties[summary.sortieId] || null;

  if (summary.flightKey) profile.log[summary.flightKey] = true;
  profile.totals.flights += 1;
  if (summary.landed) {
    profile.totals.landings += 1;
    profile.cleared[summary.sortieId] = true;
    if (summary.releaseCause === 'snap') profile.totals.landedSnaps += 1;
    profile.airframes[summary.airframeId] = true;
  }
  if (summary.releaseCause === 'snap') profile.totals.snaps += 1;

  const stageIds = [`${summary.sortieId}-a`, `${summary.sortieId}-b`, `${summary.sortieId}-c`];
  const gained = [summary.stageStars.tether, summary.stageStars.break, summary.stageStars.deck];
  const gainedStageStars = { a: 0, b: 0, c: 0 };
  ['a', 'b', 'c'].forEach((key, i) => {
    const id = stageIds[i];
    const before = profile.stages[id] || 0;
    if (gained[i] > before) {
      profile.stages[id] = gained[i];
      gainedStageStars[key] = gained[i];
    }
  });

  if (
    !prevBest ||
    summary.totalScore > (prevBest.score || 0) ||
    (RATING_ORDER[summary.rating] || 0) > (RATING_ORDER[prevBest.rating] || 0)
  ) {
    profile.sorties[summary.sortieId] = {
      score: Math.max(summary.totalScore, prevBest ? prevBest.score || 0 : 0),
      rating:
        (RATING_ORDER[summary.rating] || 0) >= (RATING_ORDER[prevBest ? prevBest.rating : 'D'] || 0)
          ? summary.rating
          : prevBest.rating,
    };
  }

  summary.totalLandings = profile.totals.landings;
  summary.totalSnaps = profile.totals.snaps;
  summary.landedSnaps = profile.totals.landedSnaps;
  summary.uniqueSorties = Object.keys(profile.cleared).length;
  summary.logCount = Object.keys(profile.log).length;
  summary.totalFlights = profile.totals.flights;
  summary.totalStars = totalStars(profile);
  summary.stageIds = stageIds;

  const earnedIds = evaluateFeats(summary);
  const newFeats = [];
  for (const id of earnedIds) {
    if (!profile.feats[id]) {
      profile.feats[id] = true;
      const feat = findFeat(id);
      if (feat) newFeats.push(feat);
    }
  }

  const newStars = totalStars(profile);
  const newRefits = refitsUnlockedBetween(prevStars, newStars);
  profile.lastPlayed = Date.now();

  return { newFeats, newRefits, prevStars, newStars, summary, gainedStageStars, prevBest };
}
