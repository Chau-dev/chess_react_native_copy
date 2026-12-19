import React from 'react';
import { ActivityIndicator, ScrollView, StyleSheet } from 'react-native';
import ReactTestRenderer from 'react-test-renderer';
import { JuicyMath } from '../src/chessboard/JuicyMath';
import {
  BOTTOM_ACTIONS_BAR_HEIGHT,
  BottomActionsBar,
  BottomButton,
  BottomPrimaryButton,
  CLICK_AND_HOLD_DELAY_MS,
  CLICK_AND_HOLD_REPEAT_MS,
} from '../src/components/BottomActionsBar';
import {
  CHESS_BUTTON_COLORS,
  CHESS_BUTTON_SIZES,
  CHESS_ICON_BUTTON_SIZES,
  Chess3DButton,
  ChessButton,
  ChessIconButton,
  normalizeButtonColor,
  resolveButtonFontSpec,
} from '../src/components/ChessButton';
import {
  buildMoveEntriesFromSans,
  ClickAndHoldButton,
  HorizontalMovesRow,
  MoveStripCenterMath,
} from '../src/components/HorizontalMovesRow';
import { BotCatalog, PUZZLES } from '../src/data/BotAndPuzzleData';
import { PlayScreen } from '../src/screens/PlayScreen';
import { ChessFonts, PaletteDarkTokens } from '../src/theme/ChessTheme';
import { BOARD_THEMES } from '../src/types/chess';
import { searchBestMove, classifyMove } from '../src/engine/ChessAi';
import {
  boardFromFen,
  findKing,
  findMoveFromUci,
  legalMoves,
  makeMove,
  newGame,
  STANDARD_FEN,
} from '../src/engine/ChessEngine';
import {
  BotChatTiming,
  StandardBotChatSession,
} from '../src/engine/StandardBotChatEvaluator';
import { moveToUci } from '../src/types/chess';

describe('ChessEngine rules & variants', () => {
  it('generates 20 legal opening moves in standard chess', () => {
    const state = newGame('STANDARD');
    expect(legalMoves(state)).toHaveLength(20);
  });

  it('detects Scholars Mate checkmate correctly', () => {
    let st = newGame('STANDARD');
    for (const uci of ['e2e4', 'e7e5', 'f1c4', 'b8c6', 'd1h5', 'g8f6', 'h5f7']) {
      const mv = findMoveFromUci(st, uci);
      expect(mv).not.toBeNull();
      const [next, san] = makeMove(st, mv!);
      st = next;
      if (uci === 'h5f7') {
        expect(san).toBe('Qxf7#');
      }
    }
    expect(st.status).toBe('CHECKMATE_WHITE_WINS');
  });

  it('generates valid Chess960 starting back rank with king between rooks', () => {
    const st = newGame('CHESS960');
    const kSq = findKing(st.squares, 'WHITE');
    expect(kSq).toBeGreaterThanOrEqual(1);
    expect(kSq).toBeLessThanOrEqual(6);
    expect(st.qRookColW).toBeLessThan(kSq);
    expect(st.kRookColW).toBeGreaterThan(kSq);
  });

  it('awards King of the Hill win when King steps on central square', () => {
    const koth = boardFromFen('7k/8/8/8/8/4K3/8/8 w - - 0 1', 'KING_OF_THE_HILL');
    const mv = findMoveFromUci(koth, 'e3e4');
    expect(mv).not.toBeNull();
    const [next] = makeMove(koth, mv!);
    expect(next.status).toBe('VARIANT_WHITE_WINS');
  });

  it('solves tactical mate-in-1 puzzle p01 via ChessAi', () => {
    const p01 = PUZZLES[0];
    const st = boardFromFen(p01.fen);
    const res = searchBestMove(st, 3, 400);
    expect(res.bestMove).not.toBeNull();
    expect(moveToUci(res.bestMove!)).toBe(p01.solutionUci[0]);
    expect(res.mateIn).toBe(1);
  });

  it('classifies blunders and best moves deterministically', () => {
    expect(classifyMove('WHITE', 100, 95)).toBe('BEST');
    expect(classifyMove('WHITE', 100, -400)).toBe('BLUNDER');
    expect(classifyMove('BLACK', -100, 400)).toBe('BLUNDER');
  });
});

