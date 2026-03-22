/**
 * Fighter progression and regression system.
 * Age curves, training, performance-based stat changes, confidence/morale.
 */

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

/**
 * Get the peak age range for a fighter's style.
 */
function getPeakRange(style) {
  switch (style) {
    case 'wrestler': return { start: 28, end: 34 };
    case 'bjj': return { start: 28, end: 35 };
    case 'striker': return { start: 26, end: 32 };
    case 'balanced': return { start: 27, end: 33 };
    default: return { start: 27, end: 33 };
  }
}

/**
 * Calculate age-based stat modifier for weekly progression.
 * Returns a multiplier: >1 = growing, 1 = peak, <1 = declining.
 */
export function getAgeModifier(age, style) {
  const peak = getPeakRange(style);

  if (age < peak.start) {
    // Pre-peak: growing faster
    return 1.2 + (peak.start - age) * 0.05;
  } else if (age >= peak.start && age <= peak.end) {
    // Peak: stable
    return 1.0;
  } else if (age <= peak.end + 3) {
    // Early decline
    return 0.98 - (age - peak.end) * 0.02;
  } else {
    // Accelerated decline
    return 0.90 - (age - peak.end - 3) * 0.04;
  }
}

/**
 * Apply weekly training effects to a fighter.
 * @param {Object} fighter - The fighter object
 * @param {Object} gym - The gym they train at (from gyms.js)
 * @param {string} focus - Training focus: 'striking', 'wrestling', 'cardio', 'submission', 'sparring', 'light'
 */
export function applyTraining(fighter, gym, focus) {
  const ageMod = getAgeModifier(fighter.age, fighter.style);
  const gymQuality = gym ? gym.quality : 2;
  const coachBonus = gym && gym.specialty === focus ? gym.coachBonus || 0 : 0;
  const moraleBonus = fighter.morale > 70 ? 0.3 : fighter.morale < 30 ? -0.3 : 0;
  const confidenceBonus = (fighter.confidence || 50) > 70 ? 0.2 : 0;

  // Base weekly stat gain (very small per week)
  const baseGain = 0.15 * (gymQuality / 3) * ageMod + moraleBonus * 0.1 + confidenceBonus * 0.1;

  const gains = {};

  switch (focus) {
    case 'striking':
      gains.striking = baseGain * 1.5 + coachBonus * 0.05;
      gains.speed = baseGain * 0.3;
      break;
    case 'wrestling':
      gains.wrestling = baseGain * 1.5 + coachBonus * 0.05;
      gains.cardio = baseGain * 0.3;
      break;
    case 'submission':
      gains.submission = baseGain * 1.5 + coachBonus * 0.05;
      gains.wrestling = baseGain * 0.2;
      break;
    case 'cardio':
      gains.cardio = baseGain * 2.0;
      gains.chin = baseGain * 0.1;
      break;
    case 'sparring':
      // Faster overall but injury risk
      gains.striking = baseGain * 0.8;
      gains.wrestling = baseGain * 0.6;
      gains.submission = baseGain * 0.4;
      gains.cardio = baseGain * 0.5;
      gains.speed = baseGain * 0.3;
      // Sparring injury risk (minor)
      if (Math.random() < 0.02) {
        fighter.injured = true;
        fighter.injuryWeeksLeft = randInt(1, 3);
        fighter.injuryType = 'training_injury';
      }
      break;
    case 'light':
    default:
      // Minimal gains but fighter stays fresh
      gains.cardio = baseGain * 0.3;
      break;
  }

  // Apply gains (accumulated as fractions, applied when >= 1)
  if (!fighter.statAccumulator) fighter.statAccumulator = {};

  for (const [stat, gain] of Object.entries(gains)) {
    if (gain <= 0) continue;
    if (fighter.stats[stat] === undefined) continue;

    // Diminishing returns as stat gets higher
    const diminishing = stat === 'chin' ? 1.0 : Math.max(0.3, 1.0 - fighter.stats[stat] / 150);
    const adjustedGain = gain * diminishing;

    if (!fighter.statAccumulator[stat]) fighter.statAccumulator[stat] = 0;
    fighter.statAccumulator[stat] += adjustedGain;

    if (fighter.statAccumulator[stat] >= 1) {
      const intGain = Math.floor(fighter.statAccumulator[stat]);
      fighter.stats[stat] = clamp(fighter.stats[stat] + intGain, 1, 99);
      fighter.statAccumulator[stat] -= intGain;
    }
  }
}

/**
 * Apply age-based weekly decline for post-peak fighters.
 */
export function applyAgeDecline(fighter) {
  const ageMod = getAgeModifier(fighter.age, fighter.style);
  if (ageMod >= 1.0) return []; // No decline if at or before peak

  const declineRate = (1.0 - ageMod) * 0.1;
  const changes = [];

  if (!fighter.declineAccumulator) fighter.declineAccumulator = {};

  const stats = ['striking', 'wrestling', 'submission', 'cardio', 'chin', 'speed'];
  for (const stat of stats) {
    if (fighter.stats[stat] === undefined) continue;

    // Chin and speed decline faster
    const statMult = (stat === 'chin' || stat === 'speed') ? 1.5 : 1.0;
    const decline = declineRate * statMult;

    if (!fighter.declineAccumulator[stat]) fighter.declineAccumulator[stat] = 0;
    fighter.declineAccumulator[stat] += decline;

    if (fighter.declineAccumulator[stat] >= 1) {
      const intDecline = Math.floor(fighter.declineAccumulator[stat]);
      const oldVal = fighter.stats[stat];
      fighter.stats[stat] = clamp(fighter.stats[stat] - intDecline, 20, 99);
      fighter.declineAccumulator[stat] -= intDecline;
      if (oldVal !== fighter.stats[stat]) {
        changes.push({ stat, oldVal, newVal: fighter.stats[stat] });
      }
    }
  }

  return changes;
}

