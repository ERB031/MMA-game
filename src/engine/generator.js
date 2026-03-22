/**
 * Fighter and organization generator.
 * Creates randomized fighters with names, stats, styles, and records.
 */

const FIRST_NAMES = [
  'Alex', 'Brandon', 'Carlos', 'Diego', 'Erik', 'Fernando', 'Gustavo', 'Hector',
  'Ivan', 'Jorge', 'Karim', 'Leo', 'Marco', 'Nikolai', 'Oscar', 'Pavel',
  'Rafael', 'Sergei', 'Tomas', 'Viktor', 'Yuki', 'Zane', 'Aiden', 'Brock',
  'Connor', 'Dante', 'Ezra', 'Flynn', 'Gavin', 'Hugo', 'Ike', 'Jace',
  'Kenji', 'Luca', 'Max', 'Nate', 'Omar', 'Pierce', 'Quinn', 'Rhett',
  'Shane', 'Troy', 'Uriel', 'Vince', 'Wade', 'Xander', 'Yosef', 'Zeke',
];

const LAST_NAMES = [
  'Silva', 'Johnson', 'Nurmagomedov', 'Rodriguez', 'Petrov', 'Kim', 'Santos',
  'Larsson', 'Alvarez', 'Diaz', 'Volkov', 'Tanaka', 'Cruz', 'Moreno',
  'Andersson', 'Dubois', 'Ferrari', 'Nakamura', 'Reyes', 'Thompson',
  'Pacheco', 'Okafor', 'Johansson', 'Khan', 'Martinez', 'O\'Brien',
  'Park', 'Romano', 'Sato', 'Wagner', 'Yamamoto', 'Zhou', 'Barnes',
  'Costa', 'Drake', 'Ellis', 'Fischer', 'Grant', 'Hayes', 'Ivanov',
];

const NICKNAMES = [
  'The Hammer', 'Iron', 'The Spider', 'Bones', 'The Beast', 'Pitbull',
  'The Assassin', 'Lightning', 'The Predator', 'Shogun', 'The Natural',
  'Rampage', 'The Iceman', 'Ruthless', 'The Notorious', 'The Eagle',
  'Thunder', 'The Reaper', 'Sandman', 'The Warrior', 'Dynamite',
  'The Machine', 'Cyborg', 'The Axe Murderer', 'The Dragon',
  null, null, null, null, null, // Some fighters have no nickname
];

const WEIGHT_CLASSES = [
  { name: 'Flyweight', min: 120, max: 125 },
  { name: 'Bantamweight', min: 126, max: 135 },
  { name: 'Featherweight', min: 136, max: 145 },
  { name: 'Lightweight', min: 146, max: 155 },
  { name: 'Welterweight', min: 156, max: 170 },
  { name: 'Middleweight', min: 171, max: 185 },
  { name: 'Light Heavyweight', min: 186, max: 205 },
  { name: 'Heavyweight', min: 206, max: 265 },
];

const STYLES = ['striker', 'wrestler', 'bjj', 'balanced'];

const NATIONALITIES = [
  'USA', 'Brazil', 'Russia', 'Mexico', 'Japan', 'South Korea', 'Sweden',
  'France', 'UK', 'Canada', 'Australia', 'Nigeria', 'Italy', 'Germany',
  'Colombia', 'Argentina', 'Thailand', 'Philippines', 'Ireland', 'Poland',
];

const ORG_NAMES = [
  'Apex Fighting Championship', 'Global Combat League', 'Ironclad MMA',
  'Titan Fighting Series', 'Vanguard Combat', 'Pinnacle MMA',
  'Forge Fighting Championship', 'Omega Combat League',
];

function pickRandom(arr) {
  return arr[Math.floor(Math.random() * arr.length)];
}

function randInt(min, max) {
  return Math.floor(Math.random() * (max - min + 1)) + min;
}

function generateStats(tier = 'average') {
  const ranges = {
    elite:   { min: 75, max: 95 },
    good:    { min: 60, max: 85 },
    average: { min: 45, max: 75 },
    poor:    { min: 30, max: 60 },
  };
  const r = ranges[tier] || ranges.average;

  return {
    striking: randInt(r.min, r.max),
    wrestling: randInt(r.min, r.max),
    submission: randInt(r.min, r.max),
    cardio: randInt(r.min, r.max),
    chin: randInt(r.min, r.max),
  };
}