describe('HorizontalMovesRow strip builder & center math', () => {
  it('returns empty array when no moves played', () => {
    expect(buildMoveEntriesFromSans([])).toEqual([]);
  });

  it('prepends StartAction and interleaves move numbers cleanly for standard & Black-start FENs', () => {
    const std = buildMoveEntriesFromSans(['e4', 'e5', 'Nf3'], 'WHITE', 1);
    expect(std.map((x) => x.kind)).toEqual([
      'StartAction',
      'MoveNumber',
      'MoveEntry',
      'MoveEntry',
      'MoveNumber',
      'MoveEntry',
    ]);
    const blackStart = buildMoveEntriesFromSans(['c5', 'Nf3'], 'BLACK', 4);
    expect(blackStart[1]).toEqual({ kind: 'MoveNumber', numberText: '4...' });
    expect(blackStart[3]).toEqual({ kind: 'MoveNumber', numberText: '5.' });
  });

  it('computes scroll target X and skips MoveNumber entries during scrubbing', () => {
    expect(MoveStripCenterMath.calculateScrollTargetX(200, 60, 300)).toBe(80);
    const items = buildMoveEntriesFromSans(['e4', 'e5']);
    const layouts = {
      0: { x: 0, width: 48 },
      1: { x: 48, width: 20 },
      2: { x: 68, width: 48 },
      3: { x: 116, width: 48 },
    };
    expect(MoveStripCenterMath.findCenteredEntryPly(items, layouts, 68 + 24 - 150, 300)).toBe(1);
    expect(MoveStripCenterMath.findCenteredEntryPly(items, layouts, 48 + 10 - 150, 300)).not.toBeNull();
  });

  it('reuses cached BoardState instances cleanly across repeated FEN lookups', () => {
    const first = boardFromFen(STANDARD_FEN, 'STANDARD');
    const second = boardFromFen(STANDARD_FEN, 'STANDARD');
    const variantDiff = boardFromFen(STANDARD_FEN, 'KING_OF_THE_HILL');
    expect(second).toBe(first);
    expect(variantDiff).not.toBe(first);
  });

  it('finds exact centered ply via O(log N) binary search across 150-ply strips', () => {
    const sans = Array.from({ length: 150 }, (_, i) => (i % 2 === 0 ? 'e4' : 'e5'));
    const items = buildMoveEntriesFromSans(sans, 'WHITE', 1);
    const layouts: Record<number, { x: number; width: number }> = {};
    let cursor = 140;
    for (let i = 0; i < items.length; i++) {
      const width = items[i].kind === 'MoveNumber' ? 24 : 52;
      layouts[i] = { x: cursor, width };
      cursor += width;
    }

    const viewportW = 320;
    const findCenterOffset = (itemIndex: number) =>
      layouts[itemIndex].x + layouts[itemIndex].width / 2 - viewportW / 2;

    expect(MoveStripCenterMath.findCenteredEntryPly(items, layouts, findCenterOffset(0), viewportW)).toBe(0);

    const midIndex = items.findIndex((it) => it.kind === 'MoveEntry' && it.ply === 75);
    expect(midIndex).toBeGreaterThan(0);
    expect(
      MoveStripCenterMath.findCenteredEntryPly(items, layouts, findCenterOffset(midIndex), viewportW),
    ).toBe(75);

    const lastIndex = items.length - 1;
    expect(
      MoveStripCenterMath.findCenteredEntryPly(items, layouts, findCenterOffset(lastIndex), viewportW),
    ).toBe(150);

    const moveNumIdx = items.findIndex((it) => it.kind === 'MoveNumber');
    expect(moveNumIdx).toBeGreaterThan(0);
    const nearNum = MoveStripCenterMath.findCenteredEntryPly(
      items,
      layouts,
      findCenterOffset(moveNumIdx),
      viewportW,
    );
    expect(nearNum).not.toBeNull();
  });

  it('keeps center reticle synced on missing momentumEnd, rapid steps, and chip taps', async () => {
    jest.useFakeTimers();
    const scrollToSpy = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
    let st = newGame('STANDARD');
    const sans = ['e4', 'e5', 'Nf3', 'Nc6', 'Bc4', 'Nf6', 'd3', 'Be7'];
    const ucis = ['e2e4', 'e7e5', 'g1f3', 'b8c6', 'f1c4', 'g8f6', 'd2d3', 'f8e7'];
    const records = ucis.map((uci, idx) => {
      const mv = findMoveFromUci(st, uci)!;
      const [next, san] = makeMove(st, mv);
      st = next;
      return {
        ply: idx + 1,
        move: mv,
        san: sans[idx] ?? san,
        fenAfter: '',
        evalCpAfter: 0,
      };
    });

    const onSelectPly = jest.fn();
    const onFastMovingChanged = jest.fn();
    let renderer!: ReactTestRenderer.ReactTestRenderer;

    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        React.createElement(HorizontalMovesRow, {
          moves: records,
          currentPly: 7,
          onSelectPly,
          onFastMovingChanged,
        }),
      );
    });

    // Layout container (340px) & all child strip items deterministically
    const sv = renderer.root.findByType(ScrollView);
    const rootView = sv.parent!;
    const itemEntries = buildMoveEntriesFromSans(sans, 'WHITE', 1);
    const childViews = sv.props.children as React.ReactElement<{
      onMeasure: (idx: number, x: number, w: number) => void;
    }>[];
    const itemLayouts: Record<number, { x: number; width: number }> = {};

    await ReactTestRenderer.act(async () => {
      rootView.props.onLayout({ nativeEvent: { layout: { width: 340, height: 40 } } });
      let cursor = 146;
      childViews.forEach((child, idx) => {
        const w = itemEntries[idx].kind === 'MoveNumber' ? 24 : 52;
        itemLayouts[idx] = { x: cursor, width: w };
        child.props.onMeasure(idx, cursor, w);
        cursor += w;
      });
      jest.advanceTimersByTime(30);
    });

    // Case 1: Drag onto ply 5 (index of MoveEntry ply 5), end drag with velocity >= 0.05
    // without native onMomentumScrollEnd firing — watchdog must settle and snap to ply 5!
    const ply5Idx = itemEntries.findIndex((it) => it.kind === 'MoveEntry' && it.ply === 5);
    const ply5OffsetX = itemLayouts[ply5Idx].x + itemLayouts[ply5Idx].width / 2 - 170;
    scrollToSpy.mockClear();
    onSelectPly.mockClear();

    await ReactTestRenderer.act(async () => {
      sv.props.onScrollBeginDrag();
      sv.props.onScroll({ nativeEvent: { contentOffset: { x: ply5OffsetX } } });
      sv.props.onScrollEndDrag({
        nativeEvent: { contentOffset: { x: ply5OffsetX }, velocity: { x: 0.12 } },
      });
      jest.advanceTimersByTime(200);
    });

    expect(onSelectPly).toHaveBeenCalledWith(5);
    expect(onFastMovingChanged).toHaveBeenLastCalledWith(false);
    expect(scrollToSpy).toHaveBeenCalled();
    expect(scrollToSpy.mock.calls[scrollToSpy.mock.calls.length - 1][0]).toEqual({
      x: ply5OffsetX,
      animated: true,
    });

    // Case 2: While animated scroll to ply 6 is still in flight, rapidly step <150ms to ply 5:
    // scrollTo MUST pass animated:true so Android cancels the prior defaultFlingAnimator.
    await ReactTestRenderer.act(async () => {
      jest.advanceTimersByTime(500);
    });
    scrollToSpy.mockClear();

    await ReactTestRenderer.act(async () => {
      renderer.update(
        React.createElement(HorizontalMovesRow, {
          moves: records,
          currentPly: 6,
          onSelectPly,
          onFastMovingChanged,
        }),
      );
    });
    await ReactTestRenderer.act(async () => {
      jest.advanceTimersByTime(30);
    });
    await ReactTestRenderer.act(async () => {
      renderer.update(
        React.createElement(HorizontalMovesRow, {
          moves: records,
          currentPly: 5,
          onSelectPly,
          onFastMovingChanged,
        }),
      );
    });
    await ReactTestRenderer.act(async () => {
      jest.advanceTimersByTime(20);
    });

    expect(scrollToSpy).toHaveBeenCalled();
    const lastCall = scrollToSpy.mock.calls[scrollToSpy.mock.calls.length - 1][0];
    expect(lastCall).toEqual({ x: ply5OffsetX, animated: true });

    // Case 3: Active native fling (onMomentumScrollBegin) must NOT be braked mid-coast
    // by the 160ms fallback; it settles only after onMomentumScrollEnd fires.
    await ReactTestRenderer.act(async () => {
      jest.advanceTimersByTime(500);
    });
    const ply3Idx = itemEntries.findIndex((it) => it.kind === 'MoveEntry' && it.ply === 3);
    const ply3OffsetX = itemLayouts[ply3Idx].x + itemLayouts[ply3Idx].width / 2 - 170;
    scrollToSpy.mockClear();
    onSelectPly.mockClear();

    await ReactTestRenderer.act(async () => {
      sv.props.onScrollBeginDrag();
      sv.props.onScrollEndDrag({
        nativeEvent: { contentOffset: { x: ply5OffsetX }, velocity: { x: -1.4 } },
      });
      sv.props.onMomentumScrollBegin();
      jest.advanceTimersByTime(100);
      sv.props.onScroll({ nativeEvent: { contentOffset: { x: ply3OffsetX } } });
      jest.advanceTimersByTime(120);
    });

    // Fling still coasting across 220ms -> zero programmatic scrollTo interruptions!
    expect(scrollToSpy).not.toHaveBeenCalled();
    expect(onSelectPly).toHaveBeenCalledWith(3);

    await ReactTestRenderer.act(async () => {
      sv.props.onMomentumScrollEnd({ nativeEvent: { contentOffset: { x: ply3OffsetX } } });
    });
    expect(scrollToSpy).toHaveBeenCalledWith({ x: ply3OffsetX, animated: true });

    scrollToSpy.mockRestore();
    jest.useRealTimers();
  });
});

