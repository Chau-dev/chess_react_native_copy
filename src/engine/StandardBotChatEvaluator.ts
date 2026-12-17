import {
  BotChatMessage,
  BotEmotion,
  BotPhraseList,
  BotProfile,
  ChessMove,
  GameStatus,
  moveToUci,
  oppositeSide,
  PieceType,
  Side,
} from '../types/chess';
import { BoardState, isInCheck, isSquareAttacked, legalMoves, makeMove, STANDARD_FEN } from './ChessEngine';

export const BotChatTiming = {
  chatDelayMs(isCoach: boolean, randFn: () => number = Math.random): number {
    return isCoach ? 400 : 650 + Math.floor(randFn() * 201);
  },
  botMoveWaitMs(
    hasChatReaction: boolean,
    isCoach: boolean,
    randFn: () => number = Math.random,
  ): number {
    if (hasChatReaction) return 400;
    if (isCoach) return 550 + Math.floor(randFn() * 401);
    return 1050 + Math.floor(randFn() * 1501);
  },
};

export function phraseForTriggerLabel(pl: BotPhraseList | null | undefined, label: string): string | null {
  if (!pl) return null;
  let val: string | undefined;
  switch (label) {
    case 'greeting':
      val = pl.greeting;
      break;
    case 'computer_wins':
    case 'won':
      val = pl.won;
      break;
    case 'computer_loses':
    case 'lost':
      val = pl.lost;
      break;
    case 'computer_draws':
    case 'draw':
      val = pl.draw;
      break;
    case 'computer_is_winning':
    case 'winning':
      val = pl.winning;
      break;
    case 'computer_is_losing':
    case 'losing':
      val = pl.losing;
      break;
    case 'computer_gives_check':
    case 'giving_check':
      val = pl.givingCheck;
      break;
    case 'player_gives_check':
    case 'being_checked':
      val = pl.beingChecked;
      break;
    case 'computer_captures_queen':
    case 'capturing_queen':
      val = pl.capturingQueen;
      break;
    case 'player_captures_queen':
    case 'queen_captured':
      val = pl.queenCaptured;
      break;
    case 'computer_promotes':
    case 'promoting_pawn':
      val = pl.promotingPawn;
      break;
    case 'player_promotes':
    case 'player_pawn_promote':
      val = pl.playerPawnPromote;
      break;
    case 'first_capture':
      val = pl.firstCapture;
      break;
    case 'threatening':
      val = pl.threatening;
      break;
    case 'threatened':
      val = pl.threatened;
      break;
    case 'computer_has_mate_in_x':
      val = pl.computerHasMateInX;
      break;
    case 'player_has_mate_in_x':
      val = pl.playerHasMateInX;
      break;
    case 'random':
      val = pl.random;
      break;
    case 'opening_e4':
      val = pl.openingE4;
      break;
    case 'opening_d4':
      val = pl.openingD4;
      break;
    case 'opening_c4_english':
      val = pl.openingC4English;
      break;
    case 'opening_nf3':
      val = pl.openingNf3;
      break;
    case 'opening_e4_e5_kings_pawn':
      val = pl.openingE4E5;
      break;
    case 'opening_e4_c5_sicilian':
      val = pl.openingSicilian;
      break;
    case 'opening_e4_c6_caro_kann':
      val = pl.openingCaroKann;
      break;
    case 'opening_e4_e6_french':
      val = pl.openingFrench;
      break;
    case 'opening_d4_nf6_indian':
      val = pl.openingIndian;
      break;
    case 'opening_d4_d5_queens_gambit':
      val = pl.openingQueensGambit;
      break;
    case 'opening_other':
      val = pl.openingOther;
      break;
    case 'user_spends_more_than_15_seconds_on_a_move':
      val = pl.userSpendsMoreThan15SecondsOnAMove;
      break;
    case 'user_spends_more_than_1_minute_on_a_move':
      val = pl.userSpendsMoreThan1MinuteOnAMove;
      break;
    case 'user_spends_more_than_3_minutes_on_move':
      val = pl.userSpendsMoreThan3MinutesOnMove;
      break;
    case 'pawn_endgame':
    case 'k_p_endgame_reached':
      val = pl.kPEndgameReached;
      break;
    case 'rook_endgame':
    case 'r_p_endgame_reached':
      val = pl.rPEndgameReached;
      break;
    case 'major_piece_endgame':
    case 'heavy_piece_endgame_reached':
      val = pl.heavyPieceEndgameReached;
      break;
    case 'minor_piece_endgame':
    case 'minor_piece_endgame_reached':
      val = pl.minorPieceEndgameReached;
      break;
    case 'game_reached_move_40':
      val = pl.gameReachedMove40;
      break;
    case 'game_reached_move_100':
      val = pl.gameReachedMove100;
      break;
    case 'rematch_if_user_has_played_before':
      val = pl.rematchIfUserHasPlayedBefore;
      break;
    default:
      val = undefined;
  }
  const trimmed = val?.trim();
  return trimmed && trimmed.length > 0 ? trimmed : null;
}

