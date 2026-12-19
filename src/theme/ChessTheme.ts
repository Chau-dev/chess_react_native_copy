import { ChessAudioBridge, ChessSfxName } from '../audio/nativeBridge';
import { MoveQuality, Piece, PieceSet, PieceType, Side } from '../types/chess';
import { SvgDrawableName } from '../assets/svgDrawables';

export const PaletteDarkTokens = {
  bgSurface: '#312E2B',
  bgPrimary: '#312E2B',
  bgOpaque: '#262421',
  bgSecondary: 'rgba(0,0,0,0.20)',
  bgTertiary: 'rgba(0,0,0,0.1412)',
  bgSubtle: 'rgba(255,255,255,0.102)',
  bgSubtleHovered: 'rgba(255,255,255,0.1412)',
  bgSubtler: 'rgba(255,255,255,0.051)',
  bgSubtlest: 'rgba(255,255,255,0.0196)',
  bgInput: 'rgba(255,255,255,0.0784)',
  elevationForeground: 'rgba(0,0,0,0.20)',

  textBoldest: '#FFFFFF',
  textBolder: 'rgba(255,255,255,0.851)',
  textDefault: 'rgba(255,255,255,0.7216)',
  textDefaultHovered: 'rgba(255,255,255,0.851)',
  textSubtle: 'rgba(255,255,255,0.502)',
  textPlaceholder: 'rgba(255,255,255,0.40)',
  textDanger: '#FA412D',
  textLink: '#009FD9',

  iconBoldest: 'rgba(255,255,255,0.851)',
  iconBolder: 'rgba(255,255,255,0.7216)',
  iconDefault: 'rgba(255,255,255,0.502)',
  iconDefaultHovered: 'rgba(255,255,255,0.7216)',
  iconSubtle: '#009FD9',
} as const;

export const ChessColors = {
  BgPrimary: '#312E2B',
  BgOpaque: '#262421',
  BgCard: '#262421',
  BgElevated: '#3D3A37',
  BgTile: '#383531',
  BgSpeech: '#FFFFFF',
  TextSpeech: '#312E2B',

  Border: '#4B4847',
  BorderSubtle: 'rgba(255,255,255,0.15)',

  AccentGreen: '#81B64C',
  AccentGreenDark: '#45753C',
  AccentGold: '#F7C631',
  AccentGoldDark: '#B58A16',
  AccentRed: '#FA412D',
  AccentRedDark: '#AD1F24',
  AccentBlue: '#009FD9',
  AccentBlueDark: '#0069AB',
  AccentOrange: '#FA742C',
  AccentTeal: '#26C2A3',

  TextPrimary: '#FFFFFF',
  TextBolder: 'rgba(255,255,255,0.851)',
  TextSecondary: 'rgba(255,255,255,0.7216)',
  TextMuted: 'rgba(255,255,255,0.502)',

  ArrowGreen: 'rgba(159,207,63,0.64)',
  ArrowBlue: 'rgba(72,193,249,0.64)',
  ArrowOrange: 'rgba(255,170,0,0.64)',
  ArrowRed: 'rgba(248,85,63,0.64)',
  SquareHint: 'rgba(13,170,165,0.50)',
  SquareSelected: 'rgba(255,255,0,0.50)',
} as const;

export const ChessFonts = {
  regular: 'chess_sans_regular',
  medium: 'chess_sans_medium',
  semibold: 'chess_sans_semibold',
  bold: 'chess_sans_bold',
  extrabold: 'chess_sans_extrabold',
  black: 'chess_sans_black',
  figurines: 'figurines',
} as const;

export function pieceSvgName(piece: Piece, pieceSet: PieceSet = 'NEO'): SvgDrawableName {
  const sideChar = piece.side === 'WHITE' ? 'w' : 'b';
  let typeChar = 'p';
  switch (piece.type) {
    case 'PAWN':
      typeChar = 'p';
      break;
    case 'KNIGHT':
      typeChar = 'n';
      break;
    case 'BISHOP':
      typeChar = 'b';
      break;
    case 'ROOK':
      typeChar = 'r';
      break;
    case 'QUEEN':
      typeChar = 'q';
      break;
    case 'KING':
      typeChar = 'k';
      break;
  }
  const prefix = pieceSet === 'ANGLED_3D' ? 'piece_3d_' : 'piece_';
  return `${prefix}${sideChar}${typeChar}` as SvgDrawableName;
}

