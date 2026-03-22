/**
 * Injury system — dynamic in-fight injuries, post-fight reports, medical suspensions.
 */

export const CUT_LOCATIONS = ['left eyebrow', 'right eyebrow', 'left cheekbone', 'right cheekbone', 'bridge of nose', 'forehead', 'lip'];
export const CUT_SEVERITY = ['minor', 'deep', 'severe'];

export const BONE_INJURIES = [
  { type: 'broken_nose', label: 'Broken Nose', recovery: [4, 8], affects: 'cardio', penalty: -5 },
  { type: 'orbital_fracture', label: 'Orbital Fracture', recovery: [12, 24], affects: 'chin', penalty: -3 },
  { type: 'broken_jaw', label: 'Broken Jaw', recovery: [12, 20], affects: 'chin', penalty: -5 },
  { type: 'broken_hand', label: 'Broken Hand', recovery: [8, 16], affects: 'striking', penalty: -3 },
  { type: 'broken_foot', label: 'Broken Foot', recovery: [8, 14], affects: 'striking', penalty: -2 },
  { type: 'rib_fracture', label: 'Rib Fracture', recovery: [8, 16], affects: 'cardio', penalty: -5 },
];

export const JOINT_INJURIES = [
  { type: 'torn_acl', label: 'Torn ACL', recovery: [36, 52], affects: 'speed', penalty: -8, permanent: -3 },
  { type: 'torn_mcl', label: 'Torn MCL', recovery: [20, 36], affects: 'speed', penalty: -5, permanent: -2 },
  { type: 'dislocated_shoulder', label: 'Dislocated Shoulder', recovery: [12, 24], affects: 'wrestling', penalty: -4, permanent: -1 },
  { type: 'torn_rotator_cuff', label: 'Torn Rotator Cuff', recovery: [24, 40], affects: 'striking', penalty: -6, permanent: -2 },
];

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function rollChance(pct) {
  return Math.random() * 100 < pct;
}

/**
 * Check for a new cut during a striking exchange.
 */
export function checkForCut(defender, attackPower, isElbow = false) {
  const cutChance = isElbow ? 12 + attackPower / 8 : 3 + attackPower / 15;
  const scarTissue = defender.scarTissueLevel || 0;
  const adjustedChance = cutChance + scarTissue * 4;

  if (!rollChance(adjustedChance)) return null;

  const location = CUT_LOCATIONS[randInt(0, CUT_LOCATIONS.length - 1)];

  // Check if there's already a cut at this location and worsen it
  const existingCut = (defender.activeCuts || []).find(c => c.location === location);
  if (existingCut) {
    const sevIdx = CUT_SEVERITY.indexOf(existingCut.severity);
    if (sevIdx < 2) {
      existingCut.severity = CUT_SEVERITY[sevIdx + 1];
      return { type: 'cut_worsened', cut: existingCut, isNew: false };
    }
    return null; // Already at max severity
  }

  const severity = rollChance(15) ? 'deep' : 'minor';
  const cut = { location, severity, round: 0 };

  if (!defender.activeCuts) defender.activeCuts = [];
  defender.activeCuts.push(cut);

  return { type: 'new_cut', cut, isNew: true };
}

/**
 * Check for bone injury from a powerful strike.
 */
export function checkForBoneInjury(defender, attackPower, strikeType) {
  let chance = attackPower / 20 - 2;

  if (strikeType === 'head_kick' || strikeType === 'elbow') chance += 3;
  if (strikeType === 'body_kick') chance += 2;

  if (!rollChance(chance)) return null;

  // Pick relevant injury based on strike type
  let candidates;
  if (strikeType === 'body_kick' || strikeType === 'body shot') {
    candidates = BONE_INJURIES.filter(b => b.type === 'rib_fracture');
  } else if (strikeType === 'head_kick' || strikeType === 'elbow' || strikeType === 'hook' || strikeType === 'uppercut') {
    candidates = BONE_INJURIES.filter(b => ['broken_nose', 'orbital_fracture', 'broken_jaw'].includes(b.type));
  } else {
    candidates = BONE_INJURIES.filter(b => ['broken_nose', 'broken_hand'].includes(b.type));
  }

  if (candidates.length === 0) return null;
  return candidates[randInt(0, candidates.length - 1)];
}

/**
 * Check for joint injury (rare, usually from checked kicks or submissions).
 */
export function checkForJointInjury(fighter, context) {
  let chance = 1;
  if (context === 'checked_kick') chance = 4;
  if (context === 'submission_defense') chance = 2;
  if (context === 'failed_takedown') chance = 1.5;

  if (!rollChance(chance)) return null;

  let candidates;
  if (context === 'checked_kick') {
    candidates = JOINT_INJURIES.filter(j => j.type === 'torn_acl' || j.type === 'torn_mcl');
  } else if (context === 'submission_defense') {
    candidates = JOINT_INJURIES.filter(j => j.type === 'dislocated_shoulder' || j.type === 'torn_rotator_cuff');
  } else {
    candidates = JOINT_INJURIES;
  }

  if (candidates.length === 0) return null;
  return candidates[randInt(0, candidates.length - 1)];
}

