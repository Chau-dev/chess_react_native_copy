export type Side = 'WHITE' | 'BLACK';

export function oppositeSide(side: Side): Side {
  return side === 'WHITE' ? 'BLACK' : 'WHITE';
}

export type PieceType = 'PAWN' | 'KNIGHT' | 'BISHOP' | 'ROOK' | 'QUEEN' | 'KING';

export const PIECE_TYPE_META: Record<
  PieceType,
  { letter: string; sanLetter: string; value: number; cp: number }
> = {
  PAWN: { letter: 'p', sanLetter: '', value: 1, cp: 100 },
  KNIGHT: { letter: 'n', sanLetter: 'N', value: 3, cp: 320 },
  BISHOP: { letter: 'b', sanLetter: 'B', value: 3, cp: 330 },
  ROOK: { letter: 'r', sanLetter: 'R', value: 5, cp: 500 },
  QUEEN: { letter: 'q', sanLetter: 'Q', value: 9, cp: 900 },
  KING: { letter: 'k', sanLetter: 'K', value: 0, cp: 20000 },
};

export interface Piece {
  side: Side;
  type: PieceType;
}

export function fenCharOfPiece(p: Piece): string {
  const ch = PIECE_TYPE_META[p.type].letter;
  return p.side === 'WHITE' ? ch.toUpperCase() : ch;
}

export function pieceFromFenChar(ch: string): Piece | null {
  const lower = ch.toLowerCase();
  const side: Side = ch === ch.toUpperCase() && ch !== lower ? 'WHITE' : 'BLACK';
  for (const pt of Object.keys(PIECE_TYPE_META) as PieceType[]) {
    if (PIECE_TYPE_META[pt].letter === lower) {
      return { side, type: pt };
    }
  }
  return null;
}

export function samePiece(a: Piece | null | undefined, b: Piece | null | undefined): boolean {
  if (a === b) return true;
  if (!a || !b) return false;
  return a.side === b.side && a.type === b.type;
}

export type GameVariant = 'STANDARD' | 'CHESS960' | 'KING_OF_THE_HILL' | 'THREE_CHECK';

export const VARIANT_META: Record<GameVariant, { title: string; subtitle: string }> = {
  STANDARD: { title: 'Standard', subtitle: 'Classic FIDE chess rules' },
  CHESS960: { title: 'Chess960', subtitle: 'Randomized back rank (Fischer Random)' },
  KING_OF_THE_HILL: { title: 'King of the Hill', subtitle: 'Reach the center (d4/d5/e4/e5) to win' },
  THREE_CHECK: { title: 'Three-Check', subtitle: 'Deliver 3 checks to win immediately' },
};

export interface ChessMove {
  from: number;
  to: number;
  promotion?: PieceType | null;
  isCastleKingside?: boolean;
  isCastleQueenside?: boolean;
  isEnPassant?: boolean;
  captured?: Piece | null;
}

export function moveToUci(m: ChessMove): string {
  const promo = m.promotion ? PIECE_TYPE_META[m.promotion].letter : '';
  return `${squareName(m.from)}${squareName(m.to)}${promo}`;
}

export type GameStatus =
  | 'IN_PROGRESS'
  | 'CHECKMATE_WHITE_WINS'
  | 'CHECKMATE_BLACK_WINS'
  | 'STALEMATE'
  | 'DRAW_REPETITION'
  | 'DRAW_FIFTY_MOVE'
  | 'DRAW_INSUFFICIENT_MATERIAL'
  | 'DRAW_AGREEMENT'
  | 'RESIGN_WHITE'
  | 'RESIGN_BLACK'
  | 'TIMEOUT_WHITE_WINS'
  | 'TIMEOUT_BLACK_WINS'
  | 'VARIANT_WHITE_WINS'
  | 'VARIANT_BLACK_WINS';

export function isGameOverStatus(status: GameStatus): boolean {
  return status !== 'IN_PROGRESS';
}

export type MoveQuality =
  | 'BRILLIANT'
  | 'GREAT'
  | 'BEST'
  | 'EXCELLENT'
  | 'GOOD'
  | 'BOOK'
  | 'INACCURACY'
  | 'MISTAKE'
  | 'BLUNDER';

