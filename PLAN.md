# MMA Manager/Promoter Game - Full Build Plan

## Overview
Transform the existing Node.js terminal game into a browser-playable, text-focused MMA management simulation inspired by WMMA5. The player takes the role of an MMA promoter/manager running an organization — booking fights, managing finances, developing fighters, and building a fanbase.

---

## Phase 1: Browser Runtime & Web UI Shell

**Goal**: Get the game running in a browser with a clean text-UI feel.

### 1a. Add a lightweight web server + bundler
- Install `vite` as dev dependency for fast dev/build
- Create `index.html` entry point
- Create `src/ui/web-app.js` as browser entry point replacing terminal readline
- Keep all game engine code (fight.js, game-state.js, etc.) as pure JS — no Node APIs

### 1b. Build the Web UI layer (`src/ui/web-ui.js`)
- Single-page app with a **main content panel** (center) and **sidebar** (org summary, finances, week number)
- All interactions via clickable menus and text panels (no canvas/graphics — text-game aesthetic)
- CSS styled to look like a classic management sim: dark background, monospace font, colored stat bars
- Screens to implement (replacing terminal screens):
  - **Dashboard** — org overview, upcoming event, news ticker, financial snapshot
  - **Roster** — filterable/sortable fighter list by weight class
  - **Fighter Detail** — full profile, stats, history, training, morale, relationships
  - **Book Event** — drag-and-drop or click-to-select fight card builder
  - **Event Viewer** — live fight sim playback (text log with round-by-round display)
  - **Standings/Rankings** — per-weight-class rankings across all orgs
  - **Finances** — revenue, expenses, PPV buys, sponsorships
  - **News Feed** — generated storylines, rivalries, injuries, callouts
  - **Settings/Save** — localStorage save/load

### 1c. Decouple engine from UI
- Refactor `src/main.js` to export a `Game` class that the web UI drives
- Engine emits events (fight results, news, etc.) that UI subscribes to
- All game logic stays synchronous and testable

---

## Phase 2: Real MMA Roster Data

**Goal**: Populate the game with recognizable fighters from real organizations.

### 2a. Create static roster data files
- `src/data/fighters.js` — hand-curated JSON data for top fighters from:
  - **UFC** (~80-100 fighters across weight classes)
  - **Bellator/PFL** (~30-40 fighters)
  - **ONE Championship** (~30-40 fighters)
  - **Smaller orgs** (Cage Warriors, RIZIN, etc. — ~20 fighters for free agent pool)
- Each fighter entry includes: name, nickname, nationality, age, weight class, style, real record (W-L-D), stat ratings (striking, wrestling, submission, cardio, chin, speed, power), popularity tier
- Ratings based on real-world skill assessment

### 2b. Organization templates
- `src/data/organizations.js` — predefined orgs matching real ones (names slightly altered if needed for legal reasons, or use real names as homage)
- Each org has: roster assignment, budget, reputation, TV deal value, weight classes supported

### 2c. Fighter-to-org assignment
- On new game start, fighters are distributed to their real-world orgs
- Player picks which org to manage (or creates a custom one and poaches)
- Free agent pool for signings

---

## Phase 3: Fight Simulation Engine — Blow-by-Blow Narration & Brutal Injury System

**Goal**: Fights feel visceral, dangerous, and unpredictable with graphic narration and a deep injury model.

### 3a. Enhanced fight narration (`src/engine/fight.js` rewrite)
- **Blow-by-blow text generation** with visceral, varied descriptions:
  - Striking: "Rodriguez uncorks a savage left hook that catches Diaz flush on the temple — his legs buckle!", "A thunderous overhand right sends blood spraying from the cut above his eye"
  - Grappling: "Thompson drives through a double-leg, slamming Rivera into the canvas with authority", "He's got the body triangle locked — squeezing the life out of him"
  - Clinch: "Dirty boxing in the clinch — short elbows are opening a nasty gash", "Knees to the body are taking their toll, you can hear the air leaving his lungs"
  - Ground & pound: "Mounting him now and raining down hammerfists — the referee is watching closely!", "He's eating shots from the bottom — his face is a crimson mask"
  - Submissions: "He sinks in the rear naked choke — it's deep! His face is turning purple!", "The arm is hyperextended — you can see the panic in his eyes"
  - Finishes: "DOWN GOES CHEN! He's out cold before he hits the canvas! This one is OVER!", "The doctor takes one look at that eye and waves it off — he can't see out of it"