/**
 * Check if a cut is severe enough to cause doctor stoppage.
 */
export function checkDoctorStoppage(fighter) {
  if (!fighter.activeCuts) return null;

  for (const cut of fighter.activeCuts) {
    if (cut.severity === 'severe') {
      if (rollChance(70)) return cut;
    }
    if (cut.severity === 'deep') {
      if (rollChance(15)) return cut;
    }
  }
  return null;
}

/**
 * Check for corner stoppage (corner throws in towel).
 */
export function checkCornerStoppage(fighter, hpPercent, roundNum) {
  if (roundNum < 2) return false;
  if (hpPercent > 30) return false;

  const chance = (30 - hpPercent) * 1.5;
  return rollChance(chance);
}

/**
 * Generate post-fight injury report.
 */
export function generateInjuryReport(fighter, fightData) {
  const report = {
    fighter: fighter.name,
    fighterId: fighter.id,
    injuries: [],
    medicalSuspension: 0,
    description: [],
  };

  // KO/TKO loss always has mandatory suspension
  if (fightData.lost && fightData.method.includes('KO')) {
    const weeks = randInt(4, 8);
    report.medicalSuspension = Math.max(report.medicalSuspension, weeks);
    report.description.push(`Mandatory ${weeks * 7}-day no-contact suspension following KO/TKO loss`);

    // Consecutive KO losses
    if (fighter.consecutiveKOLosses >= 2) {
      const extraWeeks = randInt(4, 12);
      report.medicalSuspension += extraWeeks;
      report.description.push(`Extended suspension due to consecutive KO/TKO losses — additional ${extraWeeks} weeks`);
    }
  }

  // Process cuts
  if (fightData.cuts && fightData.cuts.length > 0) {
    for (const cut of fightData.cuts) {
      if (cut.severity === 'deep' || cut.severity === 'severe') {
        const stitches = cut.severity === 'severe' ? randInt(12, 20) : randInt(4, 10);
        const weeks = cut.severity === 'severe' ? randInt(8, 12) : randInt(6, 8);
        report.medicalSuspension = Math.max(report.medicalSuspension, weeks);
        report.injuries.push({ type: 'cut', location: cut.location, severity: cut.severity, stitches });
        report.description.push(`${cut.severity === 'severe' ? 'Deep' : 'Moderate'} laceration above the ${cut.location} requiring ${stitches} stitches — ${weeks}-week recovery`);
      }
    }
  }

  // Process bone injuries
  if (fightData.boneInjuries && fightData.boneInjuries.length > 0) {
    for (const injury of fightData.boneInjuries) {
      const weeks = randInt(injury.recovery[0], injury.recovery[1]);
      report.medicalSuspension = Math.max(report.medicalSuspension, weeks);
      report.injuries.push({ type: 'bone', injury });
      report.description.push(`Diagnosed with ${injury.label.toLowerCase()} — minimum ${weeks}-week medical suspension`);
    }
  }

  // Process joint injuries
  if (fightData.jointInjuries && fightData.jointInjuries.length > 0) {
    for (const injury of fightData.jointInjuries) {
      const weeks = randInt(injury.recovery[0], injury.recovery[1]);
      report.medicalSuspension = Math.max(report.medicalSuspension, weeks);
      report.injuries.push({ type: 'joint', injury, permanentPenalty: injury.permanent });
      const months = Math.round(weeks / 4.3);
      report.description.push(`MRI reveals ${injury.label.toLowerCase()} — estimated ${months}-month recovery`);
    }
  }

  return report;
}

/**
 * Apply permanent damage from career wear.
 */
export function applyPermanentDamage(fighter) {
  const changes = [];

  // Glass chin from multiple KO losses
  if (fighter.koLosses >= 3 && !fighter.permanentFlags?.glassChin) {
    const penalty = Math.min(15, fighter.koLosses * 3);
    fighter.stats.chin = Math.max(20, fighter.stats.chin - penalty);
    if (!fighter.permanentFlags) fighter.permanentFlags = {};
    fighter.permanentFlags.glassChin = true;
    changes.push(`${fighter.name} has developed a "glass chin" — chin durability permanently reduced`);
  }

  // Scar tissue from accumulated cuts
  if ((fighter.careerCuts || 0) >= 5) {
    fighter.scarTissueLevel = Math.min(5, Math.floor(fighter.careerCuts / 3));
    changes.push(`${fighter.name} has significant scar tissue — more susceptible to cuts`);
  }

  return changes;
}