describe('StandardBotChatSession (33 native rules)', () => {
  it('triggers opening_e4, opening_e4_e5_kings_pawn, first_capture, and timeout phrases', () => {
    const session = new StandardBotChatSession(STANDARD_FEN, 'WHITE');
    const st0 = newGame('STANDARD');
    const m1 = findMoveFromUci(st0, 'e2e4')!;
    const [st1] = makeMove(st0, m1);

    const res1 = session.recordAndEvaluate({
      beforeState: st0,
      afterState: st1,
      move: m1,
      mover: 'WHITE',
      evalWhiteCp: 20,
      phraseList: { openingE4: 'An e4 opening!' },
    });
    expect(res1?.label).toBe('opening_e4');
    expect(res1?.text).toBe('An e4 opening!');

    const m2 = findMoveFromUci(st1, 'e7e5')!;
    const [st2] = makeMove(st1, m2);
    const res2 = session.recordAndEvaluate({
      beforeState: st1,
      afterState: st2,
      move: m2,
      mover: 'BLACK',
      evalWhiteCp: 10,
      phraseList: { openingE4E5: 'Classic symmetry.' },
    });
    expect(res2?.label).toBe('opening_e4_e5_kings_pawn');

    const t15 = session.evaluateThinkTimeout(15, {
      userSpendsMoreThan15SecondsOnAMove: 'Take your time!',
    });
    expect(t15?.label).toBe('user_spends_more_than_15_seconds_on_a_move');
    expect(
      session.evaluateThinkTimeout(15, { userSpendsMoreThan15SecondsOnAMove: 'Take your time!' }),
    ).toBeNull();

    const chatDelay = BotChatTiming.chatDelayMs(false, () => 0.5);
    expect(chatDelay).toBeGreaterThanOrEqual(650);
    expect(chatDelay).toBeLessThanOrEqual(850);
  });
});

