import {
  ChessMove,
  fenCharOfPiece,
  GameStatus,
  GameVariant,
  isGameOverStatus,
  moveToUci,
  oppositeSide,
  parseSquare,
  Piece,
  PIECE_TYPE_META,
  pieceFromFenChar,
  PieceType,
  samePiece,
  Side,
  colOf,
  rowOf,
  squareName,
  squareOf,
} from '../types/chess';

export interface BoardState {
  squares: (Piece | null)[];
  turn: Side;
  castleWhiteK: boolean;
  castleWhiteQ: boolean;
  castleBlackK: boolean;
  castleBlackQ: boolean;
  kRookColW: number;
  qRookColW: number;
  kRookColB: number;
  qRookColB: number;
  enPassantSq: number;
  halfMoveClock: number;
  fullMoveNumber: number;
  variant: GameVariant;
  whiteChecksGiven: number;
  blackChecksGiven: number;
  status: GameStatus;
  statusReason: string;
}

export const STANDARD_FEN = 'rnbqkbnr/pppppppp/8/8/8/8/PPPPPPPP/RNBQKBNR w KQkq - 0 1';

const KNIGHT_DELTAS: [number, number][] = [
  [-2, -1],
  [-2, 1],
  [-1, -2],
  [-1, 2],
  [1, -2],
  [1, 2],
  [2, -1],
  [2, 1],
];

const BISHOP_DIRS: [number, number][] = [
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

const ROOK_DIRS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

const KING_DIRS: [number, number][] = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
  [1, 1],
  [1, -1],
  [-1, 1],
  [-1, -1],
];

const KOTH_SQUARES = new Set<number>([
  squareOf(3, 3),
  squareOf(3, 4),
  squareOf(4, 3),
  squareOf(4, 4),
]);

const PROMO_TYPES: PieceType[] = ['QUEEN', 'ROOK', 'BISHOP', 'KNIGHT'];

export function repetitionKey(state: BoardState): string {
  let out = '';
  for (let sq = 0; sq < 64; sq++) {
    const p = state.squares[sq];
    out += p ? fenCharOfPiece(p) : '.';
  }
  out += state.turn === 'WHITE' ? 'w' : 'b';
  out += state.castleWhiteK ? 'K' : '-';
  out += state.castleWhiteQ ? 'Q' : '-';
  out += state.castleBlackK ? 'k' : '-';
  out += state.castleBlackQ ? 'q' : '-';
  out += state.enPassantSq;
  return out;
}

export function boardToFen(state: BoardState): string {
  const ranks: string[] = [];
  for (let r = 7; r >= 0; r--) {
    let rowStr = '';
    let empty = 0;
    for (let c = 0; c < 8; c++) {
      const p = state.squares[squareOf(r, c)];
      if (!p) {
        empty++;
      } else {
        if (empty > 0) {
          rowStr += empty;
          empty = 0;
        }
        rowStr += fenCharOfPiece(p);
      }
    }
    if (empty > 0) rowStr += empty;
    ranks.push(rowStr);
  }
  const turn = state.turn === 'WHITE' ? 'w' : 'b';
  let castle = '';
  if (state.castleWhiteK) castle += 'K';
  if (state.castleWhiteQ) castle += 'Q';
  if (state.castleBlackK) castle += 'k';
  if (state.castleBlackQ) castle += 'q';
  if (!castle) castle = '-';
  const ep = state.enPassantSq >= 0 && state.enPassantSq <= 63 ? squareName(state.enPassantSq) : '-';
  return `${ranks.join('/')} ${turn} ${castle} ${ep} ${state.halfMoveClock} ${state.fullMoveNumber}`;
}

const MAX_FEN_CACHE = 320;
const FEN_CACHE = new Map<string, BoardState>();