type StandardEndgameKind =
  | 'PAWN'
  | 'KNIGHT'
  | 'BISHOP'
  | 'ROOK'
  | 'QUEEN'
  | 'MINOR_PIECE'
  | 'MAJOR_PIECE';

export interface PlySnapshot {
  beforeState: BoardState;
  afterState: BoardState;
  uci: string;
  moveTo: number;
  isHumanMove: boolean;
  isCapture: boolean;
  capturedPieceType: PieceType | null;
  promotionPieceType: PieceType | null;
  isCheck: boolean;
  mateInForMover: number | null;
  evalForSideToMoveCp: number;
  materialDiffSideToMoveCp: number;
}

export interface StandardChatSelectionResult {
  label: string;
  text: string | null;
  candidates: string[];
}

interface StandardChatRule {
  label: string;
  weight: number;
  maxCount: number;
  cooldown: number;
  predicate: (
    sn: PlySnapshot[],
    i: number,
    initialFen: string,
    humanSide: Side,
  ) => boolean;
}

const NO_EVENT_LABEL = 'no_event';
const OPENING_FENS = new Set([STANDARD_FEN]);
const STANDARD_FIRST_MOVES = new Set(['e2e4', 'd2d4', 'c2c4', 'g1f3']);

function isWinner(status: GameStatus, side: Side): boolean {
  if (side === 'WHITE') {
    return (
      status === 'CHECKMATE_WHITE_WINS' ||
      status === 'VARIANT_WHITE_WINS' ||
      status === 'RESIGN_BLACK' ||
      status === 'TIMEOUT_BLACK_WINS'
    );
  }
  return (
    status === 'CHECKMATE_BLACK_WINS' ||
    status === 'VARIANT_BLACK_WINS' ||
    status === 'RESIGN_WHITE' ||
    status === 'TIMEOUT_WHITE_WINS'
  );
}

function isDrawStatus(status: GameStatus): boolean {
  return (
    status === 'STALEMATE' ||
    status === 'DRAW_REPETITION' ||
    status === 'DRAW_FIFTY_MOVE' ||
    status === 'DRAW_INSUFFICIENT_MATERIAL' ||
    status === 'DRAW_AGREEMENT'
  );
}

function evalBucketForOpponent(snapshot: PlySnapshot): number {
  const effectiveStmCp =
    snapshot.mateInForMover != null
      ? -(32_000 - snapshot.mateInForMover)
      : snapshot.evalForSideToMoveCp;
  const matStmCp = snapshot.materialDiffSideToMoveCp;
  if (effectiveStmCp < -500 && matStmCp < -100) return 2;
  if (effectiveStmCp > 500 && matStmCp > 100) return 0;
  return 1;
}

export function materialDiffForSide(state: BoardState, side: Side): number {
  let diff = 0;
  for (let sq = 0; sq < 64; sq++) {
    const p = state.squares[sq];
    if (!p) continue;
    let v = 0;
    switch (p.type) {
      case 'PAWN':
        v = 100;
        break;
      case 'KNIGHT':
      case 'BISHOP':
        v = 300;
        break;
      case 'ROOK':
        v = 500;
        break;
      case 'QUEEN':
        v = 900;
        break;
      case 'KING':
        v = 0;
        break;
    }
    diff += p.side === side ? v : -v;
  }
  return diff;
}

