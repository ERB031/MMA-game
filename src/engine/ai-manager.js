/**
 * AI manager for CPU-controlled organizations.
 * Handles matchmaking, contract decisions, and event scheduling.
 */

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

export class AIManager {
  constructor(org) {
    this.org = org;
  }

  /**
   * Create a fight card for this org. Returns an array of matchups.
   * Each matchup is { fighter1, fighter2, weightClass, isMainEvent }
   */
  createFightCard() {
    const card = [];
    const weightClasses = Object.keys(this.org.roster);

    if (weightClasses.length === 0) return card;

    // Pick 3-5 fights from available weight classes
    const numFights = Math.min(randInt(3, 5), this.getAvailableFighterCount());
    const usedFighters = new Set();

    for (let i = 0; i < numFights; i++) {
      const wc = pickRandom(weightClasses);
      const available = (this.org.roster[wc] || []).filter(
        f => !usedFighters.has(f.id) && !f.injured
      );

      if (available.length < 2) continue;

      // Match fighters of similar skill
      available.sort((a, b) => this.overallRating(b) - this.overallRating(a));
      const idx = randInt(0, Math.max(0, available.length - 2));
      const fighter1 = available[idx];
      const fighter2 = available[idx + 1] || available[0];

      if (fighter1.id === fighter2.id) continue;

      usedFighters.add(fighter1.id);
      usedFighters.add(fighter2.id);

      card.push({
        fighter1,
        fighter2,
        weightClass: wc,
        isMainEvent: i === 0,
      });
    }

    return card;
  }

  getAvailableFighterCount() {
    let count = 0;
    for (const wc of Object.keys(this.org.roster)) {
      count += (this.org.roster[wc] || []).filter(f => !f.injured).length;
    }
    return Math.floor(count / 2);
  }

  overallRating(fighter) {
    const s = fighter.stats;
    return Math.floor((s.striking + s.wrestling + s.submission + s.cardio + s.chin) / 5);
  }

  /**
   * Make weekly management decisions.
   * Returns an array of actions taken.
   */
  weeklyDecisions() {
    const actions = [];

    // Release fighters with very bad records or low morale
    for (const wc of Object.keys(this.org.roster)) {
      const fighters = this.org.roster[wc];
      if (!fighters) continue;

      for (let i = fighters.length - 1; i >= 0; i--) {
        const f = fighters[i];
        if (f.contractWeeksLeft <= 0) {
          // Decide whether to re-sign
          const rating = this.overallRating(f);
          if (rating < 45 || f.morale < 30) {
            actions.push({ type: 'release', fighter: f, org: this.org.name });
            fighters.splice(i, 1);
          } else {
            f.contractWeeksLeft = randInt(12, 52);
            actions.push({ type: 'resign', fighter: f, org: this.org.name });
          }
        }
      }
    }

    return actions;
  }

  /**
   * Process post-fight updates for a fighter (injuries, morale, etc.)
   */
  processFightResult(fighter, won, method) {
    if (won) {
      fighter.record.wins++;
      fighter.morale = Math.min(100, fighter.morale + randInt(5, 15));
      fighter.popularity = Math.min(100, fighter.popularity + randInt(2, 8));
    } else {
      fighter.record.losses++;
      fighter.morale = Math.max(0, fighter.morale - randInt(5, 20));
      fighter.popularity = Math.max(0, fighter.popularity - randInt(1, 5));

      // Injury chance on KO/TKO loss
      if (method.includes('KO')) {
        if (Math.random() < 0.3) {
          fighter.injured = true;
          fighter.injuryWeeksLeft = randInt(4, 16);
        }
      }
    }

    fighter.contractWeeksLeft = Math.max(0, fighter.contractWeeksLeft - 1);
  }
}
