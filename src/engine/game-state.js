/**
 * Game state manager.
 * Tracks the overall game state: orgs, events, week progression, finances.
 */

import { generateOrganization } from './generator.js';
import { AIManager } from './ai-manager.js';
import { simulateFight } from './fight.js';

export class GameState {
  constructor() {
    this.week = 1;
    this.playerOrg = null;
    this.cpuOrgs = [];
    this.aiManagers = [];
    this.eventLog = [];
    this.upcomingEvents = [];
    this.lastEventResults = null;
  }

  /**
   * Initialize a new game.
   */
  init(playerOrgName = 'Player MMA Promotions') {
    // Create player org
    this.playerOrg = generateOrganization(true);
    this.playerOrg.name = playerOrgName;

    // Create 3 CPU orgs
    for (let i = 0; i < 3; i++) {
      const org = generateOrganization(false);
      this.cpuOrgs.push(org);
      this.aiManagers.push(new AIManager(org));
    }

    this.eventLog.push(`Week ${this.week}: ${playerOrgName} has been founded!`);
  }

  /**
   * Get all fighters across all weight classes in the player org.
   */
  getPlayerRoster() {
    const all = [];
    for (const [wc, fighters] of Object.entries(this.playerOrg.roster)) {
      for (const f of fighters) {
        all.push({ ...f, weightClass: wc });
      }
    }
    return all;
  }

  /**
   * Schedule a player event (fight card).
   * matchups: array of { fighter1Id, fighter2Id, weightClass }
   */
  schedulePlayerEvent(matchups) {
    const card = [];
    for (const m of matchups) {
      const fighters = this.playerOrg.roster[m.weightClass] || [];
      const f1 = fighters.find(f => f.id === m.fighter1Id);
      const f2 = fighters.find(f => f.id === m.fighter2Id);
      if (f1 && f2 && !f1.injured && !f2.injured) {
        card.push({
          fighter1: f1,
          fighter2: f2,
          weightClass: m.weightClass,
          isMainEvent: card.length === 0,
        });
      }
    }
    if (card.length > 0) {
      this.upcomingEvents.push({
        org: this.playerOrg,
        card,
        week: this.week + 1,
      });
      return true;
    }
    return false;
  }

  /**
   * Advance one week. Processes events, injuries, finances, CPU decisions.
   */
  advanceWeek() {
    this.week++;
    const weekSummary = [];

    // Process upcoming events
    const eventsThisWeek = this.upcomingEvents.filter(e => e.week <= this.week);
    this.upcomingEvents = this.upcomingEvents.filter(e => e.week > this.week);

    for (const event of eventsThisWeek) {
      const results = this.runEvent(event);
      weekSummary.push(...results);
    }

    // CPU orgs: chance to run events
    for (const ai of this.aiManagers) {
      if (Math.random() < 0.3) {
        const card = ai.createFightCard();
        if (card.length > 0) {
          const event = { org: ai.org, card, week: this.week };
          const results = this.runEvent(event);
          weekSummary.push(...results);
        }
      }

      // CPU weekly management
      const actions = ai.weeklyDecisions();
      for (const a of actions) {
        weekSummary.push(`[${a.org}] ${a.type === 'release' ? 'Released' : 'Re-signed'} ${a.fighter.name}`);
      }
    }

    // Heal injuries
    this.healInjuries(this.playerOrg);
    for (const org of this.cpuOrgs) {
      this.healInjuries(org);
    }

    // Tick contracts
    this.tickContracts(this.playerOrg);

    // Revenue
    this.playerOrg.budget += this.playerOrg.weeklyRevenue;

    this.eventLog.push(`Week ${this.week}: ${weekSummary.length > 0 ? weekSummary.join('; ') : 'Quiet week.'}`);
    return weekSummary;
  }

  runEvent(event) {
    const results = [];
    const fightResults = [];

    results.push(`--- ${event.org.name} Fight Night ---`);

    for (const matchup of event.card) {
      const numRounds = matchup.isMainEvent ? 5 : 3;
      const result = simulateFight(matchup.fighter1, matchup.fighter2, numRounds);

      const isPlayerOrg = event.org.id === 'player';
      const ai = isPlayerOrg ? null : this.aiManagers.find(m => m.org.id === event.org.id);

      // Update records
      const manager = ai || new AIManager(event.org);
      manager.processFightResult(matchup.fighter1, result.winner.id === matchup.fighter1.id, result.method);
      manager.processFightResult(matchup.fighter2, result.winner.id === matchup.fighter2.id, result.method);

      const resultLine = `${result.winner.name} def. ${result.loser.name} via ${result.method} (R${result.round})`;
      results.push(matchup.isMainEvent ? `[MAIN EVENT] ${resultLine}` : resultLine);

      fightResults.push({
        ...result,
        matchup,
      });

      // Revenue from fights
      if (isPlayerOrg) {
        const revenue = Math.floor(
          (matchup.fighter1.popularity + matchup.fighter2.popularity) * 50 +
          (matchup.isMainEvent ? 5000 : 1000)
        );
        event.org.budget += revenue;
        results.push(`  Revenue: $${revenue.toLocaleString()}`);
      }
    }

    this.lastEventResults = { org: event.org.name, fights: fightResults };
    return results;
  }

  healInjuries(org) {
    for (const wc of Object.keys(org.roster)) {
      for (const f of org.roster[wc]) {
        if (f.injured) {
          f.injuryWeeksLeft--;
          if (f.injuryWeeksLeft <= 0) {
            f.injured = false;
            f.injuryWeeksLeft = 0;
          }
        }
      }
    }
  }

  tickContracts(org) {
    for (const wc of Object.keys(org.roster)) {
      for (const f of org.roster[wc]) {
        f.contractWeeksLeft = Math.max(0, f.contractWeeksLeft - 1);
      }
    }
  }

  /**
   * Get a summary of the current game state for display.
   */
  getSummary() {
    const rosterCount = Object.values(this.playerOrg.roster)
      .reduce((sum, fighters) => sum + fighters.length, 0);

    return {
      week: this.week,
      orgName: this.playerOrg.name,
      budget: this.playerOrg.budget,
      reputation: this.playerOrg.reputation,
      rosterSize: rosterCount,
      weightClasses: Object.keys(this.playerOrg.roster),
      weeklyRevenue: this.playerOrg.weeklyRevenue,
      upcomingEvents: this.upcomingEvents.length,
    };
  }
}