function createsMajorThreat(before: BoardState, after: BoardState, humanSide: Side): boolean {
  const botSide = oppositeSide(humanSide);
  for (let sq = 0; sq < 64; sq++) {
    const p = after.squares[sq];
    if (!p || p.side !== humanSide) continue;
    if (p.type !== 'QUEEN' && p.type !== 'ROOK') continue;
    if (isSquareAttacked(after.squares, sq, botSide) && !isSquareAttacked(before.squares, sq, botSide)) {
      return true;
    }
  }
  return false;
}

function matchesOpening(
  sn: PlySnapshot[],
  plyIndex: number,
  initialFen: string,
  expected: string[],
): boolean {
  if (plyIndex !== expected.length - 1 || !OPENING_FENS.has(initialFen)) return false;
  for (let k = 0; k < expected.length; k++) {
    if (sn[k].uci !== expected[k]) return false;
  }
  return true;
}

function matchesEndgameState(state: BoardState, kind: StandardEndgameKind): boolean {
  let p = 0;
  let n = 0;
  let b = 0;
  let r = 0;
  let q = 0;
  for (let sq = 0; sq < 64; sq++) {
    const piece = state.squares[sq];
    if (!piece) continue;
    if (piece.type === 'PAWN') p++;
    else if (piece.type === 'KNIGHT') n++;
    else if (piece.type === 'BISHOP') b++;
    else if (piece.type === 'ROOK') r++;
    else if (piece.type === 'QUEEN') q++;
  }
  switch (kind) {
    case 'PAWN':
      return p > 0 && n === 0 && b === 0 && r === 0 && q === 0;
    case 'KNIGHT':
      return n > 0 && b === 0 && r === 0 && q === 0;
    case 'BISHOP':
      return b > 0 && n === 0 && r === 0 && q === 0;
    case 'ROOK':
      return r > 0 && n === 0 && b === 0 && q === 0;
    case 'QUEEN':
      return q > 0 && n === 0 && b === 0 && r === 0;
    case 'MINOR_PIECE':
      return n > 0 && b > 0 && r === 0 && q === 0;
    case 'MAJOR_PIECE':
      return r > 0 && q > 0 && n === 0 && b === 0;
  }
}

function isConsistentEndgame(sn: PlySnapshot[], plyIndex: number, kind: StandardEndgameKind): boolean {
  if (plyIndex < 2) return false;
  for (let idx = plyIndex; idx >= plyIndex - 2; idx--) {
    if (!matchesEndgameState(sn[idx].afterState, kind)) return false;
  }
  return true;
}

export function detectQuickMateIn(stateAfterMover: BoardState, maxMoves = 2): number | null {
  if (stateAfterMover.status !== 'IN_PROGRESS' || maxMoves < 1) return null;
  const defendersReplies = legalMoves(stateAfterMover);
  if (defendersReplies.length === 0 || defendersReplies.length > 24) return null;
  let checksTested = 0;
  for (const reply of defendersReplies) {
    const [afterReply] = makeMove(stateAfterMover, reply);
    if (afterReply.status !== 'IN_PROGRESS') return null;
    const killerMoves = legalMoves(afterReply);
    const matesImmediately = killerMoves.some((km) => {
      checksTested++;
      if (checksTested > 600) return false;
      const [afterKiller] = makeMove(afterReply, km);
      return (
        afterKiller.status === 'CHECKMATE_WHITE_WINS' ||
        afterKiller.status === 'CHECKMATE_BLACK_WINS'
      );
    });
    if (checksTested > 600) return null;
    if (!matesImmediately) return null;
  }
  return 1;
}

