import type { Difficulty, WordPair } from './types.ts';

/** Original curated near-neighbor pairs. No network dependency. */
const easy: Record<string, readonly (readonly [string, string])[]> = {
  'Food & drink': [
    ['Coffee', 'Tea'], ['Pizza', 'Burger'], ['Pancake', 'Waffle'], ['Mango', 'Peach'],
    ['Samosa', 'Spring roll'], ['Ice cream', 'Frozen yogurt'], ['Lemonade', 'Orange juice'],
    ['Popcorn', 'Chips'],
  ],
  'Animals': [
    ['Lion', 'Tiger'], ['Rabbit', 'Hare'], ['Dolphin', 'Whale'], ['Owl', 'Eagle'],
    ['Turtle', 'Tortoise'], ['Horse', 'Donkey'],
  ],
  'Everyday objects': [
    ['Pencil', 'Pen'], ['Spoon', 'Fork'], ['Backpack', 'Suitcase'], ['Pillow', 'Cushion'],
    ['Umbrella', 'Raincoat'], ['Mirror', 'Window'], ['Candle', 'Lamp'], ['Wallet', 'Purse'],
  ],
  'Sports & play': [
    ['Badminton', 'Tennis'], ['Football', 'Basketball'], ['Swimming', 'Diving'],
    ['Skating', 'Skiing'], ['Chess', 'Checkers'], ['Darts', 'Bowling'],
  ],
  'Places & travel': [
    ['Beach', 'Island'], ['Airport', 'Train station'], ['Hotel', 'Hostel'],
    ['Park', 'Garden'], ['Library', 'Bookstore'], ['Market', 'Mall'],
  ],
  'Nature & weather': [
    ['Rain', 'Drizzle'], ['River', 'Lake'], ['Mountain', 'Hill'], ['Sunrise', 'Sunset'],
    ['Cloud', 'Fog'], ['Thunder', 'Lightning'],
  ],
};

const medium: Record<string, readonly (readonly [string, string])[]> = {
  'Food & cooking': [
    ['Espresso', 'Cappuccino'], ['Tofu', 'Paneer'], ['Paprika', 'Chili powder'],
    ['Pesto', 'Chutney'], ['Dumpling', 'Momo'], ['Biryani', 'Pulao'],
  ],
  'Travel & geography': [
    ['Peninsula', 'Island'], ['Canal', 'River'], ['Harbor', 'Marina'],
    ['Glacier', 'Iceberg'], ['Plateau', 'Valley'], ['Museum', 'Gallery'],
  ],
  'Technology': [
    ['Laptop', 'Tablet'], ['Headphones', 'Earbuds'], ['Wi-Fi', 'Bluetooth'],
    ['Router', 'Modem'], ['Password', 'PIN'], ['Bookmark', 'Shortcut'],
  ],
  'Jobs & skills': [
    ['Architect', 'Engineer'], ['Detective', 'Inspector'], ['Editor', 'Proofreader'],
    ['Journalist', 'Reporter'], ['Chef', 'Baker'], ['Paramedic', 'Nurse'],
  ],
  'Science & nature': [
    ['Planet', 'Moon'], ['Comet', 'Asteroid'], ['Volcano', 'Geyser'],
    ['Fungus', 'Moss'], ['Pollen', 'Seed'], ['Magnet', 'Compass'],
  ],
  'Art & entertainment': [
    ['Theater', 'Cinema'], ['Sketch', 'Painting'], ['Memoir', 'Biography'],
    ['Choir', 'Orchestra'], ['Sculpture', 'Statue'], ['Trailer', 'Teaser'],
  ],
  'Sports & outdoors': [
    ['Sprint', 'Marathon'], ['Hiking', 'Trekking'], ['Kayak', 'Canoe'],
    ['Helmet', 'Visor'], ['Referee', 'Umpire'], ['Surfing', 'Windsurfing'],
  ],
};

const hard: Record<string, readonly (readonly [string, string])[]> = {
  'Ideas & philosophy': [
    ['Empathy', 'Sympathy'], ['Justice', 'Fairness'], ['Freedom', 'Autonomy'],
    ['Destiny', 'Fate'], ['Ambition', 'Aspiration'], ['Identity', 'Reputation'],
    ['Tradition', 'Ritual'], ['Intuition', 'Instinct'],
  ],
  'Science & mathematics': [
    ['Velocity', 'Acceleration'], ['Diffusion', 'Osmosis'], ['Fission', 'Fusion'],
    ['Refraction', 'Reflection'], ['Momentum', 'Inertia'], ['Median', 'Mean'],
    ['Hypothesis', 'Theory'], ['Catalyst', 'Enzyme'],
  ],
  'Computing & systems': [
    ['Concurrency', 'Parallelism'], ['Caching', 'Buffering'], ['Encryption', 'Hashing'],
    ['Replication', 'Backup'], ['Protocol', 'Interface'], ['Latency', 'Throughput'],
    ['Container', 'Virtual machine'], ['Authentication', 'Authorization'],
  ],
  'Economics & business': [
    ['Revenue', 'Profit'], ['Inflation', 'Deflation'], ['Equity', 'Debt'],
    ['Auction', 'Tender'], ['Monopoly', 'Oligopoly'], ['Inventory', 'Supply'],
    ['Liquidity', 'Solvency'], ['Merger', 'Acquisition'],
  ],
  'Language & literature': [
    ['Metaphor', 'Simile'], ['Irony', 'Sarcasm'], ['Paradox', 'Contradiction'],
    ['Dialect', 'Accent'], ['Satire', 'Parody'], ['Allegory', 'Fable'],
    ['Prologue', 'Epilogue'], ['Narrator', 'Author'],
  ],
  'Psychology & society': [
    ['Memory', 'Recollection'], ['Motivation', 'Discipline'], ['Bias', 'Prejudice'],
    ['Consensus', 'Compromise'], ['Persuasion', 'Negotiation'], ['Perception', 'Interpretation'],
    ['Anxiety', 'Apprehension'], ['Curiosity', 'Interest'],
  ],
  'Geography & ecology': [
    ['Estuary', 'Delta'], ['Tundra', 'Taiga'], ['Erosion', 'Weathering'],
    ['Biodiversity', 'Ecosystem'], ['Latitude', 'Longitude'], ['Drought', 'Aridity'],
    ['Monsoon', 'Cyclone'], ['Archipelago', 'Atoll'],
  ],
};

function build(difficulty: Difficulty, rows: Record<string, readonly (readonly [string, string])[]>): WordPair[] {
  return Object.entries(rows).flatMap(([category, pairs]) => pairs.map((words) => ({
    id: difficulty + ':' + words.map((word) => word.toLowerCase().replaceAll(' ', '-')).sort().join('/'),
    difficulty,
    category,
    words,
  })));
}

export const WORD_PAIRS: readonly WordPair[] = [
  ...build('easy', easy), ...build('medium', medium), ...build('hard', hard),
];

export function categoriesFor(difficulty: Difficulty): string[] {
  return [...new Set(WORD_PAIRS.filter((pair) => pair.difficulty === difficulty).map((pair) => pair.category))];
}

export function availablePairs(difficulty: Difficulty, category: string): readonly WordPair[] {
  return WORD_PAIRS.filter((pair) => pair.difficulty === difficulty && (category === 'all' || pair.category === category));
}
