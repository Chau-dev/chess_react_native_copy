import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutChangeEvent,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  Mask,
  Path,
  Polygon,
  Rect,
  Stop,
} from 'react-native-svg';
import { JuicyMath } from '../chessboard/JuicyMath';
import { BoardState, findKing, isInCheck, legalMoves } from '../engine/ChessEngine';
import {
  ChessColors,
  ChessFonts,
  classificationSvgName,
  pieceSvgName,
} from '../theme/ChessTheme';
import {
  BoardAnimStyle,
  BoardTheme,
  ChessMove,
  colOf,
  MoveQuality,
  oppositeSide,
  Piece,
  PieceSet,
  rowOf,
  samePiece,
  Side,
  squareOf,
} from '../types/chess';
import { SvgDrawable } from './SvgDrawable';

export interface BoardArrow {
  from: number;
  to: number;
  color: string;
}

export interface ChessBoardProps {
  boardState: BoardState;
  theme: BoardTheme;
  pieceSet?: PieceSet;
  animStyle?: BoardAnimStyle;
  flipped?: boolean;
  interactive?: boolean;
  showCoords?: boolean;
  showLegalMoves?: boolean;
  boardSize?: number;
  lastMove?: ChessMove | null;
  lastMoveQuality?: MoveQuality | null;
  hintMove?: ChessMove | null;
  arrows?: BoardArrow[];
  historyMoves?: ChessMove[];
  currentPly?: number;
  stateBeforeLastMove?: BoardState | null;
  fastMoving?: boolean;
  onMoveCommitted?: (move: ChessMove) => void;
  onIllegalAttempt?: () => void;
}

interface ActivePieceToken {
  uid: number;
  sq: number;
  piece: Piece;
  animKey: number;
  fromXY?: { x: number; y: number } | null;
  mode: 'NONE' | 'SLIDE' | 'DASH' | 'DROP' | 'FAST_SPRING';
  shakeKey: number;
  shakeCheckmate: boolean;
}

interface CaptureBurstState {
  id: number;
  piece: Piece;
  x: number;
  y: number;
}

interface RippleTriggerState {
  id: number;
  left: number;
  top: number;
  isLight: boolean;
  fillColor: string;
  withCircle: boolean;
}

interface DashTrailState {
  id: number;
  fromX: number;
  fromY: number;
  toX: number;
  toY: number;
  isWhite: boolean;
}

let uidCounter = 1;

function isLightSq(sq: number): boolean {
  return ((rowOf(sq) + colOf(sq)) & 1) !== 0;
}

function visualCol(sq: number, flipped: boolean): number {
  const c = colOf(sq);
  return flipped ? 7 - c : c;
}

function visualRow(sq: number, flipped: boolean): number {
  const r = rowOf(sq);
  return flipped ? r : 7 - r;
}

function sqTopLeft(sq: number, sqPx: number, flipped: boolean): { x: number; y: number } {
  return {
    x: visualCol(sq, flipped) * sqPx,
    y: visualRow(sq, flipped) * sqPx,
  };
}

function sqCenter(sq: number, sqPx: number, flipped: boolean): { x: number; y: number } {
  const tl = sqTopLeft(sq, sqPx, flipped);
  return { x: tl.x + sqPx / 2, y: tl.y + sqPx / 2 };
}

function pointToSq(x: number, y: number, sqPx: number, flipped: boolean): number {
  if (sqPx <= 0) return -1;
  const vc = Math.max(0, Math.min(7, Math.floor(x / sqPx)));
  const vr = Math.max(0, Math.min(7, Math.floor(y / sqPx)));
  const row = flipped ? vr : 7 - vr;
  const col = flipped ? 7 - vc : vc;
  return squareOf(row, col);
}

function isRayClear(
  squares: (Piece | null)[],
  fr: number,
  fc: number,
  tr: number,
  tc: number,
): boolean {
  const stepR = Math.max(-1, Math.min(1, tr - fr));
  const stepC = Math.max(-1, Math.min(1, tc - fc));
  let r = fr + stepR;
  let c = fc + stepC;
  while (r !== tr || c !== tc) {
    if (squares[squareOf(r, c)] != null) return false;
    r += stepR;
    c += stepC;
  }
  return true;
}

function doesPieceAttackSquare(
  squares: (Piece | null)[],
  from: number,
  piece: Piece,
  target: number,
): boolean {
  const fr = rowOf(from);
  const fc = colOf(from);
  const tr = rowOf(target);
  const tc = colOf(target);
  const dr = tr - fr;
  const dc = tc - fc;
  const adr = Math.abs(dr);
  const adc = Math.abs(dc);

  switch (piece.type) {
    case 'PAWN':
      return dr === (piece.side === 'WHITE' ? 1 : -1) && adc === 1;
    case 'KNIGHT':
      return (adr === 2 && adc === 1) || (adr === 1 && adc === 2);
    case 'KING':
      return adr <= 1 && adc <= 1 && (adr !== 0 || adc !== 0);
    case 'BISHOP':
      return adr === adc && adr > 0 && isRayClear(squares, fr, fc, tr, tc);
    case 'ROOK':
      return ((dr === 0 && dc !== 0) || (dc === 0 && dr !== 0)) && isRayClear(squares, fr, fc, tr, tc);
    case 'QUEEN':
      return (
        ((adr === adc && adr > 0) || (dr === 0 && dc !== 0) || (dc === 0 && dr !== 0)) &&
        isRayClear(squares, fr, fc, tr, tc)
      );
  }
}

function findCheckingAttackers(
  squares: (Piece | null)[],
  kingSq: number,
  attackerSide: Side,
): number[] {
  const res: number[] = [];
  for (let sq = 0; sq < 64; sq++) {
    const p = squares[sq];
    if (p && p.side === attackerSide && doesPieceAttackSquare(squares, sq, p, kingSq)) {
      res.push(sq);
    }
  }
  return res;
}

function buildArrowPoints(
  sx0: number,
  sy0: number,
  ex: number,
  ey: number,
  sqPx: number,
): string | null {
  const dx = ex - sx0;
  const dy = ey - sy0;
  const len = Math.hypot(dx, dy);
  if (len <= 1 || sqPx <= 0) return null;
  const ux = dx / len;
  const uy = dy / len;
  const px = -uy;
  const py = ux;

  const sx = sx0 + ux * (sqPx * 0.16);
  const sy = sy0 + uy * (sqPx * 0.16);
  const headLen = sqPx * 0.36;
  const stemHalfW = sqPx * 0.085;
  const headHalfW = sqPx * 0.22;
  const baseX = ex - ux * headLen;
  const baseY = ey - uy * headLen;

  const pts = [
    [sx + px * stemHalfW, sy + py * stemHalfW],
    [baseX + px * stemHalfW, baseY + py * stemHalfW],
    [baseX + px * headHalfW, baseY + py * headHalfW],
    [ex, ey],
    [baseX - px * headHalfW, baseY - py * headHalfW],
    [baseX - px * stemHalfW, baseY - py * stemHalfW],
    [sx - px * stemHalfW, sy - py * stemHalfW],
  ];
  return pts.map(([x, y]) => `${x.toFixed(1)},${y.toFixed(1)}`).join(' ');
}

function findCastlingRookSquares(
  prev: BoardState,
  next: BoardState,
  kingExcludeFrom: number,
  kingExcludeTo: number,
  moverSide: Side,
): { from: number; to: number } | null {
  const kingRankRow = moverSide === 'WHITE' ? 0 : 7;
  let rookFrom = -1;
  let rookTo = -1;
  for (let col = 0; col < 8; col++) {
    const sq = squareOf(kingRankRow, col);
    if (sq === kingExcludeFrom || sq === kingExcludeTo) continue;
    const before = prev.squares[sq];
    const after = next.squares[sq];
    if (
      before?.type === 'ROOK' &&
      before.side === moverSide &&
      (!after || after.type !== 'ROOK' || after.side !== moverSide)
    ) {
      rookFrom = sq;
    }
    if (
      after?.type === 'ROOK' &&
      after.side === moverSide &&
      (!before || before.type !== 'ROOK' || before.side !== moverSide)
    ) {
      rookTo = sq;
    }
  }
  if (rookFrom >= 0 && rookTo >= 0 && rookFrom !== rookTo) {
    return { from: rookFrom, to: rookTo };
  }
  return null;
}

