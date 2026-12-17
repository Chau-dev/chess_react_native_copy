import {
  ChessMove,
  colOf,
  GameStatus,
  isGameOverStatus,
  MoveQuality,
  PIECE_TYPE_META,
  PieceType,
  rowOf,
  Side,
  squareOf,
} from '../types/chess';
import { applyRawMove, BoardState, findMoveFromUci, isInCheck, legalMoves } from './ChessEngine';

export interface SearchResult {
  bestMove: ChessMove | null;
  evalWhiteCp: number;
  mateIn?: number | null;
}

const INF = 1_000_000;
const MATE_SCORE = 900_000;

const PAWN_PST = [
  0, 0, 0, 0, 0, 0, 0, 0,
  5, 10, 10, -20, -20, 10, 10, 5,
  5, -5, -10, 0, 0, -10, -5, 5,
  0, 0, 0, 22, 22, 0, 0, 0,
  5, 5, 12, 28, 28, 12, 5, 5,
  10, 10, 20, 32, 32, 20, 10, 10,
  50, 50, 50, 50, 50, 50, 50, 50,
  0, 0, 0, 0, 0, 0, 0, 0,
];

const KNIGHT_PST = [
  -50, -40, -30, -30, -30, -30, -40, -50,
  -40, -20, 0, 5, 5, 0, -20, -40,
  -30, 5, 12, 16, 16, 12, 5, -30,
  -30, 2, 16, 22, 22, 16, 2, -30,
  -30, 5, 16, 22, 22, 16, 5, -30,
  -30, 0, 12, 16, 16, 12, 0, -30,
  -40, -20, 0, 2, 2, 0, -20, -40,
  -50, -40, -30, -30, -30, -30, -40, -50,
];

const BISHOP_PST = [
  -20, -10, -10, -10, -10, -10, -10, -20,
  -10, 6, 0, 0, 0, 0, 6, -10,
  -10, 10, 10, 10, 10, 10, 10, -10,
  -10, 0, 12, 14, 14, 12, 0, -10,
  -10, 6, 6, 14, 14, 6, 6, -10,
  -10, 0, 6, 10, 10, 6, 0, -10,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -20, -10, -10, -10, -10, -10, -10, -20,
];

const ROOK_PST = [
  0, 0, 2, 6, 6, 2, 0, 0,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  -5, 0, 0, 0, 0, 0, 0, -5,
  5, 12, 12, 12, 12, 12, 12, 5,
  0, 0, 0, 0, 0, 0, 0, 0,
];

const QUEEN_PST = [
  -20, -10, -10, -5, -5, -10, -10, -20,
  -10, 0, 5, 0, 0, 0, 0, -10,
  -10, 5, 5, 5, 5, 5, 0, -10,
  0, 0, 5, 5, 5, 5, 0, -5,
  -5, 0, 5, 5, 5, 5, 0, -5,
  -10, 0, 5, 5, 5, 5, 0, -10,
  -10, 0, 0, 0, 0, 0, 0, -10,
  -20, -10, -10, -5, -5, -10, -10, -20,
];

const KING_MID_PST = [
  20, 30, 12, 0, 0, 12, 30, 20,
  20, 20, 0, 0, 0, 0, 20, 20,
  -10, -20, -20, -20, -20, -20, -20, -10,
  -20, -30, -30, -40, -40, -30, -30, -20,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
  -30, -40, -40, -50, -50, -40, -40, -30,
];

const KING_END_PST = [
  -50, -30, -30, -30, -30, -30, -30, -50,
  -30, -20, 0, 0, 0, 0, -20, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -10, 30, 42, 42, 30, -10, -30,
  -30, -10, 30, 42, 42, 30, -10, -30,
  -30, -10, 20, 30, 30, 20, -10, -30,
  -30, -20, -10, 0, 0, -10, -20, -30,
  -50, -40, -30, -20, -20, -30, -40, -50,
];

const OPENING_BOOK: Record<string, string[]> = {
  '': ['e2e4', 'd2d4', 'c2c4', 'g1f3'],
  e2e4: ['c7c5', 'e7e5', 'e7e6', 'c7c6'],
  d2d4: ['d7d5', 'g8f6', 'e7e6'],
  'e2e4 e7e5': ['g1f3', 'f1c4'],
  'e2e4 c7c5': ['g1f3', 'b1c3'],
  'd2d4 d7d5': ['c2c4', 'g1f3'],
  'd2d4 g8f6': ['c2c4', 'g1f3'],
  'e2e4 e7e5 g1f3': ['b8c6', 'g8f6'],
  'e2e4 e7e5 g1f3 b8c6': ['f1b5', 'f1c4'],
  'e2e4 c7c5 g1f3': ['d7d6', 'b8c6', 'e7e6'],
  'd2d4 d7d5 c2c4': ['e7e6', 'c7c6', 'd5c4'],
};

