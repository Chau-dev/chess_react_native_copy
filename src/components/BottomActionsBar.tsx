import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import { SvgDrawableName } from '../assets/svgDrawables';
import { ChessFonts, PaletteDarkTokens } from '../theme/ChessTheme';
import {
  ChessButton,
  ChessButtonColorKey,
  ChessIconButton,
} from './ChessButton';
import { SvgDrawable } from './SvgDrawable';

/**
 * Exact constants from com.chess.palette.components.u, tokens.a, tokens.l & ClickAndHoldModifierKt.
 */
export const BOTTOM_ACTIONS_BAR_HEIGHT = 56;
export const BOTTOM_ACTION_MAX_WIDTH = 240;
export const BOTTOM_ACTION_RIPPLE_RADIUS = 31; // 56 / 2 * 1.1 = 30.8dp
export const BOTTOM_ACTION_ICON_SIZE = 24;
export const CLICK_AND_HOLD_DELAY_MS = 400; // AOSP ViewConfiguration.getLongPressTimeout()
export const CLICK_AND_HOLD_REPEAT_MS = 100; // ClickAndHoldModifierKt.a repeatIntervalMs

export interface ClickAndHoldOptions {
  enabled: boolean;
  onStep: () => void;
  onHoldChanged?: (holding: boolean) => void;
  longPressDelayMs?: number;
  repeatIntervalMs?: number;
}

/**
 * Exact React Native port of com.chess.palette.components.modifiers.ClickAndHoldModifierKt:
 * - Immediate onStep() on press-in
 * - After OS long-press timeout, invokes onHoldChanged(true) and repeats every 100ms
 * - Cancels repeat timer & invokes onHoldChanged(false) on release/cancel/disable/unmount
 */
export function useClickAndHold({
  enabled,
  onStep,
  onHoldChanged,
  longPressDelayMs = CLICK_AND_HOLD_DELAY_MS,
  repeatIntervalMs = CLICK_AND_HOLD_REPEAT_MS,
}: ClickAndHoldOptions) {
  const holdDelayTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const repeatTimer = useRef<ReturnType<typeof setInterval> | null>(null);
  const isPressedRef = useRef(false);
  const isHoldingRef = useRef(false);

  const onStepRef = useRef(onStep);
  const onHoldChangedRef = useRef(onHoldChanged);
  onStepRef.current = onStep;
  onHoldChangedRef.current = onHoldChanged;

  const stop = useCallback((notifyEnd = true) => {
    if (holdDelayTimer.current) {
      clearTimeout(holdDelayTimer.current);
      holdDelayTimer.current = null;
    }
    if (repeatTimer.current) {
      clearInterval(repeatTimer.current);
      repeatTimer.current = null;
    }
    const wasPressed = isPressedRef.current || isHoldingRef.current;
    isPressedRef.current = false;
    isHoldingRef.current = false;
    if (notifyEnd && wasPressed) {
      onHoldChangedRef.current?.(false);
    }
  }, []);

  useEffect(() => {
    if (!enabled) {
      stop(true);
    }
  }, [enabled, stop]);

  useEffect(() => () => stop(true), [stop]);

  const handlePressIn = useCallback(() => {
    if (!enabled) return;
    stop(false);
    isPressedRef.current = true;
    onStepRef.current();
    holdDelayTimer.current = setTimeout(() => {
      if (!isPressedRef.current) return;
      isHoldingRef.current = true;
      onHoldChangedRef.current?.(true);
      repeatTimer.current = setInterval(() => {
        onStepRef.current();
      }, repeatIntervalMs);
    }, longPressDelayMs);
  }, [enabled, longPressDelayMs, repeatIntervalMs, stop]);

  const handlePressOut = useCallback(() => {
    stop(true);
  }, [stop]);

  return {
    handlePressIn,
    handlePressOut,
    stop,
  };
}