const EASE_A = Easing.bezier(0.32, 1.0, 0.68, 1.0);
const EASE_B = Easing.bezier(0.65, 0.0, 0.35, 1.0);
const EASE_C = Easing.bezier(0.0, 0.55, 0.45, 1.0);
const EASE_D = Easing.bezier(0.16, 1.0, 0.3, 1.0);

const RippleOverlay: React.FC<{ trigger: RippleTriggerState; sqPx: number }> = React.memo(
  ({ trigger, sqPx }) => {
    const containerOpacity = useSharedValue(1);
    const circleScale = useSharedValue(1);
    const circleOpacity = useSharedValue(1);

    useEffect(() => {
      containerOpacity.value = 1;
      circleScale.value = 1;
      circleOpacity.value = 1;

      containerOpacity.value = withTiming(0, {
        duration: JuicyMath.CIRCLE_CONTAINER_DURATION_MS,
        easing: EASE_A,
      });
      if (trigger.withCircle) {
        circleScale.value = withTiming(JuicyMath.CIRCLE_TARGET_SCALE, {
          duration: JuicyMath.CIRCLE_SCALE_DURATION_MS,
          easing: EASE_B,
        });
        circleOpacity.value = withTiming(0, {
          duration: JuicyMath.CIRCLE_FADE_DURATION_MS,
          easing: EASE_B,
        });
      }
    }, [trigger.id, trigger.withCircle, containerOpacity, circleScale, circleOpacity]);

    const boxStyle = useAnimatedStyle(() => ({
      opacity: containerOpacity.value,
    }));

    const ringStyle = useAnimatedStyle(() => ({
      opacity: circleOpacity.value,
      transform: [{ scale: circleScale.value }],
    }));

    const radius = JuicyMath.CIRCLE_BASE_WIDTH_RATIO * sqPx;
    const circleColor = trigger.isLight
      ? JuicyMath.CIRCLE_LIGHT_COLOR
      : JuicyMath.CIRCLE_DARK_COLOR;

    return (
      <Animated.View
        pointerEvents="none"
        style={[
          boxStyle,
          {
            position: 'absolute',
            left: trigger.left,
            top: trigger.top,
            width: sqPx,
            height: sqPx,
            overflow: 'hidden',
            backgroundColor: trigger.fillColor,
            alignItems: 'center',
            justifyContent: 'center',
          },
        ]}>
        {trigger.withCircle && (
          <Animated.View
            style={[
              ringStyle,
              {
                width: radius * 2,
                height: radius * 2,
                borderRadius: radius,
                backgroundColor: circleColor,
              },
            ]}
          />
        )}
      </Animated.View>
    );
  },
);

const CaptureBurstOverlay: React.FC<{
  burst: CaptureBurstState;
  sqPx: number;
  pieceSet: PieceSet;
}> = React.memo(({ burst, sqPx, pieceSet }) => {
  const scale = useSharedValue(1);
  const opacity = useSharedValue(1);

  useEffect(() => {
    scale.value = 1;
    opacity.value = 1;
    scale.value = withTiming(JuicyMath.CAPTURE_TARGET_SCALE, {
      duration: JuicyMath.CAPTURE_DURATION_MS,
      easing: EASE_B,
    });
    opacity.value = withTiming(0, {
      duration: JuicyMath.CAPTURE_DURATION_MS,
      easing: EASE_B,
    });
  }, [burst.id, scale, opacity]);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View
      pointerEvents="none"
      style={[
        animStyle,
        {
          position: 'absolute',
          left: burst.x,
          top: burst.y,
          width: sqPx,
          height: sqPx,
          alignItems: 'center',
          justifyContent: 'center',
        },
      ]}>
      <SvgDrawable name={pieceSvgName(burst.piece, pieceSet)} width={sqPx * 0.9} />
    </Animated.View>
  );
});

const DashTrailOverlay: React.FC<{ trail: DashTrailState; sqPx: number }> = React.memo(
  ({ trail, sqPx }) => {
    const progress = useSharedValue(0);
    const opacity = useSharedValue(1);

    const dx = trail.toX - trail.fromX;
    const dy = trail.toY - trail.fromY;
    const dist = Math.hypot(dx, dy);
    const angleRad = Math.atan2(trail.fromY - trail.toY, trail.fromX - trail.toX);
    const angleDeg = (angleRad * 180) / Math.PI;
    const maxTailLen = Math.max(dist, sqPx * 2) * JuicyMath.TRAIL_TAIL_LENGTH_FACTOR;
    const headW = Math.max(2, JuicyMath.TRAIL_HEAD_WIDTH_RATIO * sqPx);
    const trailH = Math.max(4, JuicyMath.TRAIL_HEAD_HEIGHT_RATIO * sqPx);

    useEffect(() => {
      progress.value = 0;
      opacity.value = 1;
      progress.value = withTiming(1, {
        duration: JuicyMath.DASH_PHASE1_MOVE_MS,
        easing: EASE_C,
      });
      opacity.value = withDelay(
        JuicyMath.DASH_PHASE1_MOVE_MS + JuicyMath.DASH_PHASE1_APPROACH_MS,
        withTiming(0, { duration: JuicyMath.DASH_TRAIL_FADE_MS }),
      );
    }, [trail.id, progress, opacity]);

    const startX = trail.fromX;
    const startY = trail.fromY;
    const animStyle = useAnimatedStyle(() => {
      'worklet';
      const p = progress.value;
      const curX = startX + dx * p;
      const curY = startY + dy * p;
      const tailScale = Math.max(0.05, Math.sin(p * Math.PI));
      return {
        opacity: opacity.value,
        transform: [
          { translateX: curX + sqPx / 2 },
          { translateY: curY + sqPx * 0.5 },
          { rotate: `${angleDeg}deg` },
          { scaleX: tailScale },
        ],
      };
    });

    if (dist < 4) return null;
    const solidColor = trail.isWhite
      ? JuicyMath.WHITE_TRAIL_SOLID
      : JuicyMath.BLACK_TRAIL_SOLID;
    const gradId = `dash_trail_${trail.id}`;
    const totalW = headW + maxTailLen;

    return (
      <Animated.View
        pointerEvents="none"
        style={[
          animStyle,
          {
            position: 'absolute',
            left: 0,
            top: -trailH / 2,
            width: totalW,
            height: trailH,
            transformOrigin: 'left center',
          },
        ]}>
        <Svg width={totalW} height={trailH}>
          <Defs>
            <LinearGradient id={gradId} x1="0" y1="0" x2="1" y2="0">
              <Stop offset="0%" stopColor={solidColor} stopOpacity="0.85" />
              <Stop offset="100%" stopColor={solidColor} stopOpacity="0" />
            </LinearGradient>
          </Defs>
          <Rect x={0} y={0} width={totalW} height={trailH} rx={trailH / 2} fill={`url(#${gradId})`} />
        </Svg>
      </Animated.View>
    );
  },
);