export function boardFromFen(fen: string, variant: GameVariant = 'STANDARD'): BoardState {
  const normalizedFen = fen.trim();
  const cacheKey = `${variant}|${normalizedFen}`;
  const cached = FEN_CACHE.get(cacheKey);
  if (cached) {
    // Refresh LRU order
    FEN_CACHE.delete(cacheKey);
    FEN_CACHE.set(cacheKey, cached);
    return cached;
  }

  const parts = normalizedFen.split(/\s+/);
  const squares: (Piece | null)[] = new Array(64).fill(null);
  const rows = (parts[0] ?? '').split('/');
  for (let fenRow = 0; fenRow < 8; fenRow++) {
    const boardRow = 7 - fenRow;
    let col = 0;
    const rowText = rows[fenRow] ?? '';
    for (let i = 0; i < rowText.length; i++) {
      const ch = rowText[i];
      if (ch >= '0' && ch <= '9') {
        col += Number(ch);
      } else if (col >= 0 && col <= 7) {
        squares[squareOf(boardRow, col)] = pieceFromFenChar(ch);
        col++;
      }
    }
  }
  const turn: Side = parts[1] === 'b' ? 'BLACK' : 'WHITE';
  const castleStr = parts[2] ?? '-';
  const ep = parseSquare(parts[3] ?? '-');
  const halfMoveClock = Number.parseInt(parts[4] ?? '0', 10) || 0;
  const fullMoveNumber = Number.parseInt(parts[5] ?? '1', 10) || 1;

  const wKingSq = findKing(squares, 'WHITE');
  const bKingSq = findKing(squares, 'BLACK');
  let kRookColW = 7;
  let qRookColW = 0;
  if (wKingSq >= 0 && wKingSq <= 7) {
    for (let c = colOf(wKingSq) + 1; c <= 7; c++) {
      if (samePiece(squares[squareOf(0, c)], { side: 'WHITE', type: 'ROOK' })) kRookColW = c;
    }
    for (let c = colOf(wKingSq) - 1; c >= 0; c--) {
      if (samePiece(squares[squareOf(0, c)], { side: 'WHITE', type: 'ROOK' })) qRookColW = c;
    }
  }
  let kRookColB = 7;
  let qRookColB = 0;
  if (bKingSq >= 56 && bKingSq <= 63) {
    for (let c = colOf(bKingSq) + 1; c <= 7; c++) {
      if (samePiece(squares[squareOf(7, c)], { side: 'BLACK', type: 'ROOK' })) kRookColB = c;
    }
    for (let c = colOf(bKingSq) - 1; c >= 0; c--) {
      if (samePiece(squares[squareOf(7, c)], { side: 'BLACK', type: 'ROOK' })) qRookColB = c;
    }
  }

  const parsed: BoardState = {
    squares,
    turn,
    castleWhiteK: castleStr.includes('K'),
    castleWhiteQ: castleStr.includes('Q'),
    castleBlackK: castleStr.includes('k'),
    castleBlackQ: castleStr.includes('q'),
    kRookColW,
    qRookColW,
    kRookColB,
    qRookColB,
    enPassantSq: ep,
    halfMoveClock,
    fullMoveNumber,
    variant,
    whiteChecksGiven: 0,
    blackChecksGiven: 0,
    status: 'IN_PROGRESS',
    statusReason: '',
  };

  if (FEN_CACHE.size >= MAX_FEN_CACHE) {
    const oldestKey = FEN_CACHE.keys().next().value;
    if (oldestKey !== undefined) FEN_CACHE.delete(oldestKey);
  }
  FEN_CACHE.set(cacheKey, parsed);
  return parsed;
}

export function newGame(variant: GameVariant = 'STANDARD'): BoardState {
  if (variant !== 'CHESS960') {
    return boardFromFen(STANDARD_FEN, variant);
  }
  const rank: (PieceType | null)[] = new Array(8).fill(null);
  const lightCols = [1, 3, 5, 7];
  const darkCols = [0, 2, 4, 6];
  rank[lightCols[Math.floor(Math.random() * lightCols.length)]] = 'BISHOP';
  rank[darkCols[Math.floor(Math.random() * darkCols.length)]] = 'BISHOP';

  let free = [0, 1, 2, 3, 4, 5, 6, 7].filter((c) => rank[c] === null);
  const qIdx = Math.floor(Math.random() * free.length);
  rank[free.splice(qIdx, 1)[0]] = 'QUEEN';
  const n1Idx = Math.floor(Math.random() * free.length);
  rank[free.splice(n1Idx, 1)[0]] = 'KNIGHT';
  const n2Idx = Math.floor(Math.random() * free.length);
  rank[free.splice(n2Idx, 1)[0]] = 'KNIGHT';

  free = [0, 1, 2, 3, 4, 5, 6, 7].filter((c) => rank[c] === null);
  const qRookCol = free[0];
  const kingCol = free[1];
  const kRookCol = free[2];
  rank[qRookCol] = 'ROOK';
  rank[kingCol] = 'KING';
  rank[kRookCol] = 'ROOK';

  const squares: (Piece | null)[] = new Array(64).fill(null);
  for (let c = 0; c < 8; c++) {
    const pt = rank[c]!;
    squares[squareOf(0, c)] = { side: 'WHITE', type: pt };
    squares[squareOf(1, c)] = { side: 'WHITE', type: 'PAWN' };
    squares[squareOf(6, c)] = { side: 'BLACK', type: 'PAWN' };
    squares[squareOf(7, c)] = { side: 'BLACK', type: pt };
  }

  return {
    squares,
    turn: 'WHITE',
    castleWhiteK: true,
    castleWhiteQ: true,
    castleBlackK: true,
    castleBlackQ: true,
    kRookColW: kRookCol,
    qRookColW: qRookCol,
    kRookColB: kRookCol,
    qRookColB: qRookCol,
    enPassantSq: -1,
    halfMoveClock: 0,
    fullMoveNumber: 1,
    variant: 'CHESS960',
    whiteChecksGiven: 0,
    blackChecksGiven: 0,
    status: 'IN_PROGRESS',
    statusReason: '',
  };
}