const STANDARD_CHAT_RULES: StandardChatRule[] = [
  {
    label: 'computer_is_winning',
    weight: 150,
    maxCount: 1,
    cooldown: 0,
    predicate: (sn, i) => {
      if (i < 2) return false;
      const cur = sn[i];
      if (cur.isHumanMove || cur.afterState.status !== 'IN_PROGRESS') return false;
      return evalBucketForOpponent(cur) === 2 && evalBucketForOpponent(sn[i - 2]) !== 2;
    },
  },
  {
    label: 'computer_is_losing',
    weight: 150,
    maxCount: 1,
    cooldown: 0,
    predicate: (sn, i) => {
      if (i < 2) return false;
      const cur = sn[i];
      if (cur.isHumanMove || cur.afterState.status !== 'IN_PROGRESS') return false;
      return evalBucketForOpponent(cur) === 0 && evalBucketForOpponent(sn[i - 2]) !== 0;
    },
  },
  {
    label: 'computer_wins',
    weight: 150,
    maxCount: 1,
    cooldown: 0,
    predicate: (sn, i, _fen, humanSide) => {
      const cur = sn[i];
      return !cur.isHumanMove && isWinner(cur.afterState.status, oppositeSide(humanSide));
    },
  },
  {
    label: 'computer_loses',
    weight: 150,
    maxCount: 1,
    cooldown: 0,
    predicate: (sn, i, _fen, humanSide) => {
      const cur = sn[i];
      return cur.isHumanMove && isWinner(cur.afterState.status, humanSide);
    },
  },
  {
    label: 'computer_draws',
    weight: 150,
    maxCount: 1,
    cooldown: 0,
    predicate: (sn, i) => isDrawStatus(sn[i].afterState.status),
  },
  {
    label: 'player_has_mate_in_x',
    weight: 600,
    maxCount: 1,
    cooldown: 0,
    predicate: (sn, i) => {
      const cur = sn[i];
      return (
        cur.isHumanMove &&
        cur.afterState.status === 'IN_PROGRESS' &&
        cur.mateInForMover != null &&
        cur.mateInForMover >= 1 &&
        cur.mateInForMover <= 3
      );
    },
  },
  {
    label: 'computer_has_mate_in_x',
    weight: 600,
    maxCount: 1,
    cooldown: 0,
    predicate: (sn, i) => {
      const cur = sn[i];
      return (
        !cur.isHumanMove &&
        cur.afterState.status === 'IN_PROGRESS' &&
        cur.mateInForMover != null &&
        cur.mateInForMover >= 1 &&
        cur.mateInForMover <= 3
      );
    },
  },
  {
    label: 'player_gives_check',
    weight: 40,
    maxCount: 0,
    cooldown: 10,
    predicate: (sn, i) => sn[i].isHumanMove && sn[i].isCheck,
  },
  {
    label: 'computer_gives_check',
    weight: 40,
    maxCount: 0,
    cooldown: 10,
    predicate: (sn, i) => !sn[i].isHumanMove && sn[i].isCheck,
  },
  {
    label: 'player_promotes',
    weight: 80,
    maxCount: 0,
    cooldown: 0,
    predicate: (sn, i) => sn[i].isHumanMove && sn[i].promotionPieceType != null,
  },
  {
    label: 'computer_promotes',
    weight: 80,
    maxCount: 0,
    cooldown: 0,
    predicate: (sn, i) => !sn[i].isHumanMove && sn[i].promotionPieceType != null,
  },
  {
    label: 'player_captures_queen',
    weight: 80,
    maxCount: 0,
    cooldown: 0,
    predicate: (sn, i) => sn[i].isHumanMove && sn[i].capturedPieceType === 'QUEEN',
  },
  {
    label: 'computer_captures_queen',
    weight: 80,
    maxCount: 0,
    cooldown: 0,
    predicate: (sn, i) => !sn[i].isHumanMove && sn[i].capturedPieceType === 'QUEEN',
  },
  {
    label: 'opening_e4',
    weight: 2500,
    maxCount: 1,
    cooldown: 0,
    predicate: (sn, i, fen) => matchesOpening(sn, i, fen, ['e2e4']),
  },
  {
    label: 'opening_d4',
    weight: 2500,
    maxCount: 1,
    cooldown: 0,
    predicate: (sn, i, fen) => matchesOpening(sn, i, fen, ['d2d4']),
  },
  {
    label: 'opening_c4_english',
    weight: 2500,
    maxCount: 1,
    cooldown: 0,
    predicate: (sn, i, fen) => matchesOpening(sn, i, fen, ['c2c4']),
  },
  {
    label: 'opening_nf3',
    weight: 2500,
    maxCount: 1,
    cooldown: 0,
    predicate: (sn, i, fen) => matchesOpening(sn, i, fen, ['g1f3']),
  },
  {
    label: 'opening_e4_e5_kings_pawn',
    weight: 2500,
    maxCount: 1,
    cooldown: 0,
    predicate: (sn, i, fen) => matchesOpening(sn, i, fen, ['e2e4', 'e7e5']),
  },
  {
    label: 'opening_e4_c5_sicilian',
    weight: 2500,
    maxCount: 1,
    cooldown: 0,
    predicate: (sn, i, fen) => matchesOpening(sn, i, fen, ['e2e4', 'c7c5']),
  },
  {
    label: 'opening_e4_c6_caro_kann',
    weight: 2500,
    maxCount: 1,
    cooldown: 0,
    predicate: (sn, i, fen) => matchesOpening(sn, i, fen, ['e2e4', 'c7c6']),
  },
  {
    label: 'opening_e4_e6_french',
    weight: 2500,
    maxCount: 1,
    cooldown: 0,
    predicate: (sn, i, fen) => matchesOpening(sn, i, fen, ['e2e4', 'e7e6']),
  },
  {
    label: 'opening_d4_nf6_indian',
    weight: 2500,
    maxCount: 1,
    cooldown: 0,
    predicate: (sn, i, fen) => matchesOpening(sn, i, fen, ['d2d4', 'g8f6']),
  },
  {
    label: 'opening_d4_d5_queens_gambit',
    weight: 2500,
    maxCount: 1,
    cooldown: 0,
    predicate: (sn, i, fen) => matchesOpening(sn, i, fen, ['d2d4', 'd7d5', 'c2c4']),
  },
  {
    label: 'opening_other',
    weight: 2500,
    maxCount: 1,
    cooldown: 0,
    predicate: (sn, i, fen) => i === 0 && OPENING_FENS.has(fen) && !STANDARD_FIRST_MOVES.has(sn[0].uci),
  },
  {
    label: 'threatening',
    weight: 25,
    maxCount: 1,
    cooldown: 0,
    predicate: (sn, i, _fen, humanSide) => {
      const cur = sn[i];
      return (
        !cur.isHumanMove &&
        cur.afterState.status === 'IN_PROGRESS' &&
        !cur.isCheck &&
        createsMajorThreat(cur.beforeState, cur.afterState, humanSide)
      );
    },
  },
  {
    label: 'random',
    weight: 2,
    maxCount: 1,
    cooldown: 0,
    predicate: (sn, i) => {
      const cur = sn[i];
      return !cur.isHumanMove && cur.afterState.status === 'IN_PROGRESS' && i >= 12 && i % 7 === 0;
    },
  },
  {
    label: 'game_reached_move_40',
    weight: 5,
    maxCount: 1,
    cooldown: 0,
    predicate: (_sn, i) => i === 80,
  },
  {
    label: 'game_reached_move_100',
    weight: 5,
    maxCount: 1,
    cooldown: 0,
    predicate: (_sn, i) => i === 200,
  },
  {
    label: 'pawn_endgame',
    weight: 5,
    maxCount: 1,
    cooldown: 0,
    predicate: (sn, i) => isConsistentEndgame(sn, i, 'PAWN'),
  },
  {
    label: 'knight_endgame',
    weight: 5,
    maxCount: 1,
    cooldown: 0,
    predicate: (sn, i) => isConsistentEndgame(sn, i, 'KNIGHT'),
  },
  {
    label: 'bishop_endgame',
    weight: 5,
    maxCount: 1,
    cooldown: 0,
    predicate: (sn, i) => isConsistentEndgame(sn, i, 'BISHOP'),
  },
  {
    label: 'rook_endgame',
    weight: 5,
    maxCount: 1,
    cooldown: 0,
    predicate: (sn, i) => isConsistentEndgame(sn, i, 'ROOK'),
  },
  {
    label: 'queen_endgame',
    weight: 5,
    maxCount: 1,
    cooldown: 0,
    predicate: (sn, i) => isConsistentEndgame(sn, i, 'QUEEN'),
  },
  {
    label: 'minor_piece_endgame',
    weight: 5,
    maxCount: 1,
    cooldown: 0,
    predicate: (sn, i) => isConsistentEndgame(sn, i, 'MINOR_PIECE'),
  },
  {
    label: 'major_piece_endgame',
    weight: 5,
    maxCount: 1,
    cooldown: 0,
    predicate: (sn, i) => isConsistentEndgame(sn, i, 'MAJOR_PIECE'),
  },
  {
    label: 'first_capture',
    weight: 20,
    maxCount: 1,
    cooldown: 0,
    predicate: (sn, i) => {
      if (!sn[i].isCapture) return false;
      for (let k = 0; k < i; k++) {
        if (sn[k].isCapture) return false;
      }
      return true;
    },
  },
];