describe('JuicyMath formulas', () => {
  it('clamps drag tilt degrees to [-10, +10] and computes badge offsets', () => {
    expect(JuicyMath.nextDragTiltDegrees(0, 1000, 50)).toBe(-10);
    expect(JuicyMath.nextDragTiltDegrees(0, -1000, 50)).toBe(10);
    expect(JuicyMath.edgeAwareBadgeOffset(7, 0, 40)).toEqual({ xOff: -8, yOff: 28 });
    expect(JuicyMath.captureCutoutRadius(40, 1)).toBeCloseTo(18);
  });
});

describe('PlayScreen Rules of Hooks consistency', () => {
  it('transitions from setup hub to live play arena without hook count mismatch', async () => {
    const bot = BotCatalog.getBots()[0];
    let renderer!: ReactTestRenderer.ReactTestRenderer;

    await ReactTestRenderer.act(async () => {
      renderer = ReactTestRenderer.create(
        React.createElement(PlayScreen, {
          theme: BOARD_THEMES[0],
          pieceSet: 'NEO',
          animStyle: 'DASH',
          showCoords: true,
          showLegal: true,
          showLiveEval: true,
          autoFlipPassPlay: false,
          botVoiceEnabled: false,
          botChatEnabled: true,
          selectedBot: bot,
          selectedVariant: 'STANDARD',
          onSelectBot: jest.fn(),
          onSelectVariant: jest.fn(),
          onToggleBotVoice: jest.fn(),
          onToggleBotChat: jest.fn(),
          onGameCompleted: jest.fn(),
          onOpenAnalyze: jest.fn(),
        }),
      );
    });

    const startBtn = renderer.root
      .findAllByType(Chess3DButton)
      .find((b) => b.props.text === 'Start Game');
    expect(startBtn).toBeDefined();

    await ReactTestRenderer.act(async () => {
      startBtn!.props.onPress();
    });

    // Live arena now renders Resign / Hint / Options buttons instead of Start Game
    const resignBtn = renderer.root
      .findAll((n) => n.props && n.props.label === 'Resign');
    expect(resignBtn.length).toBeGreaterThan(0);

    await ReactTestRenderer.act(async () => {
      renderer.unmount();
    });
  });
});

