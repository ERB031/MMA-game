/**
 * Enhanced game state manager.
 * Integrates all systems: fights, progression, relationships, news, fans, finances, rankings.
 */

import { generateFighter, generateOrganization, WEIGHT_CLASSES } from './generator.js';
import { AIManager } from './ai-manager.js';
import { simulateFight } from './fight.js';
import { RelationshipManager } from './relationships.js';
import { NewsGenerator } from './news.js';
import { RankingsManager } from './rankings.js';
import { applyTraining, applyAgeDecline, applyInactivityRust, applyFightProgression, checkRetirementAdvisory, ageFighter } from './progression.js';
import { generateInjuryReport, applyPermanentDamage } from './injuries.js';
import { calculateFightHype, calculateCardQuality, calculateFanSatisfaction, calculatePPVBuys, calculateGateRevenue, updateFanCount, evaluateTVDeal } from './fans.js';
import { calculateEventRevenue, calculateEventExpenses, calculateWeeklyOverhead, getFinancialSummary, generateContractOffer, attemptSigning, VENUES } from './finances.js';
import { GYMS } from '../data/gyms.js';

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

export class GameState {
  constructor() {
    this.week = 1;
    this.playerOrg = null;
    this.cpuOrgs = [];
    this.aiManagers = [];
    this.eventLog = [];
    this.newsLog = [];
    this.upcomingEvents = [];
    this.lastEventResults = null;
    this.eventHistory = [];
    this.freeAgents = [];
    this.relationships = new RelationshipManager();
    this.newsGenerator = new NewsGenerator();
    this.rankings = new RankingsManager();
    this.fightHistory = [];
    this.retiredFighters = [];
  }

  /**
   * Initialize a new game.
   * @param {string} playerOrgName
   * @param {string|null} takeOverOrgId - 'ufc', 'pfl', 'one' or null for custom
   */
  init(playerOrgName = 'Player MMA Promotions', takeOverOrgId = null) {
    let realRosters;
    try {
      // Dynamic import would be async — we load data synchronously via pre-loaded global
      realRosters = this._loadRealData();
    } catch (e) {
      realRosters = null;
    }

    if (realRosters && takeOverOrgId) {
      this._initFromRealData(realRosters, playerOrgName, takeOverOrgId);
    } else if (realRosters) {
      this._initFromRealDataCustomOrg(realRosters, playerOrgName);
    } else {
      this._initGenerated(playerOrgName);
    }

    // Initialize rankings for all weight classes
    this._initRankings();

    // Set initial relationships (teammates)
    const allFighters = this._getAllFighters();
    this.relationships.setTeammates(allFighters);

    // Starting news
    this.newsLog.push({
      type: 'announcement',
      text: `${playerOrgName} has officially launched! The MMA world awaits.`,
      week: 1,
      priority: 3,
      hot: true,
    });
  }

  _loadRealData() {
    // Real data is injected via setRealData() before init
    return this._realData || null;
  }

  setRealData(data) {
    this._realData = data;
  }

  _initFromRealData(data, playerOrgName, takeOverOrgId) {
    const { fighters, organizations } = data;

    // Create all orgs from real data
    const orgIds = Object.keys(organizations);
    const playerOrgTemplate = organizations[takeOverOrgId];

    // Player org
    this.playerOrg = this._createOrg(playerOrgName || playerOrgTemplate.name, true, playerOrgTemplate);

    // Assign real fighters to orgs
    for (const f of fighters) {
      const fighter = this._createFighterFromData(f);

      this._assignGym(fighter);

      if (f.org === takeOverOrgId) {
        if (!this.playerOrg.roster[fighter.weightClass]) this.playerOrg.roster[fighter.weightClass] = [];
        this.playerOrg.roster[fighter.weightClass].push(fighter);
      } else if (organizations[f.org]) {
        // Find or create CPU org
        let cpuOrg = this.cpuOrgs.find(o => o.templateId === f.org);
        if (!cpuOrg) {
          cpuOrg = this._createOrg(organizations[f.org].name, false, organizations[f.org]);
          cpuOrg.templateId = f.org;
          this.cpuOrgs.push(cpuOrg);
          this.aiManagers.push(new AIManager(cpuOrg));
        }
        if (!cpuOrg.roster[fighter.weightClass]) cpuOrg.roster[fighter.weightClass] = [];
        cpuOrg.roster[fighter.weightClass].push(fighter);
      } else {
        // Free agent
        this.freeAgents.push(fighter);
      }
    }

    // Ensure we have at least 2 CPU orgs
    while (this.cpuOrgs.length < 2) {
      const org = generateOrganization(false);
      this.cpuOrgs.push(org);
      this.aiManagers.push(new AIManager(org));
    }
  }