const AnimatedPieceView: React.FC<{
  token: ActivePieceToken;
  sqPx: number;
  flipped: boolean;
  pieceSet: PieceSet;
  isSelected: boolean;
  selectSeq: number;
  dragSqShared: { value: number };
  dragXShared: { value: number };
  dragYShared: { value: number };
  dragScaleShared: { value: number };
  dragTiltShared: { value: number };
  cancelTriggerSeq: number;
  cancelFromSq: number;
}> = React.memo(
  ({
    token,
    sqPx,
    flipped,
    pieceSet,
    isSelected,
    selectSeq,
    dragSqShared,
    dragXShared,
    dragYShared,
    dragScaleShared,
    dragTiltShared,
    cancelTriggerSeq,
    cancelFromSq,
  }) => {
    const dest = sqTopLeft(token.sq, sqPx, flipped);
    const tx = useSharedValue(dest.x);
    const ty = useSharedValue(dest.y);
    const scale = useSharedValue(1);
    const rotation = useSharedValue(0);
    const lastAnimKey = useRef(0);
    const lastShakeKey = useRef(0);
    const lastSelectSeq = useRef(0);
    const lastCancelSeq = useRef(0);

    useEffect(() => {
      if (token.animKey === lastAnimKey.current) {
        tx.value = dest.x;
        ty.value = dest.y;
        return;
      }
      lastAnimKey.current = token.animKey;

      if (token.mode === 'NONE') {
        tx.value = dest.x;
        ty.value = dest.y;
        scale.value = 1;
        rotation.value = 0;
        return;
      }

      if (token.fromXY) {
        tx.value = token.fromXY.x;
        ty.value = token.fromXY.y;
      }

      if (token.mode === 'FAST_SPRING') {
        tx.value = withSpring(dest.x, { stiffness: 3600, damping: 120, mass: 1 });
        ty.value = withSpring(dest.y, { stiffness: 3600, damping: 120, mass: 1 });
        scale.value = 1;
        rotation.value = 0;
      } else if (token.mode === 'DROP') {
        tx.value = withSpring(dest.x, { stiffness: 16000, damping: 253, mass: 1 });
        ty.value = withSpring(dest.y, { stiffness: 16000, damping: 253, mass: 1 });
        scale.value = withTiming(1, { duration: 100, easing: EASE_B });
        rotation.value = withTiming(0, { duration: 100, easing: EASE_B });
      } else if (token.mode === 'SLIDE') {
        tx.value = withSpring(dest.x, { stiffness: 2000, damping: 89.4, mass: 1 });
        ty.value = withSpring(dest.y, { stiffness: 2000, damping: 89.4, mass: 1 });
        scale.value = 1;
        rotation.value = 0;
      } else if (token.mode === 'DASH') {
        const startX = token.fromXY?.x ?? dest.x;
        const leanDeg = JuicyMath.dashLeanDegrees(dest.x - startX, sqPx);
        tx.value = withTiming(dest.x, {
          duration: JuicyMath.DASH_PHASE1_MOVE_MS,
          easing: EASE_C,
        });
        ty.value = withTiming(dest.y, {
          duration: JuicyMath.DASH_PHASE1_MOVE_MS,
          easing: EASE_C,
        });
        rotation.value = withSequence(
          withTiming(leanDeg, { duration: JuicyMath.DASH_LEAN_MS, easing: EASE_C }),
          withTiming(0, { duration: JuicyMath.DASH_SETTLE_MS, easing: EASE_B }),
        );
        scale.value = withSequence(
          withTiming(JuicyMath.DASH_PEAK_SCALE, {
            duration: JuicyMath.DASH_PEAK_SCALE_MS,
            easing: EASE_D,
          }),
          withDelay(
            JuicyMath.DASH_LEAN_MS - JuicyMath.DASH_PEAK_SCALE_MS,
            withTiming(1, { duration: JuicyMath.DASH_SETTLE_MS, easing: EASE_B }),
          ),
        );
      }
    }, [
      token.animKey,
      token.mode,
      token.sq,
      dest.x,
      dest.y,
      sqPx,
      tx,
      ty,
      scale,
      rotation,
      token.fromXY,
    ]);

    useEffect(() => {
      if (isSelected && selectSeq !== lastSelectSeq.current) {
        lastSelectSeq.current = selectSeq;
        scale.value = withSequence(
          withTiming(JuicyMath.SELECT_POP_SCALE, { duration: 100, easing: EASE_D }),
          withTiming(1.0, { duration: 100, easing: EASE_B }),
        );
      }
    }, [isSelected, selectSeq, scale]);

    useEffect(() => {
      if (cancelTriggerSeq !== lastCancelSeq.current && cancelFromSq === token.sq) {
        lastCancelSeq.current = cancelTriggerSeq;
        const target = sqTopLeft(token.sq, sqPx, flipped);
        tx.value = dragXShared.value;
        ty.value = dragYShared.value;
        tx.value = withTiming(target.x, { duration: JuicyMath.DRAG_CANCEL_DURATION_MS });
        ty.value = withTiming(target.y, { duration: JuicyMath.DRAG_CANCEL_DURATION_MS });
        scale.value = withTiming(1, { duration: JuicyMath.DRAG_CANCEL_DURATION_MS });
        rotation.value = withTiming(0, { duration: JuicyMath.DRAG_CANCEL_DURATION_MS });
      }
    }, [cancelTriggerSeq, cancelFromSq, token.sq, sqPx, flipped, dragXShared, dragYShared, tx, ty, scale, rotation]);

    useEffect(() => {
      if (token.shakeKey > 0 && token.shakeKey !== lastShakeKey.current) {
        lastShakeKey.current = token.shakeKey;
        const amp = JuicyMath.KING_SHAKE_ROT_AMPLITUDE;
        const seg = token.shakeCheckmate ? 100 : 50;
        scale.value = withSequence(
          withTiming(JuicyMath.KING_SHAKE_SCALE, { duration: JuicyMath.KING_SHAKE_SCALE_UP_MS }),
          withTiming(1, { duration: JuicyMath.KING_SHAKE_SCALE_DOWN_MS, easing: EASE_D }),
        );
        rotation.value = withSequence(
          withTiming(amp, { duration: seg }),
          withTiming(-amp, { duration: seg }),
          withTiming(amp, { duration: seg }),
          withTiming(-amp, { duration: seg }),
          withTiming(0, { duration: seg }),
        );
      }
    }, [token.shakeKey, token.shakeCheckmate, scale, rotation]);

    const tokenSq = token.sq;
    const isMoving = token.mode !== 'NONE';
    const animStyle = useAnimatedStyle(() => {
      'worklet';
      const beingDragged = dragSqShared.value === tokenSq;
      if (beingDragged) {
        return {
          zIndex: 40,
          transform: [
            { translateX: dragXShared.value },
            { translateY: dragYShared.value },
            { scale: dragScaleShared.value },
            { rotate: `${dragTiltShared.value}deg` },
          ],
        };
      }
      return {
        zIndex: isMoving ? 15 : 5,
        transform: [
          { translateX: tx.value },
          { translateY: ty.value },
          { scale: scale.value },
          { rotate: `${rotation.value}deg` },
        ],
      };
    });

    return (
      <Animated.View
        pointerEvents="none"
        style={[
          animStyle,
          {
            position: 'absolute',
            left: 0,
            top: 0,
            width: sqPx,
            height: sqPx,
            alignItems: 'center',
            justifyContent: 'center',
          },
        ]}>
        <SvgDrawable name={pieceSvgName(token.piece, pieceSet)} width={sqPx * 0.9} />
      </Animated.View>
    );
  },
);

const EMPTY_ARROWS: BoardArrow[] = [];
const EMPTY_MOVES: ChessMove[] = [];