/**
 * Apply inactivity rust if fighter hasn't fought in 12+ weeks.
 */
export function applyInactivityRust(fighter) {
  if (!fighter.weeksSinceLastFight) return;
  if (fighter.weeksSinceLastFight < 12) return;

  const rustRate = Math.min(0.3, (fighter.weeksSinceLastFight - 12) * 0.02);
  if (!fighter.rustAccumulator) fighter.rustAccumulator = {};

  for (const stat of ['striking', 'wrestling', 'submission', 'speed']) {
    if (!fighter.rustAccumulator[stat]) fighter.rustAccumulator[stat] = 0;
    fighter.rustAccumulator[stat] += rustRate;

    if (fighter.rustAccumulator[stat] >= 1) {
      fighter.stats[stat] = clamp(fighter.stats[stat] - 1, 30, 99);
      fighter.rustAccumulator[stat] = 0;
    }
  }
}

/**
 * Apply performance-based progression after a fight.
 */
export function applyFightProgression(fighter, fightResult) {
  const won = fightResult.won;
  const method = fightResult.method || '';
  const wasFinish = method.includes('KO') || method.includes('Submission');
  const wasDominant = fightResult.dominanceScore > 70;
  const wasWar = fightResult.totalRounds >= 3 && fightResult.closeRounds >= 2;

  // Confidence
  if (!fighter.confidence) fighter.confidence = 50;

  if (won) {
    fighter.confidence = clamp(fighter.confidence + randInt(5, 15), 0, 100);
    if (wasFinish) fighter.confidence = clamp(fighter.confidence + 5, 0, 100);
    if (wasDominant) fighter.confidence = clamp(fighter.confidence + 3, 0, 100);

    // Stat boosts from winning
    const boostAmount = wasFinish ? 2 : wasDominant ? 1.5 : 1;

    // Boost the stat most used in the win
    if (method.includes('KO') || method.includes('TKO')) {
      fighter.stats.striking = clamp(fighter.stats.striking + Math.ceil(boostAmount), 1, 99);
      fighter.stats.power = clamp((fighter.stats.power || fighter.stats.striking) + 1, 1, 99);
    } else if (method.includes('Submission')) {
      fighter.stats.submission = clamp(fighter.stats.submission + Math.ceil(boostAmount), 1, 99);
    } else if (method.includes('Decision')) {
      // Small all-around boost
      fighter.stats.cardio = clamp(fighter.stats.cardio + 1, 1, 99);
    }

    // Win streak bonus
    fighter.winStreak = (fighter.winStreak || 0) + 1;
    fighter.lossStreak = 0;
    fighter.popularity = clamp(fighter.popularity + randInt(2, 8 + (wasFinish ? 5 : 0)), 0, 100);
  } else {
    fighter.confidence = clamp(fighter.confidence - randInt(8, 20), 0, 100);
    fighter.winStreak = 0;
    fighter.lossStreak = (fighter.lossStreak || 0) + 1;

    // Chin degradation on KO loss
    if (method.includes('KO')) {
      fighter.koLosses = (fighter.koLosses || 0) + 1;
      fighter.consecutiveKOLosses = (fighter.consecutiveKOLosses || 0) + 1;
      const chinLoss = randInt(1, 3) + (fighter.koLosses > 3 ? 2 : 0);
      fighter.stats.chin = clamp(fighter.stats.chin - chinLoss, 15, 99);
    } else {
      fighter.consecutiveKOLosses = 0;
    }

    fighter.popularity = clamp(fighter.popularity - randInt(1, 5), 0, 100);
  }

  // War bonus — both fighters get popularity even in loss
  if (wasWar) {
    fighter.popularity = clamp(fighter.popularity + randInt(3, 8), 0, 100);
    // But wars take a physical toll
    fighter.stats.chin = clamp(fighter.stats.chin - 1, 20, 99);
  }

  // Morale
  if (won) {
    fighter.morale = clamp(fighter.morale + randInt(5, 15), 0, 100);
  } else {
    fighter.morale = clamp(fighter.morale - randInt(5, 20), 0, 100);
  }

  // Reset weeks since last fight
  fighter.weeksSinceLastFight = 0;
}

/**
 * Check if a fighter's doctor/advisor recommends retirement.
 */
export function checkRetirementAdvisory(fighter) {
  const reasons = [];

  if (fighter.age >= 38) reasons.push('Advanced age');
  if (fighter.koLosses >= 4) reasons.push('Accumulated knockout losses');
  if (fighter.consecutiveKOLosses >= 3) reasons.push('Three consecutive KO/TKO losses');
  if (fighter.stats.chin <= 25) reasons.push('Severely diminished chin durability');
  if (fighter.lossStreak >= 5) reasons.push('Extended losing streak');

  const shouldRetire = reasons.length >= 2 || (fighter.age >= 42) ||
    (fighter.consecutiveKOLosses >= 3 && fighter.age >= 35);

  return { shouldRetire, reasons };
}

/**
 * Age a fighter by one year (called on birthday / yearly tick).
 */
export function ageFighter(fighter) {
  fighter.age++;
  // Speed naturally declines with age
  if (fighter.age >= 33) {
    fighter.stats.speed = clamp((fighter.stats.speed || 70) - 1, 30, 99);
  }
}
