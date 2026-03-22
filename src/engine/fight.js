/**
 * Fight simulation engine for MMA bouts.
 * Simulates round-by-round action with strikes, takedowns, submissions, and finishes.
 */

const STYLES = ['striker', 'wrestler', 'bjj', 'balanced'];

const ACTIONS = {
  striking: ['jab', 'cross', 'hook', 'uppercut', 'leg kick', 'body kick', 'head kick', 'elbow'],
  grappling: ['single leg takedown', 'double leg takedown', 'body lock takedown', 'trip'],
  clinch: ['clinch strike', 'knee', 'dirty boxing', 'throw'],
  ground: ['ground and pound', 'submission attempt', 'posture up', 'stand up'],
  submission: ['rear naked choke', 'guillotine', 'armbar', 'triangle', 'kimura', 'heel hook'],
};

const CROWD_REACTIONS = {
  bigHit: ['The crowd erupts!', 'OH! What a shot!', 'The arena goes wild!', 'Huge impact!'],
  knockdown: ['DOWN GOES ${name}!', '${name} is hurt badly!', 'He\'s on wobbly legs!', 'That rocked ${name}!'],
  submission: ['IT\'S TIGHT! ${name} is looking for the tap!', '${name} has it locked in deep!', 'The submission is sunk in!'],
  takedown: ['Beautiful takedown!', 'He drags ${name} to the mat!', 'Powerful level change!'],
  escape: ['${name} shows incredible heart getting back up!', '${name} scrambles free!', 'Great escape by ${name}!'],
  war: ['These two are going to war!', 'Back and forth action here!', 'What a fight!'],
  finish: ['IT IS ALL OVER!', 'AND IT\'S DONE!', 'WHAT A FINISH!', 'STOP THE FIGHT!'],
};