export const MOVE_QUALITY_META: Record<MoveQuality, { label: string; color: string }> = {
  BRILLIANT: { label: 'Brilliant', color: '#26C2A3' },
  GREAT: { label: 'Great Move', color: '#5C8BB0' },
  BEST: { label: 'Best', color: '#81B64C' },
  EXCELLENT: { label: 'Excellent', color: '#96BC4B' },
  GOOD: { label: 'Good', color: '#7FA650' },
  BOOK: { label: 'Book', color: '#A88865' },
  INACCURACY: { label: 'Inaccuracy', color: '#F7C631' },
  MISTAKE: { label: 'Mistake', color: '#E58F2A' },
  BLUNDER: { label: 'Blunder', color: '#CA3431' },
};

export type PieceSet = 'NEO' | 'ANGLED_3D';

export const PIECE_SET_META: Record<PieceSet, { id: string; displayName: string; description: string }> = {
  NEO: { id: 'neo', displayName: 'Neo', description: 'Modern Chess.com flat vector' },
  ANGLED_3D: { id: '3d', displayName: '3D Real', description: 'Sculpted angled tournament set' },
};

export type BoardAnimStyle = 'DASH' | 'SLIDE' | 'INSTANT';

export const BOARD_ANIM_STYLE_META: Record<BoardAnimStyle, { id: string; displayName: string }> = {
  DASH: { id: 'dash', displayName: 'Juicy Dash' },
  SLIDE: { id: 'slide', displayName: 'Classic Slide' },
  INSTANT: { id: 'instant', displayName: 'Instant' },
};

export interface MoveRecord {
  ply: number;
  move: ChessMove;
  san: string;
  fenAfter: string;
  evalCpAfter: number;
  quality?: MoveQuality | null;
}

export interface BoardTheme {
  id: string;
  name: string;
  lightSquare: string;
  darkSquare: string;
  highlightLight: string;
  highlightDark: string;
}

export const BOARD_THEMES: BoardTheme[] = [
  {
    id: 'green',
    name: 'Classic Green',
    lightSquare: '#EEEED2',
    darkSquare: '#769656',
    highlightLight: '#F6F669',
    highlightDark: '#BACB2B',
  },
  {
    id: 'walnut',
    name: 'Walnut Wood',
    lightSquare: '#F0D9B5',
    darkSquare: '#B58863',
    highlightLight: '#F7EC74',
    highlightDark: '#DAC33B',
  },
  {
    id: 'tournament',
    name: 'Tournament Blue',
    lightSquare: '#EAE9D2',
    darkSquare: '#4B7399',
    highlightLight: '#9CE4FF',
    highlightDark: '#5FAAD4',
  },
  {
    id: 'slate',
    name: 'Midnight Slate',
    lightSquare: '#C6CFD9',
    darkSquare: '#4F5D73',
    highlightLight: '#BBD778',
    highlightDark: '#7BA14C',
  },
  {
    id: 'emerald',
    name: 'Emerald',
    lightSquare: '#D7E4D8',
    darkSquare: '#3E7059',
    highlightLight: '#EDF078',
    highlightDark: '#9BB43C',
  },
];

export interface TimeControl {
  label: string;
  category: string;
  baseSeconds: number;
  incrementSeconds: number;
}

export const TIME_CONTROLS: TimeControl[] = [
  { label: '1 min', category: 'Bullet', baseSeconds: 60, incrementSeconds: 0 },
  { label: '3 min', category: 'Blitz', baseSeconds: 180, incrementSeconds: 0 },
  { label: '3 | 2', category: 'Blitz', baseSeconds: 180, incrementSeconds: 2 },
  { label: '5 min', category: 'Blitz', baseSeconds: 300, incrementSeconds: 0 },
  { label: '10 min', category: 'Rapid', baseSeconds: 600, incrementSeconds: 0 },
  { label: 'Untimed', category: 'Casual', baseSeconds: 0, incrementSeconds: 0 },
];