export const ChessBoard: React.FC<ChessBoardProps> = ({
  boardState,
  theme,
  pieceSet = 'NEO',
  animStyle = 'DASH',
  flipped = false,
  interactive = true,
  showCoords = true,
  showLegalMoves = true,
  boardSize: explicitBoardSize,
  lastMove = null,
  lastMoveQuality = null,
  hintMove = null,
  arrows = EMPTY_ARROWS,
  historyMoves = EMPTY_MOVES,
  currentPly = -1,
  stateBeforeLastMove = null,
  fastMoving = false,
  onMoveCommitted,
  onIllegalAttempt,
}) => {
  const [measuredWidth, setMeasuredWidth] = useState(explicitBoardSize ?? 0);
  const boardPx = explicitBoardSize ?? measuredWidth;
  const sqPx = boardPx > 0 ? boardPx / 8 : 0;

  const [selectedSq, setSelectedSq] = useState(-1);
  const [selectSeq, setSelectSeq] = useState(0);
  const [promoRequest, setPromoRequest] = useState<{
    side: Side;
    moves: ChessMove[];
  } | null>(null);

  const [tokens, setTokens] = useState<ActivePieceToken[]>(() => {
    const arr: ActivePieceToken[] = [];
    for (let sq = 0; sq < 64; sq++) {
      const p = boardState.squares[sq];
      if (p) {
        arr.push({
          uid: uidCounter++,
          sq,
          piece: p,
          animKey: 0,
          mode: 'NONE',
          shakeKey: 0,
          shakeCheckmate: false,
        });
      }
    }
    return arr;
  });

  const tokensRef = useRef<ActivePieceToken[]>(tokens);
  tokensRef.current = tokens;

  const [captureBurst, setCaptureBurst] = useState<CaptureBurstState | null>(null);
  const [ripples, setRipples] = useState<RippleTriggerState[]>([]);
  const [dashTrails, setDashTrails] = useState<DashTrailState[]>([]);
  const [kingPinArrow, setKingPinArrow] = useState<BoardArrow | null>(null);

  const prevBoardRef = useRef<BoardState | null>(boardState);
  const prevPlyRef = useRef<number>(currentPly);
  const localDropReleaseRef = useRef<{ fromSq: number; x: number; y: number } | null>(null);

  // Shared UI-thread drag values
  const dragSqShared = useSharedValue(-1);
  const dragXShared = useSharedValue(0);
  const dragYShared = useSharedValue(0);
  const dragScaleShared = useSharedValue(1);
  const dragTiltShared = useSharedValue(0);
  const hoverXShared = useSharedValue(-9999);
  const hoverYShared = useSharedValue(-9999);
  const hoverAlphaShared = useSharedValue(0);
  const hoverScaleShared = useSharedValue(1);
  const checkPulseAlpha = useSharedValue(0);

  const [cancelState, setCancelState] = useState({ seq: 0, sq: -1 });

  const emptyLegalRef = useRef<ChessMove[]>([]);
  const allLegal = useMemo(() => {
    if (fastMoving || !interactive || boardState.status !== 'IN_PROGRESS') {
      return emptyLegalRef.current;
    }
    return legalMoves(boardState);
  }, [boardState, interactive, fastMoving]);

  const legalForSelected = useMemo(() => {
    if (selectedSq < 0) return emptyLegalRef.current;
    return allLegal.filter((m) => m.from === selectedSq);
  }, [allLegal, selectedSq]);

  const checkedKingSq = useMemo(() => {
    if (fastMoving) return -1;
    if (isInCheck(boardState, boardState.turn)) {
      return findKing(boardState.squares, boardState.turn);
    }
    return -1;
  }, [boardState, fastMoving]);

  useEffect(() => {
    if (checkedKingSq >= 0) {
      checkPulseAlpha.value = withSequence(
        withTiming(JuicyMath.CHECK_WARNING_MAX_ALPHA, {
          duration: JuicyMath.CHECK_WARNING_FADE_IN_MS,
        }),
        withRepeat(
          withTiming(JuicyMath.CHECK_WARNING_MIN_ALPHA, {
            duration: JuicyMath.CHECK_WARNING_PULSE_MS,
          }),
          -1,
          true,
        ),
      );
    } else {
      checkPulseAlpha.value = 0;
    }
  }, [checkedKingSq, checkPulseAlpha]);

  const pushRipple = useCallback(
    (sq: number, fillColor: string, withCircle: boolean) => {
      if (sq < 0 || sq > 63 || sqPx <= 0) return;
      const tl = sqTopLeft(sq, sqPx, flipped);
      const id = uidCounter++;
      setRipples((prev) => [
        ...prev.slice(-3),
        {
          id,
          left: tl.x,
          top: tl.y,
          isLight: isLightSq(sq),
          fillColor,
          withCircle,
        },
      ]);
      setTimeout(() => {
        setRipples((prev) => prev.filter((r) => r.id !== id));
      }, JuicyMath.CIRCLE_CONTAINER_DURATION_MS + 40);
    },
    [sqPx, flipped],
  );

  // Bidirectional 4-branch state transition engine
  useEffect(() => {
    const prev = prevBoardRef.current;
    const prevPly = prevPlyRef.current;
    if (prev === boardState && prevPly === currentPly) {
      return;
    }
    prevBoardRef.current = boardState;
    prevPlyRef.current = currentPly;
    setSelectedSq((cur) => (cur === -1 ? cur : -1));

    if (!prev || prev === boardState || sqPx <= 0) {
      // Initial sync without animation
      const fresh: ActivePieceToken[] = [];
      for (let sq = 0; sq < 64; sq++) {
        const p = boardState.squares[sq];
        if (p) {
          fresh.push({
            uid: uidCounter++,
            sq,
            piece: p,
            animKey: 0,
            mode: 'NONE',
            shakeKey: 0,
            shakeCheckmate: false,
          });
        }
      }
      tokensRef.current = fresh;
      setTokens(fresh);
      return;
    }

    const useFastSpring = fastMoving;
    const hasPlyInfo = prevPly >= 0 && currentPly >= 0;
    const isForwardOne = hasPlyInfo && currentPly === prevPly + 1 && currentPly - 1 < historyMoves.length;
    const isBackwardOne = hasPlyInfo && currentPly === prevPly - 1 && currentPly < historyMoves.length;
    const isMultiJump = hasPlyInfo && Math.abs(currentPly - prevPly) > 1;
    const modeForMove = (): 'NONE' | 'SLIDE' | 'DASH' | 'FAST_SPRING' => {
      if (useFastSpring) return 'FAST_SPRING';
      if (animStyle === 'INSTANT') return 'NONE';
      return animStyle;
    };

    const reconcileRecycled = (
      state: BoardState,
      prevList: ActivePieceToken[],
      mode: 'NONE' | 'FAST_SPRING',
    ): ActivePieceToken[] => {
      const usedPrev = new Uint8Array(prevList.length);
      const exactMatches: (ActivePieceToken | null)[] = new Array(64).fill(null);

      // Pass 1: Keep stationary pieces untouched to preserve React.memo & native views
      for (let i = 0; i < prevList.length; i++) {
        const pt = prevList[i];
        const cur = state.squares[pt.sq];
        if (cur && pt.piece.side === cur.side && pt.piece.type === cur.type) {
          usedPrev[i] = 1;
          exactMatches[pt.sq] =
            pt.mode === 'NONE' && pt.fromXY == null
              ? pt
              : { ...pt, fromXY: null, mode: 'NONE' };
        }
      }

      // Pass 2: Reuse matching (side, type) UIDs for pieces that moved across jumped plies
      const nextList: ActivePieceToken[] = [];
      for (let sq = 0; sq < 64; sq++) {
        const p = state.squares[sq];
        if (!p) continue;
        const kept = exactMatches[sq];
        if (kept) {
          nextList.push(kept);
          continue;
        }

        let bestIdx = -1;
        let bestDist = 999;
        const r = rowOf(sq);
        const c = colOf(sq);
        for (let i = 0; i < prevList.length; i++) {
          if (usedPrev[i]) continue;
          const pt = prevList[i];
          if (pt.piece.side === p.side && pt.piece.type === p.type) {
            const dist = Math.abs(rowOf(pt.sq) - r) + Math.abs(colOf(pt.sq) - c);
            if (dist < bestDist) {
              bestDist = dist;
              bestIdx = i;
              if (dist <= 2) break;
            }
          }
        }

        if (bestIdx >= 0) {
          usedPrev[bestIdx] = 1;
          const reused = prevList[bestIdx];
          nextList.push({
            uid: reused.uid,
            sq,
            piece: reused.piece,
            animKey: ++uidCounter,
            fromXY: null,
            mode,
            shakeKey: reused.shakeKey,
            shakeCheckmate: reused.shakeCheckmate,
          });
        } else {
          nextList.push({
            uid: uidCounter++,
            sq,
            piece: p,
            animKey: mode === 'NONE' ? 0 : ++uidCounter,
            fromXY: null,
            mode: 'NONE',
            shakeKey: 0,
            shakeCheckmate: false,
          });
        }
      }
      return nextList;
    };

    let workingTokens = tokensRef.current.map((t) =>
      t.mode === 'NONE' && t.fromXY == null
        ? t
        : { ...t, fromXY: null, mode: 'NONE' as ActivePieceToken['mode'] },
    );
    let startBoard = prev;
    let activeMove: ChessMove | null = null;
    let isUndo = false;

    if (currentPly === 0 && hasPlyInfo && prevPly !== 1) {
      workingTokens = reconcileRecycled(
        boardState,
        workingTokens,
        useFastSpring ? 'FAST_SPRING' : 'NONE',
      );
      tokensRef.current = workingTokens;
      setTokens(workingTokens);
      return;
    } else if (isMultiJump && stateBeforeLastMove && currentPly > 0 && currentPly - 1 < historyMoves.length) {
      startBoard = stateBeforeLastMove;
      workingTokens = reconcileRecycled(
        stateBeforeLastMove,
        workingTokens,
        useFastSpring ? 'FAST_SPRING' : 'NONE',
      );
      activeMove = historyMoves[currentPly - 1];
    } else if (isForwardOne) {
      activeMove = historyMoves[currentPly - 1];
    } else if (isBackwardOne) {
      isUndo = true;
      activeMove = historyMoves[currentPly];
    } else if (lastMove && prev.squares[lastMove.from]) {
      activeMove = lastMove;
    }

    if (!activeMove) {
      workingTokens = reconcileRecycled(
        boardState,
        workingTokens,
        useFastSpring ? 'FAST_SPRING' : 'NONE',
      );
      tokensRef.current = workingTokens;
      setTokens(workingTokens);
      return;
    }

    const fromSq = isUndo ? activeMove.to : activeMove.from;
    const toSq = isUndo ? activeMove.from : activeMove.to;
    const dropRelease = localDropReleaseRef.current;
    localDropReleaseRef.current = null;
    const isDropMove = !isUndo && dropRelease != null && dropRelease.fromSq === fromSq;

    if (!isUndo) {
      // Forward move animation
      const capSq = activeMove.isEnPassant
        ? squareOf(rowOf(fromSq), colOf(toSq))
        : toSq;
      const capturedPiece = activeMove.captured ?? (capSq !== fromSq ? startBoard.squares[capSq] : null);

      const moveMode = isDropMove ? 'DROP' : modeForMove();
      const moverIdx = workingTokens.findIndex((t) => t.sq === fromSq);
      const filtered = workingTokens.filter((t) => t.sq !== capSq || t.sq === fromSq);

      const newPiece = boardState.squares[toSq];
      if (newPiece) {
        const fromXY = isDropMove
          ? { x: dropRelease!.x, y: dropRelease!.y }
          : useFastSpring && moverIdx >= 0
            ? null
            : sqTopLeft(fromSq, sqPx, flipped);
        const destXY = sqTopLeft(toSq, sqPx, flipped);

        if (moverIdx >= 0 && workingTokens[moverIdx]) {
          const movedToken: ActivePieceToken = {
            ...workingTokens[moverIdx],
            sq: toSq,
            piece: newPiece,
            animKey: uidCounter++,
            fromXY,
            mode: moveMode,
          };
          const out = filtered.filter((t) => t.uid !== movedToken.uid && t.sq !== toSq);
          out.push(movedToken);
          workingTokens = out;
        } else {
          const out = filtered.filter((t) => t.sq !== toSq);
          out.push({
            uid: uidCounter++,
            sq: toSq,
            piece: newPiece,
            animKey: uidCounter++,
            fromXY: fromXY ?? sqTopLeft(fromSq, sqPx, flipped),
            mode: moveMode,
            shakeKey: 0,
            shakeCheckmate: false,
          });
          workingTokens = out;
        }

        if (moveMode === 'DASH') {
          const dashOrigin = fromXY ?? sqTopLeft(fromSq, sqPx, flipped);
          const trailId = uidCounter++;
          setDashTrails((prevT) => [
            ...prevT.slice(-1),
            {
              id: trailId,
              fromX: dashOrigin.x,
              fromY: dashOrigin.y,
              toX: destXY.x,
              toY: destXY.y,
              isWhite: newPiece.side === 'WHITE',
            },
          ]);
          setTimeout(() => {
            setDashTrails((prevT) => prevT.filter((tr) => tr.id !== trailId));
          }, 320);
        }
      }

      if (capturedPiece && !useFastSpring && animStyle !== 'INSTANT') {
        const capXY = sqTopLeft(capSq, sqPx, flipped);
        const bId = uidCounter++;
        setCaptureBurst({ id: bId, piece: capturedPiece, x: capXY.x, y: capXY.y });
        setTimeout(() => {
          setCaptureBurst((cur) => (cur?.id === bId ? null : cur));
        }, JuicyMath.CAPTURE_DURATION_MS + 40);
      }

      if (!useFastSpring && animStyle === 'DASH') {
        pushRipple(fromSq, theme.highlightLight, true);
        pushRipple(toSq, theme.highlightDark, true);
      }

      // Castling rook transfer
      if (activeMove.isCastleKingside || activeMove.isCastleQueenside) {
        const castled = findCastlingRookSquares(
          startBoard,
          boardState,
          fromSq,
          toSq,
          startBoard.turn,
        );
        if (castled) {
          const rIdx = workingTokens.findIndex((t) => t.sq === castled.from);
          const rookPiece = boardState.squares[castled.to];
          if (rIdx >= 0 && rookPiece) {
            workingTokens[rIdx] = {
              ...workingTokens[rIdx],
              sq: castled.to,
              piece: rookPiece,
              animKey: uidCounter++,
              fromXY: useFastSpring ? null : sqTopLeft(castled.from, sqPx, flipped),
              mode: useFastSpring ? 'FAST_SPRING' : animStyle === 'INSTANT' ? 'NONE' : animStyle,
            };
          }
        }
      }
    } else {
      // 1-Ply Reverse / Undo
      const moverBefore = startBoard.squares[fromSq];
      const moverAfter = boardState.squares[toSq];
      const moverSide = moverAfter?.side ?? oppositeSide(boardState.turn);
      const revMode = modeForMove();

      // Re-handle castling rook back to home square first
      if (activeMove.isCastleKingside || activeMove.isCastleQueenside) {
        const castled = findCastlingRookSquares(
          startBoard,
          boardState,
          fromSq,
          toSq,
          moverSide,
        );
        if (castled) {
          const rIdx = workingTokens.findIndex((t) => t.sq === castled.from);
          const homeRook = boardState.squares[castled.to];
          if (rIdx >= 0 && homeRook) {
            workingTokens[rIdx] = {
              ...workingTokens[rIdx],
              sq: castled.to,
              piece: homeRook,
              animKey: uidCounter++,
              fromXY: useFastSpring ? null : sqTopLeft(castled.from, sqPx, flipped),
              mode: useFastSpring ? 'FAST_SPRING' : animStyle === 'INSTANT' ? 'NONE' : 'SLIDE',
            };
          }
        }
      }

      const moverIdx = workingTokens.findIndex((t) => t.sq === fromSq);
      if (moverIdx >= 0 && moverAfter) {
        workingTokens[moverIdx] = {
          ...workingTokens[moverIdx],
          sq: toSq,
          piece: moverAfter, // immediately restore Pawn from promoted Queen before sliding back
          animKey: uidCounter++,
          fromXY: useFastSpring ? null : sqTopLeft(fromSq, sqPx, flipped),
          mode: revMode,
        };
      }

      // Respawn captured piece underneath
      const capSq = activeMove.isEnPassant
        ? squareOf(rowOf(toSq), colOf(fromSq))
        : fromSq;
      const respawnPiece = boardState.squares[capSq];
      if (respawnPiece && !samePiece(respawnPiece, moverAfter)) {
        workingTokens.push({
          uid: uidCounter++,
          sq: capSq,
          piece: respawnPiece,
          animKey: uidCounter++,
          fromXY: null,
          mode: 'NONE',
          shakeKey: 0,
          shakeCheckmate: false,
        });
      }
      void moverBefore;
    }

    // Check / Checkmate king shake + KingPin arrow
    if (!useFastSpring && isInCheck(boardState, boardState.turn)) {
      const kSq = findKing(boardState.squares, boardState.turn);
      const isMate =
        boardState.status === 'CHECKMATE_WHITE_WINS' ||
        boardState.status === 'CHECKMATE_BLACK_WINS';
      const kIdx = workingTokens.findIndex((t) => t.sq === kSq);
      if (kIdx >= 0) {
        workingTokens[kIdx] = {
          ...workingTokens[kIdx],
          shakeKey: workingTokens[kIdx].shakeKey + 1,
          shakeCheckmate: isMate,
        };
      }
      if (isMate) {
        const attackers = findCheckingAttackers(
          boardState.squares,
          kSq,
          oppositeSide(boardState.turn),
        );
        if (attackers.length > 0) {
          setKingPinArrow({
            from: attackers[0],
            to: kSq,
            color: JuicyMath.KINGPIN_ARROW_COLOR,
          });
          setTimeout(() => {
            setKingPinArrow(null);
          }, JuicyMath.KINGPIN_ARROW_DRAW_MS + JuicyMath.KINGPIN_ARROW_HOLD_MS + JuicyMath.KINGPIN_ARROW_FADE_MS);
        }
      }
    }

    tokensRef.current = workingTokens;
    setTokens(workingTokens);
  }, [
    boardState,
    currentPly,
    fastMoving,
    animStyle,
    flipped,
    sqPx,
    lastMove,
    historyMoves,
    stateBeforeLastMove,
    theme,
    pushRipple,
  ]);

  const dispatchMove = useCallback(
    (chosen: ChessMove) => {
      setSelectedSq(-1);
      onMoveCommitted?.(chosen);
    },
    [onMoveCommitted],
  );

  // JS touch callbacks bridged cleanly from Pan gesture
  const draggingRef = useRef(false);
  const dragOriginSqRef = useRef(-1);
  const pointerDownSqRef = useRef(-1);

  const handleTouchBeginJS = useCallback(
    (x: number, y: number) => {
      if (!interactive || boardState.status !== 'IN_PROGRESS' || sqPx <= 0) return;
      const hitSq = pointToSq(x, y, sqPx, flipped);
      if (hitSq < 0 || hitSq > 63) return;
      pointerDownSqRef.current = hitSq;
      draggingRef.current = false;

      if (selectedSq >= 0 && allLegal.some((m) => m.from === selectedSq && m.to === hitSq)) {
        return;
      }
      const p = boardState.squares[hitSq];
      if (p && p.side === boardState.turn) {
        dragOriginSqRef.current = hitSq;
        setSelectedSq(hitSq);
        setSelectSeq((s) => s + 1);
      } else {
        dragOriginSqRef.current = -1;
      }
    },
    [interactive, boardState, sqPx, flipped, selectedSq, allLegal],
  );

  const handleStartDragJS = useCallback(
    (originSq: number) => {
      if (originSq < 0 || originSq > 63 || sqPx <= 0) return;
      const c = sqCenter(originSq, sqPx, flipped);
      hoverXShared.value = c.x - sqPx;
      hoverYShared.value = c.y - sqPx;
      hoverScaleShared.value = 1;
      hoverAlphaShared.value = 1;
    },
    [sqPx, flipped, hoverXShared, hoverYShared, hoverScaleShared, hoverAlphaShared],
  );

  const handleTouchEndJS = useCallback(
    (x: number, y: number, draggedFromSq: number, curDragX: number, curDragY: number) => {
      hoverScaleShared.value = withTiming(JuicyMath.DRAG_HOVER_FADE_SCALE, {
        duration: JuicyMath.DRAG_HOVER_FADE_DURATION_MS,
        easing: EASE_A,
      });
      hoverAlphaShared.value = withTiming(0, {
        duration: JuicyMath.DRAG_HOVER_FADE_DURATION_MS,
        easing: EASE_A,
      });

      const dropSq =
        x >= 0 && x <= boardPx && y >= 0 && y <= boardPx
          ? pointToSq(x, y, sqPx, flipped)
          : -1;

      if (draggedFromSq >= 0) {
        dragOriginSqRef.current = -1;
        const originSq = draggedFromSq;
        if (dropSq === originSq || dropSq < 0 || dropSq > 63) {
          setCancelState((s) => ({ seq: s.seq + 1, sq: originSq }));
          return;
        }
        const matches = allLegal.filter((m) => m.from === originSq && m.to === dropSq);
        if (matches.length > 0) {
          if (matches.length > 1 && matches.some((m) => m.promotion != null)) {
            setCancelState((s) => ({ seq: s.seq + 1, sq: originSq }));
            const side = boardState.squares[originSq]?.side ?? boardState.turn;
            setPromoRequest({ side, moves: matches });
          } else {
            localDropReleaseRef.current = { fromSq: originSq, x: curDragX, y: curDragY };
            dispatchMove(matches[0]);
          }
        } else {
          setCancelState((s) => ({ seq: s.seq + 1, sq: originSq }));
          pushRipple(dropSq, JuicyMath.HIGHLIGHT_RED_DEFAULT, false);
          setSelectedSq(-1);
          onIllegalAttempt?.();
        }
        return;
      }

      dragOriginSqRef.current = -1;
      const tapSq = dropSq >= 0 && dropSq <= 63 ? dropSq : pointerDownSqRef.current;
      if (tapSq < 0 || tapSq > 63) return;

      if (selectedSq >= 0) {
        const matches = allLegal.filter((m) => m.from === selectedSq && m.to === tapSq);
        if (matches.length > 0) {
          if (matches.length > 1 && matches.some((m) => m.promotion != null)) {
            const side = boardState.squares[selectedSq]?.side ?? boardState.turn;
            setPromoRequest({ side, moves: matches });
          } else {
            dispatchMove(matches[0]);
          }
          return;
        }
      }

      const piece = boardState.squares[tapSq];
      if (piece && piece.side === boardState.turn) {
        if (selectedSq !== tapSq) {
          setSelectedSq(tapSq);
          setSelectSeq((s) => s + 1);
        }
      } else {
        setSelectedSq(-1);
      }
    },
    [
      boardPx,
      sqPx,
      flipped,
      allLegal,
      boardState,
      selectedSq,
      dispatchMove,
      pushRipple,
      onIllegalAttempt,
      hoverScaleShared,
      hoverAlphaShared,
    ],
  );

  const movableMask = useMemo(() => {
    if (!interactive || boardState.status !== 'IN_PROGRESS') return '';
    let s = '';
    for (let sq = 0; sq < 64; sq++) {
      const p = boardState.squares[sq];
      s += p && p.side === boardState.turn ? '1' : '0';
    }
    return s;
  }, [interactive, boardState]);

  const panEnabled = interactive && boardState.status === 'IN_PROGRESS' && sqPx > 0;
  const isDashAnim = animStyle === 'DASH';
  const dragMag = JuicyMath.DRAG_MAGNIFICATION_FACTOR;
  const dragAnchor = JuicyMath.DRAG_ANCHOR_RATIO;
  const tiltMaxDeg = JuicyMath.DRAG_TILT_MAX_DEG;
  const tiltDelayMs = JuicyMath.DRAG_TILT_SETTLE_DELAY_MS;
  const tiltDurationMs = JuicyMath.DRAG_TILT_SETTLE_DURATION_MS;

  const panGesture = useMemo(
    () =>
      Gesture.Pan()
        .enabled(panEnabled)
        .minDistance(0)
        .onBegin((e) => {
          'worklet';
          dragSqShared.value = -1;
          scheduleOnRN(handleTouchBeginJS, e.x, e.y);
        })
        .onUpdate((e) => {
          'worklet';
          const dist = Math.hypot(e.translationX, e.translationY);
          if (dragSqShared.value < 0 && dist >= 8 && sqPx > 0) {
            const startX = e.x - e.translationX;
            const startY = e.y - e.translationY;
            const vc = Math.max(0, Math.min(7, Math.floor(startX / sqPx)));
            const vr = Math.max(0, Math.min(7, Math.floor(startY / sqPx)));
            const row = flipped ? vr : 7 - vr;
            const col = flipped ? 7 - vc : vc;
            const hitSq = row * 8 + col;
            if (hitSq >= 0 && hitSq < 64 && movableMask.charCodeAt(hitSq) === 49) {
              dragSqShared.value = hitSq;
              dragXShared.value = vc * sqPx;
              dragYShared.value = vr * sqPx;
              dragScaleShared.value = isDashAnim
                ? dragMag
                : withTiming(dragMag, { duration: 60 });
              dragTiltShared.value = 0;
              scheduleOnRN(handleStartDragJS, hitSq);
            }
          }

          if (dragSqShared.value >= 0) {
            const clampedX = Math.max(0, Math.min(boardPx, e.x)) - sqPx / 2;
            const anchorShift = (dragAnchor + 0.5) * sqPx;
            const overreach = (dragMag - 1.0) * (sqPx / 2);
            const clampedY = Math.max(
              -sqPx / 2 - overreach,
              Math.min(boardPx - sqPx / 2 + overreach, e.y - anchorShift),
            );
            const deltaX = clampedX - dragXShared.value;
            dragXShared.value = clampedX;
            dragYShared.value = clampedY;

            if (isDashAnim && Math.abs(deltaX) >= 0.25) {
              const sign = deltaX > 0 ? -1 : 1;
              const step = sign * Math.abs(deltaX / (sqPx / 2)) * tiltMaxDeg * 0.3;
              const nextRot = Math.max(
                -tiltMaxDeg,
                Math.min(tiltMaxDeg, dragTiltShared.value + step),
              );
              dragTiltShared.value = nextRot;
              dragTiltShared.value = withDelay(
                tiltDelayMs,
                withTiming(0, { duration: tiltDurationMs }),
              );
            }

            if (e.x >= 0 && e.x <= boardPx && e.y >= 0 && e.y <= boardPx) {
              const vc = Math.max(0, Math.min(7, Math.floor(e.x / sqPx)));
              const vr = Math.max(0, Math.min(7, Math.floor(e.y / sqPx)));
              hoverXShared.value = vc * sqPx + sqPx / 2 - sqPx;
              hoverYShared.value = vr * sqPx + sqPx / 2 - sqPx;
              hoverAlphaShared.value = 1;
              hoverScaleShared.value = 1;
            } else {
              hoverAlphaShared.value = withTiming(0, { duration: 180 });
            }
          }
        })
        .onFinalize((e) => {
          'worklet';
          const draggedFromSq = dragSqShared.value;
          const curX = dragXShared.value;
          const curY = dragYShared.value;
          dragSqShared.value = -1;
          dragScaleShared.value = 1;
          dragTiltShared.value = 0;
          scheduleOnRN(handleTouchEndJS, e.x, e.y, draggedFromSq, curX, curY);
        }),
    [
      panEnabled,
      movableMask,
      sqPx,
      flipped,
      boardPx,
      isDashAnim,
      dragMag,
      dragAnchor,
      tiltMaxDeg,
      tiltDelayMs,
      tiltDurationMs,
      handleTouchBeginJS,
      handleStartDragJS,
      handleTouchEndJS,
      dragSqShared,
      dragXShared,
      dragYShared,
      dragScaleShared,
      dragTiltShared,
      hoverXShared,
      hoverYShared,
      hoverAlphaShared,
      hoverScaleShared,
    ],
  );

  const dragCircleStyle = useAnimatedStyle(() => ({
    opacity: hoverAlphaShared.value,
    transform: [
      { translateX: hoverXShared.value },
      { translateY: hoverYShared.value },
      { scale: hoverScaleShared.value },
    ],
  }));

  const checkSquareStyle = useAnimatedStyle(() => ({
    opacity: checkPulseAlpha.value,
  }));

  const handleLayout = (e: LayoutChangeEvent) => {
    if (explicitBoardSize == null) {
      const w = e.nativeEvent.layout.width;
      if (Math.abs(w - measuredWidth) > 0.5) {
        setMeasuredWidth(w);
      }
    }
  };

  // Unique legal target squares for selected piece
  const uniqueLegalTargets = useMemo(() => {
    const seen = new Set<number>();
    const out: { sq: number; isCapture: boolean }[] = [];
    for (const m of legalForSelected) {
      if (seen.has(m.to)) continue;
      seen.add(m.to);
      const isCapture =
        m.captured != null || boardState.squares[m.to] != null || !!m.isEnPassant;
      out.push({ sq: m.to, isCapture });
    }
    return out;
  }, [legalForSelected, boardState.squares]);

  const checkmateSq = useMemo(() => {
    if (
      boardState.status === 'CHECKMATE_WHITE_WINS' ||
      boardState.status === 'CHECKMATE_BLACK_WINS'
    ) {
      return findKing(boardState.squares, boardState.turn);
    }
    return -1;
  }, [boardState]);

  const renderBadge = (sq: number, drawable: any) => {
    if (sqPx <= 0) return null;
    const vc = visualCol(sq, flipped);
    const vr = visualRow(sq, flipped);
    const { xOff, yOff } = JuicyMath.edgeAwareBadgeOffset(vc, vr, sqPx);
    const badgeSize = Math.max(10, Math.round(0.48 * sqPx));
    const left = Math.max(0, Math.min(boardPx - badgeSize, vc * sqPx + xOff));
    const top = Math.max(0, Math.min(boardPx - badgeSize, vr * sqPx + yOff));
    return (
      <View
        key={`badge_${sq}`}
        pointerEvents="none"
        style={{ position: 'absolute', left, top, width: badgeSize, height: badgeSize }}>
        <SvgDrawable name={drawable} width={badgeSize} />
      </View>
    );
  };

  return (
    <View
      onLayout={handleLayout}
      style={[
        styles.boardRoot,
        explicitBoardSize != null
          ? { width: explicitBoardSize, height: explicitBoardSize }
          : { width: '100%', aspectRatio: 1 },
      ]}>
      {boardPx > 0 && (
        <GestureDetector gesture={panGesture}>
          <View style={{ width: boardPx, height: boardPx }}>
            {/* Layer 1: Static Memoized 64-Square Grid + Highlight Overlays + Coordinates */}
            <BoardSquaresGrid
              boardPx={boardPx}
              sqPx={sqPx}
              flipped={flipped}
              lightSquare={theme.lightSquare}
              darkSquare={theme.darkSquare}
            />
            {lastMove != null && (
              <>
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    left: visualCol(lastMove.from, flipped) * sqPx,
                    top: visualRow(lastMove.from, flipped) * sqPx,
                    width: sqPx + 0.4,
                    height: sqPx + 0.4,
                    backgroundColor: isLightSq(lastMove.from)
                      ? theme.highlightLight
                      : theme.highlightDark,
                  }}
                />
                {lastMove.to !== lastMove.from && (
                  <View
                    pointerEvents="none"
                    style={{
                      position: 'absolute',
                      left: visualCol(lastMove.to, flipped) * sqPx,
                      top: visualRow(lastMove.to, flipped) * sqPx,
                      width: sqPx + 0.4,
                      height: sqPx + 0.4,
                      backgroundColor: isLightSq(lastMove.to)
                        ? theme.highlightLight
                        : theme.highlightDark,
                    }}
                  />
                )}
              </>
            )}
            {selectedSq >= 0 &&
              selectedSq !== lastMove?.from &&
              selectedSq !== lastMove?.to && (
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    left: visualCol(selectedSq, flipped) * sqPx,
                    top: visualRow(selectedSq, flipped) * sqPx,
                    width: sqPx + 0.4,
                    height: sqPx + 0.4,
                    backgroundColor: isLightSq(selectedSq)
                      ? theme.highlightLight
                      : theme.highlightDark,
                  }}
                />
              )}
            {hintMove != null && (
              <>
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    left: visualCol(hintMove.from, flipped) * sqPx,
                    top: visualRow(hintMove.from, flipped) * sqPx,
                    width: sqPx + 0.4,
                    height: sqPx + 0.4,
                    backgroundColor: ChessColors.SquareHint,
                  }}
                />
                <View
                  pointerEvents="none"
                  style={{
                    position: 'absolute',
                    left: visualCol(hintMove.to, flipped) * sqPx,
                    top: visualRow(hintMove.to, flipped) * sqPx,
                    width: sqPx + 0.4,
                    height: sqPx + 0.4,
                    backgroundColor: ChessColors.SquareHint,
                  }}
                />
              </>
            )}
            {showCoords && (
              <BoardCoordinatesOverlay
                boardPx={boardPx}
                sqPx={sqPx}
                flipped={flipped}
                lightSquare={theme.lightSquare}
                darkSquare={theme.darkSquare}
              />
            )}

            {/* Layer 2: Check warning pulse */}
            {checkedKingSq >= 0 && (
              <Animated.View
                pointerEvents="none"
                style={[
                  checkSquareStyle,
                  {
                    position: 'absolute',
                    left: visualCol(checkedKingSq, flipped) * sqPx,
                    top: visualRow(checkedKingSq, flipped) * sqPx,
                    width: sqPx,
                    height: sqPx,
                    backgroundColor: JuicyMath.WARNING_RED_DYNAMIC,
                  },
                ]}
              />
            )}

            {/* Layer 3: Square ripples */}
            {ripples.map((r) => (
              <RippleOverlay key={r.id} trigger={r} sqPx={sqPx} />
            ))}

            {/* Layer 4: Legal move dots & corner-cutout captures */}
            {showLegalMoves && uniqueLegalTargets.length > 0 && (
              <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                <Svg width={boardPx} height={boardPx}>
                  {uniqueLegalTargets.map(({ sq, isCapture }) => {
                    const vc = visualCol(sq, flipped);
                    const vr = visualRow(sq, flipped);
                    const x0 = vc * sqPx;
                    const y0 = vr * sqPx;
                    const cx = x0 + sqPx / 2;
                    const cy = y0 + sqPx / 2;
                    if (!isCapture) {
                      return (
                        <Circle
                          key={`dot_${sq}`}
                          cx={cx}
                          cy={cy}
                          r={0.165 * sqPx}
                          fill="rgba(0,0,0,0.16)"
                        />
                      );
                    }
                    const maskId = `cap_mask_${sq}`;
                    const cutoutR = JuicyMath.captureCutoutRadius(sqPx, 1);
                    return (
                      <React.Fragment key={`cap_${sq}`}>
                        <Defs>
                          <Mask id={maskId}>
                            <Rect x={x0} y={y0} width={sqPx} height={sqPx} fill="white" />
                            <Circle cx={cx} cy={cy} r={cutoutR} fill="black" />
                          </Mask>
                        </Defs>
                        <Rect
                          x={x0}
                          y={y0}
                          width={sqPx}
                          height={sqPx}
                          fill="rgba(0,0,0,0.16)"
                          mask={`url(#${maskId})`}
                        />
                      </React.Fragment>
                    );
                  })}
                </Svg>
              </View>
            )}

            {/* Layer 5: 2*sq Drag Highlight Circle */}
            <Animated.View
              pointerEvents="none"
              style={[
                dragCircleStyle,
                {
                  position: 'absolute',
                  width: sqPx * 2,
                  height: sqPx * 2,
                  borderRadius: sqPx,
                  backgroundColor: JuicyMath.MOVE_TO_INDICATOR_COLOR,
                },
              ]}
            />

            {/* Layer 6: Dash Trail */}
            {dashTrails.map((t) => (
              <DashTrailOverlay key={t.id} trail={t} sqPx={sqPx} />
            ))}

            {/* Layer 7: Capture Burst */}
            {captureBurst && (
              <CaptureBurstOverlay burst={captureBurst} sqPx={sqPx} pieceSet={pieceSet} />
            )}

            {/* Layer 8: Animated Pieces */}
            {tokens.map((token) => (
              <AnimatedPieceView
                key={token.uid}
                token={token}
                sqPx={sqPx}
                flipped={flipped}
                pieceSet={pieceSet}
                isSelected={token.sq === selectedSq}
                selectSeq={selectSeq}
                dragSqShared={dragSqShared}
                dragXShared={dragXShared}
                dragYShared={dragYShared}
                dragScaleShared={dragScaleShared}
                dragTiltShared={dragTiltShared}
                cancelTriggerSeq={cancelState.seq}
                cancelFromSq={cancelState.sq}
              />
            ))}

            {/* Layer 9: Annotations (Hint Arrow, Extra Arrows, KingPin Arrow, Classification & Mate Badges) */}
            <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 50 }]}>
              <Svg width={boardPx} height={boardPx}>
                {hintMove &&
                  (() => {
                    const s = sqCenter(hintMove.from, sqPx, flipped);
                    const e = sqCenter(hintMove.to, sqPx, flipped);
                    const pts = buildArrowPoints(s.x, s.y, e.x, e.y, sqPx);
                    return pts ? (
                      <Polygon key="hint_arrow" points={pts} fill={JuicyMath.HIGHLIGHT_HINT_DEFAULT} />
                    ) : null;
                  })()}
                {arrows.map((a, i) => {
                  const s = sqCenter(a.from, sqPx, flipped);
                  const e = sqCenter(a.to, sqPx, flipped);
                  const pts = buildArrowPoints(s.x, s.y, e.x, e.y, sqPx);
                  return pts ? <Polygon key={`arr_${i}`} points={pts} fill={a.color} /> : null;
                })}
                {kingPinArrow &&
                  (() => {
                    const s = sqCenter(kingPinArrow.from, sqPx, flipped);
                    const e = sqCenter(kingPinArrow.to, sqPx, flipped);
                    const pts = buildArrowPoints(s.x, s.y, e.x, e.y, sqPx);
                    return pts ? (
                      <Polygon key="kingpin_arrow" points={pts} fill={kingPinArrow.color} />
                    ) : null;
                  })()}
              </Svg>

              {lastMove &&
                lastMoveQuality &&
                lastMove.to >= 0 &&
                lastMove.to <= 63 &&
                renderBadge(lastMove.to, classificationSvgName(lastMoveQuality))}

              {checkmateSq >= 0 &&
                renderBadge(
                  checkmateSq,
                  boardState.turn === 'BLACK'
                    ? 'move_classification_classification_checkmate_black'
                    : 'move_classification_classification_checkmate_white',
                )}
            </View>
          </View>
        </GestureDetector>
      )}

      {/* Pawn Promotion Picker Modal */}
      {promoRequest && (
        <Modal transparent animationType="fade" visible onRequestClose={() => setPromoRequest(null)}>
          <Pressable style={styles.promoBackdrop} onPress={() => setPromoRequest(null)}>
            <View style={styles.promoSheet}>
              <Text style={styles.promoTitle}>Promote Pawn</Text>
              <View style={styles.promoRow}>
                {(['QUEEN', 'ROOK', 'BISHOP', 'KNIGHT'] as const).map((pt) => {
                  const m = promoRequest.moves.find((mv) => mv.promotion === pt);
                  if (!m) return null;
                  return (
                    <Pressable
                      key={pt}
                      onPress={() => {
                        setPromoRequest(null);
                        dispatchMove(m);
                      }}
                      style={styles.promoChoice}>
                      <SvgDrawable
                        name={pieceSvgName({ side: promoRequest.side, type: pt }, pieceSet)}
                        width={48}
                      />
                    </Pressable>
                  );
                })}
              </View>
            </View>
          </Pressable>
        </Modal>
      )}
    </View>
  );
};