function rollChance(percent) {
  return Math.random() * 100 < percent;
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

function getStyleAdvantage(attackerStyle, defenderStyle) {
  const advantages = {
    striker: { wrestler: -10, bjj: 10, balanced: 0, striker: 0 },
    wrestler: { striker: 10, bjj: -5, balanced: 0, wrestler: 0 },
    bjj: { striker: -5, wrestler: 10, balanced: 0, bjj: 0 },
    balanced: { striker: 0, wrestler: 0, bjj: 0, balanced: 0 },
  };
  return advantages[attackerStyle]?.[defenderStyle] ?? 0;
}

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

class FighterState {
  constructor(fighter) {
    this.fighter = fighter;
    this.hp = 100;
    this.stamina = 100;
    this.knockdowns = 0;
    this.totalStrikesLanded = 0;
    this.totalStrikesThrown = 0;
    this.totalTakedowns = 0;
    this.totalSubAttempts = 0;
    this.roundScores = [];
  }

  get isKO() {
    return this.hp <= 0;
  }

  get name() {
    return this.fighter.name;
  }
}

export function simulateFight(fighter1, fighter2, rounds = 3) {
  const f1 = new FighterState(fighter1);
  const f2 = new FighterState(fighter2);
  const log = [];
  let result = null;

  for (let round = 1; round <= rounds; round++) {
    const roundLog = simulateRound(f1, f2, round, log);

    if (f1.isKO) {
      log.push(`[FINISH] ${pickRandom(CROWD_REACTIONS.finish)}`);
      result = { winner: fighter2, loser: fighter1, method: 'KO/TKO', round, log };
      break;
    }
    if (f2.isKO) {
      log.push(`[FINISH] ${pickRandom(CROWD_REACTIONS.finish)}`);
      result = { winner: fighter1, loser: fighter2, method: 'KO/TKO', round, log };
      break;
    }

    // Check for submission finish (flagged during round)
    if (roundLog.submission) {
      result = {
        winner: roundLog.submission.winner === 1 ? fighter1 : fighter2,
        loser: roundLog.submission.winner === 1 ? fighter2 : fighter1,
        method: `Submission (${roundLog.submission.move})`,
        round,
        log,
      };
      break;
    }

    // Score the round
    scoreRound(f1, f2, round);

    // Recover stamina between rounds
    f1.stamina = clamp(f1.stamina + 15, 0, 100);
    f2.stamina = clamp(f2.stamina + 15, 0, 100);
  }

  if (!result) {
    result = decideByDecision(f1, f2, log, rounds);
  }

  result.fighterStats = {
    [fighter1.name]: extractStats(f1),
    [fighter2.name]: extractStats(f2),
  };

  // Calculate dominance score (how one-sided was it)
  const totalDmgDealt = (100 - f2.hp) + (100 - f1.hp);
  const winnerIsF1 = result.winner.id === fighter1.id;
  const winnerDmg = winnerIsF1 ? (100 - f2.hp) : (100 - f1.hp);
  result.dominanceScore = totalDmgDealt > 0 ? Math.round((winnerDmg / totalDmgDealt) * 100) : 50;

  // Count close rounds (score difference <= 1)
  const minRounds = Math.min(f1.roundScores.length, f2.roundScores.length);
  let closeRounds = 0;
  for (let i = 0; i < minRounds; i++) {
    if (Math.abs(f1.roundScores[i] - f2.roundScores[i]) <= 1) closeRounds++;
  }
  result.closeRounds = closeRounds;

  return result;
}

function simulateRound(f1, f2, roundNum, log) {
  const exchanges = 8 + Math.floor(Math.random() * 6); // 8-13 exchanges per round
  let position = 'standing'; // standing, clinch, ground
  const roundLog = {};

  log.push(`\n--- Round ${roundNum} ---`);

  for (let i = 0; i < exchanges; i++) {
    // Alternate who initiates (with some randomness)
    const [attacker, defender] = rollChance(50) ? [f1, f2] : [f2, f1];
    const attackerNum = attacker === f1 ? 1 : 2;

    const styleAdv = getStyleAdvantage(attacker.fighter.style, defender.fighter.style);
    const staminaMod = (attacker.stamina - 50) / 5;

    if (position === 'standing') {
      if (rollChance(25) && (attacker.fighter.style === 'wrestler' || attacker.fighter.style === 'balanced')) {
        // Takedown attempt
        const tdSkill = attacker.fighter.stats.wrestling + styleAdv + staminaMod;
        const tdDef = defender.fighter.stats.wrestling + (defender.stamina - 50) / 5;
        const success = rollChance(40 + (tdSkill - tdDef));

        const move = pickRandom(ACTIONS.grappling);
        if (success) {
          log.push(`${attacker.name} lands a ${move}!`);
          log.push(`[CROWD] ${pickRandom(CROWD_REACTIONS.takedown)}`);
          attacker.totalTakedowns++;
          position = 'ground';
          attacker.stamina -= 5;
          defender.stamina -= 3;
        } else {
          log.push(`${attacker.name} attempts a ${move} but ${defender.name} defends.`);
          attacker.stamina -= 8;
        }
      } else if (rollChance(15)) {
        // Clinch
        position = 'clinch';
        const move = pickRandom(ACTIONS.clinch);
        const power = attacker.fighter.stats.striking + styleAdv / 2;
        const dmg = Math.max(2, Math.floor((power / 10) * (1 + Math.random()) + staminaMod / 2));

        if (rollChance(50 + attacker.fighter.stats.striking - defender.fighter.stats.striking)) {
          log.push(`${attacker.name} lands a ${move} for ${dmg} damage!`);
          defender.hp -= dmg;
          attacker.totalStrikesLanded++;
        } else {
          log.push(`${attacker.name} attempts a ${move} but misses.`);
        }
        attacker.totalStrikesThrown++;
        attacker.stamina -= 4;
      } else {
        // Striking exchange
        const move = pickRandom(ACTIONS.striking);
        const accuracy = attacker.fighter.stats.striking + styleAdv + staminaMod;
        const defense = defender.fighter.stats.striking + (defender.stamina - 50) / 5;
        const hitChance = 40 + (accuracy - defense);

        attacker.totalStrikesThrown++;
        attacker.stamina -= 3;

        if (rollChance(hitChance)) {
          const baseDmg = attacker.fighter.stats.striking / 10;
          const isBigShot = move.includes('kick') || move === 'uppercut' || move === 'elbow';
          const dmgMult = isBigShot ? 1.5 + Math.random() : 1 + Math.random() * 0.5;
          const dmg = Math.max(2, Math.floor(baseDmg * dmgMult + staminaMod / 2));

          log.push(`${attacker.name} lands a ${move} for ${dmg} damage!`);
          defender.hp -= dmg;
          attacker.totalStrikesLanded++;

          // Crowd reacts to big damage
          if (dmg >= 8) {
            log.push(`[CROWD] ${pickRandom(CROWD_REACTIONS.bigHit)}`);
          }

          // Knockdown check on big shots
          if (isBigShot && dmg > 10 && rollChance(15 + dmg)) {
            const kdReaction = pickRandom(CROWD_REACTIONS.knockdown).replace('${name}', defender.name);
            log.push(`${defender.name} is ROCKED! Knockdown!`);
            log.push(`[CROWD] ${kdReaction}`);
            defender.knockdowns++;
            defender.hp -= 5;
          }
        } else {
          log.push(`${attacker.name} throws a ${move} but ${defender.name} avoids it.`);
        }
      }
    } else if (position === 'clinch') {
      if (rollChance(40)) {
        position = 'standing';
        log.push(`${defender.name} breaks the clinch.`);
      } else {
        const move = pickRandom(ACTIONS.clinch);
        const dmg = Math.max(2, Math.floor(attacker.fighter.stats.striking / 12 * (1 + Math.random())));
        if (rollChance(55)) {
          log.push(`${attacker.name} lands a ${move} for ${dmg} damage!`);
          defender.hp -= dmg;
          attacker.totalStrikesLanded++;
        }
        attacker.totalStrikesThrown++;
        attacker.stamina -= 4;
      }
    } else if (position === 'ground') {
      if (rollChance(20 + defender.fighter.stats.wrestling / 3)) {
        position = 'standing';
        const escReaction = pickRandom(CROWD_REACTIONS.escape).replace('${name}', defender.name);
        log.push(`${defender.name} gets back to the feet!`);
        log.push(`[CROWD] ${escReaction}`);
        defender.stamina -= 5;
      } else if (rollChance(30) && (attacker.fighter.style === 'bjj' || attacker.fighter.style === 'balanced')) {
        // Submission attempt
        const subSkill = attacker.fighter.stats.submission + styleAdv + staminaMod;
        const subDef = defender.fighter.stats.submission + (defender.stamina - 50) / 5;
        const subChance = 15 + (subSkill - subDef);
        const move = pickRandom(ACTIONS.submission);

        attacker.totalSubAttempts++;
        attacker.stamina -= 8;

        if (rollChance(subChance)) {
          const subReaction = pickRandom(CROWD_REACTIONS.submission).replace('${name}', attacker.name);
          log.push(`[CROWD] ${subReaction}`);
          log.push(`${attacker.name} locks in a ${move}! ${defender.name} taps out!`);
          log.push(`[FINISH] ${pickRandom(CROWD_REACTIONS.finish)}`);
          roundLog.submission = { winner: attackerNum, move };
          return roundLog;
        } else {
          log.push(`${attacker.name} goes for a ${move} but ${defender.name} escapes!`);
          defender.stamina -= 5;
        }
      } else {
        // Ground and pound
        const move = pickRandom(ACTIONS.ground);
        if (move === 'stand up') {
          position = 'standing';
          log.push(`${attacker.name} lets ${defender.name} up.`);
        } else {
          const dmg = Math.max(2, Math.floor(attacker.fighter.stats.striking / 12 * (1 + Math.random())));
          if (rollChance(55 + styleAdv / 2)) {
            log.push(`${attacker.name} lands ${move} for ${dmg} damage!`);
            defender.hp -= dmg;
            attacker.totalStrikesLanded++;
          }
          attacker.totalStrikesThrown++;
          attacker.stamina -= 4;
        }
      }
    }

    // KO check mid-round
    if (f1.isKO || f2.isKO) return roundLog;
  }

  return roundLog;
}

function scoreRound(f1, f2, roundNum) {
  // Simple 10-point must system approximation
  let f1Score = 10, f2Score = 10;

  const f1Dmg = 100 - f2.hp;
  const f2Dmg = 100 - f1.hp;

  if (f1.totalStrikesLanded > f2.totalStrikesLanded) f1Score += 1;
  else if (f2.totalStrikesLanded > f1.totalStrikesLanded) f2Score += 1;

  if (f1.totalTakedowns > f2.totalTakedowns) f1Score += 1;
  else if (f2.totalTakedowns > f1.totalTakedowns) f2Score += 1;

  if (f1Dmg > f2Dmg) f1Score += 1;
  else if (f2Dmg > f1Dmg) f2Score += 1;

  f1.roundScores.push(f1Score);
  f2.roundScores.push(f2Score);
}

function decideByDecision(f1, f2, log, rounds) {
  const f1Total = f1.roundScores.reduce((a, b) => a + b, 0);
  const f2Total = f2.roundScores.reduce((a, b) => a + b, 0);

  let winner, loser, method;
  if (f1Total > f2Total) {
    winner = f1.fighter; loser = f2.fighter;
    method = f1Total - f2Total >= 3 ? 'Unanimous Decision' : 'Split Decision';
  } else if (f2Total > f1Total) {
    winner = f2.fighter; loser = f1.fighter;
    method = f2Total - f1Total >= 3 ? 'Unanimous Decision' : 'Split Decision';
  } else {
    // Tiebreaker: damage dealt
    winner = f2.hp < f1.hp ? f1.fighter : f2.fighter;
    loser = winner === f1.fighter ? f2.fighter : f1.fighter;
    method = 'Split Decision';
  }

  log.push(`\nFight goes to the scorecards!`);
  log.push(`${f1.name}: ${f1Total} pts | ${f2.name}: ${f2Total} pts`);

  return { winner, loser, method, round: rounds, log };
}

function extractStats(fs) {
  return {
    strikesLanded: fs.totalStrikesLanded,
    strikesThrown: fs.totalStrikesThrown,
    takedowns: fs.totalTakedowns,
    subAttempts: fs.totalSubAttempts,
    knockdowns: fs.knockdowns,
    hpRemaining: Math.max(0, fs.hp),
  };
}