export function emotionForStandardLabel(label: string): BotEmotion {
  switch (label) {
    case 'greeting':
    case 'computer_wins':
    case 'computer_is_winning':
    case 'computer_captures_queen':
    case 'computer_promotes':
    case 'computer_has_mate_in_x':
    case 'computer_gives_check':
      return 'HAPPY';
    case 'computer_loses':
    case 'computer_is_losing':
      return 'SAD';
    case 'player_captures_queen':
    case 'player_promotes':
    case 'player_has_mate_in_x':
    case 'player_gives_check':
      return 'SHOCKED';
    default:
      return 'IDLE';
  }
}

export function greetingForStandardBot(bot: BotProfile): BotChatMessage | null {
  const phrase = phraseForTriggerLabel(bot.phraseList, 'greeting');
  if (!phrase) return null;
  return {
    triggerLabel: 'greeting',
    text: phrase,
    emotion: 'HAPPY',
    riveTrigger: 'happy',
    fromCeeNative: false,
  };
}

export function standardSelectionToMessage(
  result: StandardChatSelectionResult | null,
): BotChatMessage | null {
  if (!result?.text || !result.text.trim()) return null;
  const emotion = emotionForStandardLabel(result.label);
  const riveMap: Record<BotEmotion, string> = {
    IDLE: 'idle',
    HAPPY: 'happy',
    SURPRISED: 'surprised',
    IMPRESSED: 'impressed',
    SHOCKED: 'shocked',
    THINKING: 'thinking',
    CONCERNED: 'concerned',
    SAD: 'sad',
  };
  return {
    triggerLabel: result.label,
    text: result.text,
    emotion,
    retryMistake: null,
    riveTrigger: riveMap[emotion],
    fromCeeNative: false,
  };
}