let deadlineMs = Number.MAX_SAFE_INTEGER;

function pstValue(type: PieceType, pstIdx: number, isEndgame: boolean): number {
  switch (type) {
    case 'PAWN':
      return PAWN_PST[pstIdx];
    case 'KNIGHT':
      return KNIGHT_PST[pstIdx];
    case 'BISHOP':
      return BISHOP_PST[pstIdx];
    case 'ROOK':
      return ROOK_PST[pstIdx];
    case 'QUEEN':
      return QUEEN_PST[pstIdx];
    case 'KING':
      return isEndgame ? KING_END_PST[pstIdx] : KING_MID_PST[pstIdx];
  }
}

export function evaluateStatic(state: BoardState): number {
  let score = 0;
  let nonPawnMaterial = 0;
  for (let sq = 0; sq < 64; sq++) {
    const p = state.squares[sq];
    if (p && p.type !== 'PAWN' && p.type !== 'KING') {
      nonPawnMaterial += PIECE_TYPE_META[p.type].cp;
    }
  }
  const isEndgame = nonPawnMaterial <= 2600;

  for (let sq = 0; sq < 64; sq++) {
    const p = state.squares[sq];
    if (!p) continue;
    const r = rowOf(sq);
    const c = colOf(sq);
    const pstIdx = p.side === 'WHITE' ? squareOf(r, c) : squareOf(7 - r, c);
    let pieceScore = PIECE_TYPE_META[p.type].cp + pstValue(p.type, pstIdx, isEndgame);
    if (state.variant === 'KING_OF_THE_HILL' && p.type === 'KING') {
      const centerDist = Math.min(Math.abs(r - 3), Math.abs(r - 4)) + Math.min(Math.abs(c - 3), Math.abs(c - 4));
      pieceScore += (6 - centerDist) * 35;
    }
    score += p.side === 'WHITE' ? pieceScore : -pieceScore;
  }

  if (state.variant === 'THREE_CHECK') {
    score += (state.whiteChecksGiven - state.blackChecksGiven) * 140;
  }
  return state.turn === 'WHITE' ? score : -score;
}

function orderMoves(state: BoardState, moves: ChessMove[]): ChessMove[] {
  return moves
    .map((m) => {
      let score = 0;
      if (m.captured) {
        const attType = state.squares[m.from]?.type;
        const attacker = attType ? PIECE_TYPE_META[attType].cp : 100;
        score += PIECE_TYPE_META[m.captured.type].cp * 10 - attacker + 10_000;
      }
      if (m.promotion) score += PIECE_TYPE_META[m.promotion].cp * 8 + 8_000;
      if (m.isCastleKingside || m.isCastleQueenside) score += 450;
      const toCol = colOf(m.to);
      const toRow = rowOf(m.to);
      if (toCol >= 2 && toCol <= 5 && toRow >= 2 && toRow <= 5) score += 35;
      return { m, score };
    })
    .sort((a, b) => b.score - a.score)
    .map((x) => x.m);
}

function quiescence(state: BoardState, alphaInit: number, beta: number, qDepth: number): number {
  const standPat = evaluateStatic(state);
  if (standPat >= beta) return beta;
  let alpha = standPat > alphaInit ? standPat : alphaInit;
  if (qDepth >= 3) return alpha;

  const captures = orderMoves(
    state,
    legalMoves(state).filter((m) => m.captured != null || m.promotion != null),
  );
  for (const m of captures) {
    const next = applyRawMove(state, m);
    const score = -quiescence(next, -beta, -alpha, qDepth + 1);
    if (score >= beta) return beta;
    if (score > alpha) alpha = score;
  }
  return alpha;
}

function negamax(state: BoardState, depth: number, alphaInit: number, beta: number, ply: number): number {
  if ((ply & 1) === 0 && Date.now() >= deadlineMs) {
    return evaluateStatic(state);
  }
  const moves = legalMoves(state);
  if (moves.length === 0) {
    return isInCheck(state) ? -(MATE_SCORE - ply) : 0;
  }
  if (depth <= 0) {
    return quiescence(state, alphaInit, beta, 0);
  }

  let alpha = alphaInit;
  const ordered = orderMoves(state, moves);
  let best = -INF;
  for (const m of ordered) {
    const next = applyRawMove(state, m);
    const score = -negamax(next, depth - 1, -beta, -alpha, ply + 1);
    if (score > best) best = score;
    if (best > alpha) alpha = best;
    if (alpha >= beta) break;
  }
  return best;
}

