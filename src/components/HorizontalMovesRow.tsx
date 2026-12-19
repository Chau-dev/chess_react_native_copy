import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  LayoutChangeEvent,
  NativeScrollEvent,
  NativeSyntheticEvent,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { SvgDrawableName } from '../assets/svgDrawables';
import { ChessColors, ChessFonts, PaletteDarkTokens, classificationSvgName } from '../theme/ChessTheme';
import { MoveQuality, MoveRecord, Side } from '../types/chess';
import {
  BOTTOM_ACTION_RIPPLE_RADIUS,
  useClickAndHold,
} from './BottomActionsBar';
import { SvgDrawable } from './SvgDrawable';

export type HorizontalMoveItem =
  | { kind: 'StartAction' }
  | { kind: 'MoveNumber'; numberText: string }
  | { kind: 'MoveEntry'; ply: number; san: string; quality: MoveQuality | null };

export function buildMoveEntriesFromSans(
  sans: string[],
  startTurn: Side = 'WHITE',
  startFullMoveNumber = 1,
  qualities: (MoveQuality | null)[] = [],
): HorizontalMoveItem[] {
  if (sans.length === 0) return [];
  const items: HorizontalMoveItem[] = [{ kind: 'StartAction' }];
  let whiteToMove = startTurn === 'WHITE';
  let moveNum = Math.max(1, startFullMoveNumber);

  if (!whiteToMove) {
    items.push({ kind: 'MoveNumber', numberText: `${moveNum}...` });
  }

  sans.forEach((san, index) => {
    const ply = index + 1;
    if (whiteToMove) {
      items.push({ kind: 'MoveNumber', numberText: `${moveNum}.` });
    }
    items.push({
      kind: 'MoveEntry',
      ply,
      san,
      quality: qualities[index] ?? null,
    });
    if (!whiteToMove) {
      moveNum++;
    }
    whiteToMove = !whiteToMove;
  });

  return items;
}

export function buildHorizontalMoveEntries(
  moves: MoveRecord[],
  startTurn: Side = 'WHITE',
  startFullMoveNumber = 1,
): HorizontalMoveItem[] {
  return buildMoveEntriesFromSans(
    moves.map((m) => m.san),
    startTurn,
    startFullMoveNumber,
    moves.map((m) => m.quality ?? null),
  );
}

export interface ItemLayoutRange {
  x: number;
  width: number;
}

export const MoveStripCenterMath = {
  calculateScrollTargetX(itemX: number, itemWidth: number, viewportWidth: number): number {
    if (viewportWidth <= 0) return Math.max(0, itemX);
    return Math.max(0, itemX + itemWidth / 2 - viewportWidth / 2);
  },

  findCenteredEntryPly(
    items: HorizontalMoveItem[],
    layouts: Record<number, ItemLayoutRange>,
    contentOffsetX: number,
    viewportWidth: number,
  ): number | null {
    if (viewportWidth <= 0 || items.length === 0) return null;
    const centerX = contentOffsetX + viewportWidth / 2;

    // O(log N) binary search over monotonically left-to-right laid-out items
    let lo = 0;
    let hi = items.length - 1;
    let sparse = false;

    while (lo <= hi) {
      const mid = (lo + hi) >> 1;
      const range = layouts[mid];
      if (!range) {
        sparse = true;
        break;
      }
      if (centerX < range.x) {
        hi = mid - 1;
      } else if (centerX > range.x + range.width) {
        lo = mid + 1;
      } else {
        const hit = items[mid];
        if (hit.kind !== 'MoveNumber') {
          return hit.kind === 'StartAction' ? 0 : hit.ply;
        }
        // Hit a non-selectable MoveNumber; nearest selectable is immediately left or right
        lo = mid;
        hi = mid;
        break;
      }
    }

    if (!sparse) {
      let bestPly: number | null = null;
      let bestDist = Number.POSITIVE_INFINITY;

      // Scan at most 3 indices outward on each side of the binary-search landing spot
      for (let i = Math.max(0, hi - 2); i <= Math.min(items.length - 1, lo + 2); i++) {
        const item = items[i];
        if (item.kind === 'MoveNumber') continue;
        const range = layouts[i];
        if (!range) {
          sparse = true;
          break;
        }
        const ply = item.kind === 'StartAction' ? 0 : item.ply;
        if (centerX >= range.x && centerX <= range.x + range.width) {
          return ply;
        }
        const dist = Math.abs(range.x + range.width / 2 - centerX);
        if (dist < bestDist) {
          bestDist = dist;
          bestPly = ply;
        }
      }
      if (!sparse && bestPly != null) {
        return bestPly;
      }
    }

    // Fallback linear scan only when layouts are partially unmeasured
    let bestPly: number | null = null;
    let bestDist = Number.POSITIVE_INFINITY;
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (item.kind === 'MoveNumber') continue;
      const range = layouts[i];
      if (!range) continue;
      const ply = item.kind === 'StartAction' ? 0 : item.ply;
      if (centerX >= range.x && centerX <= range.x + range.width) {
        return ply;
      }
      const dist = Math.abs(range.x + range.width / 2 - centerX);
      if (dist < bestDist) {
        bestDist = dist;
        bestPly = ply;
      }
    }
    return bestPly;
  },
};

