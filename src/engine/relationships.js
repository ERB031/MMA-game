/**
 * Relationship engine — fighter-to-fighter dynamics.
 * Rivalries, respect, bad blood, teams.
 */

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function rollChance(pct) {
  return Math.random() * 100 < pct;
}

export const RELATIONSHIP_TYPES = {
  RIVALRY: 'rivalry',
  RESPECT: 'respect',
  BAD_BLOOD: 'bad_blood',
  TEAM: 'team',
  NEUTRAL: 'neutral',
};

/**
 * RelationshipManager tracks all fighter-to-fighter relationships.
 */
export class RelationshipManager {
  constructor() {
    // Map of "id1-id2" => { type, intensity (0-100), history[] }
    this.relationships = {};
  }

  _key(id1, id2) {
    return id1 < id2 ? `${id1}-${id2}` : `${id2}-${id1}`;
  }

  get(id1, id2) {
    return this.relationships[this._key(id1, id2)] || { type: RELATIONSHIP_TYPES.NEUTRAL, intensity: 0, history: [] };
  }

  set(id1, id2, rel) {
    this.relationships[this._key(id1, id2)] = rel;
  }

  /**
   * Process relationship changes after a fight.
   */
  processFight(fighter1, fighter2, fightResult) {
    const key = this._key(fighter1.id, fighter2.id);
    const existing = this.relationships[key] || { type: RELATIONSHIP_TYPES.NEUTRAL, intensity: 0, history: [] };
    const events = [];

    const wasClose = fightResult.closeRounds >= Math.floor(fightResult.totalRounds / 2);
    const wasWar = fightResult.totalRounds >= 3 && wasClose;
    const wasFinish = fightResult.method.includes('KO') || fightResult.method.includes('Submission');
    const wasDominant = fightResult.dominanceScore > 70;

    // Close fights create respect or rivalry
    if (wasWar) {
      if (rollChance(60)) {
        existing.type = RELATIONSHIP_TYPES.RESPECT;
        existing.intensity = clamp(existing.intensity + randInt(20, 40), 0, 100);
        events.push({ type: 'respect_formed', fighters: [fighter1.name, fighter2.name], reason: 'Incredible war created mutual respect' });
      } else {
        existing.type = RELATIONSHIP_TYPES.RIVALRY;
        existing.intensity = clamp(existing.intensity + randInt(25, 50), 0, 100);
        events.push({ type: 'rivalry_formed', fighters: [fighter1.name, fighter2.name], reason: 'Epic battle ignites fierce rivalry' });
      }
    }

    // Dominant finishes can create bad blood
    if (wasDominant && wasFinish) {
      if (rollChance(30)) {
        existing.type = RELATIONSHIP_TYPES.BAD_BLOOD;
        existing.intensity = clamp(existing.intensity + randInt(20, 40), 0, 100);
        events.push({ type: 'bad_blood', fighters: [fighter1.name, fighter2.name], reason: `Brutal finish creates personal grudge` });
      }
    }

    // Personality-driven escalation
    const loser = fightResult.loser;
    const winner = fightResult.winner;
    if (loser && loser.personality) {
      if (loser.personality.includes('arrogant') && rollChance(40)) {
        existing.type = RELATIONSHIP_TYPES.BAD_BLOOD;
        existing.intensity = clamp(existing.intensity + 15, 0, 100);
        events.push({ type: 'callout', from: loser.name, to: winner.name, reason: `${loser.name} demands an immediate rematch` });
      }
    }

    existing.history.push({
      week: fightResult.week || 0,
      event: `${winner?.name || '?'} def. ${loser?.name || '?'} via ${fightResult.method}`,
    });

    this.relationships[key] = existing;
    return events;
  }

  /**
   * Generate spontaneous relationship events (callouts, gym drama, etc.).
   */
  generateWeeklyEvents(allFighters, week) {
    const events = [];

    // Random callouts between ranked fighters
    if (allFighters.length < 2) return events;

    // Group by weight class
    const byWC = {};
    for (const f of allFighters) {
      const wc = f.weightClass;
      if (!byWC[wc]) byWC[wc] = [];
      byWC[wc].push(f);
    }

    for (const [wc, fighters] of Object.entries(byWC)) {
      if (fighters.length < 2) continue;

      // Chance of a callout this week per division
      if (!rollChance(15)) continue;

      const caller = fighters[randInt(0, fighters.length - 1)];
      let target = fighters[randInt(0, fighters.length - 1)];
      if (target.id === caller.id) continue;

      // Loud/arrogant fighters call out more
      const calloutChance = caller.personality?.includes('loud') ? 60 : caller.personality?.includes('arrogant') ? 50 : 25;
      if (!rollChance(calloutChance)) continue;

      const rel = this.get(caller.id, target.id);

      if (rel.type === RELATIONSHIP_TYPES.TEAM) continue; // Teammates don't call each other out

      if (rel.type === RELATIONSHIP_TYPES.BAD_BLOOD || rel.type === RELATIONSHIP_TYPES.RIVALRY) {
        rel.intensity = clamp(rel.intensity + 10, 0, 100);
      } else {
        rel.type = RELATIONSHIP_TYPES.RIVALRY;
        rel.intensity = clamp(rel.intensity + 20, 0, 100);
      }

      this.set(caller.id, target.id, rel);
      events.push({
        type: 'callout',
        from: caller.name,
        fromId: caller.id,
        to: target.name,
        toId: target.id,
        weightClass: wc,
        week,
      });
    }

    return events;
  }

  /**
   * Set up teammate relationships for fighters in the same gym.
   */
  setTeammates(fighters) {
    for (let i = 0; i < fighters.length; i++) {
      for (let j = i + 1; j < fighters.length; j++) {
        if (fighters[i].gymId && fighters[i].gymId === fighters[j].gymId) {
          const key = this._key(fighters[i].id, fighters[j].id);
          if (!this.relationships[key]) {
            this.relationships[key] = {
              type: RELATIONSHIP_TYPES.TEAM,
              intensity: randInt(30, 70),
              history: [],
            };
          }
        }
      }
    }
  }

  /**
   * Get all relationships for a specific fighter.
   */
  getRelationshipsFor(fighterId) {
    const result = [];
    for (const [key, rel] of Object.entries(this.relationships)) {
      if (rel.type === RELATIONSHIP_TYPES.NEUTRAL) continue;
      const [id1, id2] = key.split('-').map(Number);
      if (id1 === fighterId || id2 === fighterId) {
        const otherId = id1 === fighterId ? id2 : id1;
        result.push({ ...rel, otherId });
      }
    }
    return result;
  }

  /**
   * Get the hype multiplier for a matchup based on relationship.
   */
  getMatchupHype(id1, id2) {
    const rel = this.get(id1, id2);
    switch (rel.type) {
      case RELATIONSHIP_TYPES.BAD_BLOOD: return 1.8 + rel.intensity / 200;
      case RELATIONSHIP_TYPES.RIVALRY: return 1.4 + rel.intensity / 250;
      case RELATIONSHIP_TYPES.RESPECT: return 1.2;
      case RELATIONSHIP_TYPES.TEAM: return 0.5; // Fans dislike teammate fights
      default: return 1.0;
    }
  }

  toJSON() {
    return { relationships: this.relationships };
  }

  fromJSON(data) {
    this.relationships = data.relationships || {};
  }
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}
