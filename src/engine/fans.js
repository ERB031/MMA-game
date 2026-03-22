/**
 * Fan engagement and event quality system.
 * Determines hype, PPV buys, and consequences of bad/good booking.
 */

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

/**
 * Calculate hype score for a single fight matchup.
 */
export function calculateFightHype(fighter1, fighter2, relationships, isChampionship = false) {
  let hype = 0;

  // Base: average popularity of both fighters
  const avgPop = (fighter1.popularity + fighter2.popularity) / 2;
  hype += avgPop * 0.4;

  // Star power bonus (if either is very popular)
  const maxPop = Math.max(fighter1.popularity, fighter2.popularity);
  if (maxPop > 80) hype += 15;
  if (maxPop > 90) hype += 10;

  // Ranking proximity (closer ranks = more competitive = more interesting)
  const rank1 = fighter1.ranking || 15;
  const rank2 = fighter2.ranking || 15;
  const rankDiff = Math.abs(rank1 - rank2);
  if (rankDiff <= 2) hype += 15;
  else if (rankDiff <= 5) hype += 8;
  else if (rankDiff > 10) hype -= 10; // Mismatch penalty

  // Skill gap penalty (mismatches are boring for fans)
  const ovr1 = overallRating(fighter1);
  const ovr2 = overallRating(fighter2);
  const skillGap = Math.abs(ovr1 - ovr2);
  if (skillGap > 20) hype -= 15;
  else if (skillGap > 15) hype -= 8;
  else if (skillGap < 5) hype += 10; // Very evenly matched

  // Championship stakes
  if (isChampionship) hype += 25;

  // Relationship/rivalry bonus
  if (relationships) {
    const relHype = relationships.getMatchupHype(fighter1.id, fighter2.id);
    hype *= relHype;
  }

  // Style matchup appeal
  hype += getStyleAppeal(fighter1.style, fighter2.style);

  // Recent finish bonus (exciting fighters)
  if (fighter1.recentFinish) hype += 5;
  if (fighter2.recentFinish) hype += 5;

  // Win streak hype
  if ((fighter1.winStreak || 0) >= 3) hype += 5;
  if ((fighter2.winStreak || 0) >= 3) hype += 5;

  return Math.max(0, Math.round(hype));
}

/**
 * Style matchup appeal (how exciting the style clash is for fans).
 */
function getStyleAppeal(style1, style2) {
  const appeal = {
    'striker-striker': 12,     // Fireworks!
    'striker-balanced': 6,
    'striker-wrestler': 3,     // Stylistic clash — can be boring or amazing
    'striker-bjj': 5,
    'wrestler-wrestler': -5,   // Often boring for casuals
    'wrestler-balanced': 0,
    'wrestler-bjj': 4,
    'bjj-bjj': 2,
    'bjj-balanced': 3,
    'balanced-balanced': 5,
  };

  const key1 = `${style1}-${style2}`;
  const key2 = `${style2}-${style1}`;
  return appeal[key1] ?? appeal[key2] ?? 0;
}

function overallRating(fighter) {
  const s = fighter.stats;
  return Math.floor(((s.striking || 50) + (s.wrestling || 50) + (s.submission || 50) + (s.cardio || 50) + (s.chin || 50)) / 5);
}

/**
 * Calculate overall card quality (sum of fight hypes).
 */
export function calculateCardQuality(fights, relationships) {
  let total = 0;
  for (const fight of fights) {
    const hype = calculateFightHype(
      fight.fighter1,
      fight.fighter2,
      relationships,
      fight.isChampionship || false
    );
    total += hype;
  }
  return total;
}

/**
 * Calculate post-event fan satisfaction based on actual fight results.
 */