export interface BotPhraseList {
  greeting?: string;
  won?: string;
  lost?: string;
  draw?: string;
  winning?: string;
  losing?: string;
  givingCheck?: string;
  beingChecked?: string;
  capturingQueen?: string;
  queenCaptured?: string;
  promotingPawn?: string;
  playerPawnPromote?: string;
  firstCapture?: string;
  threatening?: string;
  threatened?: string;
  computerHasMateInX?: string;
  playerHasMateInX?: string;
  random?: string;
  openingE4?: string;
  openingD4?: string;
  openingC4English?: string;
  openingNf3?: string;
  openingE4E5?: string;
  openingSicilian?: string;
  openingCaroKann?: string;
  openingFrench?: string;
  openingIndian?: string;
  openingQueensGambit?: string;
  openingOther?: string;
  userSpendsMoreThan15SecondsOnAMove?: string;
  userSpendsMoreThan1MinuteOnAMove?: string;
  userSpendsMoreThan3MinutesOnMove?: string;
  rPEndgameReached?: string;
  kPEndgameReached?: string;
  gameReachedMove40?: string;
  gameReachedMove100?: string;
  rematchIfUserHasPlayedBefore?: string;
  heavyPieceEndgameReached?: string;
  minorPieceEndgameReached?: string;
}

export interface BotProfile {
  id: string;
  name: string;
  elo: number;
  tagline: string;
  avatarName: string;
  depth: number;
  randomnessCp: number;
  username: string;
  groupName: string;
  book: string;
  avatarAssetPath?: string | null;
  isV2: boolean;
  phraseList?: BotPhraseList | null;
}

export interface PuzzleItem {
  id: string;
  title: string;
  theme: string;
  rating: number;
  fen: string;
  solutionUci: string[];
}

export interface OpeningLine {
  id: string;
  eco: string;
  name: string;
  subtitle: string;
  idea: string;
  uciMoves: string[];
}

export type BotEmotion =
  | 'IDLE'
  | 'HAPPY'
  | 'SURPRISED'
  | 'IMPRESSED'
  | 'SHOCKED'
  | 'THINKING'
  | 'CONCERNED'
  | 'SAD';

export const BOT_EMOTION_META: Record<
  BotEmotion,
  { label: string; badgeColor: string; emoji: string; riveTrigger: string }
> = {
  IDLE: { label: 'Calm', badgeColor: '#474540', emoji: '🙂', riveTrigger: 'idle' },
  HAPPY: { label: 'Happy', badgeColor: '#81B64C', emoji: '😄', riveTrigger: 'happy' },
  SURPRISED: { label: 'Surprised', badgeColor: '#F7C631', emoji: '😮', riveTrigger: 'surprised' },
  IMPRESSED: { label: 'Impressed', badgeColor: '#1BACA6', emoji: '🤩', riveTrigger: 'impressed' },
  SHOCKED: { label: 'Shocked', badgeColor: '#E58F2A', emoji: '😳', riveTrigger: 'shocked' },
  THINKING: { label: 'Thinking', badgeColor: '#4B7399', emoji: '🤔', riveTrigger: 'thinking' },
  CONCERNED: { label: 'Concerned', badgeColor: '#D97706', emoji: '😟', riveTrigger: 'concerned' },
  SAD: { label: 'Defeated', badgeColor: '#CA3431', emoji: '😔', riveTrigger: 'sad' },
};

export interface RetryMistakePrompt {
  message: string;
  bestMove: ChessMove | null;
}

export interface BotChatMessage {
  triggerLabel: string;
  text: string;
  emotion: BotEmotion;
  retryMistake?: RetryMistakePrompt | null;
  riveTrigger?: string;
  audioUrlHash?: string | null;
  hintedMoveUci?: string | null;
  fromCeeNative?: boolean;
}

export function squareOf(row: number, col: number): number {
  return row * 8 + col;
}

export function rowOf(sq: number): number {
  return Math.floor(sq / 8);
}

export function colOf(sq: number): number {
  return sq % 8;
}

export function squareName(sq: number): string {
  if (sq < 0 || sq > 63) return '-';
  const file = String.fromCharCode('a'.charCodeAt(0) + colOf(sq));
  const rank = String.fromCharCode('1'.charCodeAt(0) + rowOf(sq));
  return `${file}${rank}`;
}

export function parseSquare(name: string): number {
  if (name.length !== 2) return -1;
  const c = name[0].toLowerCase().charCodeAt(0) - 'a'.charCodeAt(0);
  const r = name[1].charCodeAt(0) - '1'.charCodeAt(0);
  return c >= 0 && c <= 7 && r >= 0 && r <= 7 ? squareOf(r, c) : -1;
}
