// Debrief maths: turns a finished sortie's raw result into a rated flight record with par score,
// rating letter, three stage star rows (TETHER / BREAK / DECK) and the numbers the debrief card
// and feat checks read.

import { SCORING } from './config.js';
import { roundTo } from './math.js';

export const RATING_LABELS = {
  S: 'SALT ACE',
  A: 'LINE HAND',
  B: 'WINCH PILOT',
  C: 'SALT RUNNER',
  D: 'MISHAP',
};

/** Par preview for the sortie board (same formula summarizeRun uses). */
export function estimatePar(spec) {
  const n = spec.sortie.rings;
  const basePar =
    ((n * (n + 1)) / 2) * SCORING.ringBase * SCORING.ratingPar + 140 + SCORING.cleanReleaseBonus + SCORING.landingGood;
  return Math.round(basePar * spec.scoreScale * (spec.sortie.parBase || 1));
}

export const RATING_ORDER = { D: 1, C: 2, B: 3, A: 4, S: 5 };

export function ratingLabel(letter) {
  return RATING_LABELS[letter] || 'SALT RUNNER';
}

export function ratingFromRatio(ratio) {
  if (ratio >= SCORING.ratingS) return 'S';
  if (ratio >= SCORING.ratingA) return 'A';
  if (ratio >= SCORING.ratingB) return 'B';
  if (ratio >= SCORING.ratingC) return 'C';
  return 'D';
}

/** Compute the three stage star rows for a run (each 0, 1 or 2). */
export function computeStageStars(raw) {
  const tether = raw.releaseCause === 'clean' ? 2 : raw.ringsPassed >= Math.ceil(raw.ringTotal * 0.6) ? 1 : 0;
  const breakStage = raw.releaseCause === 'clean' ? 2 : raw.releaseCause === 'snap' ? 0 : 1;
  const deck = raw.landingQuality === 'feather' || raw.landingQuality === 'good' ? 2 : raw.landingQuality === 'rough' ? 1 : 0;
  return { tether, break: breakStage, deck };
}

/**
 * Build the rated summary for one sortie. `setup` supplies ids (windId, airframeId, lineId,
 * sortieId, flightKey, flightNumber); `spec` supplies the frozen flight specification.
 */
export function summarizeRun(raw, setup, spec) {
  const sortie = spec.sortie;
  const prestige = sortie.parBase || 1;
  const par = estimatePar(spec);
  const totalScore = Math.round(raw.rawScore * spec.scoreScale * prestige);
  const ratio = par > 0 ? totalScore / par : 0;
  let rating = ratingFromRatio(ratio);
  if (!raw.landed && rating !== 'D') rating = 'C';
  const stageStars = computeStageStars(raw);
  const starsEarned = stageStars.tether + stageStars.break + stageStars.deck;
  return {
    ...raw,
    sortieId: setup.sortieId || spec.sortieId,
    sortieIndex: sortie.index,
    sortieName: sortie.name,
    windId: setup.windId || spec.windId,
    airframeId: setup.airframeId || spec.airframeId,
    lineId: setup.lineId || spec.lineId,
    windName: spec.wind.name,
    airframeName: spec.airframe.name,
    lineName: spec.line.name,
    flightKey: setup.flightKey || raw.flightKey,
    flightNumber: setup.flightNumber ?? raw.flightNumber ?? 0,
    par,
    totalScore,
    ratio: roundTo(ratio, 3),
    rating,
    ratingLabel: ratingLabel(rating),
    stageStars,
    starsEarned,
    landed: Boolean(raw.landed),
  };
}