export function findKing(squares: (Piece | null)[], side: Side): number {
  for (let sq = 0; sq < 64; sq++) {
    const p = squares[sq];
    if (p && p.side === side && p.type === 'KING') return sq;
  }
  return -1;
}

export function isSquareAttacked(squares: (Piece | null)[], targetSq: number, bySide: Side): boolean {
  const tr = rowOf(targetSq);
  const tc = colOf(targetSq);

  const pawnSourceRow = bySide === 'WHITE' ? tr - 1 : tr + 1;
  if (pawnSourceRow >= 0 && pawnSourceRow <= 7) {
    for (const dc of [-1, 1]) {
      const pc = tc + dc;
      if (pc >= 0 && pc <= 7) {
        const p = squares[squareOf(pawnSourceRow, pc)];
        if (p && p.side === bySide && p.type === 'PAWN') return true;
      }
    }
  }

  for (const [dr, dc] of KNIGHT_DELTAS) {
    const r = tr + dr;
    const c = tc + dc;
    if (r >= 0 && r <= 7 && c >= 0 && c <= 7) {
      const p = squares[squareOf(r, c)];
      if (p && p.side === bySide && p.type === 'KNIGHT') return true;
    }
  }

  for (const [dr, dc] of KING_DIRS) {
    const r = tr + dr;
    const c = tc + dc;
    if (r >= 0 && r <= 7 && c >= 0 && c <= 7) {
      const p = squares[squareOf(r, c)];
      if (p && p.side === bySide && p.type === 'KING') return true;
    }
  }

  for (const [dr, dc] of BISHOP_DIRS) {
    let r = tr + dr;
    let c = tc + dc;
    while (r >= 0 && r <= 7 && c >= 0 && c <= 7) {
      const p = squares[squareOf(r, c)];
      if (p) {
        if (p.side === bySide && (p.type === 'BISHOP' || p.type === 'QUEEN')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  for (const [dr, dc] of ROOK_DIRS) {
    let r = tr + dr;
    let c = tc + dc;
    while (r >= 0 && r <= 7 && c >= 0 && c <= 7) {
      const p = squares[squareOf(r, c)];
      if (p) {
        if (p.side === bySide && (p.type === 'ROOK' || p.type === 'QUEEN')) return true;
        break;
      }
      r += dr;
      c += dc;
    }
  }

  return false;
}

export function isInCheck(state: BoardState, side: Side = state.turn): boolean {
  const kSq = findKing(state.squares, side);
  return kSq >= 0 && isSquareAttacked(state.squares, kSq, oppositeSide(side));
}

function generatePawnMoves(
  state: BoardState,
  sq: number,
  r: number,
  c: number,
  side: Side,
  out: ChessMove[],
): void {
  const dir = side === 'WHITE' ? 1 : -1;
  const startRow = side === 'WHITE' ? 1 : 6;
  const promoRow = side === 'WHITE' ? 7 : 0;
  const nextR = r + dir;
  if (nextR < 0 || nextR > 7) return;

  const fwd = squareOf(nextR, c);
  if (state.squares[fwd] === null) {
    if (nextR === promoRow) {
      for (const pt of PROMO_TYPES) {
        out.push({ from: sq, to: fwd, promotion: pt });
      }
    } else {
      out.push({ from: sq, to: fwd });
      if (r === startRow) {
        const dbl = squareOf(r + dir * 2, c);
        if (state.squares[dbl] === null) {
          out.push({ from: sq, to: dbl });
        }
      }
    }
  }

  for (const dc of [-1, 1]) {
    const nc = c + dc;
    if (nc < 0 || nc > 7) continue;
    const capSq = squareOf(nextR, nc);
    const victim = state.squares[capSq];
    if (victim && victim.side !== side) {
      if (nextR === promoRow) {
        for (const pt of PROMO_TYPES) {
          out.push({ from: sq, to: capSq, promotion: pt, captured: victim });
        }
      } else {
        out.push({ from: sq, to: capSq, captured: victim });
      }
    } else if (capSq === state.enPassantSq) {
      const epPawn = state.squares[squareOf(r, nc)];
      if (epPawn && epPawn.side !== side && epPawn.type === 'PAWN') {
        out.push({ from: sq, to: capSq, isEnPassant: true, captured: epPawn });
      }
    }
  }
}

function generateRayMoves(
  state: BoardState,
  sq: number,
  r: number,
  c: number,
  side: Side,
  dirs: [number, number][],
  out: ChessMove[],
): void {
  for (const [dr, dc] of dirs) {
    let nr = r + dr;
    let nc = c + dc;
    while (nr >= 0 && nr <= 7 && nc >= 0 && nc <= 7) {
      const target = squareOf(nr, nc);
      const cap = state.squares[target];
      if (!cap) {
        out.push({ from: sq, to: target });
      } else {
        if (cap.side !== side) {
          out.push({ from: sq, to: target, captured: cap });
        }
        break;
      }
      nr += dr;
      nc += dc;
    }
  }
}

function tryCastleSide(
  state: BoardState,
  kingSq: number,
  row: number,
  rookCol: number,
  destKingCol: number,
  destRookCol: number,
  isKingSide: boolean,
  out: ChessMove[],
): void {
  const side = state.turn;
  const rookSq = squareOf(row, rookCol);
  if (!samePiece(state.squares[rookSq], { side, type: 'ROOK' })) return;

  const kingCol = colOf(kingSq);
  const minCol = Math.min(kingCol, destKingCol, rookCol, destRookCol);
  const maxCol = Math.max(kingCol, destKingCol, rookCol, destRookCol);
  for (let c = minCol; c <= maxCol; c++) {
    if (c === kingCol || c === rookCol) continue;
    if (state.squares[squareOf(row, c)] !== null) return;
  }

  const step = destKingCol >= kingCol ? 1 : -1;
  let c = kingCol;
  while (true) {
    if (isSquareAttacked(state.squares, squareOf(row, c), oppositeSide(side))) return;
    if (c === destKingCol) break;
    c += step;
  }

  const targetSq = state.variant === 'CHESS960' ? rookSq : squareOf(row, destKingCol);
  out.push({
    from: kingSq,
    to: targetSq,
    isCastleKingside: isKingSide,
    isCastleQueenside: !isKingSide,
  });
}

function generateCastlingMoves(
  state: BoardState,
  kingSq: number,
  side: Side,
  out: ChessMove[],
): void {
  const rankRow = side === 'WHITE' ? 0 : 7;
  if (rowOf(kingSq) !== rankRow || isInCheck(state, side)) return;
  const canK = side === 'WHITE' ? state.castleWhiteK : state.castleBlackK;
  const canQ = side === 'WHITE' ? state.castleWhiteQ : state.castleBlackQ;
  const kRookCol = side === 'WHITE' ? state.kRookColW : state.kRookColB;
  const qRookCol = side === 'WHITE' ? state.qRookColW : state.qRookColB;

  if (canK) tryCastleSide(state, kingSq, rankRow, kRookCol, 6, 5, true, out);
  if (canQ) tryCastleSide(state, kingSq, rankRow, qRookCol, 2, 3, false, out);
}

export function applyRawMove(state: BoardState, move: ChessMove): BoardState {
  const nextSquares = state.squares.slice();
  const moving = nextSquares[move.from];
  if (!moving) return state;

  const side = moving.side;
  const row = side === 'WHITE' ? 0 : 7;
  nextSquares[move.from] = null;

  if (move.isCastleKingside || move.isCastleQueenside) {
    const rookCol = move.isCastleKingside
      ? side === 'WHITE'
        ? state.kRookColW
        : state.kRookColB
      : side === 'WHITE'
        ? state.qRookColW
        : state.qRookColB;
    const rookSq = squareOf(row, rookCol);
    nextSquares[rookSq] = null;
    const destKingCol = move.isCastleKingside ? 6 : 2;
    const destRookCol = move.isCastleKingside ? 5 : 3;
    nextSquares[squareOf(row, destKingCol)] = moving;
    nextSquares[squareOf(row, destRookCol)] = { side, type: 'ROOK' };
  } else {
    if (move.isEnPassant) {
      const capSq = squareOf(rowOf(move.from), colOf(move.to));
      nextSquares[capSq] = null;
    }
    nextSquares[move.to] = move.promotion ? { side, type: move.promotion } : moving;
  }

  let cWK = state.castleWhiteK;
  let cWQ = state.castleWhiteQ;
  let cBK = state.castleBlackK;
  let cBQ = state.castleBlackQ;

  if (moving.type === 'KING') {
    if (side === 'WHITE') {
      cWK = false;
      cWQ = false;
    } else {
      cBK = false;
      cBQ = false;
    }
  }
  if (move.from === squareOf(0, state.kRookColW) || move.to === squareOf(0, state.kRookColW)) cWK = false;
  if (move.from === squareOf(0, state.qRookColW) || move.to === squareOf(0, state.qRookColW)) cWQ = false;
  if (move.from === squareOf(7, state.kRookColB) || move.to === squareOf(7, state.kRookColB)) cBK = false;
  if (move.from === squareOf(7, state.qRookColB) || move.to === squareOf(7, state.qRookColB)) cBQ = false;

  const ep =
    moving.type === 'PAWN' && Math.abs(rowOf(move.to) - rowOf(move.from)) === 2
      ? squareOf(Math.floor((rowOf(move.from) + rowOf(move.to)) / 2), colOf(move.from))
      : -1;

  const isReset = moving.type === 'PAWN' || move.captured != null || !!move.isEnPassant;
  const halfMoveClock = isReset ? 0 : state.halfMoveClock + 1;
  const fullMoveNumber = side === 'BLACK' ? state.fullMoveNumber + 1 : state.fullMoveNumber;

  return {
    ...state,
    squares: nextSquares,
    turn: oppositeSide(side),
    castleWhiteK: cWK,
    castleWhiteQ: cWQ,
    castleBlackK: cBK,
    castleBlackQ: cBQ,
    enPassantSq: ep,
    halfMoveClock,
    fullMoveNumber,
  };
}

export function legalMoves(state: BoardState): ChessMove[] {
  if (isGameOverStatus(state.status)) return [];
  const pseudo: ChessMove[] = [];
  const side = state.turn;

  for (let sq = 0; sq < 64; sq++) {
    const p = state.squares[sq];
    if (!p || p.side !== side) continue;
    const r = rowOf(sq);
    const c = colOf(sq);

    switch (p.type) {
      case 'PAWN':
        generatePawnMoves(state, sq, r, c, side, pseudo);
        break;
      case 'KNIGHT':
        for (const [dr, dc] of KNIGHT_DELTAS) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr <= 7 && nc >= 0 && nc <= 7) {
            const target = squareOf(nr, nc);
            const cap = state.squares[target];
            if (!cap || cap.side !== side) {
              pseudo.push({ from: sq, to: target, captured: cap });
            }
          }
        }
        break;
      case 'BISHOP':
        generateRayMoves(state, sq, r, c, side, BISHOP_DIRS, pseudo);
        break;
      case 'ROOK':
        generateRayMoves(state, sq, r, c, side, ROOK_DIRS, pseudo);
        break;
      case 'QUEEN':
        generateRayMoves(state, sq, r, c, side, BISHOP_DIRS, pseudo);
        generateRayMoves(state, sq, r, c, side, ROOK_DIRS, pseudo);
        break;
      case 'KING':
        for (const [dr, dc] of KING_DIRS) {
          const nr = r + dr;
          const nc = c + dc;
          if (nr >= 0 && nr <= 7 && nc >= 0 && nc <= 7) {
            const target = squareOf(nr, nc);
            const cap = state.squares[target];
            if (!cap || cap.side !== side) {
              pseudo.push({ from: sq, to: target, captured: cap });
            }
          }
        }
        generateCastlingMoves(state, sq, side, pseudo);
        break;
    }
  }

  const legal: ChessMove[] = [];
  for (const m of pseudo) {
    const next = applyRawMove(state, m);
    if (!isInCheck(next, side)) {
      legal.push(m);
    }
  }
  return legal;
}

export function isInsufficientMaterial(state: BoardState): boolean {
  const whitePieces: { sq: number; type: PieceType }[] = [];
  const blackPieces: { sq: number; type: PieceType }[] = [];
  for (let sq = 0; sq < 64; sq++) {
    const p = state.squares[sq];
    if (!p) continue;
    if (p.type === 'PAWN' || p.type === 'ROOK' || p.type === 'QUEEN') return false;
    if (p.type !== 'KING') {
      if (p.side === 'WHITE') whitePieces.push({ sq, type: p.type });
      else blackPieces.push({ sq, type: p.type });
    }
  }
  if (whitePieces.length === 0 && blackPieces.length === 0) return true;
  if (
    (whitePieces.length === 1 && blackPieces.length === 0) ||
    (blackPieces.length === 1 && whitePieces.length === 0)
  ) {
    return true;
  }
  if (
    whitePieces.length === 1 &&
    blackPieces.length === 1 &&
    whitePieces[0].type === 'BISHOP' &&
    blackPieces[0].type === 'BISHOP'
  ) {
    const colorW = (rowOf(whitePieces[0].sq) + colOf(whitePieces[0].sq)) & 1;
    const colorB = (rowOf(blackPieces[0].sq) + colOf(blackPieces[0].sq)) & 1;
    return colorW === colorB;
  }
  return false;
}

function formatSan(state: BoardState, move: ChessMove, legal: ChessMove[]): string {
  if (move.isCastleKingside) return 'O-O';
  if (move.isCastleQueenside) return 'O-O-O';
  const moving = state.squares[move.from];
  if (!moving) return moveToUci(move);
  const isCapture = move.captured != null || !!move.isEnPassant;

  if (moving.type === 'PAWN') {
    let out = '';
    if (isCapture) {
      out += String.fromCharCode('a'.charCodeAt(0) + colOf(move.from)) + 'x';
    }
    out += squareName(move.to);
    if (move.promotion) {
      out += '=' + PIECE_TYPE_META[move.promotion].sanLetter;
    }
    return out;
  }

  let out = PIECE_TYPE_META[moving.type].sanLetter;
  const ambig = legal.filter(
    (it) => it.to === move.to && it.from !== move.from && samePiece(state.squares[it.from], moving),
  );
  if (ambig.length > 0) {
    const sameCol = ambig.some((it) => colOf(it.from) === colOf(move.from));
    const sameRow = ambig.some((it) => rowOf(it.from) === rowOf(move.from));
    if (!sameCol) {
      out += String.fromCharCode('a'.charCodeAt(0) + colOf(move.from));
    } else if (!sameRow) {
      out += String.fromCharCode('1'.charCodeAt(0) + rowOf(move.from));
    } else {
      out += squareName(move.from);
    }
  }
  if (isCapture) out += 'x';
  out += squareName(move.to);
  return out;
}

export function makeMove(
  state: BoardState,
  move: ChessMove,
  repetitionCounts: Record<string, number> = {},
): [BoardState, string] {
  const legalBefore = legalMoves(state);
  const san = formatSan(state, move, legalBefore);
  let next = applyRawMove(state, move);
  const mover = state.turn;
  const givesCheck = isInCheck(next, next.turn);

  let wChecks = next.whiteChecksGiven;
  let bChecks = next.blackChecksGiven;
  if (givesCheck) {
    if (mover === 'WHITE') wChecks++;
    else bChecks++;
  }
  next = { ...next, whiteChecksGiven: wChecks, blackChecksGiven: bChecks };

  if (next.variant === 'KING_OF_THE_HILL') {
    const kSq = findKing(next.squares, mover);
    if (KOTH_SQUARES.has(kSq)) {
      const st: GameStatus = mover === 'WHITE' ? 'VARIANT_WHITE_WINS' : 'VARIANT_BLACK_WINS';
      return [{ ...next, status: st, statusReason: 'King reached the hill' }, `${san}#`];
    }
  }
  if (next.variant === 'THREE_CHECK') {
    if (wChecks >= 3) {
      return [
        { ...next, status: 'VARIANT_WHITE_WINS', statusReason: 'White gave 3 checks' },
        `${san}#`,
      ];
    }
    if (bChecks >= 3) {
      return [
        { ...next, status: 'VARIANT_BLACK_WINS', statusReason: 'Black gave 3 checks' },
        `${san}#`,
      ];
    }
  }

  const replyMoves = legalMoves(next);
  if (replyMoves.length === 0) {
    if (givesCheck) {
      const st: GameStatus = mover === 'WHITE' ? 'CHECKMATE_WHITE_WINS' : 'CHECKMATE_BLACK_WINS';
      return [{ ...next, status: st, statusReason: 'by checkmate' }, `${san}#`];
    }
    return [{ ...next, status: 'STALEMATE', statusReason: 'by stalemate' }, san];
  }

  const fullSan = givesCheck ? `${san}+` : san;
  if (next.halfMoveClock >= 100) {
    return [{ ...next, status: 'DRAW_FIFTY_MOVE', statusReason: '50-move rule' }, fullSan];
  }
  const repCount = (repetitionCounts[repetitionKey(next)] ?? 0) + 1;
  if (repCount >= 3) {
    return [
      { ...next, status: 'DRAW_REPETITION', statusReason: 'threefold repetition' },
      fullSan,
    ];
  }
  if (isInsufficientMaterial(next)) {
    return [
      { ...next, status: 'DRAW_INSUFFICIENT_MATERIAL', statusReason: 'insufficient material' },
      fullSan,
    ];
  }
  return [next, fullSan];
}

export function findMoveFromUci(state: BoardState, uci: string): ChessMove | null {
  if (uci.length < 4) return null;
  const from = parseSquare(uci.slice(0, 2));
  const to = parseSquare(uci.slice(2, 4));
  let promo: PieceType | null = null;
  if (uci.length >= 5) {
    const ch = uci[4].toLowerCase();
    for (const pt of Object.keys(PIECE_TYPE_META) as PieceType[]) {
      if (PIECE_TYPE_META[pt].letter === ch) {
        promo = pt;
        break;
      }
    }
  }
  const moves = legalMoves(state);
  return (
    moves.find((m) => m.from === from && m.to === to && (m.promotion ?? null) === promo) ??
    null
  );
}

export function capturedSummary(state: BoardState): {
  whiteAdv: number;
  capByWhite: PieceType[];
  capByBlack: PieceType[];
} {
  const startCounts: [PieceType, number][] = [
    ['QUEEN', 1],
    ['ROOK', 2],
    ['BISHOP', 2],
    ['KNIGHT', 2],
    ['PAWN', 8],
  ];
  const curW: Partial<Record<PieceType, number>> = {};
  const curB: Partial<Record<PieceType, number>> = {};
  let matW = 0;
  let matB = 0;

  for (let sq = 0; sq < 64; sq++) {
    const p = state.squares[sq];
    if (!p || p.type === 'KING') continue;
    const val = PIECE_TYPE_META[p.type].value;
    if (p.side === 'WHITE') {
      curW[p.type] = (curW[p.type] ?? 0) + 1;
      matW += val;
    } else {
      curB[p.type] = (curB[p.type] ?? 0) + 1;
      matB += val;
    }
  }

  const capByWhite: PieceType[] = [];
  const capByBlack: PieceType[] = [];
  for (const [pt, total] of startCounts) {
    const missB = Math.max(0, total - (curB[pt] ?? 0));
    for (let i = 0; i < missB; i++) capByWhite.push(pt);
    const missW = Math.max(0, total - (curW[pt] ?? 0));
    for (let i = 0; i < missW; i++) capByBlack.push(pt);
  }
  return { whiteAdv: matW - matB, capByWhite, capByBlack };
}

export const ChessEngine = {
  STANDARD_FEN,
  newGame,
  fromFen: boardFromFen,
  toFen: boardToFen,
  repetitionKey,
  findKing,
  isSquareAttacked,
  isInCheck,
  legalMoves,
  applyRawMove,
  makeMove,
  isInsufficientMaterial,
  findMoveFromUci,
  capturedSummary,
};