export function calculateFanSatisfaction(fightResults, preEventHype) {
  let satisfaction = 50; // baseline

  for (const result of fightResults) {
    // Finishes make fans happy
    if (result.method.includes('KO') || result.method.includes('TKO')) {
      satisfaction += 8;
    } else if (result.method.includes('Submission')) {
      satisfaction += 6;
    } else if (result.method.includes('Split')) {
      satisfaction += 4; // Close fight
    } else {
      satisfaction += 1; // Boring decision
    }

    // Did the fight live up to hype?
    if (result.fightQuality > 70) satisfaction += 5;
    if (result.fightQuality < 30) satisfaction -= 5;
  }

  // Scale by number of fights
  satisfaction = satisfaction / Math.max(1, fightResults.length) * fightResults.length / 3;

  return clamp(Math.round(satisfaction), 0, 100);
}

/**
 * Calculate PPV buys based on card quality and org reputation.
 */
export function calculatePPVBuys(cardQuality, orgReputation, fanCount) {
  const baseBuys = fanCount * 0.001; // 0.1% of fans consider buying
  const qualityMultiplier = 0.5 + (cardQuality / 100) * 1.5;
  const repMultiplier = 0.5 + (orgReputation / 100) * 0.5;

  const buys = Math.round(baseBuys * qualityMultiplier * repMultiplier * (0.8 + Math.random() * 0.4));
  return Math.max(1000, buys);
}

/**
 * Calculate gate revenue based on card quality and venue.
 */
export function calculateGateRevenue(cardQuality, venueCapacity, ticketPrice, orgReputation) {
  const fillPercent = clamp(0.4 + (cardQuality / 200) + (orgReputation / 300), 0.3, 1.0);
  const attendance = Math.round(venueCapacity * fillPercent);
  const revenue = attendance * ticketPrice;
  return { attendance, revenue: Math.round(revenue) };
}

/**
 * Update org fan count based on event satisfaction.
 */
export function updateFanCount(currentFans, satisfaction, orgReputation) {
  let change = 0;

  if (satisfaction >= 70) {
    change = Math.round(currentFans * randInt(1, 3) / 100); // +1-3%
  } else if (satisfaction >= 50) {
    change = Math.round(currentFans * randInt(0, 1) / 100); // 0-1%
  } else if (satisfaction >= 30) {
    change = -Math.round(currentFans * randInt(1, 2) / 100); // -1-2%
  } else {
    change = -Math.round(currentFans * randInt(2, 5) / 100); // -2-5%
  }

  return Math.max(1000, currentFans + change);
}

/**
 * Check for rematch fatigue (diminishing returns on rematches).
 */
export function getRematchPenalty(fighter1Id, fighter2Id, fightHistory) {
  let prevFights = 0;
  for (const h of fightHistory || []) {
    if ((h.fighter1Id === fighter1Id && h.fighter2Id === fighter2Id) ||
        (h.fighter1Id === fighter2Id && h.fighter2Id === fighter1Id)) {
      prevFights++;
    }
  }

  if (prevFights === 0) return 1.0;
  if (prevFights === 1) return 0.85; // Rematch still okay
  if (prevFights === 2) return 0.6;  // Trilogy fatigue
  return 0.3; // Nobody wants a 4th fight
}

/**
 * TV Deal evaluation — called periodically to renegotiate.
 */
export function evaluateTVDeal(org) {
  const fanScore = Math.log10(Math.max(1000, org.fanCount || 10000)) * 20;
  const repScore = (org.reputation || 50) * 0.5;
  const qualityScore = (org.avgEventQuality || 50) * 0.3;

  const dealScore = fanScore + repScore + qualityScore;

  // Base deal value
  let dealValue;
  if (dealScore > 120) dealValue = randInt(400000, 600000);
  else if (dealScore > 90) dealValue = randInt(200000, 400000);
  else if (dealScore > 60) dealValue = randInt(80000, 200000);
  else if (dealScore > 30) dealValue = randInt(30000, 80000);
  else dealValue = randInt(10000, 30000);

  return { weeklyValue: dealValue, dealScore };
}
