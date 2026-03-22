/**
 * Financial system — revenue, expenses, contracts, event economics.
 */

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export const VENUES = [
  { id: 'small_arena', name: 'Local Arena', capacity: 2000, rentalCost: 15000 },
  { id: 'medium_arena', name: 'Regional Arena', capacity: 5000, rentalCost: 40000 },
  { id: 'large_arena', name: 'Major Arena', capacity: 12000, rentalCost: 100000 },
  { id: 'stadium', name: 'Stadium', capacity: 25000, rentalCost: 250000 },
  { id: 'mega_stadium', name: 'Mega Stadium', capacity: 55000, rentalCost: 500000 },
];

export const DEFAULT_TICKET_PRICES = {
  small_arena: 50,
  medium_arena: 75,
  large_arena: 100,
  stadium: 120,
  mega_stadium: 150,
};

/**
 * Calculate event revenue from all sources.
 */
export function calculateEventRevenue(eventData) {
  const { ppvBuys, gateRevenue, cardQuality, orgReputation, fanCount } = eventData;

  // PPV revenue ($60 per buy, promotion keeps ~50%)
  const ppvRevenue = Math.round(ppvBuys * 60 * 0.5);

  // Sponsorship per event
  const sponsorMultiplier = (orgReputation || 50) / 50;
  const sponsorRevenue = Math.round(cardQuality * 100 * sponsorMultiplier);

  // Merchandise
  const merchRevenue = Math.round((fanCount || 10000) * 0.0005 * cardQuality / 50 * 10);

  return {
    ppv: ppvRevenue,
    gate: gateRevenue || 0,
    sponsorship: sponsorRevenue,
    merchandise: merchRevenue,
    total: ppvRevenue + (gateRevenue || 0) + sponsorRevenue + merchRevenue,
  };
}

/**
 * Calculate event expenses.
 */
export function calculateEventExpenses(eventData) {
  const { card, venue, marketingBudget } = eventData;

  // Fighter pay
  let fighterPay = 0;
  for (const fight of card) {
    fighterPay += getFighterPay(fight.fighter1, fight.isMainEvent);
    fighterPay += getFighterPay(fight.fighter2, fight.isMainEvent);
  }

  // Venue
  const venueCost = venue ? venue.rentalCost : 40000;

  // Production costs
  const productionCost = Math.round(venueCost * 0.3 + card.length * 5000);

  // Marketing
  const marketing = marketingBudget || 0;

  return {
    fighterPay,
    venue: venueCost,
    production: productionCost,
    marketing,
    total: fighterPay + venueCost + productionCost + marketing,
  };
}

/**
 * Get fighter pay for a single fight.
 */
function getFighterPay(fighter, isMainEvent) {
  const basePay = fighter.contractPay || getDefaultPay(fighter);
  const mainEventMultiplier = isMainEvent ? 2.0 : 1.0;
  return Math.round(basePay * mainEventMultiplier);
}

function getDefaultPay(fighter) {
  const ovr = Math.floor(((fighter.stats?.striking || 50) + (fighter.stats?.wrestling || 50) +
    (fighter.stats?.submission || 50) + (fighter.stats?.cardio || 50) + (fighter.stats?.chin || 50)) / 5);

  if (ovr >= 85) return randInt(80000, 200000);
  if (ovr >= 75) return randInt(40000, 80000);
  if (ovr >= 65) return randInt(20000, 40000);
  if (ovr >= 55) return randInt(10000, 20000);
  return randInt(5000, 10000);
}

/**
 * Calculate weekly org overhead.
 */
export function calculateWeeklyOverhead(org) {
  const rosterSize = Object.values(org.roster || {}).reduce((s, f) => s + f.length, 0);

  const staffCost = 15000; // Fixed staff
  const facilityCost = 5000;
  const rosterUpkeep = rosterSize * 500; // Weekly cost per fighter

  return {
    staff: staffCost,
    facilities: facilityCost,
    rosterUpkeep,
    total: staffCost + facilityCost + rosterUpkeep,
  };
}

/**
 * Generate a contract offer for a fighter.
 */
export function generateContractOffer(fighter, orgReputation, orgBudget) {
  const ovr = Math.floor(((fighter.stats?.striking || 50) + (fighter.stats?.wrestling || 50) +
    (fighter.stats?.submission || 50) + (fighter.stats?.cardio || 50) + (fighter.stats?.chin || 50)) / 5);

  // Base pay per fight
  let basePay;
  if (ovr >= 85) basePay = randInt(100000, 300000);
  else if (ovr >= 75) basePay = randInt(50000, 100000);
  else if (ovr >= 65) basePay = randInt(25000, 50000);
  else if (ovr >= 55) basePay = randInt(12000, 25000);
  else basePay = randInt(5000, 12000);

  // Win bonus (usually matches base pay)
  const winBonus = Math.round(basePay * (0.8 + Math.random() * 0.4));

  // Fights on contract
  const fights = randInt(3, 6);

  // Contract duration in weeks
  const weeks = fights * randInt(8, 16);

  // PPV points for stars
  const ppvPoints = ovr >= 85 && fighter.popularity > 70 ? randInt(1, 5) : 0;

  // Fighter willingness (affected by org reputation and pay)
  let willingness = 50;
  willingness += (orgReputation - 50) * 0.5;
  willingness += (basePay > getDefaultPay(fighter) ? 15 : -15);
  if (fighter.morale > 70) willingness += 10;
  if (fighter.morale < 30) willingness -= 20;
  willingness = clamp(willingness, 5, 95);

  return {
    basePay,
    winBonus,
    fights,
    weeks,
    ppvPoints,
    willingness: Math.round(willingness),
    totalCost: (basePay + winBonus / 2) * fights, // Estimated total
  };
}

/**
 * Attempt to sign a fighter with a contract offer.
 */
export function attemptSigning(fighter, offer, orgReputation) {
  const roll = Math.random() * 100;
  return roll < offer.willingness;
}

/**
 * Get financial summary for display.
 */
export function getFinancialSummary(org) {
  const overhead = calculateWeeklyOverhead(org);
  const weeklyIncome = (org.weeklyRevenue || 0) + (org.tvDeal || 0);
  const weeklyProfit = weeklyIncome - overhead.total;

  return {
    budget: org.budget || 0,
    weeklyIncome,
    weeklyExpenses: overhead.total,
    weeklyProfit,
    tvDeal: org.tvDeal || 0,
    overhead,
    weeksOfRunway: overhead.total > 0 ? Math.floor((org.budget || 0) / overhead.total) : 999,
  };
}