export function classificationSvgName(quality: MoveQuality): SvgDrawableName {
  switch (quality) {
    case 'BRILLIANT':
      return 'move_classification_classification_brilliant';
    case 'GREAT':
      return 'move_classification_classification_great_find';
    case 'BEST':
      return 'move_classification_classification_best';
    case 'EXCELLENT':
      return 'move_classification_classification_excellent';
    case 'GOOD':
      return 'move_classification_classification_good';
    case 'BOOK':
      return 'move_classification_classification_book';
    case 'INACCURACY':
      return 'move_classification_classification_inaccuracy';
    case 'MISTAKE':
      return 'move_classification_classification_mistake';
    case 'BLUNDER':
      return 'move_classification_classification_blunder';
  }
}

export function formatClock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const mins = Math.floor(s / 60);
  const rem = s % 60;
  return `${mins}:${rem.toString().padStart(2, '0')}`;
}

export function pieceUnicode(piece: { side: Side; type: PieceType }): string {
  if (piece.side === 'WHITE') {
    switch (piece.type) {
      case 'KING':
        return '♔';
      case 'QUEEN':
        return '♕';
      case 'ROOK':
        return '♖';
      case 'BISHOP':
        return '♗';
      case 'KNIGHT':
        return '♘';
      case 'PAWN':
        return '♙';
    }
  }
  switch (piece.type) {
    case 'KING':
      return '♚';
    case 'QUEEN':
      return '♛';
    case 'ROOK':
      return '♜';
    case 'BISHOP':
      return '♝';
    case 'KNIGHT':
      return '♞';
    case 'PAWN':
      return '♟';
  }
}

export function playMoveAudio(params: {
  stateBeforeTurn: Side;
  humanSide: Side | null;
  san: string;
  moveCastle: boolean;
  moveCapture: boolean;
  movePromo: boolean;
  isOver: boolean;
  playSfx?: (sfx: ChessSfxName) => void;
}): void {
  const {
    stateBeforeTurn,
    humanSide,
    san,
    moveCastle,
    moveCapture,
    movePromo,
    isOver,
    playSfx = (s) => ChessAudioBridge.playSfx(s),
  } = params;

  if (san.endsWith('+')) {
    playSfx('CHECK');
  } else if (movePromo) {
    playSfx('PROMOTE');
  } else if (moveCastle) {
    playSfx('CASTLE');
  } else if (moveCapture) {
    playSfx('CAPTURE');
  } else if (humanSide === null || stateBeforeTurn === humanSide) {
    playSfx('MOVE_SELF');
  } else {
    playSfx('MOVE_OPPONENT');
  }

  if (isOver || san.endsWith('#')) {
    playSfx('GAME_END');
  }
}

export function playHistoryNavigationAudio(
  targetPly: number,
  records: { san: string; move: { isCastleKingside?: boolean; isCastleQueenside?: boolean; captured?: unknown; isEnPassant?: boolean; promotion?: unknown } }[],
  startSide: Side,
  humanSide: Side | null,
  playSfx?: (sfx: ChessSfxName) => void,
): void {
  const sfxFn = playSfx ?? ((s) => ChessAudioBridge.playSfx(s));
  if (targetPly <= 0 || targetPly > records.length) {
    sfxFn('MOVE_SELF');
    return;
  }
  const rec = records[targetPly - 1];
  const turnBeforeMove: Side =
    (targetPly - 1) % 2 === 0 ? startSide : startSide === 'WHITE' ? 'BLACK' : 'WHITE';
  playMoveAudio({
    stateBeforeTurn: turnBeforeMove,
    humanSide,
    san: rec.san,
    moveCastle: !!rec.move.isCastleKingside || !!rec.move.isCastleQueenside,
    moveCapture: rec.move.captured != null || !!rec.move.isEnPassant,
    movePromo: rec.move.promotion != null,
    isOver: false,
    playSfx: sfxFn,
  });
}