  _initFromRealDataCustomOrg(data, playerOrgName) {
    const { fighters, organizations } = data;

    // Player gets a new custom org with a starting roster of free agents
    this.playerOrg = this._createOrg(playerOrgName, true, {
      budget: 800000,
      reputation: 40,
      weeklyRevenue: 15000,
      tvDeal: 50000,
      fanCount: 500000,
    });

    // Create CPU orgs from real data
    for (const [orgId, orgData] of Object.entries(organizations)) {
      const cpuOrg = this._createOrg(orgData.name, false, orgData);
      cpuOrg.templateId = orgId;
      this.cpuOrgs.push(cpuOrg);
      this.aiManagers.push(new AIManager(cpuOrg));
    }

    // Assign fighters
    for (const f of fighters) {
      const fighter = this._createFighterFromData(f);
      this._assignGym(fighter);
      const cpuOrg = this.cpuOrgs.find(o => o.templateId === f.org);

      if (cpuOrg) {
        if (!cpuOrg.roster[fighter.weightClass]) cpuOrg.roster[fighter.weightClass] = [];
        cpuOrg.roster[fighter.weightClass].push(fighter);
      } else {
        this.freeAgents.push(fighter);
      }
    }

    // Give player org some starting fighters (generated)
    const startingClasses = ['Lightweight', 'Welterweight', 'Middleweight', 'Heavyweight'];
    for (const wcName of startingClasses) {
      const wc = WEIGHT_CLASSES.find(w => w.name === wcName);
      if (!wc) continue;
      this.playerOrg.roster[wcName] = [];
      for (let i = 0; i < randInt(4, 6); i++) {
        const tier = i === 0 ? 'good' : pickRandom(['average', 'average', 'good', 'poor']);
        const gf = generateFighter({ weightClass: wc, tier });
        this._assignGym(gf);
        this.playerOrg.roster[wcName].push(gf);
      }
    }

    // Add more free agents (generated)
    for (let i = 0; i < 30; i++) {
      const fa = generateFighter({ tier: pickRandom(['average', 'poor', 'good']) });
      this._assignGym(fa);
      this.freeAgents.push(fa);
    }
  }

  _initGenerated(playerOrgName) {
    this.playerOrg = generateOrganization(true);
    this.playerOrg.name = playerOrgName;
    this.playerOrg.fanCount = 500000;
    this.playerOrg.tvDeal = 50000;

    // Assign gyms to player roster
    for (const fighters of Object.values(this.playerOrg.roster)) {
      for (const f of fighters) this._assignGym(f);
    }

    for (let i = 0; i < 3; i++) {
      const org = generateOrganization(false);
      org.fanCount = randInt(200000, 1000000);
      org.tvDeal = randInt(20000, 100000);
      // Assign gyms to CPU roster
      for (const fighters of Object.values(org.roster)) {
        for (const f of fighters) this._assignGym(f);
      }
      this.cpuOrgs.push(org);
      this.aiManagers.push(new AIManager(org));
    }

    // Free agent pool
    for (let i = 0; i < 40; i++) {
      const fa = generateFighter({ tier: pickRandom(['average', 'poor', 'good', 'average']) });
      this._assignGym(fa);
      this.freeAgents.push(fa);
    }

    this.eventLog.push(`Week ${this.week}: ${playerOrgName} has been founded!`);
  }