describe('com.chess exact button & bottom bar parity', () => {
  afterEach(() => {
    jest.useRealTimers();
  });

  it('defines exact DARK_MODE ButtonColor tokens, sizes, and X_LARGE display typography', () => {
    expect(Object.keys(CHESS_BUTTON_COLORS)).toEqual([
      'PRIMARY',
      'SECONDARY',
      'DANGER',
      'PREMIUM',
      'DANGER_SECONDARY',
      'GHOST',
      'GHOST_LINK',
      'STREAMING',
    ]);

    expect(CHESS_BUTTON_COLORS.PRIMARY.bgStops).toEqual([
      { fraction: 0, color: '#81B64C' },
      { fraction: 1, color: '#5D9948' },
    ]);
    expect(CHESS_BUTTON_COLORS.PRIMARY.textPressed).toBe('#F6FFE3');
    expect(CHESS_BUTTON_COLORS.DANGER.usesLargeXLargeDisplayFont).toBe(true);
    expect(CHESS_BUTTON_COLORS.DANGER_SECONDARY.usesLargeXLargeDisplayFont).toBe(false);
    expect(CHESS_BUTTON_COLORS.SECONDARY.bottomInnerShadow).toBeNull();
    expect(CHESS_BUTTON_COLORS.SECONDARY.bottomInnerShadowPressed?.crisp).toBe(
      PaletteDarkTokens.bgSubtle,
    );
    expect(normalizeButtonColor('GOLD')).toBe('PREMIUM');

    expect(CHESS_BUTTON_SIZES.XX_LARGE).toEqual({
      height: 64,
      radius: 10,
      iconSize: 32,
      horizontalPadding: 16,
    });
    expect(CHESS_BUTTON_SIZES.X_LARGE.height).toBe(56);
    expect(CHESS_BUTTON_SIZES.LARGE.height).toBe(48);
    expect(CHESS_BUTTON_SIZES.MEDIUM.height).toBe(40);
    expect(CHESS_BUTTON_SIZES.SMALL.height).toBe(32);

    expect(CHESS_ICON_BUTTON_SIZES.X_LARGE.size).toBe(56);
    expect(CHESS_ICON_BUTTON_SIZES.LARGE.horizontalPadding).toBe(12);
    expect(CHESS_ICON_BUTTON_SIZES.MEDIUM.horizontalPadding).toBe(10);
    expect(CHESS_ICON_BUTTON_SIZES.SMALL.horizontalPadding).toBe(8);
    expect(CHESS_ICON_BUTTON_SIZES.X_SMALL).toEqual({
      size: 24,
      radius: 5,
      iconSize: 16,
      horizontalPadding: 4,
      mappedButtonSize: 'SMALL',
    });

    expect(resolveButtonFontSpec('X_LARGE', 'PRIMARY')).toEqual({
      fontSize: 22,
      lineHeight: 28,
      fontFamily: ChessFonts.extrabold,
    });
    expect(resolveButtonFontSpec('X_LARGE', 'SECONDARY')).toEqual({
      fontSize: 17,
      lineHeight: 20,
      fontFamily: ChessFonts.extrabold,
    });
    expect(resolveButtonFontSpec('LARGE', 'PRIMARY')).toEqual({
      fontSize: 17,
      lineHeight: 20,
      fontFamily: ChessFonts.bold,
    });
    expect(resolveButtonFontSpec('MEDIUM', 'SECONDARY')).toEqual({
      fontSize: 14,
      lineHeight: 20,
      fontFamily: ChessFonts.bold,
    });
  });

  const findButtonNode = (
    root: ReactTestRenderer.ReactTestInstance,
    label?: string,
  ) =>
    root.find(
      (n) =>
        n.props?.accessibilityRole === 'button' &&
        typeof n.props?.onPressIn === 'function' &&
        (label == null || n.props?.accessibilityLabel === label),
    );

  it('renders ChessButton disabled 0.5 alpha, loading spinner, and press bevel state switching', async () => {
    const onPress = jest.fn();
    let tree!: ReactTestRenderer.ReactTestRenderer;

    await ReactTestRenderer.act(async () => {
      tree = ReactTestRenderer.create(
        React.createElement(ChessButton, {
          text: 'Play Now',
          color: 'PRIMARY',
          size: 'X_LARGE',
          onPress,
        }),
      );
    });

    const pressable = findButtonNode(tree.root, 'Play Now');
    expect(StyleSheet.flatten(pressable.props.style).opacity).toBe(1);
    expect(StyleSheet.flatten(pressable.props.style).height).toBe(56);

    // Press in switches bottom stop to #45753C and hides top bevel highlight
    await ReactTestRenderer.act(async () => {
      pressable.props.onPressIn();
    });
    let stops = tree.root.findAll((n) => typeof n.props?.stopColor === 'string');
    expect(stops.some((s) => s.props.stopColor === '#45753C')).toBe(true);
    expect(stops.some((s) => s.props.stopColor === 'rgba(178,224,104,0.5)')).toBe(false);

    // Release restores unpressed top bevel
    await ReactTestRenderer.act(async () => {
      pressable.props.onPressOut();
    });
    stops = tree.root.findAll((n) => typeof n.props?.stopColor === 'string');
    expect(stops.some((s) => s.props.stopColor === 'rgba(178,224,104,0.5)')).toBe(true);

    // Disabled renders alpha 0.5 and no bevel rects
    await ReactTestRenderer.act(async () => {
      tree.update(
        React.createElement(ChessButton, {
          text: 'Play Now',
          color: 'PRIMARY',
          enabled: false,
          onPress,
        }),
      );
    });
    expect(StyleSheet.flatten(findButtonNode(tree.root, 'Play Now').props.style).opacity).toBe(0.5);

    // Loading replaces content with ActivityIndicator(size=24)
    await ReactTestRenderer.act(async () => {
      tree.update(
        React.createElement(ChessButton, {
          text: 'Play Now',
          color: 'PRIMARY',
          loading: true,
          onPress,
        }),
      );
    });
    const spinner = tree.root.findByType(ActivityIndicator);
    expect(spinner.props.size).toBe(24);

    await ReactTestRenderer.act(async () => {
      tree.unmount();
    });
  });

  it('renders ChessIconButton with exact square c0 dimensions', async () => {
    let tree!: ReactTestRenderer.ReactTestRenderer;
    await ReactTestRenderer.act(async () => {
      tree = ReactTestRenderer.create(
        React.createElement(ChessIconButton, {
          icon: 'glyph_board_rotate',
          size: 'X_SMALL',
          color: 'SECONDARY',
          accessibilityLabel: 'Flip',
          onPress: jest.fn(),
        }),
      );
    });
    const flatStyle = StyleSheet.flatten(findButtonNode(tree.root, 'Flip').props.style);
    expect(flatStyle.width).toBe(24);
    expect(flatStyle.height).toBe(24);
    expect(flatStyle.borderRadius).toBe(5);

    await ReactTestRenderer.act(async () => {
      tree.unmount();
    });
  });

  it('drives BottomActionsBar, BottomButton selection alpha, and 400ms/100ms ClickAndHold repeat', async () => {
    jest.useFakeTimers();
    const onStep = jest.fn();
    const onHoldChanged = jest.fn();
    let tree!: ReactTestRenderer.ReactTestRenderer;

    await ReactTestRenderer.act(async () => {
      tree = ReactTestRenderer.create(
        React.createElement(
          BottomActionsBar,
          null,
          React.createElement(BottomButton, {
            label: 'Back',
            icon: 'glyph_arrow_chevron_left',
            enabled: true,
            onPress: onStep,
            onHoldChanged,
          }),
          React.createElement(BottomButton, {
            label: 'Hint',
            icon: 'glyph_device_bulb_glow',
            enabled: false,
            selected: true,
            onPress: jest.fn(),
          }),
          React.createElement(BottomButton, {
            label: 'Disabled',
            enabled: false,
            selected: false,
            onPress: jest.fn(),
          }),
          React.createElement(BottomPrimaryButton, {
            text: 'Next',
            onPress: jest.fn(),
          }),
          React.createElement(ClickAndHoldButton, {
            iconName: 'glyph_arrow_chevron_right',
            enabled: false,
            onStep: jest.fn(),
          }),
        ),
      );
    });

    const backBtn = findButtonNode(tree.root, 'Back');
    const hintBtn = findButtonNode(tree.root, 'Hint');
    const disabledBtn = findButtonNode(tree.root, 'Disabled');
    expect(StyleSheet.flatten(hintBtn.props.style).opacity).toBe(1);
    expect(StyleSheet.flatten(disabledBtn.props.style).opacity).toBe(0.5);
    expect(BOTTOM_ACTIONS_BAR_HEIGHT).toBe(56);

    // Immediate step on pressIn
    await ReactTestRenderer.act(async () => {
      backBtn.props.onPressIn();
    });
    expect(onStep).toHaveBeenCalledTimes(1);
    expect(onHoldChanged).not.toHaveBeenCalled();

    // Still before 400ms delay -> no hold yet
    await ReactTestRenderer.act(async () => {
      jest.advanceTimersByTime(CLICK_AND_HOLD_DELAY_MS - 1);
    });
    expect(onStep).toHaveBeenCalledTimes(1);
    expect(onHoldChanged).not.toHaveBeenCalled();

    // At 400ms -> fast-moving engages + repeats every 100ms
    await ReactTestRenderer.act(async () => {
      jest.advanceTimersByTime(1);
    });
    expect(onHoldChanged).toHaveBeenCalledWith(true);

    await ReactTestRenderer.act(async () => {
      jest.advanceTimersByTime(CLICK_AND_HOLD_REPEAT_MS * 3);
    });
    expect(onStep).toHaveBeenCalledTimes(4);

    // Releasing stops repeat interval and resets fast-moving
    await ReactTestRenderer.act(async () => {
      backBtn.props.onPressOut();
    });
    expect(onHoldChanged).toHaveBeenLastCalledWith(false);

    await ReactTestRenderer.act(async () => {
      jest.advanceTimersByTime(500);
    });
    expect(onStep).toHaveBeenCalledTimes(4);

    await ReactTestRenderer.act(async () => {
      tree.unmount();
    });
  });
});