function staticTerminalWhiteCp(state: BoardState): number {
  const st: GameStatus = state.status;
  if (
    st === 'CHECKMATE_WHITE_WINS' ||
    st === 'VARIANT_WHITE_WINS' ||
    st === 'RESIGN_BLACK' ||
    st === 'TIMEOUT_BLACK_WINS'
  ) {
    return MATE_SCORE;
  }
  if (
    st === 'CHECKMATE_BLACK_WINS' ||
    st === 'VARIANT_BLACK_WINS' ||
    st === 'RESIGN_WHITE' ||
    st === 'TIMEOUT_WHITE_WINS'
  ) {
    return -MATE_SCORE;
  }
  return 0;
}

export function searchBestMove(
  state: BoardState,
  maxDepth = 3,
  timeLimitMs = 600,
  historyUci: string[] = [],
  randomnessCp = 0,
): SearchResult {
  if (isGameOverStatus(state.status)) {
    return { bestMove: null, evalWhiteCp: staticTerminalWhiteCp(state) };
  }

  if (state.variant === 'STANDARD' && randomnessCp < 160 && historyUci.length <= 4) {
    const key = historyUci.join(' ');
    const bookMoves = OPENING_BOOK[key];
    if (bookMoves && bookMoves.length > 0) {
      const candidates = bookMoves
        .map((u) => findMoveFromUci(state, u))
        .filter((m): m is ChessMove => m !== null);
      if (candidates.length > 0) {
        const picked = candidates[Math.floor(Math.random() * candidates.length)];
        const after = applyRawMove(state, picked);
        const whiteCp = after.turn === 'WHITE' ? evaluateStatic(after) : -evaluateStatic(after);
        return { bestMove: picked, evalWhiteCp: whiteCp };
      }
    }
  }

  const legal = orderMoves(state, legalMoves(state));
  if (legal.length === 0) {
    return { bestMove: null, evalWhiteCp: staticTerminalWhiteCp(state) };
  }
  if (legal.length === 1 && randomnessCp === 0) {
    const only = legal[0];
    const after = applyRawMove(state, only);
    const whiteCp = after.turn === 'WHITE' ? evaluateStatic(after) : -evaluateStatic(after);
    return { bestMove: only, evalWhiteCp: whiteCp };
  }

  deadlineMs = Date.now() + timeLimitMs;
  let scored: { move: ChessMove; score: number }[] = [];
  let bestMove = legal[0];
  let bestScore = -INF;

  const targetDepth = Math.max(1, Math.min(5, maxDepth));
  for (let depth = 1; depth <= targetDepth; depth++) {
    if (depth > 1 && Date.now() >= deadlineMs) break;
    const curScored: { move: ChessMove; score: number }[] = [];
    let alpha = -INF;
    const beta = INF;
    let completedDepth = true;

    for (const m of legal) {
      const next = applyRawMove(state, m);
      const sc = -negamax(next, depth - 1, -beta, -alpha, 1);
      if (depth > 1 && Date.now() >= deadlineMs) {
        completedDepth = false;
        break;
      }
      curScored.push({ move: m, score: sc });
      if (sc > alpha) alpha = sc;
    }

    if (completedDepth && curScored.length > 0) {
      scored = curScored.sort((a, b) => b.score - a.score);
      bestMove = scored[0].move;
      bestScore = scored[0].score;
      if (Math.abs(bestScore) > MATE_SCORE - 500) break;
    }
  }

  if (randomnessCp > 0 && scored.length > 1) {
    const topScore = scored[0].score;
    const window = scored.filter((it) => topScore - it.score <= randomnessCp);
    if (window.length > 0) {
      const chosen = window[Math.floor(Math.random() * window.length)];
      bestMove = chosen.move;
      bestScore = chosen.score;
    }
  }

  const whiteCp = state.turn === 'WHITE' ? bestScore : -bestScore;
  const mateIn =
    Math.abs(whiteCp) > MATE_SCORE - 500
      ? Math.max(1, Math.floor((MATE_SCORE - Math.abs(whiteCp) + 1) / 2))
      : null;
  return { bestMove, evalWhiteCp: whiteCp, mateIn };
}

export function classifyMove(mover: Side, evalBeforeWhiteCp: number, evalAfterWhiteCp: number): MoveQuality {
  const deltaCp =
    mover === 'WHITE'
      ? evalBeforeWhiteCp - evalAfterWhiteCp
      : evalAfterWhiteCp - evalBeforeWhiteCp;
  if (deltaCp <= 20) return 'BEST';
  if (deltaCp <= 55) return 'EXCELLENT';
  if (deltaCp <= 115) return 'GOOD';
  if (deltaCp <= 220) return 'INACCURACY';
  if (deltaCp <= 420) return 'MISTAKE';
  return 'BLUNDER';
}

export const ChessAi = {
  evaluateStatic,
  searchBestMove,
  classifyMove,
};