function generateRecord(age, tier) {
  const careerYears = Math.max(1, age - randInt(18, 23));
  const maxFights = Math.min(careerYears * 4, 40);
  const totalFights = randInt(Math.max(1, Math.floor(maxFights / 3)), maxFights);

  const winRate = tier === 'elite' ? 0.75 : tier === 'good' ? 0.65 : tier === 'average' ? 0.5 : 0.4;
  const wins = Math.max(0, Math.floor(totalFights * (winRate + (Math.random() - 0.5) * 0.2)));
  const losses = totalFights - wins;

  return { wins, losses, draws: 0 };
}

let fighterIdCounter = 0;

export function generateFighter(options = {}) {
  const weightClass = options.weightClass || pickRandom(WEIGHT_CLASSES);
  const tier = options.tier || pickRandom(['elite', 'good', 'average', 'average', 'average', 'poor']);
  const age = options.age || randInt(21, 38);
  const style = options.style || pickRandom(STYLES);

  const firstName = pickRandom(FIRST_NAMES);
  const lastName = pickRandom(LAST_NAMES);
  const nickname = pickRandom(NICKNAMES);

  const stats = generateStats(tier);
  const record = generateRecord(age, tier);

  // Bias stats toward style
  if (style === 'striker') stats.striking = Math.min(99, stats.striking + 10);
  if (style === 'wrestler') stats.wrestling = Math.min(99, stats.wrestling + 10);
  if (style === 'bjj') stats.submission = Math.min(99, stats.submission + 10);

  return {
    id: ++fighterIdCounter,
    name: `${firstName} ${lastName}`,
    nickname,
    age,
    nationality: pickRandom(NATIONALITIES),
    weightClass: weightClass.name,
    weight: randInt(weightClass.min, weightClass.max),
    style,
    stats: {
      ...stats,
      speed: randInt(stats.striking - 10, stats.striking + 10),
      power: randInt(stats.striking - 10, stats.striking + 5),
    },
    record,
    morale: randInt(50, 90),
    confidence: randInt(40, 80),
    popularity: randInt(10, tier === 'elite' ? 95 : tier === 'good' ? 70 : 50),
    contractWeeksLeft: randInt(4, 52),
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
    tier,
  };
}

export function generateRoster(count = 10, weightClass = null) {
  const fighters = [];
  const wc = weightClass || pickRandom(WEIGHT_CLASSES);

  // Ensure good distribution of tiers
  const tiers = [];
  tiers.push('elite'); // At least 1 elite
  tiers.push('good', 'good'); // 2 good
  for (let i = 3; i < count; i++) {
    tiers.push(pickRandom(['average', 'average', 'good', 'poor']));
  }

  for (let i = 0; i < count; i++) {
    fighters.push(generateFighter({ weightClass: wc, tier: tiers[i] }));
  }

  return fighters;
}

let orgIdCounter = 0;

export function generateOrganization(isPlayer = false) {
  const name = isPlayer ? 'Player Organization' : pickRandom(ORG_NAMES) + ` ${++orgIdCounter}`;
  const roster = {};

  // Generate fighters across weight classes
  const activeClasses = [];
  const numClasses = randInt(3, 5);
  const shuffled = [...WEIGHT_CLASSES].sort(() => Math.random() - 0.5);
  for (let i = 0; i < numClasses; i++) {
    activeClasses.push(shuffled[i]);
  }

  for (const wc of activeClasses) {
    roster[wc.name] = generateRoster(randInt(6, 12), wc);
  }

  return {
    id: isPlayer ? 'player' : `org_${orgIdCounter}`,
    name,
    isPlayer,
    roster,
    budget: isPlayer ? 500000 : randInt(300000, 800000),
    reputation: isPlayer ? 50 : randInt(30, 80),
    weeklyRevenue: randInt(5000, 20000),
  };
}

export { WEIGHT_CLASSES, STYLES };
