/**
 * Basic tests for MMA Manager engine.
 */

import { generateFighter, generateOrganization, generateRoster } from '../src/engine/generator.js';
import { simulateFight } from '../src/engine/fight.js';
import { AIManager } from '../src/engine/ai-manager.js';
import { GameState } from '../src/engine/game-state.js';

let passed = 0;
let failed = 0;

function assert(condition, msg) {
  if (condition) {
    passed++;
    console.log(`  ✓ ${msg}`);
  } else {
    failed++;
    console.error(`  ✗ ${msg}`);
  }
}

console.log('\n=== Fighter Generator Tests ===\n');

const fighter = generateFighter();
assert(fighter.name && fighter.name.length > 0, 'Fighter has a name');
assert(fighter.stats.striking >= 0 && fighter.stats.striking <= 99, 'Striking stat in valid range');
assert(fighter.stats.wrestling >= 0 && fighter.stats.wrestling <= 99, 'Wrestling stat in valid range');
assert(fighter.stats.submission >= 0 && fighter.stats.submission <= 99, 'Submission stat in valid range');
assert(fighter.weightClass, 'Fighter has a weight class');
assert(['striker', 'wrestler', 'bjj', 'balanced'].includes(fighter.style), 'Fighter has valid style');
assert(fighter.record.wins >= 0 && fighter.record.losses >= 0, 'Fighter has valid record');

const roster = generateRoster(8);
assert(roster.length === 8, 'Generated roster of correct size');

console.log('\n=== Organization Generator Tests ===\n');

const org = generateOrganization(false);
assert(org.id && org.id.startsWith('org_'), 'CPU org has valid ID');
assert(Object.keys(org.roster).length >= 3, 'Org has multiple weight classes');
assert(org.budget > 0, 'Org has budget');

const playerOrg = generateOrganization(true);
assert(playerOrg.id === 'player', 'Player org has player ID');
assert(playerOrg.isPlayer === true, 'Player org flagged correctly');

console.log('\n=== Fight Simulation Tests ===\n');

const f1 = generateFighter({ tier: 'elite' });
const f2 = generateFighter({ tier: 'elite' });
const result = simulateFight(f1, f2, 3);

assert(result.winner, 'Fight has a winner');
assert(result.loser, 'Fight has a loser');
assert(result.method, 'Fight has a method of victory');
assert(result.round >= 1 && result.round <= 3, 'Fight ended in valid round');
assert(result.log.length > 0, 'Fight has log entries');
assert(result.fighterStats[f1.name], 'Stats tracked for fighter 1');
assert(result.fighterStats[f2.name], 'Stats tracked for fighter 2');

// 5-round fight
const mainEvent = simulateFight(f1, f2, 5);
assert(mainEvent.round >= 1 && mainEvent.round <= 5, '5-round fight ends in valid round');

console.log('\n=== AI Manager Tests ===\n');

const aiOrg = generateOrganization(false);
const ai = new AIManager(aiOrg);
const card = ai.createFightCard();

assert(Array.isArray(card), 'AI creates fight card array');
if (card.length > 0) {
  assert(card[0].fighter1 && card[0].fighter2, 'Fight card has valid matchups');
  assert(card[0].isMainEvent === true, 'First fight is main event');
}

const decisions = ai.weeklyDecisions();
assert(Array.isArray(decisions), 'AI returns weekly decisions array');

console.log('\n=== Game State Tests ===\n');

const game = new GameState();
game.init('Test Promotions');

assert(game.playerOrg.name === 'Test Promotions', 'Player org name set correctly');
assert(game.cpuOrgs.length === 3, 'Three CPU orgs created');
assert(game.week === 1, 'Game starts at week 1');

const playerRoster = game.getPlayerRoster();
assert(playerRoster.length > 0, 'Player has fighters in roster');

const summary = game.getSummary();
assert(summary.week === 1, 'Summary shows correct week');
assert(summary.budget > 0, 'Summary shows budget');

// Advance week
const weekResult = game.advanceWeek();
assert(game.week === 2, 'Week advanced to 2');
assert(weekResult && Array.isArray(weekResult.events), 'Advance week returns result with events array');
assert(weekResult.finances && typeof weekResult.finances.balance === 'number', 'Advance week includes financial data');

// Check gym assignment
const rosterAfter = game.getPlayerRoster();
const fighterWithGym = rosterAfter.find(f => f.gymId);
assert(fighterWithGym, 'Fighters are assigned gyms');

console.log(`\n=== Results: ${passed} passed, ${failed} failed ===\n`);
process.exit(failed > 0 ? 1 : 0);