interface StaticBoardLayerProps {
  boardPx: number;
  sqPx: number;
  flipped: boolean;
  lightSquare: string;
  darkSquare: string;
}

const BoardSquaresGrid = React.memo<StaticBoardLayerProps>(
  ({ boardPx, sqPx, flipped, lightSquare, darkSquare }) => {
    const cells = useMemo(() => {
      const out: React.ReactNode[] = [];
      for (let i = 0; i < 64; i++) {
        const vr = Math.floor(i / 8);
        const vc = i % 8;
        const row = flipped ? vr : 7 - vr;
        const col = flipped ? 7 - vc : vc;
        const sq = squareOf(row, col);
        const light = isLightSq(sq);
        out.push(
          <View
            key={sq}
            style={{
              position: 'absolute',
              left: vc * sqPx,
              top: vr * sqPx,
              width: sqPx + 0.4,
              height: sqPx + 0.4,
              backgroundColor: light ? lightSquare : darkSquare,
            }}
          />,
        );
      }
      return out;
    }, [sqPx, flipped, lightSquare, darkSquare]);

    return (
      <View pointerEvents="none" style={{ position: 'absolute', width: boardPx, height: boardPx }}>
        {cells}
      </View>
    );
  },
);

const BoardCoordinatesOverlay = React.memo<StaticBoardLayerProps>(
  ({ boardPx, sqPx, flipped, lightSquare, darkSquare }) => {
    const labels = useMemo(() => {
      const out: React.ReactNode[] = [];
      const aCode = 'a'.charCodeAt(0);
      for (let vr = 0; vr < 8; vr++) {
        const row = flipped ? vr : 7 - vr;
        const colLeft = flipped ? 7 : 0;
        const sqLeft = squareOf(row, colLeft);
        const lightLeft = isLightSq(sqLeft);
        out.push(
          <Text
            key={`rank_${vr}`}
            style={[
              styles.coordRank,
              {
                left: 2,
                top: vr * sqPx + 2,
                fontSize: sqPx * 0.2,
                color: lightLeft ? darkSquare : lightSquare,
              },
            ]}>
            {String(row + 1)}
          </Text>,
        );
      }
      for (let vc = 0; vc < 8; vc++) {
        const rowBottom = flipped ? 7 : 0;
        const col = flipped ? 7 - vc : vc;
        const sqBottom = squareOf(rowBottom, col);
        const lightBottom = isLightSq(sqBottom);
        out.push(
          <Text
            key={`file_${vc}`}
            style={{
              position: 'absolute',
              left: vc * sqPx,
              width: sqPx - 2,
              bottom: 1,
              textAlign: 'right',
              fontFamily: ChessFonts.bold,
              fontSize: sqPx * 0.2,
              color: lightBottom ? darkSquare : lightSquare,
            }}>
            {String.fromCharCode(aCode + col)}
          </Text>,
        );
      }
      return out;
    }, [sqPx, flipped, lightSquare, darkSquare]);

    return (
      <View pointerEvents="none" style={{ position: 'absolute', width: boardPx, height: boardPx }}>
        {labels}
      </View>
    );
  },
);

const styles = StyleSheet.create({
  boardRoot: {
    borderRadius: 6,
    overflow: 'hidden',
    backgroundColor: '#262421',
  },
  coordRank: {
    position: 'absolute',
    left: 2,
    top: 2,
    fontFamily: ChessFonts.bold,
  },
  coordFile: {
    position: 'absolute',
    right: 2,
    bottom: 1,
    fontFamily: ChessFonts.bold,
  },
  promoBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.6)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  promoSheet: {
    backgroundColor: ChessColors.BgCard,
    borderRadius: 14,
    borderWidth: 1,
    borderColor: ChessColors.Border,
    padding: 16,
    alignItems: 'center',
    gap: 12,
  },
  promoTitle: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.bold,
    fontSize: 16,
  },
  promoRow: {
    flexDirection: 'row',
    gap: 10,
  },
  promoChoice: {
    width: 60,
    height: 60,
    borderRadius: 10,
    backgroundColor: ChessColors.BgElevated,
    alignItems: 'center',
    justifyContent: 'center',
    borderWidth: 1,
    borderColor: ChessColors.Border,
  },
});
