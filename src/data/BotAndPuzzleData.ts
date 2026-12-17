import { NativeModules } from 'react-native';
import { BotProfile, PuzzleItem } from '../types/chess';

export const DEFAULT_BOTS: BotProfile[] = [
  {
    id: 'novice',
    name: 'Martin',
    elo: 250,
    tagline: 'Plays casually and loves giving up free pieces.',
    avatarName: 'bot_novice',
    depth: 1,
    randomnessCp: 260,
    username: 'Martin-Bot',
    groupName: 'Beginner',
    book: 'beginner',
    isV2: true,
  },
  {
    id: 'jimmy',
    name: 'Jimmy',
    elo: 600,
    tagline: 'Friendly club beginner who spots simple mates.',
    avatarName: 'bot_jimmy',
    depth: 2,
    randomnessCp: 120,
    username: 'Jimmy-Bot',
    groupName: 'Adaptive',
    book: 'beginner',
    isV2: true,
  },
  {
    id: 'wendy',
    name: 'Wendy',
    elo: 1500,
    tagline: 'Sharp tactical player who punishes hanging pieces.',
    avatarName: 'bot_wendy',
    depth: 3,
    randomnessCp: 35,
    username: 'Wendy-Bot',
    groupName: 'Advanced',
    book: 'gambit',
    isV2: true,
  },
  {
    id: 'antonio',
    name: 'Antonio',
    elo: 1800,
    tagline: 'Solid positional fighter with strong endgames.',
    avatarName: 'bot_antonio',
    depth: 3,
    randomnessCp: 10,
    username: 'Antonio-Bot',
    groupName: 'Advanced',
    book: 'classical',
    isV2: true,
  },
  {
    id: 'david',
    name: 'David',
    elo: 1400,
    tagline: 'Disciplined positional style with solid structure.',
    avatarName: 'bot_david',
    depth: 3,
    randomnessCp: 25,
    username: 'David-Bot',
    groupName: 'Intermediate',
    book: 'positional',
    isV2: true,
  },
  {
    id: 'danny',
    name: 'Danny',
    elo: 2500,
    tagline: 'Full-strength engine calculation & opening book.',
    avatarName: 'bot_danny',
    depth: 4,
    randomnessCp: 0,
    username: 'Danny-bot',
    groupName: 'Personalities',
    book: 'balanced',
    isV2: true,
  },
];

let cachedBots: BotProfile[] = DEFAULT_BOTS;
let catalogLoaded = false;

export const BotCatalog = {
  getBots(): BotProfile[] {
    return cachedBots;
  },

  defaultBot(): BotProfile {
    return (
      cachedBots.find((b) => b.username.toLowerCase() === 'jimmy-bot') ??
      cachedBots[1] ??
      cachedBots[0]
    );
  },

  async loadOfficialCatalog(): Promise<BotProfile[]> {
    if (catalogLoaded) return cachedBots;
    try {
      const mod = NativeModules?.ChessNative;
      if (!mod?.getOfficialBotsJson) return cachedBots;
      const rawJson: string | null = await mod.getOfficialBotsJson();
      if (!rawJson) return cachedBots;
      const parsed = JSON.parse(rawJson) as BotProfile[];
      if (Array.isArray(parsed) && parsed.length > 0) {
        cachedBots = parsed;
        catalogLoaded = true;
      }
    } catch {
      // Fall back silently to DEFAULT_BOTS
    }
    return cachedBots;
  },
};