interface ClickAndHoldButtonProps {
  iconName: SvgDrawableName;
  enabled: boolean;
  onStep: () => void;
  onHoldChanged?: (holding: boolean) => void;
  size?: number;
  tintColor?: string;
}

/**
 * Exact translation of com.chess.palette.components.moves.e chevron step control
 * using ClickAndHoldModifierKt (24dp icon inside 12dp horizontal padding -> 48x48dp hit target,
 * transparent bg with circular press halo, 0.5 disabled opacity, 400ms OS hold delay + 100ms repeat).
 */
export const ClickAndHoldButton: React.FC<ClickAndHoldButtonProps> = ({
  iconName,
  enabled,
  onStep,
  onHoldChanged,
  size = 24,
  tintColor = PaletteDarkTokens.iconDefault,
}) => {
  const [pressed, setPressed] = useState(false);
  const { handlePressIn, handlePressOut } = useClickAndHold({
    enabled,
    onStep,
    onHoldChanged,
  });

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !enabled }}
      disabled={!enabled}
      android_ripple={
        enabled
          ? {
              color: 'rgba(255,255,255,0.14)',
              borderless: true,
              radius: BOTTOM_ACTION_RIPPLE_RADIUS,
            }
          : undefined
      }
      onPressIn={() => {
        if (!enabled) return;
        setPressed(true);
        handlePressIn();
      }}
      onPressOut={() => {
        setPressed(false);
        handlePressOut();
      }}
      style={[styles.holdBtn, { opacity: enabled ? 1 : 0.5 }]}>
      {pressed && enabled && <View pointerEvents="none" style={styles.holdHalo} />}
      <SvgDrawable name={iconName} width={size} tintColor={tintColor} />
    </Pressable>
  );
};

interface HorizontalMovesRowProps {
  moves: MoveRecord[];
  currentPly: number;
  startTurn?: Side;
  startFullMoveNumber?: number;
  enabled?: boolean;
  showNavigationButtons?: boolean;
  onSelectPly: (ply: number) => void;
  onFastMovingChanged?: (fastMoving: boolean) => void;
}

const MIN_CHIP_WIDTH = 48;

interface MoveChipRowProps {
  item: HorizontalMoveItem;
  index: number;
  isSelected: boolean;
  enabled: boolean;
  onMeasure: (index: number, x: number, width: number) => void;
  onPressPly: (ply: number) => void;
}