  _createOrg(name, isPlayer, template) {
    return {
      id: isPlayer ? 'player' : `org_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      name,
      isPlayer,
      roster: {},
      budget: template.budget || 500000,
      reputation: template.reputation || 50,
      weeklyRevenue: template.weeklyRevenue || 10000,
      tvDeal: template.tvDeal || 50000,
      fanCount: template.fanCount || 500000,
      avgEventQuality: 50,
      eventCount: 0,
    };
  }

  _fighterIdCounter = 1000;

  _createFighterFromData(data) {
    const id = ++this._fighterIdCounter;
    return {
      id,
      name: data.name,
      nickname: data.nickname === 'N/A' ? null : data.nickname,
      age: data.age || randInt(25, 35),
      nationality: data.nationality || 'USA',
      weightClass: data.weightClass,
      style: data.style || 'balanced',
      stats: {
        striking: data.stats?.striking || 60,
        wrestling: data.stats?.wrestling || 60,
        submission: data.stats?.submission || 60,
        cardio: data.stats?.cardio || 65,
        chin: data.stats?.chin || 65,
        speed: data.stats?.speed || 65,
        power: data.stats?.power || 65,
      },
      record: data.record || { wins: 10, losses: 3, draws: 0 },
      morale: randInt(55, 85),
      confidence: randInt(50, 80),
      popularity: data.popularity || 50,
      contractWeeksLeft: randInt(20, 80),
      contractPay: null,
      injured: false,
      injuryWeeksLeft: 0,
      injuryType: null,
      winStreak: 0,
      lossStreak: 0,
      koLosses: 0,
      consecutiveKOLosses: 0,
      weeksSinceLastFight: randInt(0, 8),
      trainingFocus: 'balanced',
      gymId: null,
      personality: pickRandom([
        ['humble', 'quiet'],
        ['arrogant', 'loud'],
        ['respectful', 'quiet'],
        ['humble', 'loud'],
        ['arrogant', 'disrespectful'],
        ['respectful', 'loud'],
      ]),
      careerCuts: 0,
      scarTissueLevel: 0,
      permanentFlags: {},
      fightLog: [],
      tier: data.tier || 'average',
    };
  }

  _assignGym(fighter) {
    // Assign a gym based on fighter style and nationality
    const styleGyms = GYMS.filter(g => g.specialty === fighter.style || g.secondarySpecialty === fighter.style);
    const pool = styleGyms.length > 0 ? styleGyms : GYMS;
    // Higher tier fighters get better gyms
    const qualityMin = fighter.tier === 'elite' ? 4 : fighter.tier === 'good' ? 3 : 1;
    const qualified = pool.filter(g => g.quality >= qualityMin);
    const gym = pickRandom(qualified.length > 0 ? qualified : pool);
    fighter.gymId = gym.id;
  }

  getGym(gymId) {
    return GYMS.find(g => g.id === gymId) || null;
  }

  _initRankings() {
    // Gather all fighters by weight class across all orgs
    const byWC = {};
    const allOrgs = [this.playerOrg, ...this.cpuOrgs];

    for (const org of allOrgs) {
      for (const [wc, fighters] of Object.entries(org.roster)) {
        if (!byWC[wc]) byWC[wc] = [];
        for (const f of fighters) {
          f.orgName = org.name;
          f.orgId = org.id;
          byWC[wc].push(f);
        }
      }
    }

    for (const [wc, fighters] of Object.entries(byWC)) {
      this.rankings.initDivision(wc, fighters);
    }
  }

  // ========== Public API ==========

  getPlayerRoster() {
    const all = [];
    for (const [wc, fighters] of Object.entries(this.playerOrg.roster)) {
      for (const f of fighters) {
        const rankInfo = this.rankings.getFighterRank(f.id, wc);
        all.push({ ...f, weightClass: wc, ranking: rankInfo.rank, isChampion: rankInfo.isChampion });
      }
    }
    return all;
  }

  getRosterByWeightClass(weightClass) {
    return (this.playerOrg.roster[weightClass] || []).map(f => {
      const rankInfo = this.rankings.getFighterRank(f.id, weightClass);
      return { ...f, weightClass, ranking: rankInfo.rank, isChampion: rankInfo.isChampion };
    });
  }

  getFighter(fighterId) {
    const allOrgs = [this.playerOrg, ...this.cpuOrgs];
    for (const org of allOrgs) {
      for (const [wc, fighters] of Object.entries(org.roster)) {
        const f = fighters.find(f => f.id === fighterId);
        if (f) {
          const rankInfo = this.rankings.getFighterRank(f.id, wc);
          return { ...f, weightClass: wc, ranking: rankInfo.rank, isChampion: rankInfo.isChampion, orgName: org.name };
        }
      }
    }
    return this.freeAgents.find(f => f.id === fighterId) || null;
  }

  getRankings(weightClass) {
    const div = this.rankings.getDivision(weightClass);
    const result = { champion: null, ranked: [] };

    if (div.champion) {
      result.champion = this.getFighter(div.champion);
    }

    for (const id of div.rankings) {
      const f = this.getFighter(id);
      if (f) result.ranked.push(f);
    }

    return result;
  }

  getFinancials() {
    return getFinancialSummary(this.playerOrg);
  }

  schedulePlayerEvent(matchups) {
    const card = [];
    for (let i = 0; i < matchups.length; i++) {
      const m = matchups[i];
      const fighters = this.playerOrg.roster[m.weightClass] || [];
      const f1 = fighters.find(f => f.id === m.fighter1Id);
      const f2 = fighters.find(f => f.id === m.fighter2Id);
      if (f1 && f2 && !f1.injured && !f2.injured) {
        const isMainEvent = i === 0;
        const div = this.rankings.getDivision(m.weightClass);
        const isChampionship = isMainEvent && (div.champion === f1.id || div.champion === f2.id) && (m.isChampionship || false);

        card.push({
          fighter1: f1,
          fighter2: f2,
          weightClass: m.weightClass,
          isMainEvent,
          isChampionship,
          numRounds: isMainEvent ? 5 : 3,
        });
      }
    }

    if (card.length === 0) return false;

    // Calculate pre-event hype
    const cardQuality = calculateCardQuality(card, this.relationships);

    const event = {
      org: this.playerOrg,
      card,
      week: this.week + 1,
      cardQuality,
      venue: VENUES[2], // Default to large arena
      marketingBudget: 10000,
    };

    this.upcomingEvents.push(event);
    return { cardQuality, fightCount: card.length };
  }

  advanceWeek() {
    this.week++;
    const weekEvents = [];
    const allFightResults = [];
    const weekNews = [];

    // Process upcoming events
    const eventsThisWeek = this.upcomingEvents.filter(e => e.week <= this.week);
    this.upcomingEvents = this.upcomingEvents.filter(e => e.week > this.week);

    for (const event of eventsThisWeek) {
      const { results, fightResults } = this._runEvent(event);
      weekEvents.push(...results);
      allFightResults.push(...fightResults);
    }

    // CPU orgs: chance to run events
    for (const ai of this.aiManagers) {
      if (Math.random() < 0.25) {
        const card = ai.createFightCard();
        if (card.length > 0) {
          const event = { org: ai.org, card, week: this.week, venue: VENUES[1], marketingBudget: 5000 };
          const { results, fightResults } = this._runEvent(event);
          weekEvents.push(...results);
          allFightResults.push(...fightResults);
        }
      }

      const actions = ai.weeklyDecisions();
      for (const a of actions) {
        weekEvents.push(`[${a.org}] ${a.type === 'release' ? 'Released' : 'Re-signed'} ${a.fighter.name}`);
      }
    }

    // Weekly progression for all fighters
    this._weeklyProgression();

    // Heal injuries
    this._healInjuries(this.playerOrg);
    for (const org of this.cpuOrgs) {
      this._healInjuries(org);
    }

    // Tick contracts
    this._tickContracts(this.playerOrg);

    // Weekly finances
    const overhead = calculateWeeklyOverhead(this.playerOrg);
    const tvIncome = this.playerOrg.tvDeal || 0;
    const weeklyIncome = this.playerOrg.weeklyRevenue + tvIncome;
    this.playerOrg.budget += weeklyIncome - overhead.total;

    // Generate news
    const allFighters = this._getAllFighters();
    const news = this.newsGenerator.generateWeeklyNews({
      week: this.week,
      allFighters,
      allOrgs: [this.playerOrg, ...this.cpuOrgs],
      relationships: this.relationships,
      recentFights: allFightResults,
      freeAgents: this.freeAgents,
    });
    this.newsLog.push(...news);
    weekNews.push(...news);

    // Age fighters yearly (every 52 weeks)
    if (this.week % 52 === 0) {
      this._yearlyUpdates();
    }

    // TV deal renegotiation every 26 weeks
    if (this.week % 26 === 0) {
      const newDeal = evaluateTVDeal(this.playerOrg);
      const oldDeal = this.playerOrg.tvDeal || 0;
      this.playerOrg.tvDeal = newDeal.weeklyValue;
      if (newDeal.weeklyValue > oldDeal * 1.1) {
        weekNews.push({ type: 'tv_deal', text: `Great news! TV deal upgraded to $${newDeal.weeklyValue.toLocaleString()}/week!`, week: this.week, priority: 3, hot: true });
      } else if (newDeal.weeklyValue < oldDeal * 0.9) {
        weekNews.push({ type: 'tv_deal', text: `TV deal downgraded to $${newDeal.weeklyValue.toLocaleString()}/week. Need to improve event quality.`, week: this.week, priority: 3, hot: true });
      }
    }

    // Event log
    const logEntry = weekEvents.length > 0 ? weekEvents.slice(0, 3).join('; ') : 'Quiet week.';
    this.eventLog.push(`Week ${this.week}: ${logEntry}`);

    return {
      events: weekEvents,
      fightResults: allFightResults,
      news: weekNews,
      finances: { income: weeklyIncome, expenses: overhead.total, balance: this.playerOrg.budget },
    };
  }

  _runEvent(event) {
    const results = [];
    const fightResults = [];

    results.push(`--- ${event.org.name} Fight Night (Week ${this.week}) ---`);

    for (const matchup of event.card) {
      const numRounds = matchup.numRounds || (matchup.isMainEvent ? 5 : 3);
      const result = simulateFight(matchup.fighter1, matchup.fighter2, numRounds);

      // Determine winner/loser in roster
      const isPlayerOrg = event.org.id === 'player';
      const ai = isPlayerOrg ? null : this.aiManagers.find(m => m.org.id === event.org.id);

      // Update records & progression
      const winnerFighter = result.winner.id === matchup.fighter1.id ? matchup.fighter1 : matchup.fighter2;
      const loserFighter = result.winner.id === matchup.fighter1.id ? matchup.fighter2 : matchup.fighter1;

      // Apply fight progression
      applyFightProgression(winnerFighter, { won: true, method: result.method, dominanceScore: result.dominanceScore || 50, totalRounds: result.round, closeRounds: result.closeRounds || 0 });
      applyFightProgression(loserFighter, { won: false, method: result.method, dominanceScore: 100 - (result.dominanceScore || 50), totalRounds: result.round, closeRounds: result.closeRounds || 0 });

      // Update records
      winnerFighter.record.wins++;
      loserFighter.record.losses++;

      // Post-fight injury reports
      const winnerInjuryReport = generateInjuryReport(winnerFighter, { lost: false, method: result.method, cuts: result.winnerCuts || [], boneInjuries: result.winnerBoneInjuries || [], jointInjuries: result.winnerJointInjuries || [] });
      const loserInjuryReport = generateInjuryReport(loserFighter, { lost: true, method: result.method, cuts: result.loserCuts || [], boneInjuries: result.loserBoneInjuries || [], jointInjuries: result.loserJointInjuries || [] });

      // Apply injuries
      if (winnerInjuryReport.medicalSuspension > 0) {
        winnerFighter.injured = true;
        winnerFighter.injuryWeeksLeft = winnerInjuryReport.medicalSuspension;
      }
      if (loserInjuryReport.medicalSuspension > 0) {
        loserFighter.injured = true;
        loserFighter.injuryWeeksLeft = loserInjuryReport.medicalSuspension;
      }

      // Permanent damage check
      applyPermanentDamage(winnerFighter);
      applyPermanentDamage(loserFighter);

      // Rankings update
      const rankChanges = this.rankings.updateAfterFight(
        matchup.weightClass,
        winnerFighter.id,
        loserFighter.id,
        result.method,
        matchup.isChampionship || false
      );

      // Relationship updates
      const relEvents = this.relationships.processFight(winnerFighter, loserFighter, {
        ...result,
        week: this.week,
        winner: winnerFighter,
        loser: loserFighter,
      });

      // Fight result news
      const fightNews = this.newsGenerator.generateFightResultNews(result, event.org.name, this.week);
      this.newsLog.push(...fightNews);

      const resultLine = `${result.winner.name} def. ${result.loser.name} via ${result.method} (R${result.round})`;
      results.push(matchup.isMainEvent ? `[MAIN EVENT] ${resultLine}` : resultLine);

      // Add injury report to results
      for (const desc of loserInjuryReport.description) {
        results.push(`  Medical: ${desc}`);
      }
      for (const desc of winnerInjuryReport.description) {
        if (desc) results.push(`  Medical: ${desc}`);
      }

      const fullResult = {
        ...result,
        matchup,
        winnerInjuryReport,
        loserInjuryReport,
        rankChanges,
        relEvents,
      };

      fightResults.push(fullResult);

      // Fight history
      this.fightHistory.push({
        week: this.week,
        fighter1Id: matchup.fighter1.id,
        fighter2Id: matchup.fighter2.id,
        winnerId: winnerFighter.id,
        method: result.method,
        round: result.round,
        orgId: event.org.id,
      });

      // Revenue (player org)
      if (isPlayerOrg) {
        const fightHype = calculateFightHype(matchup.fighter1, matchup.fighter2, this.relationships, matchup.isChampionship);
        const revenue = Math.floor(fightHype * 100 + (matchup.isMainEvent ? 10000 : 2000));
        event.org.budget += revenue;
        results.push(`  Revenue: $${revenue.toLocaleString()}`);
      }
    }

    // Post-event fan satisfaction
    if (event.org.id === 'player') {
      const satisfaction = calculateFanSatisfaction(fightResults, event.cardQuality || 50);
      this.playerOrg.fanCount = updateFanCount(this.playerOrg.fanCount || 500000, satisfaction, this.playerOrg.reputation);

      // Update avg event quality
      const eventQuality = (event.cardQuality || 50 + satisfaction) / 2;
      const count = this.playerOrg.eventCount || 0;
      this.playerOrg.avgEventQuality = Math.round(((this.playerOrg.avgEventQuality || 50) * count + eventQuality) / (count + 1));
      this.playerOrg.eventCount = count + 1;

      results.push(`  Fan satisfaction: ${satisfaction}/100 | Fans: ${(this.playerOrg.fanCount || 0).toLocaleString()}`);
    }

    this.lastEventResults = { org: event.org.name, fights: fightResults };
    this.eventHistory.push(this.lastEventResults);

    return { results, fightResults };
  }

  _weeklyProgression() {
    const allOrgs = [this.playerOrg, ...this.cpuOrgs];
    for (const org of allOrgs) {
      for (const [wc, fighters] of Object.entries(org.roster)) {
        for (const f of fighters) {
          if (f.injured) continue;

          // Training (with gym bonus)
          const gym = f.gymId ? this.getGym(f.gymId) : null;
          applyTraining(f, gym, f.trainingFocus || 'light');

          // Age decline
          applyAgeDecline(f);

          // Inactivity
          f.weeksSinceLastFight = (f.weeksSinceLastFight || 0) + 1;
          applyInactivityRust(f);
        }
      }
    }
  }

  _healInjuries(org) {
    for (const wc of Object.keys(org.roster)) {
      for (const f of org.roster[wc]) {
        if (f.injured) {
          f.injuryWeeksLeft--;
          if (f.injuryWeeksLeft <= 0) {
            f.injured = false;
            f.injuryWeeksLeft = 0;
            f.injuryType = null;
          }
        }
      }
    }
  }

  _tickContracts(org) {
    for (const wc of Object.keys(org.roster)) {
      for (const f of org.roster[wc]) {
        f.contractWeeksLeft = Math.max(0, f.contractWeeksLeft - 1);
      }
    }
  }

  _yearlyUpdates() {
    const allOrgs = [this.playerOrg, ...this.cpuOrgs];
    for (const org of allOrgs) {
      for (const [wc, fighters] of Object.entries(org.roster)) {
        for (const f of fighters) {
          ageFighter(f);

          // Check retirement
          const retire = checkRetirementAdvisory(f);
          if (retire.shouldRetire && Math.random() < 0.6) {
            this.retiredFighters.push({ ...f, retiredWeek: this.week, reasons: retire.reasons });
            this.newsLog.push({
              type: 'retirement',
              text: `${f.name} has announced retirement from MMA. ${retire.reasons[0]}.`,
              week: this.week,
              priority: 3,
              hot: true,
              relatedFighters: [f.id],
            });
          }
        }

        // Remove retired fighters from roster
        org.roster[wc] = fighters.filter(f => !this.retiredFighters.find(r => r.id === f.id));
      }
    }
  }

  _getAllFighters() {
    const all = [];
    const allOrgs = [this.playerOrg, ...this.cpuOrgs];
    for (const org of allOrgs) {
      for (const [wc, fighters] of Object.entries(org.roster)) {
        for (const f of fighters) {
          all.push({ ...f, weightClass: wc, orgName: org.name, orgId: org.id });
        }
      }
    }
    return all;
  }

  signFreeAgent(fighterId) {
    const idx = this.freeAgents.findIndex(f => f.id === fighterId);
    if (idx < 0) return { success: false, reason: 'Fighter not found' };

    const fighter = this.freeAgents[idx];
    const offer = generateContractOffer(fighter, this.playerOrg.reputation, this.playerOrg.budget);

    if (!attemptSigning(fighter, offer, this.playerOrg.reputation)) {
      return { success: false, reason: `${fighter.name} rejected the offer (willingness: ${offer.willingness}%)` };
    }

    // Sign the fighter
    this.freeAgents.splice(idx, 1);
    const wc = fighter.weightClass;
    if (!this.playerOrg.roster[wc]) this.playerOrg.roster[wc] = [];
    fighter.contractWeeksLeft = offer.weeks;
    fighter.contractPay = offer.basePay;
    this.playerOrg.roster[wc].push(fighter);
    this.playerOrg.budget -= offer.basePay; // Signing bonus

    return { success: true, fighter, offer };
  }

  releaseFighter(fighterId) {
    for (const [wc, fighters] of Object.entries(this.playerOrg.roster)) {
      const idx = fighters.findIndex(f => f.id === fighterId);
      if (idx >= 0) {
        const fighter = fighters.splice(idx, 1)[0];
        this.freeAgents.push(fighter);
        return { success: true, fighter };
      }
    }
    return { success: false, reason: 'Fighter not found in roster' };
  }

  setTrainingFocus(fighterId, focus) {
    for (const fighters of Object.values(this.playerOrg.roster)) {
      const f = fighters.find(f => f.id === fighterId);
      if (f) {
        f.trainingFocus = focus;
        return true;
      }
    }
    return false;
  }

  setFighterGym(fighterId, gymId) {
    const gym = GYMS.find(g => g.id === gymId);
    if (!gym) return false;
    for (const fighters of Object.values(this.playerOrg.roster)) {
      const f = fighters.find(f => f.id === fighterId);
      if (f) {
        f.gymId = gymId;
        return true;
      }
    }
    return false;
  }

  getAllGyms() {
    return GYMS;
  }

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
      fanCount: this.playerOrg.fanCount || 500000,
      tvDeal: this.playerOrg.tvDeal || 0,
    };
  }

  // ========== Save/Load ==========

  toJSON() {
    return {
      week: this.week,
      playerOrg: this.playerOrg,
      cpuOrgs: this.cpuOrgs,
      eventLog: this.eventLog.slice(-100),
      newsLog: this.newsLog.slice(-200),
      upcomingEvents: this.upcomingEvents,
      freeAgents: this.freeAgents,
      relationships: this.relationships.toJSON(),
      rankings: this.rankings.toJSON(),
      fightHistory: this.fightHistory.slice(-500),
      retiredFighters: this.retiredFighters,
      eventHistory: this.eventHistory.slice(-20),
    };
  }

  fromJSON(data) {
    this.week = data.week;
    this.playerOrg = data.playerOrg;
    this.cpuOrgs = data.cpuOrgs || [];
    this.eventLog = data.eventLog || [];
    this.newsLog = data.newsLog || [];
    this.upcomingEvents = data.upcomingEvents || [];
    this.freeAgents = data.freeAgents || [];
    this.fightHistory = data.fightHistory || [];
    this.retiredFighters = data.retiredFighters || [];
    this.eventHistory = data.eventHistory || [];

    // Rebuild managers
    this.aiManagers = this.cpuOrgs.map(org => new AIManager(org));

    // Rebuild relationships
    this.relationships = new RelationshipManager();
    if (data.relationships) this.relationships.fromJSON(data.relationships);

    // Rebuild rankings
    this.rankings = new RankingsManager();
    if (data.rankings) this.rankings.fromJSON(data.rankings);
  }
}