export const PUZZLES: PuzzleItem[] = [
  {
    id: 'p01',
    title: 'Back-Rank Mate',
    theme: 'Back Rank • Mate in 1',
    rating: 500,
    fen: '6k1/5ppp/8/8/8/8/5PPP/3R2K1 w - - 0 1',
    solutionUci: ['d1d8'],
  },
  {
    id: 'p02',
    title: "Scholar's Strike",
    theme: 'Mating Net • Mate in 1',
    rating: 550,
    fen: 'r1bqkb1r/pppp1ppp/2n2n2/4p2Q/2B1P3/8/PPPP1PPP/RNB1K1NR w KQkq - 0 1',
    solutionUci: ['h5f7'],
  },
  {
    id: 'p03',
    title: 'Two-Rook Ladder',
    theme: 'Endgame • Mate in 1',
    rating: 650,
    fen: '4k3/R7/8/8/8/8/1R6/4K3 w - - 0 1',
    solutionUci: ['b2b8'],
  },
  {
    id: 'p04',
    title: 'Royal Knight Fork',
    theme: 'Knight Fork • Win the Queen',
    rating: 750,
    fen: '4k3/2q5/8/8/3N4/8/8/4K3 w - - 0 1',
    solutionUci: ['d4c6'],
  },
  {
    id: 'p05',
    title: 'Arabian Mate',
    theme: 'Rook & Knight • Mate in 1',
    rating: 900,
    fen: '7k/8/5N2/8/8/8/8/6RK w - - 0 1',
    solutionUci: ['g1g8'],
  },
  {
    id: 'p06',
    title: 'Queen + Bishop Battery',
    theme: 'Battery • Mate in 1',
    rating: 1000,
    fen: 'r4rk1/5ppp/8/8/8/2Q5/1B3PPP/6K1 w - - 0 1',
    solutionUci: ['c3g7'],
  },
  {
    id: 'p07',
    title: 'Smothered Mate',
    theme: 'Knight Finisher • Mate in 1',
    rating: 1150,
    fen: '6rk/6pp/8/4N3/8/8/8/6K1 w - - 0 1',
    solutionUci: ['e5f7'],
  },
  {
    id: 'p08',
    title: 'Pawn Promotion',
    theme: 'Endgame Breakthrough',
    rating: 1250,
    fen: '8/4P3/8/3k4/8/8/4K3/8 w - - 0 1',
    solutionUci: ['e7e8q'],
  },
  {
    id: 'p09',
    title: 'Back-Rank Deflection',
    theme: 'Deflection • Mate in 2',
    rating: 1400,
    fen: '3r2k1/5ppp/8/8/8/8/4RPPP/3R2K1 w - - 0 1',
    solutionUci: ['e2e8', 'd8e8', 'd1e1'],
  },
  {
    id: 'p10',
    title: "Anastasia's Mate",
    theme: 'Queen Sacrifice • Mate in 2',
    rating: 1550,
    fen: '5r1k/4N1pp/8/7Q/8/4R3/8/6K1 w - - 0 1',
    solutionUci: ['h5h7', 'h8h7', 'e3h3'],
  },
  {
    id: 'p11',
    title: 'Queen Sacrifice Mate',
    theme: 'Back-Rank Attraction • Mate in 2',
    rating: 1650,
    fen: 'r5k1/5ppp/8/8/8/3Q4/5PPP/3R2K1 w - - 0 1',
    solutionUci: ['d3d8', 'a8d8', 'd1d8'],
  },
  {
    id: 'p12',
    title: "Legal's Finale",
    theme: 'Minor Piece Swarm • Mate in 1',
    rating: 1350,
    fen: 'rn1q1bnr/ppp1kBpp/2np4/4N3/4P3/2N5/PPPP1PPP/R1BbK2R w KQ - 0 7',
    solutionUci: ['c3d5'],
  },
  {
    id: 'p13',
    title: 'Opera Box Finish',
    theme: "Morphy's Brilliancy • Mate in 2",
    rating: 1600,
    fen: '4kb1r/p2n1ppp/4q3/4p1B1/4P3/1Q6/PPP2PPP/2KR4 w k - 0 1',
    solutionUci: ['b3b8', 'd7b8', 'd1d8'],
  },
  {
    id: 'p14',
    title: 'Epaulette Mate',
    theme: 'King Trapped • Mate in 1',
    rating: 950,
    fen: '3rkr2/3p1p2/8/8/4Q3/8/8/4K3 w - - 0 1',
    solutionUci: ['e4e6'],
  },
  {
    id: 'p15',
    title: "Boden's Criss-Cross",
    theme: 'Two Bishops • Mate in 2',
    rating: 1750,
    fen: '2kr1b1r/pp3ppp/2p5/8/4Q3/3B4/PPP2PPP/2K1R3 w - - 0 1',
    solutionUci: ['e4c6', 'b7c6', 'd3a6'],
  },
  {
    id: 'p16',
    title: 'Knight & Rook Mate',
    theme: 'Coordinated Attack • Mate in 1',
    rating: 1100,
    fen: '2r2rk1/5p1p/6pQ/6N1/8/8/6PP/6K1 w - - 0 1',
    solutionUci: ['h6h7'],
  },
];

export const PuzzleCatalog = {
  PUZZLES,
  dailyPuzzle(): PuzzleItem {
    return PUZZLES[12 % PUZZLES.length];
  },
};