const MoveChipRow = React.memo<MoveChipRowProps>(
  ({ item, index, isSelected, enabled, onMeasure, onPressPly }) => {
    const handleLayout = useCallback(
      (e: LayoutChangeEvent) => {
        onMeasure(index, e.nativeEvent.layout.x, e.nativeEvent.layout.width);
      },
      [index, onMeasure],
    );

    const targetPly = item.kind === 'StartAction' ? 0 : item.kind === 'MoveEntry' ? item.ply : -1;
    const handlePress = useCallback(() => {
      if (enabled && targetPly >= 0) {
        onPressPly(targetPly);
      }
    }, [enabled, targetPly, onPressPly]);

    if (item.kind === 'MoveNumber') {
      return (
        <View onLayout={handleLayout} style={styles.numberWrap}>
          <Text style={styles.moveNumberText}>{item.numberText}</Text>
        </View>
      );
    }

    if (item.kind === 'StartAction') {
      return (
        <Pressable
          onLayout={handleLayout}
          onPress={handlePress}
          style={[styles.chip, isSelected && styles.chipActive]}>
          <Text style={[styles.chipText, isSelected && styles.chipTextActive]}>Start</Text>
        </Pressable>
      );
    }

    return (
      <Pressable
        onLayout={handleLayout}
        onPress={handlePress}
        style={[styles.chip, isSelected && styles.chipActive]}>
        {item.quality && (
          <View style={styles.badgeSpacer}>
            <SvgDrawable name={classificationSvgName(item.quality)} width={13} />
          </View>
        )}
        <Text style={[styles.chipText, isSelected && styles.chipTextActive]}>{item.san}</Text>
      </Pressable>
    );
  },
);

const FadeEdges = React.memo(() => (
  <>
    <View pointerEvents="none" style={styles.fadeLeft}>
      <Svg width={20} height={40}>
        <Defs>
          <LinearGradient id="h_fade_l" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0%" stopColor={ChessColors.BgOpaque} stopOpacity="1" />
            <Stop offset="100%" stopColor={ChessColors.BgOpaque} stopOpacity="0" />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={20} height={40} fill="url(#h_fade_l)" />
      </Svg>
    </View>

    <View pointerEvents="none" style={styles.fadeRight}>
      <Svg width={20} height={40}>
        <Defs>
          <LinearGradient id="h_fade_r" x1="0" y1="0" x2="1" y2="0">
            <Stop offset="0%" stopColor={ChessColors.BgOpaque} stopOpacity="0" />
            <Stop offset="100%" stopColor={ChessColors.BgOpaque} stopOpacity="1" />
          </LinearGradient>
        </Defs>
        <Rect x={0} y={0} width={20} height={40} fill="url(#h_fade_r)" />
      </Svg>
    </View>
  </>
));

