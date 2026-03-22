/**
 * News generation system — procedural storylines, reports, drama.
 */

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function rollChance(pct) {
  return Math.random() * 100 < pct;
}

const CALLOUT_TEMPLATES = [
  '{caller} calls out {target} after dominant performance: "You\'re next!"',
  '{caller} takes to social media to challenge {target}: "Stop ducking me!"',
  '{caller} tells reporters: "I\'ll fight {target} anywhere, anytime."',
  '{caller} confronts {target} backstage — security had to separate them!',
  'In a heated press conference, {caller} demands a fight with {target}.',
  '{caller} posts training footage with caption aimed at {target}: "Coming for you."',
];

const INJURY_TEMPLATES = [
  '{fighter} suffers {injury} in training — out {duration}.',
  'Medical update: {fighter} diagnosed with {injury}. Expected return in {duration}.',
  'Bad news for {org}: {fighter} sidelined with {injury} ({duration} recovery).',
  '{fighter} undergoes successful surgery for {injury}. Looking at {duration} on the shelf.',
];

const CONTRACT_TEMPLATES = [
  '{fighter} reportedly unhappy with current contract, exploring options.',
  'Sources say {fighter} has turned down {org}\'s latest offer — wants more money.',
  '{fighter}\'s contract expires soon. Multiple promotions interested.',
  'Negotiations stalled between {fighter} and {org} over pay dispute.',
  '{fighter} hints at free agency: "I need to be compensated like a top fighter."',
];

const GYM_CHANGE_TEMPLATES = [
  '{fighter} announces move to {gym} — looking for a fresh start.',
  'Big gym change: {fighter} leaves for {gym}, citing need for better training partners.',
  '{fighter} joins {gym} ahead of next fight camp.',
];

const RETIREMENT_TEMPLATES = [
  'BREAKING: {fighter} announces retirement from MMA. "It\'s been an incredible journey."',
  '{fighter} hangs up the gloves after {record} career. Fans pay tribute.',
  'End of an era: {fighter} retires from competition, citing health concerns.',
];

const SUSPENSION_TEMPLATES = [
  'BREAKING: {fighter} suspended by athletic commission for potential anti-doping violation.',
  '{fighter} flagged by USADA — facing potential {duration} suspension.',
  'Doping scandal: {fighter} tests positive. Career in jeopardy.',
];

const HYPE_TEMPLATES = [
  'Fan excitement building for {fighter1} vs {fighter2} — analysts predict Fight of the Year candidate.',
  'Ticket sales surging for {event} — {fighter1} vs {fighter2} main event driving demand.',
  'Oddsmakers can\'t split {fighter1} and {fighter2} — line sitting at virtual pick\'em.',
];

const RANKING_DEBATE_TEMPLATES = [
  'Controversy over {weightClass} rankings — fans question {fighter}\'s placement at #{rank}.',
  'Analysts argue {fighter} deserves higher ranking after impressive win streak.',
  '{weightClass} division heating up — three fighters making strong cases for title shot.',
];

const TRAINING_TEMPLATES = [
  '{fighter} sharing impressive training footage from {gym} camp.',
  'Coaches at {gym} say {fighter} is looking the best they\'ve ever looked in training.',
  '{fighter} brings in {style} specialist for upcoming fight preparation.',
];

export class NewsGenerator {
  constructor() {
    this.usedTemplates = new Set();
  }

