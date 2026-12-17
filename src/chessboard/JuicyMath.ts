/**
 * Exact Juicy chessboard math & timing specs ported from `chess_replicated_kt` (`JuicyMath` & `JuicySpecs`).
 */
export const JuicyMath = {
  SPEED_FAST: 10000,
  SPEED_REGULAR: 2000,
  SPEED_SLOW: 400,
  SPEED_ALMOST_INSTANT: 1000000,
  SPEED_DYNAMIC: -1,

  DRAG_SPRING_STIFFNESS: 50000,
  DROP_SPRING_STIFFNESS: 16000,
  SPRING_DAMPING_RATIO: 1.0,

  DRAG_MAGNIFICATION_FACTOR: 2.0,
  DRAG_ANCHOR_RATIO: 1.05,
  DRAG_CANCEL_DURATION_MS: 78,
  DRAG_HOVER_FADE_DURATION_MS: 300,
  DRAG_HOVER_FADE_SCALE: 1.25,

  DRAG_TILT_MAX_DEG: 10.0,
  DRAG_TILT_SETTLE_DELAY_MS: 16,
  DRAG_TILT_SETTLE_DURATION_MS: 256,
  DRAG_TILT_OVERSHOOT_TENSION: 4.0,

  SELECT_POP_SCALE: 1.25,
  SELECT_POP_DURATION_MS: 200,

  DASH_PIVOT_X: 0.5,
  DASH_PIVOT_Y: 0.1,
  DASH_PHASE1_MOVE_MS: 116,
  DASH_PHASE1_APPROACH_MS: 29,
  DASH_LEAN_MS: 145,
  DASH_PEAK_SCALE: 1.1,
  DASH_PEAK_SCALE_MS: 50,
  DASH_TRAIL_FADE_MS: 100,
  DASH_SETTLE_MS: 100,
  DASH_SETTLE_IMPACT_MS: 80,

  TRAIL_HEAD_WIDTH_RATIO: 0.15,
  TRAIL_HEAD_HEIGHT_RATIO: 0.45,
  TRAIL_TAIL_HEIGHT_RATIO: 0.45,
  TRAIL_TAIL_OFFSET_Y_RATIO: 0.275,
  TRAIL_TAIL_WIDTH_MULTIPLIER: 4.0,
  TRAIL_TAIL_LENGTH_FACTOR: 0.6,

  WHITE_TRAIL_SOLID: '#FFFFFF',
  BLACK_TRAIL_SOLID: 'rgba(0,0,0,0.533)',

  CAPTURE_Z_OFFSET: -0.1,
  CAPTURE_PIVOT_X: 0.5,
  CAPTURE_PIVOT_Y: 0.9,
  CAPTURE_TARGET_SCALE: 2.0,
  CAPTURE_DURATION_MS: 400,

  CIRCLE_BASE_WIDTH_RATIO: 0.375,
  CIRCLE_TARGET_SCALE: 1.8933333,
  CIRCLE_SCALE_DURATION_MS: 360,
  CIRCLE_FADE_DURATION_MS: 250,
  CIRCLE_CONTAINER_DURATION_MS: 700,
  CIRCLE_LIGHT_COLOR: 'rgba(0,0,0,0.071)',
  CIRCLE_DARK_COLOR: 'rgba(255,255,255,0.251)',

  CHECK_WARNING_FADE_IN_MS: 100,
  CHECK_WARNING_PULSE_MS: 1000,
  CHECK_WARNING_MAX_ALPHA: 0.55,
  CHECK_WARNING_MIN_ALPHA: 0.25,
  KING_SHAKE_SCALE: 1.15,
  KING_SHAKE_SCALE_UP_MS: 50,
  KING_SHAKE_SCALE_DOWN_MS: 250,
  KING_SHAKE_ROT_AMPLITUDE: 2.0,
  KING_SHAKE_DURATION_MS: 500,

  KINGPIN_ARROW_COLOR: 'rgba(230,57,70,0.90)',
  KINGPIN_ARROW_DRAW_MS: 150,
  KINGPIN_ARROW_HOLD_MS: 1500,
  KINGPIN_ARROW_FADE_MS: 500,

  WARNING_RED_DYNAMIC: '#E63946',
  HIGHLIGHT_GREEN_DEFAULT: 'rgba(255,255,51,0.50)',
  HIGHLIGHT_RED_DEFAULT: 'rgba(203,53,50,0.50)',
  POSSIBLE_MOVE_HIGHLIGHT: 'rgba(0,0,0,0.10)',
  MOVE_TO_INDICATOR_COLOR: 'rgba(0,0,0,0.188)',
  HIGHLIGHT_HINT_DEFAULT: 'rgba(27,172,166,0.50)',

  nextDragTiltDegrees(curRot: number, deltaX: number, sq: number): number {
    if (sq <= 0 || Math.abs(deltaX) < 1e-3) {
      return Math.max(-10, Math.min(10, curRot));
    }
    const sign = deltaX > 0 ? -1 : 1;
    const delta = sign * Math.abs(deltaX / (sq / 2.0)) * 10.0 * 0.3;
    return Math.max(-10, Math.min(10, curRot + delta));
  },

  oscillation(t: number): number {
    return Math.sin(10.0 * Math.PI * t);
  },

  captureCutoutRadius(sq: number, b: number): number {
    return 0.45 * sq * (b / 2.0 + 0.5);
  },

  trailTailLengthPx(dist: number, sq: number, interpolatedProgress: number): number {
    const clamped = Math.max(0, Math.min(1, interpolatedProgress));
    const sinWeight = Math.sin(clamped * Math.PI) * 0.6;
    return Math.max(dist - 0.15 * sq, 2.0 * sq) * sinWeight;
  },

  dashLeanDegrees(dx: number, sq: number): number {
    if (Math.abs(dx) < 1 || sq <= 0) return 0;
    const ratio = Math.max(-1, Math.min(1, dx / (sq * 2.0)));
    return ratio * 14.0;
  },

  edgeAwareBadgeOffset(visCol: number, visRow: number, sq: number): { xOff: number; yOff: number } {
    const xOff = visCol === 7 ? -0.2 * sq : 0.7 * sq;
    const yOff = visRow === 0 ? 0.7 * sq : -0.2 * sq;
    return { xOff, yOff };
  },
} as const;