export const HorizontalMovesRow: React.FC<HorizontalMovesRowProps> = ({
  moves,
  currentPly,
  startTurn = 'WHITE',
  startFullMoveNumber = 1,
  enabled = true,
  showNavigationButtons = false,
  onSelectPly,
  onFastMovingChanged,
}) => {
  const scrollRef = useRef<React.ComponentRef<typeof ScrollView>>(null);
  const layoutsRef = useRef<Record<number, ItemLayoutRange>>({});
  const scrollPhaseRef = useRef<'idle' | 'dragging' | 'settling_drag' | 'programmatic'>('idle');
  const programmaticAnimatingRef = useRef(false);
  const momentumStartedRef = useRef(false);
  const programmaticTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const dragSettleTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const autoScrollTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const scrollRafRef = useRef<number | null>(null);
  const lastAutoScrollAtRef = useRef(0);
  const lastEmittedPlyRef = useRef(currentPly);
  const lastContentOffsetXRef = useRef(0);
  const targetAutoScrollXRef = useRef(-1);
  const [viewportWidth, setViewportWidth] = useState(0);

  const items = useMemo(
    () => buildHorizontalMoveEntries(moves, startTurn, startFullMoveNumber),
    [moves, startTurn, startFullMoveNumber],
  );

  const plyToIndexMap = useMemo(() => {
    const map = new Map<number, number>();
    for (let i = 0; i < items.length; i++) {
      const it = items[i];
      if (it.kind === 'StartAction') map.set(0, i);
      else if (it.kind === 'MoveEntry') map.set(it.ply, i);
    }
    return map;
  }, [items]);

  const activeIndex = plyToIndexMap.get(currentPly) ?? -1;

  // Latest refs so timers and native scroll callbacks never read stale closures
  const itemsRef = useRef(items);
  itemsRef.current = items;
  const plyToIndexMapRef = useRef(plyToIndexMap);
  plyToIndexMapRef.current = plyToIndexMap;
  const activeIndexRef = useRef(activeIndex);
  activeIndexRef.current = activeIndex;
  const currentPlyRef = useRef(currentPly);
  currentPlyRef.current = currentPly;
  const viewportWidthRef = useRef(viewportWidth);
  viewportWidthRef.current = viewportWidth;
  const onSelectPlyRef = useRef(onSelectPly);
  onSelectPlyRef.current = onSelectPly;
  const onFastMovingChangedRef = useRef(onFastMovingChanged);
  onFastMovingChangedRef.current = onFastMovingChanged;

  // Prune stale layout entries if game resets/shrinks
  useEffect(() => {
    const map = layoutsRef.current;
    for (const k of Object.keys(map)) {
      if (Number(k) >= items.length) {
        delete map[Number(k)];
      }
    }
  }, [items.length]);

  const clearAllScrollTimers = useCallback(() => {
    if (programmaticTimerRef.current) {
      clearTimeout(programmaticTimerRef.current);
      programmaticTimerRef.current = null;
    }
    if (dragSettleTimerRef.current) {
      clearTimeout(dragSettleTimerRef.current);
      dragSettleTimerRef.current = null;
    }
    if (autoScrollTimerRef.current) {
      clearTimeout(autoScrollTimerRef.current);
      autoScrollTimerRef.current = null;
    }
    if (scrollRafRef.current != null) {
      cancelAnimationFrame(scrollRafRef.current);
      scrollRafRef.current = null;
    }
  }, []);

  const scrollToIndexSafe = useCallback((idx: number, wantAnimated: boolean) => {
    const vw = viewportWidthRef.current;
    if (idx < 0 || vw <= 0) return;
    const range = layoutsRef.current[idx];
    if (!range) return;

    const targetX = MoveStripCenterMath.calculateScrollTargetX(range.x, range.width, vw);
    if (programmaticTimerRef.current) {
      clearTimeout(programmaticTimerRef.current);
      programmaticTimerRef.current = null;
    }

    // Never issue animated:false while an Android defaultFlingAnimator is active, because
    // ReactHorizontalScrollView.scrollTo() does not cancel running ValueAnimators whereas
    // animated:true (startFlingAnimator) always cancels the prior animator before retargeting.
    const useAnimated = wantAnimated || programmaticAnimatingRef.current;

    targetAutoScrollXRef.current = targetX;
    scrollPhaseRef.current = 'programmatic';
    programmaticAnimatingRef.current = useAnimated;
    scrollRef.current?.scrollTo({ x: targetX, animated: useAnimated });

    programmaticTimerRef.current = setTimeout(() => {
      programmaticAnimatingRef.current = false;
      if (scrollPhaseRef.current === 'programmatic') {
        scrollPhaseRef.current = 'idle';
      }
      programmaticTimerRef.current = null;
    }, useAnimated ? 340 : 40);
  }, []);

  const finishUserScroll = useCallback(() => {
    if (dragSettleTimerRef.current) {
      clearTimeout(dragSettleTimerRef.current);
      dragSettleTimerRef.current = null;
    }
    if (scrollRafRef.current != null) {
      cancelAnimationFrame(scrollRafRef.current);
      scrollRafRef.current = null;
    }
    momentumStartedRef.current = false;
    if (scrollPhaseRef.current !== 'dragging' && scrollPhaseRef.current !== 'settling_drag') {
      return;
    }
    scrollPhaseRef.current = 'idle';
    onFastMovingChangedRef.current?.(false);

    const vw = viewportWidthRef.current;
    const settledPly = MoveStripCenterMath.findCenteredEntryPly(
      itemsRef.current,
      layoutsRef.current,
      lastContentOffsetXRef.current,
      vw,
    );
    const finalPly = settledPly ?? currentPlyRef.current;
    if (settledPly != null && settledPly !== currentPlyRef.current) {
      lastEmittedPlyRef.current = settledPly;
      onSelectPlyRef.current(settledPly);
    }

    const targetIdx = plyToIndexMapRef.current.get(finalPly) ?? -1;
    if (targetIdx >= 0) {
      scrollToIndexSafe(targetIdx, true);
    }
  }, [scrollToIndexSafe]);

  useEffect(() => {
    if (scrollPhaseRef.current === 'dragging' || scrollPhaseRef.current === 'settling_drag') {
      // If currentPly changed externally (e.g. < / > button tap or new live move) while
      // lingering in a drag/momentum settle, break out immediately so the reticle stays synced.
      if (currentPly !== lastEmittedPlyRef.current) {
        if (dragSettleTimerRef.current) {
          clearTimeout(dragSettleTimerRef.current);
          dragSettleTimerRef.current = null;
        }
        scrollPhaseRef.current = 'idle';
        onFastMovingChangedRef.current?.(false);
        lastEmittedPlyRef.current = currentPly;
      } else {
        return;
      }
    } else {
      lastEmittedPlyRef.current = currentPly;
    }

    if (activeIndex < 0 || viewportWidth <= 0) return;

    const now = Date.now();
    const rapid = now - lastAutoScrollAtRef.current < 150;
    lastAutoScrollAtRef.current = now;

    if (autoScrollTimerRef.current) {
      clearTimeout(autoScrollTimerRef.current);
      autoScrollTimerRef.current = null;
    }

    if (rapid) {
      scrollToIndexSafe(activeIndex, false);
      return;
    }

    autoScrollTimerRef.current = setTimeout(() => {
      autoScrollTimerRef.current = null;
      if (scrollPhaseRef.current !== 'dragging' && scrollPhaseRef.current !== 'settling_drag') {
        scrollToIndexSafe(activeIndexRef.current, true);
      }
    }, 16);

    return () => {
      if (autoScrollTimerRef.current) {
        clearTimeout(autoScrollTimerRef.current);
        autoScrollTimerRef.current = null;
      }
    };
  }, [activeIndex, items.length, viewportWidth, currentPly, scrollToIndexSafe]);

  useEffect(() => clearAllScrollTimers, [clearAllScrollTimers]);

  const handleViewportLayout = useCallback((e: LayoutChangeEvent) => {
    const w = e.nativeEvent.layout.width;
    setViewportWidth((prev) => (Math.abs(prev - w) > 0.5 ? w : prev));
  }, []);

  const handleMeasureItem = useCallback(
    (idx: number, x: number, width: number) => {
      layoutsRef.current[idx] = { x, width };
      const vw = viewportWidthRef.current;
      if (
        idx === activeIndexRef.current &&
        vw > 0 &&
        autoScrollTimerRef.current === null &&
        (scrollPhaseRef.current === 'idle' || scrollPhaseRef.current === 'programmatic')
      ) {
        const expectedX = MoveStripCenterMath.calculateScrollTargetX(x, width, vw);
        if (Math.abs(expectedX - targetAutoScrollXRef.current) > 1) {
          scrollToIndexSafe(idx, true);
        }
      }
    },
    [scrollToIndexSafe],
  );

  const handlePressChip = useCallback(
    (ply: number) => {
      if (!enabled) return;
      clearAllScrollTimers();
      scrollPhaseRef.current = 'idle';
      onFastMovingChangedRef.current?.(false);
      lastEmittedPlyRef.current = ply;
      if (ply !== currentPlyRef.current) {
        onSelectPlyRef.current(ply);
      } else {
        const idx = plyToIndexMapRef.current.get(ply) ?? -1;
        if (idx >= 0) {
          scrollToIndexSafe(idx, true);
        }
      }
    },
    [enabled, clearAllScrollTimers, scrollToIndexSafe],
  );

  const handleScrollBeginDrag = useCallback(() => {
    if (!enabled) return;
    clearAllScrollTimers();
    momentumStartedRef.current = false;
    programmaticAnimatingRef.current = false;
    scrollPhaseRef.current = 'dragging';
    onFastMovingChangedRef.current?.(true);
  }, [enabled, clearAllScrollTimers]);

  const emitCenteredPlyFromLatestOffset = useCallback(() => {
    scrollRafRef.current = null;
    if (scrollPhaseRef.current !== 'dragging' && scrollPhaseRef.current !== 'settling_drag') {
      return;
    }
    const foundPly = MoveStripCenterMath.findCenteredEntryPly(
      itemsRef.current,
      layoutsRef.current,
      lastContentOffsetXRef.current,
      viewportWidthRef.current,
    );
    if (foundPly != null && foundPly !== lastEmittedPlyRef.current) {
      lastEmittedPlyRef.current = foundPly;
      onSelectPlyRef.current(foundPly);
    }
  }, []);

  const handleScroll = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const ox = e.nativeEvent.contentOffset.x;
      lastContentOffsetXRef.current = ox;
      if (!enabled) return;

      if (scrollPhaseRef.current === 'settling_drag' && momentumStartedRef.current) {
        // Generous 320ms silence watchdog while momentum coasts naturally without braking flings
        if (dragSettleTimerRef.current) clearTimeout(dragSettleTimerRef.current);
        dragSettleTimerRef.current = setTimeout(finishUserScroll, 320);
      }

      if (scrollPhaseRef.current !== 'dragging' && scrollPhaseRef.current !== 'settling_drag') {
        return;
      }

      // Coalesce at most one JS board update per frame so native scroll tracks fingers smoothly
      if (scrollRafRef.current == null) {
        scrollRafRef.current = requestAnimationFrame(emitCenteredPlyFromLatestOffset);
      }
    },
    [enabled, finishUserScroll, emitCenteredPlyFromLatestOffset],
  );

  const handleScrollEndDrag = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      lastContentOffsetXRef.current = e.nativeEvent.contentOffset.x;
      if (scrollPhaseRef.current !== 'dragging') return;
      scrollPhaseRef.current = 'settling_drag';
      momentumStartedRef.current = false;
      if (dragSettleTimerRef.current) clearTimeout(dragSettleTimerRef.current);
      const vx = Math.abs(e.nativeEvent.velocity?.x ?? 0);
      // Fallback only if Android never dispatches onMomentumScrollBegin/End
      dragSettleTimerRef.current = setTimeout(finishUserScroll, vx < 0.05 ? 65 : 160);
    },
    [finishUserScroll],
  );

  const handleMomentumScrollBegin = useCallback(() => {
    if (scrollPhaseRef.current === 'settling_drag') {
      momentumStartedRef.current = true;
      // Cancel initial short fallback so native OverScroller coasts completely freely
      if (dragSettleTimerRef.current) {
        clearTimeout(dragSettleTimerRef.current);
        dragSettleTimerRef.current = null;
      }
    }
  }, []);

  const handleMomentumScrollEnd = useCallback(
    (e: NativeSyntheticEvent<NativeScrollEvent>) => {
      const ox = e.nativeEvent.contentOffset.x;
      lastContentOffsetXRef.current = ox;
      if (scrollPhaseRef.current === 'settling_drag') {
        finishUserScroll();
      } else if (scrollPhaseRef.current === 'programmatic') {
        // Ignore cancellation callbacks from a superseded animator targeting a different X
        if (
          targetAutoScrollXRef.current < 0 ||
          Math.abs(ox - targetAutoScrollXRef.current) <= 2
        ) {
          programmaticAnimatingRef.current = false;
          scrollPhaseRef.current = 'idle';
          if (programmaticTimerRef.current) {
            clearTimeout(programmaticTimerRef.current);
            programmaticTimerRef.current = null;
          }
        }
      }
    },
    [finishUserScroll],
  );

  if (items.length === 0) {
    return (
      <View style={[styles.container, { opacity: enabled ? 1 : 0.3 }]}>
        <Text style={styles.emptyText}>No moves played yet</Text>
      </View>
    );
  }

  const sidePadding = Math.max(20, (viewportWidth - MIN_CHIP_WIDTH) / 2);

  const stripContent = (
    <View
      onLayout={handleViewportLayout}
      pointerEvents={enabled ? 'auto' : 'none'}
      style={[
        styles.container,
        showNavigationButtons ? styles.stripFlex : null,
        { opacity: enabled ? 1 : 0.3 },
      ]}>
      <ScrollView
        ref={scrollRef}
        horizontal
        decelerationRate={0.992}
        overScrollMode="never"
        showsHorizontalScrollIndicator={false}
        scrollEventThrottle={16}
        scrollEnabled={enabled}
        onScrollBeginDrag={handleScrollBeginDrag}
        onScroll={handleScroll}
        onScrollEndDrag={handleScrollEndDrag}
        onMomentumScrollBegin={handleMomentumScrollBegin}
        onMomentumScrollEnd={handleMomentumScrollEnd}
        contentContainerStyle={[
          styles.scrollContent,
          { paddingHorizontal: sidePadding },
        ]}>
        {items.map((item, idx) => {
          const isSelected =
            item.kind === 'StartAction'
              ? currentPly === 0
              : item.kind === 'MoveEntry' && item.ply === currentPly;
          const key =
            item.kind === 'MoveNumber'
              ? `num_${idx}`
              : item.kind === 'StartAction'
              ? 'start'
              : `ply_${item.ply}`;
          return (
            <MoveChipRow
              key={key}
              item={item}
              index={idx}
              isSelected={isSelected}
              enabled={enabled}
              onMeasure={handleMeasureItem}
              onPressPly={handlePressChip}
            />
          );
        })}
      </ScrollView>

      <FadeEdges />
    </View>
  );

  if (!showNavigationButtons) {
    return stripContent;
  }

  return (
    <View style={styles.rowWithNav}>
      <ClickAndHoldButton
        iconName="glyph_arrow_chevron_left"
        enabled={enabled && currentPly > 0}
        onStep={() => onSelectPlyRef.current(Math.max(0, currentPlyRef.current - 1))}
        onHoldChanged={onFastMovingChanged}
      />
      {stripContent}
      <ClickAndHoldButton
        iconName="glyph_arrow_chevron_right"
        enabled={enabled && currentPly < moves.length}
        onStep={() => onSelectPlyRef.current(Math.min(moves.length, currentPlyRef.current + 1))}
        onHoldChanged={onFastMovingChanged}
      />
    </View>
  );
};