export interface BottomActionsBarProps {
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

/**
 * Exact translation of com.chess.palette.components.u (BottomActionsBar, height = 56dp).
 */
export const BottomActionsBar: React.FC<BottomActionsBarProps> = ({ children, style }) => (
  <View style={[styles.bar, style]}>{children}</View>
);

export interface BottomButtonProps {
  label: string;
  icon?: SvgDrawableName;
  enabled?: boolean;
  selected?: boolean;
  showLabel?: boolean;
  tintIcon?: boolean;
  tintColorOverride?: string;
  horizontal?: boolean;
  onPress: () => void;
  onHoldChanged?: (holding: boolean) => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * Exact translation of com.chess.palette.components.u.f & u.g (BottomButton / SecondaryActionButton).
 */
export const BottomButton: React.FC<BottomButtonProps> = React.memo(
  ({
    label,
    icon,
    enabled = true,
    selected = false,
    showLabel = true,
    tintIcon = true,
    tintColorOverride,
    horizontal = false,
    onPress,
    onHoldChanged,
    style,
  }) => {
    const [pressed, setPressed] = useState(false);

    const { handlePressIn: startHold, handlePressOut: endHold } = useClickAndHold({
      enabled: enabled && onHoldChanged != null,
      onStep: onPress,
      onHoldChanged,
    });

    const effectiveAlpha = enabled || selected ? 1 : 0.5;
    const defaultTint = selected ? PaletteDarkTokens.iconBoldest : PaletteDarkTokens.iconDefault;
    const iconTint = tintColorOverride ?? defaultTint;
    const textTint =
      tintColorOverride ?? (selected ? PaletteDarkTokens.textBolder : PaletteDarkTokens.textSubtle);

    const onPressIn = () => {
      if (!enabled) return;
      setPressed(true);
      if (onHoldChanged) {
        startHold();
      }
    };

    const onPressOut = () => {
      setPressed(false);
      if (onHoldChanged) {
        endHold();
      }
    };

    return (
      <Pressable
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ disabled: !enabled, selected }}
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
        onPress={onHoldChanged ? undefined : onPress}
        onPressIn={onPressIn}
        onPressOut={onPressOut}
        style={[
          styles.actionSlot,
          { opacity: effectiveAlpha },
          style,
        ]}>
        {pressed && enabled && <View pointerEvents="none" style={styles.circularPressHalo} />}
        <View style={horizontal ? styles.horizontalContent : styles.verticalContent}>
          {icon && (
            <SvgDrawable
              name={icon}
              width={BOTTOM_ACTION_ICON_SIZE}
              tintColor={tintIcon ? iconTint : undefined}
            />
          )}
          {showLabel && (
            <Text
              numberOfLines={1}
              ellipsizeMode="tail"
              style={[
                styles.actionLabel,
                {
                  color: textTint,
                  fontSize: horizontal ? 14 : 12,
                  lineHeight: horizontal ? 20 : 16,
                },
              ]}>
              {label}
            </Text>
          )}
        </View>
      </Pressable>
    );
  },
);

export interface BottomCenterIconButtonProps {
  icon: SvgDrawableName;
  enabled?: boolean;
  onPress: () => void;
  accessibilityLabel?: string;
}

/**
 * Exact translation of com.chess.palette.components.u.e (center X_LARGE Primary IconButton).
 */
export const BottomCenterIconButton: React.FC<BottomCenterIconButtonProps> = ({
  icon,
  enabled = true,
  onPress,
  accessibilityLabel,
}) => (
  <View style={styles.centerIconSlot}>
    <ChessIconButton
      icon={icon}
      size="X_LARGE"
      color="PRIMARY"
      enabled={enabled}
      onPress={onPress}
      accessibilityLabel={accessibilityLabel}
    />
  </View>
);

export interface BottomPrimaryButtonProps {
  text: string;
  color?: ChessButtonColorKey;
  leadingIcon?: SvgDrawableName;
  tintLeadingIcon?: boolean;
  enabled?: boolean;
  loading?: boolean;
  onPress: () => void;
  style?: StyleProp<ViewStyle>;
}

/**
 * Exact translation of com.chess.palette.components.u.c & s.smali PrimaryAction inside BottomActionsBar.
 */
export const BottomPrimaryButton: React.FC<BottomPrimaryButtonProps> = ({
  text,
  color = 'PRIMARY',
  leadingIcon,
  tintLeadingIcon = true,
  enabled = true,
  loading = false,
  onPress,
  style,
}) => (
  <ChessButton
    text={text}
    color={color}
    size="X_LARGE"
    leadingIcon={leadingIcon}
    tintLeadingIcon={tintLeadingIcon}
    enabled={enabled}
    loading={loading}
    customHorizontalPadding={4}
    onPress={onPress}
    style={[styles.primarySlot, style]}
  />
);

const styles = StyleSheet.create({
  bar: {
    width: '100%',
    height: BOTTOM_ACTIONS_BAR_HEIGHT,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  actionSlot: {
    flex: 1,
    maxWidth: BOTTOM_ACTION_MAX_WIDTH,
    height: BOTTOM_ACTIONS_BAR_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
    position: 'relative',
  },
  circularPressHalo: {
    position: 'absolute',
    width: BOTTOM_ACTIONS_BAR_HEIGHT,
    height: BOTTOM_ACTIONS_BAR_HEIGHT,
    borderRadius: BOTTOM_ACTIONS_BAR_HEIGHT / 2,
    backgroundColor: 'rgba(255,255,255,0.12)',
  },
  verticalContent: {
    flexDirection: 'column',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 4,
  },
  horizontalContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    paddingHorizontal: 6,
  },
  actionLabel: {
    fontFamily: ChessFonts.bold,
    textAlign: 'center',
  },
  centerIconSlot: {
    flex: 1,
    maxWidth: BOTTOM_ACTION_MAX_WIDTH,
    height: BOTTOM_ACTIONS_BAR_HEIGHT,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primarySlot: {
    flex: 1.4,
    maxWidth: BOTTOM_ACTION_MAX_WIDTH,
  },
});
