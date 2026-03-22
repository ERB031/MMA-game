/**
 * Terminal UI screens for the MMA manager game.
 * Uses readline for interactive text-based menus.
 */

import * as readline from 'readline';

let rl = null;

export function initUI() {
  rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });
}

export function closeUI() {
  if (rl) rl.close();
}

function prompt(question) {
  return new Promise(resolve => {
    rl.question(question, answer => resolve(answer.trim()));
  });
}

function clearScreen() {
  process.stdout.write('\x1b[2J\x1b[H');
}

function divider() {
  console.log('═'.repeat(60));
}

function header(title) {
  clearScreen();
  divider();
  console.log(`  ${title}`);
  divider();
}

export async function showTitleScreen() {
  clearScreen();
  console.log('');
  console.log('  ╔══════════════════════════════════════════════╗');
  console.log('  ║                                              ║');
  console.log('  ║        M M A   M A N A G E R                 ║');
  console.log('  ║                                              ║');
  console.log('  ║   Build your fight promotion empire.         ║');
  console.log('  ║   Sign fighters. Book bouts. Make history.   ║');
  console.log('  ║                                              ║');
  console.log('  ╚══════════════════════════════════════════════╝');
  console.log('');
  const name = await prompt('  Enter your organization name: ');
  return name || 'Elite Fighting Championship';
}

export async function showMainMenu(summary) {
  header(`${summary.orgName} — Week ${summary.week}`);
  console.log(`  Budget: $${summary.budget.toLocaleString()}  |  Rep: ${summary.reputation}  |  Revenue/wk: $${summary.weeklyRevenue.toLocaleString()}`);
  console.log(`  Roster: ${summary.rosterSize} fighters across ${summary.weightClasses.length} weight classes`);
  console.log(`  Upcoming events: ${summary.upcomingEvents}`);
  divider();
  console.log('');
  console.log('  1. View Roster');
  console.log('  2. Book Fight Card');
  console.log('  3. View Event Log');
  console.log('  4. Advance Week');
  console.log('  5. View Last Event Results');
  console.log('  6. Quit');
  console.log('');
  const choice = await prompt('  Choose an option (1-6): ');
  return choice;
}

export async function showRoster(roster) {
  header('YOUR ROSTER');
  if (roster.length === 0) {
    console.log('  No fighters signed.');
  } else {
    console.log(`  ${'#'.padEnd(4)} ${'Name'.padEnd(22)} ${'Weight Class'.padEnd(16)} ${'Record'.padEnd(10)} ${'Style'.padEnd(10)} ${'OVR'.padEnd(5)} ${'Status'.padEnd(10)}`);
    divider();
    roster.forEach((f, i) => {
      const ovr = Math.floor((f.stats.striking + f.stats.wrestling + f.stats.submission + f.stats.cardio + f.stats.chin) / 5);
      const record = `${f.record.wins}-${f.record.losses}`;
      const status = f.injured ? `INJ (${f.injuryWeeksLeft}w)` : f.contractWeeksLeft <= 4 ? 'EXPIRING' : 'Active';
      const nameStr = f.nickname ? `${f.name} "${f.nickname}"` : f.name;
      console.log(`  ${String(i + 1).padEnd(4)} ${nameStr.substring(0, 21).padEnd(22)} ${f.weightClass.padEnd(16)} ${record.padEnd(10)} ${f.style.padEnd(10)} ${String(ovr).padEnd(5)} ${status.padEnd(10)}`);
    });
  }
  console.log('');
  const choice = await prompt('  Enter fighter # for details, or press Enter to go back: ');
  return choice;
}

export async function showFighterDetail(fighter) {
  header(`FIGHTER PROFILE: ${fighter.name}`);
  if (fighter.nickname) console.log(`  "${fighter.nickname}"`);
  console.log(`  Age: ${fighter.age}  |  From: ${fighter.nationality}`);
  console.log(`  Weight Class: ${fighter.weightClass} (${fighter.weight} lbs)`);
  console.log(`  Style: ${fighter.style}`);
  console.log(`  Record: ${fighter.record.wins}-${fighter.record.losses}-${fighter.record.draws}`);
  console.log('');
  console.log('  --- Stats ---');
  console.log(`  Striking:   ${statBar(fighter.stats.striking)}`);
  console.log(`  Wrestling:  ${statBar(fighter.stats.wrestling)}`);
  console.log(`  Submission: ${statBar(fighter.stats.submission)}`);
  console.log(`  Cardio:     ${statBar(fighter.stats.cardio)}`);
  console.log(`  Chin:       ${statBar(fighter.stats.chin)}`);
  console.log('');
  console.log(`  Morale: ${fighter.morale}/100  |  Popularity: ${fighter.popularity}/100`);
  console.log(`  Contract: ${fighter.contractWeeksLeft} weeks remaining`);
  if (fighter.injured) console.log(`  *** INJURED - ${fighter.injuryWeeksLeft} weeks recovery ***`);
  console.log('');
  await prompt('  Press Enter to go back...');
}