- **Commentary variety**: 50+ templates per action type, randomized with fighter names/details injected
- **Momentum shifts**: narration reflects when a fight swings ("Against all odds, Martinez is SURGING BACK!")
- **Crowd reactions**: text cues for crowd noise ("The arena ERUPTS!", "Boos rain down as he stalls against the cage")

### 3b. In-fight injury system (`src/engine/injuries.js`)
- Injuries occur dynamically during fight simulation based on strikes landed, power, and fighter durability
- **Cut system**:
  - Minor cut — cosmetic, slight blood, fight continues
  - Deep cut — blood pouring, doctor checks between rounds, risk of stoppage
  - Severe laceration — fight-ending, doctor stoppage ("The cut above the left eye is GUSHING — the doctor has seen enough")
  - Cut location: eyebrow, cheekbone, bridge of nose, forehead, lip
  - Cut worsening: existing cuts can be reopened and deepen through the fight
- **Bone injuries**:
  - Broken nose — affects breathing/cardio drain, cosmetic damage description
  - Orbital fracture — vision impaired, swelling, high stoppage risk ("His eye is completely shut — the corner might need to stop this")
  - Broken jaw — extreme pain, affects chin durability for rest of fight
  - Broken hand/foot — power reduced on that side, affects output
  - Rib fracture — cardio devastated, body shots become fight-enders
- **Joint/soft tissue** (rare, fight-ending):
  - Torn ACL/MCL from checked kicks — immediate stoppage
  - Dislocated shoulder from submission attempt — immediate stoppage
  - Torn rotator cuff — fight can continue but severely limited
- **Head trauma**:
  - Concussion — wobbly, reduced defense, referee watching closely
  - Flash knockdown vs. full knockdown vs. lights-out KO
  - Eyes swollen shut — progressive, doctor checks, eventual stoppage
- **Stoppage types**:
  - KO (unconscious)
  - TKO (referee stoppage — fighter not intelligently defending)
  - TKO (doctor stoppage — cut or swelling)
  - TKO (corner stoppage — "His corner has thrown in the towel! They've seen enough!")
  - Submission tap
  - Submission (unconscious — choked out)
  - Submission (injury — arm/leg break, "The arm SNAPS — oh my god, that is BROKEN")

### 3c. Post-fight injury reports
- Detailed medical report generated after each fight:
  - "Fighter X sustained a deep laceration above the right eye requiring 14 stitches"
  - "Fighter Y diagnosed with a fractured orbital bone — minimum 90-day medical suspension"
  - "MRI reveals partial ACL tear in left knee — estimated 6-month recovery"
- **Medical suspensions**: mandatory time off based on injury severity
  - No contact: 30 days after KO/TKO loss (mandatory)
  - Stitches: 45-60 days
  - Fractures: 90-180 days
  - Torn ligaments: 6-12 months
  - Consecutive KO losses: extended mandatory suspension

### 3d. Career-altering permanent damage
- **Chronic chin syndrome**: fighters who suffer multiple KO/TKO losses develop a "glass chin" — permanent chin stat reduction that never recovers. Narration reflects this: "He's always been hittable but now he goes down from shots he used to walk through"
- **Chronic knee/joint issues**: torn ACL fighters return but with permanent speed/movement penalty
- **Accumulated scar tissue**: fighters with many cuts become more susceptible to being cut again
- **CTE indicators**: late-career fighters with extensive war histories show declining performance, occasional "off nights" where they perform well below their stats
- **Fighter advisors/doctors may recommend retirement** after severe injuries

---

## Phase 4: Fighter Progression & Regression System

**Goal**: Fighters evolve realistically over time based on many factors.

### 4a. Age-based trajectory (`src/engine/progression.js`)
- **Peak age window**: 27-32 (varies by style — wrestlers peak later, strikers earlier)
- **Pre-peak**: Stats grow faster from training
- **Post-peak**: Stats slowly decline; decline accelerates after 34
- **Chin degradation**: Accumulates with KO/TKO losses; never fully recovers

### 4b. Training system
- Each fighter has a **training camp** (gym) with specialties
- `src/data/gyms.js` — list of training camps with:
  - Location (affects available sparring partners)
  - Specialty (striking, wrestling, BJJ, cardio)
  - Quality rating (1-5 stars)
  - Head coach bonus
- Fighters at better gyms improve faster in that gym's specialty
- Player can suggest training focus for their fighters (but fighters have preferences)
- Training camps between fights: 8-week camp with focus selection
  - Striking focus → +striking gains
  - Wrestling focus → +wrestling/takedown defense gains
  - Cardio focus → +cardio/stamina gains
  - Sparring heavy → faster overall gains but higher injury risk
  - Light camp → less improvement but fresher for fight