  /**
   * Generate weekly news items.
   * Returns array of { type, text, week, priority, relatedFighters[] }
   */
  generateWeeklyNews(context) {
    const { week, allFighters, allOrgs, relationships, recentFights, freeAgents } = context;
    const news = [];

    // Relationship-driven callouts
    if (relationships) {
      const relEvents = relationships.generateWeeklyEvents(allFighters, week);
      for (const evt of relEvents) {
        if (evt.type === 'callout') {
          const template = pickRandom(CALLOUT_TEMPLATES);
          news.push({
            type: 'callout',
            text: template.replace('{caller}', evt.from).replace('{target}', evt.to),
            week,
            priority: 2,
            relatedFighters: [evt.fromId, evt.toId],
            hot: true,
          });
        }
      }
    }

    // Random injury news (training injuries for fighters not in our org)
    if (rollChance(10)) {
      const candidates = allFighters.filter(f => !f.injured && f.weeksSinceLastFight > 2);
      if (candidates.length > 0) {
        const fighter = pickRandom(candidates);
        const injuries = ['knee sprain', 'hand injury', 'back spasms', 'rib injury', 'ankle sprain'];
        const durations = ['4-6 weeks', '6-8 weeks', '3-4 weeks', '8-10 weeks'];
        const injury = pickRandom(injuries);
        const duration = pickRandom(durations);
        const template = pickRandom(INJURY_TEMPLATES);
        news.push({
          type: 'injury',
          text: template.replace('{fighter}', fighter.name).replace('{injury}', injury).replace('{duration}', duration).replace('{org}', fighter.orgName || 'the promotion'),
          week,
          priority: 1,
          relatedFighters: [fighter.id],
        });
      }
    }

    // Contract dispute news
    if (rollChance(8)) {
      const candidates = allFighters.filter(f => f.contractWeeksLeft < 8 && f.morale < 60);
      if (candidates.length > 0) {
        const fighter = pickRandom(candidates);
        const template = pickRandom(CONTRACT_TEMPLATES);
        news.push({
          type: 'contract',
          text: template.replace('{fighter}', fighter.name).replace('{org}', fighter.orgName || 'the promotion'),
          week,
          priority: 2,
          relatedFighters: [fighter.id],
          hot: true,
        });
      }
    }

    // Gym change news
    if (rollChance(5)) {
      const candidates = allFighters.filter(f => f.lossStreak >= 2);
      if (candidates.length > 0) {
        const fighter = pickRandom(candidates);
        const gyms = ['American Top Team', 'City Kickboxing', 'Sanford MMA', 'Jackson-Wink', 'Tiger Muay Thai'];
        const gym = pickRandom(gyms);
        const template = pickRandom(GYM_CHANGE_TEMPLATES);
        news.push({
          type: 'gym_change',
          text: template.replace('{fighter}', fighter.name).replace('{gym}', gym),
          week,
          priority: 1,
          relatedFighters: [fighter.id],
        });
      }
    }

    // Retirement news
    if (rollChance(3)) {
      const candidates = allFighters.filter(f => f.age >= 37 && f.lossStreak >= 2);
      if (candidates.length > 0) {
        const fighter = pickRandom(candidates);
        const template = pickRandom(RETIREMENT_TEMPLATES);
        const record = `${fighter.record.wins}-${fighter.record.losses}`;
        news.push({
          type: 'retirement',
          text: template.replace('{fighter}', fighter.name).replace('{record}', record),
          week,
          priority: 3,
          relatedFighters: [fighter.id],
          hot: true,
        });
      }
    }

    // Doping suspension (very rare)
    if (rollChance(1)) {
      const candidates = allFighters.filter(f => !f.injured && f.age >= 30);
      if (candidates.length > 0) {
        const fighter = pickRandom(candidates);
        const durations = ['6-month', '1-year', '2-year'];
        const template = pickRandom(SUSPENSION_TEMPLATES);
        news.push({
          type: 'suspension',
          text: template.replace('{fighter}', fighter.name).replace('{duration}', pickRandom(durations)),
          week,
          priority: 3,
          relatedFighters: [fighter.id],
          hot: true,
        });
      }
    }

    // Fight hype for upcoming events
    if (recentFights && recentFights.length > 0) {
      const fight = pickRandom(recentFights);
      if (fight.winner && fight.loser) {
        const template = pickRandom(HYPE_TEMPLATES);
        news.push({
          type: 'hype',
          text: template
            .replace('{fighter1}', fight.winner.name)
            .replace('{fighter2}', fight.loser.name)
            .replace('{event}', 'the upcoming card'),
          week,
          priority: 1,
          relatedFighters: [fight.winner.id, fight.loser.id],
        });
      }
    }

    // Ranking debate
    if (rollChance(12)) {
      const weightClasses = ['Lightweight', 'Welterweight', 'Middleweight', 'Bantamweight', 'Featherweight', 'Heavyweight'];
      const wc = pickRandom(weightClasses);
      const wcFighters = allFighters.filter(f => f.weightClass === wc);
      if (wcFighters.length > 0) {
        const fighter = pickRandom(wcFighters);
        const template = pickRandom(RANKING_DEBATE_TEMPLATES);
        news.push({
          type: 'rankings',
          text: template.replace('{weightClass}', wc).replace('{fighter}', fighter.name).replace('{rank}', randInt(3, 10)),
          week,
          priority: 1,
          relatedFighters: [fighter.id],
        });
      }
    }

    // Training camp update
    if (rollChance(15)) {
      const candidates = allFighters.filter(f => !f.injured && f.popularity > 40);
      if (candidates.length > 0) {
        const fighter = pickRandom(candidates);
        const styles = ['boxing', 'wrestling', 'jiu-jitsu', 'Muay Thai', 'strength and conditioning'];
        const gyms = ['American Top Team', 'AKA', 'City Kickboxing', 'Sanford MMA', 'Tristar'];
        const template = pickRandom(TRAINING_TEMPLATES);
        news.push({
          type: 'training',
          text: template.replace('{fighter}', fighter.name).replace('{gym}', pickRandom(gyms)).replace('{style}', pickRandom(styles)),
          week,
          priority: 0,
          relatedFighters: [fighter.id],
        });
      }
    }

    // Sort by priority (higher = more important)
    news.sort((a, b) => b.priority - a.priority);

    return news;
  }

  /**
   * Generate fight result news.
   */
  generateFightResultNews(fightResult, orgName, week) {
    const news = [];
    const { winner, loser, method, round } = fightResult;

    let headline;
    if (method.includes('KO')) {
      const koTemplates = [
        `KNOCKOUT! ${winner.name} starches ${loser.name} in round ${round}!`,
        `${winner.name} scores a devastating ${method} of ${loser.name} in round ${round}!`,
        `Lights out for ${loser.name}! ${winner.name} gets the finish in round ${round}!`,
        `${winner.name} puts ${loser.name} to sleep with a spectacular knockout!`,
      ];
      headline = pickRandom(koTemplates);
    } else if (method.includes('Submission')) {
      const subTemplates = [
        `TAP! ${winner.name} submits ${loser.name} via ${method} in round ${round}!`,
        `${winner.name} forces the tap from ${loser.name} in round ${round}!`,
        `Masterful grappling! ${winner.name} submits ${loser.name} in round ${round}!`,
      ];
      headline = pickRandom(subTemplates);
    } else {
      const decTemplates = [
        `${winner.name} outpoints ${loser.name} over ${round} rounds to earn the ${method}.`,
        `${winner.name} edges ${loser.name} in a competitive battle. ${method}.`,
        `Judges score it for ${winner.name} over ${loser.name}. ${method}.`,
      ];
      headline = pickRandom(decTemplates);
    }

    news.push({
      type: 'result',
      text: headline,
      week,
      priority: 2,
      relatedFighters: [winner.id, loser.id],
    });

    return news;
  }
}