function statBar(value) {
  const filled = Math.floor(value / 5);
  const empty = 20 - filled;
  return `[${'█'.repeat(filled)}${'░'.repeat(empty)}] ${value}`;
}

export async function showBookFightCard(roster) {
  header('BOOK FIGHT CARD');
  console.log('  Select fighters by weight class to create matchups.');
  console.log('');

  // Group by weight class
  const byClass = {};
  for (const f of roster) {
    if (f.injured) continue;
    if (!byClass[f.weightClass]) byClass[f.weightClass] = [];
    byClass[f.weightClass].push(f);
  }

  const weightClasses = Object.keys(byClass).filter(wc => byClass[wc].length >= 2);
  if (weightClasses.length === 0) {
    console.log('  Not enough available fighters to book fights.');
    await prompt('  Press Enter to go back...');
    return [];
  }

  const matchups = [];
  let booking = true;

  while (booking && matchups.length < 5) {
    console.log('  Available weight classes:');
    weightClasses.forEach((wc, i) => {
      const available = byClass[wc].filter(f => !matchups.some(m => m.fighter1Id === f.id || m.fighter2Id === f.id));
      console.log(`    ${i + 1}. ${wc} (${available.length} available)`);
    });
    console.log(`    0. Done booking (${matchups.length} fights booked)`);
    console.log('');

    const wcChoice = await prompt('  Select weight class: ');
    if (wcChoice === '0' || wcChoice === '') break;

    const wcIdx = parseInt(wcChoice) - 1;
    if (wcIdx < 0 || wcIdx >= weightClasses.length) continue;

    const wc = weightClasses[wcIdx];
    const available = byClass[wc].filter(f => !matchups.some(m => m.fighter1Id === f.id || m.fighter2Id === f.id));

    if (available.length < 2) {
      console.log('  Not enough available fighters in this class.');
      continue;
    }

    console.log(`\n  ${wc} fighters:`);
    available.forEach((f, i) => {
      const ovr = Math.floor((f.stats.striking + f.stats.wrestling + f.stats.submission + f.stats.cardio + f.stats.chin) / 5);
      console.log(`    ${i + 1}. ${f.name} (${f.record.wins}-${f.record.losses}) OVR:${ovr} [${f.style}]`);
    });

    const f1Choice = await prompt('  Select fighter 1: ');
    const f1Idx = parseInt(f1Choice) - 1;
    if (f1Idx < 0 || f1Idx >= available.length) continue;

    const f2Choice = await prompt('  Select fighter 2: ');
    const f2Idx = parseInt(f2Choice) - 1;
    if (f2Idx < 0 || f2Idx >= available.length || f2Idx === f1Idx) continue;

    matchups.push({
      fighter1Id: available[f1Idx].id,
      fighter2Id: available[f2Idx].id,
      weightClass: wc,
    });
    console.log(`  ✓ Booked: ${available[f1Idx].name} vs ${available[f2Idx].name}`);
    console.log('');
  }

  return matchups;
}

export async function showEventLog(eventLog) {
  header('EVENT LOG');
  const recent = eventLog.slice(-15);
  for (const entry of recent) {
    console.log(`  ${entry}`);
  }
  console.log('');
  await prompt('  Press Enter to go back...');
}

export async function showLastEventResults(lastEvent) {
  header('LAST EVENT RESULTS');
  if (!lastEvent) {
    console.log('  No events have been held yet.');
  } else {
    console.log(`  ${lastEvent.org}`);
    divider();
    for (const fight of lastEvent.fights) {
      const me = fight.matchup.isMainEvent ? '[MAIN EVENT] ' : '';
      console.log(`  ${me}${fight.winner.name} def. ${fight.loser.name}`);
      console.log(`    via ${fight.method} (Round ${fight.round})`);
      const stats = fight.fighterStats;
      for (const [name, s] of Object.entries(stats)) {
        console.log(`    ${name}: ${s.strikesLanded}/${s.strikesThrown} strikes, ${s.takedowns} TD, ${s.knockdowns} KD`);
      }
      console.log('');
    }
  }
  await prompt('  Press Enter to go back...');
}

export async function showAdvanceWeek(summary) {
  console.log('');
  console.log(`  Advancing to Week ${summary.week}...`);
  console.log('');
  return true;
}

export async function showWeekSummary(events) {
  if (events.length === 0) {
    console.log('  A quiet week. No notable events.');
  } else {
    for (const e of events) {
      console.log(`  ${e}`);
    }
  }
  console.log('');
  await prompt('  Press Enter to continue...');
}