export class StandardBotChatSession {
  private sessionInitialFen: string;
  private sessionHumanSide: Side;
  private snapshots: PlySnapshot[] = [];
  private emittedLabels: string[] = [];
  private emittedCounts: Record<string, number> = {};
  private lastEmittedPly: Record<string, number> = {};

  constructor(initialFen = STANDARD_FEN, humanSide: Side = 'WHITE') {
    this.sessionInitialFen = initialFen;
    this.sessionHumanSide = humanSide;
  }

  reset(initialFen = STANDARD_FEN, humanSide: Side = 'WHITE'): void {
    this.sessionInitialFen = initialFen;
    this.sessionHumanSide = humanSide;
    this.snapshots = [];
    this.emittedLabels = [];
    this.emittedCounts = {};
    this.lastEmittedPly = {};
  }

  trimToPlies(plyCount: number): void {
    const target = Math.max(0, Math.min(plyCount, this.snapshots.length));
    this.snapshots.length = target;
    this.emittedLabels.length = Math.min(target, this.emittedLabels.length);
    this.emittedCounts = {};
    this.lastEmittedPly = {};
    this.emittedLabels.forEach((label, idx) => {
      if (label && label !== NO_EVENT_LABEL) {
        this.emittedCounts[label] = (this.emittedCounts[label] ?? 0) + 1;
        this.lastEmittedPly[label] = idx;
      }
    });
  }

  private isEligible(rule: StandardChatRule, plyIndex: number): boolean {
    if (rule.maxCount > 0 && (this.emittedCounts[rule.label] ?? 0) >= rule.maxCount) {
      return false;
    }
    if (rule.cooldown > 0) {
      const prev = this.lastEmittedPly[rule.label];
      if (prev !== undefined && plyIndex - prev < rule.cooldown) {
        return false;
      }
    }
    return true;
  }