### 4c. Performance-based progression
- **Win streak**: +confidence, +stats growth rate, +popularity
- **Loss streak**: -confidence, -stats (especially chin after KO losses), -popularity
- **Dominant wins**: Bigger stat boosts (finish > decision)
- **Fight-of-the-year type wars**: +popularity even in loss, but +physical wear
- **Inactivity**: Stats slowly rust if fighter goes 12+ weeks without a fight

### 4d. Confidence & morale system
- Confidence (0-100) affects fight performance as a hidden multiplier
- Morale (0-100) affects training effectiveness and willingness to re-sign
- Factors: wins/losses, pay, fan reception, rivalry outcomes, org prestige

---

## Phase 5: Relationship, News & Drama System

**Goal**: Create emergent storylines that make the game feel alive.

### 5a. Relationship engine (`src/engine/relationships.js`)
- Fighter-to-fighter relationships: rivalry, respect, friendship, hatred
- Relationships form from:
  - Fighting each other (close fights create respect or rivalry)
  - Call-outs (generated based on rankings and personality)
  - Training camp conflicts (fighters at same gym have relationships)
  - Weight class proximity (natural rivals)
  - Nationality (countryman solidarity or rivalry)
- Relationship types:
  - **Rivalry** — both want to fight each other, fans love it, press conference drama
  - **Respect** — professional acknowledgment, less trash talk
  - **Bad blood** — personal grudge, affects fight aggression, bigger draw
  - **Team** — training partners defend each other, won't fight each other

### 5b. News generation system (`src/engine/news.js`)
- Weekly news feed with procedurally generated stories:
  - Fight callouts ("Fighter X calls out Fighter Y after dominant win")
  - Injury reports ("Fighter X suffers torn ACL, out 6 months")
  - Contract disputes ("Fighter X unhappy with pay, considering free agency")
  - Gym changes ("Fighter X leaves Team Alpha to join Iron Gym")
  - Retirement announcements
  - Doping suspensions (rare random event)
  - Cross-org callouts
  - Training camp updates
  - Rankings debates
- News affects fan interest and fighter morale

### 5c. Fighter personality system
- Each fighter has personality traits: humble/arrogant, quiet/loud, respectful/disrespectful, loyal/mercenary
- Traits affect: call-out likelihood, fan appeal, relationship formation, contract demands

---

## Phase 6: Fan Engagement & Event Quality System

**Goal**: The player must book entertaining cards or face consequences.

### 6a. Fan interest model (`src/engine/fans.js`)
- **Organization fan count** — grows or shrinks based on event quality
- **Fight hype score** calculated from:
  - Fighter popularity (both fighters)
  - Rivalry/storyline heat between fighters
  - Championship stakes
  - Ranking proximity (close-ranked = competitive = interesting)
  - Recent highlight reel finishes by either fighter
  - Stylistic matchup appeal (striker vs striker = fireworks, wrestler vs wrestler = less casual appeal)
- **Card quality** = sum of all fight hype scores
- **PPV buys / gate revenue** directly tied to card quality
- **Fan satisfaction** after event based on:
  - Actual fight quality (exciting fights, finishes)
  - Did hyped fights deliver?
  - Were there upsets? (casuals dislike, hardcores love)

### 6b. Consequences of bad booking
- Consistently boring cards → fan count drops → revenue drops → budget shrinks
- Mismatches (huge skill gap) → fans boo → popularity drops for winner too
- Repeated rematches without storyline reason → diminishing returns on hype
- Ignoring natural rivalries → fans feel storylines are wasted → engagement drops

### 6c. TV/streaming deal system
- Org has a TV deal that renews periodically
- Deal value based on: fan count, avg event quality, star power on roster
- Bad stretch of events → deal downgrades or cancels → massive revenue hit
- Good events → deal upgrades → more money to sign better fighters

---

## Phase 7: Business Management

**Goal**: Full promoter experience with financial depth.

### 7a. Financial system (`src/engine/finances.js`)
- **Revenue streams**:
  - PPV buys (based on card quality and star power)
  - Gate revenue (venue size × ticket price × attendance %)
  - TV deal (fixed weekly income, renegotiated yearly)
  - Sponsorships (based on org reputation and fan count)
  - Merchandise (based on roster star power)
- **Expenses**:
  - Fighter pay (base + win bonus + PPV points for stars)
  - Event production costs
  - Venue rental
  - Staff salaries (fixed overhead)
  - Marketing budget (optional — increases event awareness)
  - Gym/training facility costs (if org-owned gym)