const styles = StyleSheet.create({
  container: {
    height: 40,
    backgroundColor: ChessColors.BgOpaque,
    borderRadius: 8,
    justifyContent: 'center',
    overflow: 'hidden',
  },
  scrollContent: {
    alignItems: 'center',
    height: 40,
  },
  numberWrap: {
    paddingHorizontal: 3,
    justifyContent: 'center',
    height: 28,
  },
  moveNumberText: {
    color: ChessColors.TextMuted,
    fontFamily: ChessFonts.semibold,
    fontSize: 12,
  },
  chip: {
    minWidth: MIN_CHIP_WIDTH,
    height: 28,
    paddingHorizontal: 8,
    marginHorizontal: 2,
    borderRadius: 6,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  chipActive: {
    backgroundColor: ChessColors.BgElevated,
  },
  chipText: {
    color: ChessColors.TextSecondary,
    fontFamily: ChessFonts.bold,
    fontSize: 12,
  },
  chipTextActive: {
    color: '#FFFFFF',
  },
  badgeSpacer: {
    marginRight: 4,
  },
  emptyText: {
    color: ChessColors.TextMuted,
    fontFamily: ChessFonts.medium,
    fontSize: 12,
    textAlign: 'center',
  },
  fadeLeft: {
    position: 'absolute',
    left: 0,
    top: 0,
    bottom: 0,
    width: 20,
  },
  fadeRight: {
    position: 'absolute',
    right: 0,
    top: 0,
    bottom: 0,
    width: 20,
  },
  rowWithNav: {
    flexDirection: 'row',
    alignItems: 'center',
    height: 48,
  },
  stripFlex: {
    flex: 1,
    height: 48,
  },
  holdBtn: {
    height: 48,
    minWidth: 48,
    paddingHorizontal: 12,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  holdHalo: {
    position: 'absolute',
    width: 48,
    height: 48,
    borderRadius: 24,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
});
