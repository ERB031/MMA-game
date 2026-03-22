/**
 * MMA Manager - Main game loop.
 * Run with: node src/main.js
 */

import { GameState } from './engine/game-state.js';
import {
  initUI,
  closeUI,
  showTitleScreen,
  showMainMenu,
  showRoster,
  showFighterDetail,
  showBookFightCard,
  showEventLog,
  showLastEventResults,
  showWeekSummary,
} from './ui/screens.js';

async function main() {
  initUI();

  const orgName = await showTitleScreen();
  const game = new GameState();
  game.init(orgName);

  let running = true;

  while (running) {
    const summary = game.getSummary();
    const choice = await showMainMenu(summary);

    switch (choice) {
      case '1': {
        // View Roster
        const roster = game.getPlayerRoster();
        const detailChoice = await showRoster(roster);
        if (detailChoice && detailChoice !== '') {
          const idx = parseInt(detailChoice) - 1;
          if (idx >= 0 && idx < roster.length) {
            await showFighterDetail(roster[idx]);
          }
        }
        break;
      }

      case '2': {
        // Book Fight Card
        const roster = game.getPlayerRoster();
        const matchups = await showBookFightCard(roster);
        if (matchups.length > 0) {
          const scheduled = game.schedulePlayerEvent(matchups);
          if (scheduled) {
            console.log(`\n  Fight card booked for Week ${game.week + 1}!`);
            console.log(`  ${matchups.length} fights scheduled.`);
          } else {
            console.log('\n  Failed to schedule event.');
          }
          await new Promise(resolve => {
            process.stdout.write('\n  Press Enter to continue...');
            process.stdin.once('data', resolve);
          });
        }
        break;
      }

      case '3': {
        // View Event Log
        await showEventLog(game.eventLog);
        break;
      }

      case '4': {
        // Advance Week
        const events = game.advanceWeek();
        const newSummary = game.getSummary();
        console.log(`\n  === Week ${newSummary.week} ===`);
        await showWeekSummary(events);
        break;
      }

      case '5': {
        // View Last Event Results
        await showLastEventResults(game.lastEventResults);
        break;
      }

      case '6': {
        running = false;
        console.log('\n  Thanks for playing MMA Manager!');
        break;
      }

      default:
        console.log('  Invalid option. Please choose 1-6.');
        break;
    }
  }

  closeUI();
}

main().catch(err => {
  console.error('Fatal error:', err);
  process.exit(1);
});