  private weightedRandomPick(
    candidates: StandardChatRule[],
    randFn: () => number,
  ): StandardChatRule | null {
    const totalWeight = candidates.reduce((acc, r) => acc + r.weight, 0);
    if (totalWeight <= 0) return null;
    let r = Math.floor(randFn() * totalWeight);
    for (const rule of candidates) {
      r -= rule.weight;
      if (r < 0) return rule;
    }
    return null;
  }

  recordAndEvaluate(params: {
    beforeState: BoardState;
    afterState: BoardState;
    move: ChessMove;
    mover: Side;
    evalWhiteCp: number;
    mateInForMover?: number | null;
    phraseList?: BotPhraseList | null;
    requirePhrase?: boolean;
    randFn?: () => number;
  }): StandardChatSelectionResult | null {
    const {
      beforeState,
      afterState,
      move,
      mover,
      evalWhiteCp,
      mateInForMover = null,
      phraseList = null,
      requirePhrase = phraseList != null,
      randFn = Math.random,
    } = params;

    const plyIndex = this.snapshots.length;
    const isHumanMove = mover === this.sessionHumanSide;
    const isCapture =
      move.captured != null || !!move.isEnPassant || beforeState.squares[move.to] != null;
    const capturedPieceType: PieceType | null = move.captured
      ? move.captured.type
      : move.isEnPassant
        ? 'PAWN'
        : beforeState.squares[move.to]?.type ?? null;
    const evalStmCp = afterState.turn === 'WHITE' ? evalWhiteCp : -evalWhiteCp;
    const evalFavorsMover = mover === 'WHITE' ? evalWhiteCp > 0 : evalWhiteCp < 0;
    const checkedMateForMover =
      mateInForMover != null && mateInForMover > 0 && evalFavorsMover ? mateInForMover : null;
    const resolvedMate = checkedMateForMover ?? detectQuickMateIn(afterState, 2);

    const snapshot: PlySnapshot = {
      beforeState,
      afterState,
      uci: moveToUci(move),
      moveTo: move.to,
      isHumanMove,
      isCapture,
      capturedPieceType,
      promotionPieceType: move.promotion ?? null,
      isCheck: afterState.status === 'IN_PROGRESS' && isInCheck(afterState, afterState.turn),
      mateInForMover: resolvedMate,
      evalForSideToMoveCp: evalStmCp,
      materialDiffSideToMoveCp: materialDiffForSide(afterState, afterState.turn),
    };
    this.snapshots.push(snapshot);

    const candidates = STANDARD_CHAT_RULES.filter(
      (rule) =>
        this.isEligible(rule, plyIndex) &&
        (!requirePhrase || phraseForTriggerLabel(phraseList, rule.label) != null) &&
        rule.predicate(this.snapshots, plyIndex, this.sessionInitialFen, this.sessionHumanSide),
    );

    const picked = this.weightedRandomPick(candidates, randFn);
    if (!picked) {
      this.emittedLabels.push(NO_EVENT_LABEL);
      return null;
    }
    this.emittedLabels.push(picked.label);
    this.emittedCounts[picked.label] = (this.emittedCounts[picked.label] ?? 0) + 1;
    this.lastEmittedPly[picked.label] = plyIndex;
    return {
      label: picked.label,
      text: phraseForTriggerLabel(phraseList, picked.label),
      candidates: candidates.map((c) => c.label),
    };
  }

  evaluateThinkTimeout(
    thresholdSeconds: number,
    phraseList: BotPhraseList | null | undefined,
  ): StandardChatSelectionResult | null {
    let label: string | null = null;
    if (thresholdSeconds === 15) label = 'user_spends_more_than_15_seconds_on_a_move';
    else if (thresholdSeconds === 60) label = 'user_spends_more_than_1_minute_on_a_move';
    else if (thresholdSeconds === 180) label = 'user_spends_more_than_3_minutes_on_move';
    if (!label) return null;
    if ((this.emittedCounts[label] ?? 0) >= 1) return null;
    const text = phraseForTriggerLabel(phraseList, label);
    if (!text) return null;
    this.emittedCounts[label] = 1;
    return { label, text, candidates: [label] };
  }
}