### 7b. Contract system
- Fighter contracts include: fights remaining, base pay, win bonus, PPV points (for stars)
- Free agent negotiation: reputation and pay competitiveness matter
- Fighters can demand renegotiation after big wins
- Exclusive vs. co-promote clauses
- Contract expires → fighter hits free agency → bidding war

### 7c. Event planning
- Choose venue (small arena to stadium — cost vs. capacity tradeoff)
- Set ticket prices
- Allocate marketing budget
- Schedule main event, co-main, prelims
- Championship fights (5 rounds, title on the line)

### 7d. Rankings system
- Per-weight-class rankings (top 15 + champion)
- Rankings update after fights based on: opponent quality, finish method, dominance
- Rankings affect fan expectations (fans want to see ranked fighters in main events)
- Mandatory title defenses or risk being stripped

---

## Phase 8: Testing, Polish & Save System

### 8a. Expand test suite
- Unit tests for progression/regression calculations
- Unit tests for fan interest scoring
- Unit tests for financial calculations
- Integration tests for full event lifecycle
- Tests for news generation variety

### 8b. Save/Load system
- Serialize full game state to JSON
- Save to `localStorage` in browser
- Multiple save slots
- Auto-save each week

### 8c. Quality of life
- Keyboard shortcuts for common actions
- Fight sim speed control (instant / fast / normal / slow)
- Season/year summary screens
- Fighter comparison tool
- Search/filter on all list screens
- Hall of Fame for retired fighters

---

## Implementation Order (What gets built first)

| Step | What | Why |
|------|------|-----|
| 1 | Phase 1a+1c: Vite setup + engine decoupling | Foundation for browser play |
| 2 | Phase 1b: Core web UI screens | Playable in browser |
| 3 | Phase 2: Real roster data | Game feels real immediately |
| 4 | Phase 3: Fight narration + injury system | Fights feel brutal and real |
| 5 | Phase 4: Progression/regression system | Fighters evolve, game has depth |
| 6 | Phase 6: Fan engagement | Booking decisions matter |
| 7 | Phase 5: Relationships & news | Game feels alive |
| 8 | Phase 7: Business management | Full promoter experience |
| 9 | Phase 8: Testing & polish | Stability and save system |

---

## Tech Stack
- **Runtime**: Browser (ES modules)
- **Bundler**: Vite (dev server + production build)
- **UI**: Vanilla JS + HTML + CSS (no framework — keeps it simple and fast)
- **Styling**: CSS with monospace font, dark theme, retro management-sim aesthetic
- **State**: In-memory JS objects, serialized to localStorage for saves
- **Tests**: Keep existing Node.js test runner, expand coverage

---

## File Structure (Target)

```
MMA-game/
├── index.html
├── package.json
├── vite.config.js
├── src/
│   ├── main.js              (Node CLI entry - kept for CLI mode)
│   ├── web-main.js           (Browser entry point)
│   ├── game.js               (Core Game class - decoupled from UI)
│   ├── data/
│   │   ├── fighters.js       (Real fighter rosters)
│   │   ├── organizations.js  (Real org templates)
│   │   └── gyms.js           (Training camps)
│   ├── engine/
│   │   ├── game-state.js     (Enhanced game state)
│   │   ├── fight.js          (Fight simulation)
│   │   ├── ai-manager.js     (CPU org AI)
│   │   ├── generator.js      (Content generation)
│   │   ├── injuries.js       (Injury system & medical suspensions)
│   │   ├── progression.js    (Skill growth/decline)
│   │   ├── relationships.js  (Fighter relationships)
│   │   ├── news.js           (News/storyline generation)
│   │   ├── fans.js           (Fan engagement model)
│   │   ├── finances.js       (Business/money management)
│   │   └── rankings.js       (Rankings system)
│   ├── ui/
│   │   ├── screens.js        (Terminal UI - kept for CLI)
│   │   ├── web-ui.js         (Web UI manager)
│   │   ├── components/       (Reusable UI components)
│   │   │   ├── sidebar.js
│   │   │   ├── roster-table.js
│   │   │   ├── fighter-card.js
│   │   │   ├── fight-booker.js
│   │   │   ├── event-viewer.js
│   │   │   ├── news-feed.js
│   │   │   └── finance-panel.js
│   │   └── styles/
│   │       └── main.css
│   └── utils/
│       └── helpers.js
├── test/
│   ├── test.js               (Existing + expanded)
│   ├── test-progression.js
│   ├── test-fans.js
│   └── test-finances.js
└── public/
    └── (static assets if any)
```
