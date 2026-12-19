import React, { useMemo, useState } from 'react';
import {
  ActivityIndicator,
  LayoutChangeEvent,
  Pressable,
  StyleProp,
  StyleSheet,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';
import { SvgDrawableName } from '../assets/svgDrawables';
import { ChessFonts, PaletteDarkTokens } from '../theme/ChessTheme';
import { SvgDrawable } from './SvgDrawable';

export interface ButtonColorStop {
  fraction: number;
  color: string;
}

export interface InnerShadowSpec {
  /** 1dp crisp inner highlight/shadow along top (+1dp) or bottom (-1dp) edge */
  crisp: string;
  /** 4dp blur inner glow/shadow with offset (0, +2dp) top or (0, -2dp) bottom */
  soft: string | null;
}

/**
 * Exact 8 values of com.chess.palette.core.style.ButtonColor.
 */
export type ChessButtonColorKey =
  | 'PRIMARY'
  | 'SECONDARY'
  | 'DANGER'
  | 'PREMIUM'
  | 'DANGER_SECONDARY'
  | 'GHOST'
  | 'GHOST_LINK'
  | 'STREAMING';

/**
 * Exact 5 values of com.chess.palette.core.style.ButtonSize.
 */
export type ChessButtonSizeKey = 'XX_LARGE' | 'X_LARGE' | 'LARGE' | 'MEDIUM' | 'SMALL';

/**
 * Exact 5 values of com.chess.palette.core.component.IconButtonSize.
 */
export type ChessIconButtonSizeKey = 'X_LARGE' | 'LARGE' | 'MEDIUM' | 'SMALL' | 'X_SMALL';

/**
 * Exact 3 values of com.chess.palette.core.component.IconButtonColor.
 */
export type ChessIconButtonColorKey = 'PRIMARY' | 'SECONDARY' | 'GHOST';

export type ChessButtonTone = ChessButtonColorKey | 'GOLD' | 'BLUE';

export interface ChessButtonColorSpec {
  text: string;
  textPressed: string;
  bgStops: ButtonColorStop[] | null;
  bgPressedStops: ButtonColorStop[] | null;
  topInnerShadow: InnerShadowSpec | null;
  bottomInnerShadow: InnerShadowSpec | null;
  bottomInnerShadowPressed: InnerShadowSpec | null;
  foregroundShadow: string | null;
  usesLargeXLargeDisplayFont: boolean;
}

/**
 * Colors translated 1:1 from com.chess.palette.core.style.e +
 * com.chess.designsystem.tokens.StandardChessComColorScheme$DARK_MODE & d.java.
 */
export const CHESS_BUTTON_COLORS: Record<ChessButtonColorKey, ChessButtonColorSpec> = {
  PRIMARY: {
    text: '#FFFFFF',
    textPressed: '#F6FFE3',
    bgStops: [
      { fraction: 0, color: '#81B64C' },
      { fraction: 1, color: '#5D9948' },
    ],
    bgPressedStops: [
      { fraction: 0, color: '#81B64C' },
      { fraction: 1, color: '#45753C' },
    ],
    topInnerShadow: {
      crisp: 'rgba(178,224,104,0.4)',
      soft: 'rgba(178,224,104,0.5)',
    },
    bottomInnerShadow: {
      crisp: '#45753C',
      soft: 'rgba(69,117,60,0.5)',
    },
    bottomInnerShadowPressed: {
      crisp: 'rgba(129,182,76,0.4)',
      soft: 'rgba(129,182,76,0.5)',
    },
    foregroundShadow: PaletteDarkTokens.elevationForeground,
    usesLargeXLargeDisplayFont: true,
  },
  SECONDARY: {
    text: PaletteDarkTokens.textBolder,
    textPressed: PaletteDarkTokens.textBolder,
    bgStops: [
      { fraction: 0, color: PaletteDarkTokens.bgSubtle },
      { fraction: 1, color: PaletteDarkTokens.bgSubtler },
    ],
    bgPressedStops: [
      { fraction: 0, color: PaletteDarkTokens.bgSubtleHovered },
      { fraction: 1, color: PaletteDarkTokens.bgSubtlest },
    ],
    topInnerShadow: {
      crisp: PaletteDarkTokens.bgInput,
      soft: null,
    },
    bottomInnerShadow: null,
    bottomInnerShadowPressed: {
      crisp: PaletteDarkTokens.bgSubtle,
      soft: null,
    },
    foregroundShadow: PaletteDarkTokens.elevationForeground,
    usesLargeXLargeDisplayFont: false,
  },
  DANGER: {
    text: '#FFFFFF',
    textPressed: '#FFE0CA',
    bgStops: [
      { fraction: 0, color: '#FA412D' },
      { fraction: 1, color: '#E02828' },
    ],
    bgPressedStops: [
      { fraction: 0, color: '#FA412D' },
      { fraction: 1, color: '#AD1F24' },
    ],
    topInnerShadow: {
      crisp: 'rgba(255,177,150,0.4)',
      soft: 'rgba(255,138,117,0.5)',
    },
    bottomInnerShadow: {
      crisp: '#AD1F24',
      soft: 'rgba(136,24,34,0.5)',
    },
    bottomInnerShadowPressed: {
      crisp: 'rgba(224,40,40,0.4)',
      soft: '#AD1F24',
    },
    foregroundShadow: PaletteDarkTokens.elevationForeground,
    usesLargeXLargeDisplayFont: true,
  },
  PREMIUM: {
    text: '#FFFFFF',
    textPressed: '#CEF5FF',
    bgStops: [
      { fraction: 0, color: '#009FD9' },
      { fraction: 0.65, color: '#008CD1' },
      { fraction: 1, color: '#0069AB' },
    ],
    bgPressedStops: [
      { fraction: 0, color: '#008CD1' },
      { fraction: 0.65, color: '#0069AB' },
      { fraction: 1, color: '#0B548C' },
    ],
    topInnerShadow: {
      crisp: 'rgba(77,195,234,0.4)',
      soft: 'rgba(0,159,217,0.5)',
    },
    bottomInnerShadow: {
      crisp: '#0B548C',
      soft: 'rgba(11,84,140,0.5)',
    },
    bottomInnerShadowPressed: {
      crisp: 'rgba(0,140,209,0.5)',
      soft: 'rgba(0,140,209,0.5)',
    },
    foregroundShadow: PaletteDarkTokens.elevationForeground,
    usesLargeXLargeDisplayFont: true,
  },
  DANGER_SECONDARY: {
    text: PaletteDarkTokens.textDanger,
    textPressed: '#E02828',
    bgStops: [
      { fraction: 0, color: PaletteDarkTokens.bgSubtle },
      { fraction: 1, color: PaletteDarkTokens.bgSubtler },
    ],
    bgPressedStops: [
      { fraction: 0, color: PaletteDarkTokens.bgSubtleHovered },
      { fraction: 1, color: PaletteDarkTokens.bgSubtlest },
    ],
    topInnerShadow: {
      crisp: PaletteDarkTokens.bgInput,
      soft: null,
    },
    bottomInnerShadow: null,
    bottomInnerShadowPressed: {
      crisp: PaletteDarkTokens.bgSubtle,
      soft: null,
    },
    foregroundShadow: PaletteDarkTokens.elevationForeground,
    usesLargeXLargeDisplayFont: false,
  },
  GHOST: {
    text: PaletteDarkTokens.textDefault,
    textPressed: PaletteDarkTokens.textDefaultHovered,
    bgStops: null,
    bgPressedStops: null,
    topInnerShadow: null,
    bottomInnerShadow: null,
    bottomInnerShadowPressed: null,
    foregroundShadow: PaletteDarkTokens.elevationForeground,
    usesLargeXLargeDisplayFont: false,
  },
  GHOST_LINK: {
    text: PaletteDarkTokens.textLink,
    textPressed: PaletteDarkTokens.textLink,
    bgStops: null,
    bgPressedStops: null,
    topInnerShadow: null,
    bottomInnerShadow: null,
    bottomInnerShadowPressed: null,
    foregroundShadow: PaletteDarkTokens.elevationForeground,
    usesLargeXLargeDisplayFont: false,
  },
  STREAMING: {
    text: '#FFFFFF',
    textPressed: '#F6EDFF',
    bgStops: [
      { fraction: 0, color: '#7A66F4' },
      { fraction: 1, color: '#5E53D9' },
    ],
    bgPressedStops: [
      { fraction: 0, color: '#7A66F4' },
      { fraction: 1, color: '#303D8A' },
    ],
    topInnerShadow: {
      crisp: 'rgba(201,172,255,0.4)',
      soft: 'rgba(152,129,242,0.5)',
    },
    bottomInnerShadow: {
      crisp: '#303D8A',
      soft: 'rgba(48,61,138,0.5)',
    },
    bottomInnerShadowPressed: {
      crisp: '#5E53D9',
      soft: 'rgba(122,102,244,0.5)',
    },
    foregroundShadow: PaletteDarkTokens.elevationForeground,
    usesLargeXLargeDisplayFont: true,
  },
};

export interface ButtonSizeSpec {
  height: number;
  radius: number;
  iconSize: number;
  horizontalPadding: number;
}

/**
 * Exact dimensions from com.chess.palette.core.style.d & designsystem.tokens.{h,j,l} & p.smali:1552.
 */
export const CHESS_BUTTON_SIZES: Record<ChessButtonSizeKey, ButtonSizeSpec> = {
  XX_LARGE: { height: 64, radius: 10, iconSize: 32, horizontalPadding: 16 },
  X_LARGE: { height: 56, radius: 10, iconSize: 24, horizontalPadding: 16 },
  LARGE: { height: 48, radius: 10, iconSize: 24, horizontalPadding: 16 },
  MEDIUM: { height: 40, radius: 5, iconSize: 20, horizontalPadding: 16 },
  SMALL: { height: 32, radius: 5, iconSize: 16, horizontalPadding: 16 },
};

export interface IconButtonSizeSpec {
  size: number;
  radius: number;
  iconSize: number;
  horizontalPadding: number;
  mappedButtonSize: ChessButtonSizeKey;
}

/**
 * Exact mapping from com.chess.palette.core.component.c0 (IconButton).
 */
export const CHESS_ICON_BUTTON_SIZES: Record<ChessIconButtonSizeKey, IconButtonSizeSpec> = {
  X_LARGE: { size: 56, radius: 10, iconSize: 24, horizontalPadding: 16, mappedButtonSize: 'X_LARGE' },
  LARGE: { size: 48, radius: 10, iconSize: 24, horizontalPadding: 12, mappedButtonSize: 'LARGE' },
  MEDIUM: { size: 40, radius: 5, iconSize: 20, horizontalPadding: 10, mappedButtonSize: 'MEDIUM' },
  SMALL: { size: 32, radius: 5, iconSize: 16, horizontalPadding: 8, mappedButtonSize: 'SMALL' },
  X_SMALL: { size: 24, radius: 5, iconSize: 16, horizontalPadding: 4, mappedButtonSize: 'SMALL' },
};

export interface ButtonFontSpec {
  fontSize: number;
  lineHeight: number;
  fontFamily: string;
}

/**
 * Exact typography from com.chess.palette.core.component.p.f & designsystem.fonts.a.
 */
export function resolveButtonFontSpec(
  size: ChessButtonSizeKey,
  color: ChessButtonColorKey,
): ButtonFontSpec {
  const colorSpec = CHESS_BUTTON_COLORS[color];
  switch (size) {
    case 'XX_LARGE':
      return { fontSize: 22, lineHeight: 28, fontFamily: ChessFonts.extrabold };
    case 'X_LARGE':
      return colorSpec.usesLargeXLargeDisplayFont
        ? { fontSize: 22, lineHeight: 28, fontFamily: ChessFonts.extrabold }
        : { fontSize: 17, lineHeight: 20, fontFamily: ChessFonts.extrabold };
    case 'LARGE':
      return { fontSize: 17, lineHeight: 20, fontFamily: ChessFonts.bold };
    case 'MEDIUM':
    case 'SMALL':
      return { fontSize: 14, lineHeight: 20, fontFamily: ChessFonts.bold };
  }
}

export function normalizeButtonColor(tone: ChessButtonTone): ChessButtonColorKey {
  if (tone === 'GOLD' || tone === 'BLUE') return 'PREMIUM';
  return tone;
}

function mapHeightToSize(height: number): ChessButtonSizeKey {
  if (height >= 60) return 'XX_LARGE';
  if (height >= 52) return 'X_LARGE';
  if (height >= 44) return 'LARGE';
  if (height >= 36) return 'MEDIUM';
  return 'SMALL';
}

export interface ChessButtonProps {
  text?: string;
  onPress: () => void;
  color?: ChessButtonColorKey;
  size?: ChessButtonSizeKey;
  leadingIcon?: SvgDrawableName;
  tintLeadingIcon?: boolean;
  enabled?: boolean;
  loading?: boolean;
  isLeftAligned?: boolean;
  maxLines?: number;
  customHeight?: number;
  customIconSize?: number;
  customHorizontalPadding?: number;
  customRadius?: number;
  customFontSize?: number;
  customLineHeight?: number;
  customFontFamily?: string;
  accessibilityLabel?: string;
  children?: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}

let gradientSeq = 0;

/**
 * Exact React Native translation of com.chess.palette.core.component.p (Button).
 */
export const ChessButton: React.FC<ChessButtonProps> = ({
  text,
  onPress,
  color = 'PRIMARY',
  size = 'X_LARGE',
  leadingIcon,
  tintLeadingIcon = true,
  enabled = true,
  loading = false,
  isLeftAligned = false,
  maxLines = 1,
  customHeight,
  customIconSize,
  customHorizontalPadding,
  customRadius,
  customFontSize,
  customLineHeight,
  customFontFamily,
  accessibilityLabel,
  children,
  style,
}) => {
  const [pressed, setPressed] = useState(false);
  const [measuredHeight, setMeasuredHeight] = useState<number>(
    customHeight ?? CHESS_BUTTON_SIZES[size].height,
  );
  const ids = useMemo(() => {
    const seq = ++gradientSeq;
    return {
      bg: `cbtn_bg_${seq}`,
      topSoft: `cbtn_ts_${seq}`,
      botSoft: `cbtn_bs_${seq}`,
    };
  }, []);

  const spec = CHESS_BUTTON_COLORS[color];
  const sizeMeta = CHESS_BUTTON_SIZES[size];
  const buttonHeight = customHeight ?? sizeMeta.height;
  const cornerRadius = customRadius ?? sizeMeta.radius;
  const hPad = customHorizontalPadding ?? sizeMeta.horizontalPadding;
  const iconWidth = customIconSize ?? sizeMeta.iconSize;
  const fontSpec = resolveButtonFontSpec(size, color);
  const fontSize = customFontSize ?? fontSpec.fontSize;
  const lineHeight = customLineHeight ?? fontSpec.lineHeight;
  const fontFamily = customFontFamily ?? fontSpec.fontFamily;

  const clickable = enabled && !loading;
  const effectivePressed = pressed && clickable;
  const stops = effectivePressed ? spec.bgPressedStops : spec.bgStops;
  const fgColor = effectivePressed ? spec.textPressed : spec.text;

  // Per p.smali:1219-1474: inner shadows render only when enabled; top shadow hides while pressed.
  const activeTopInner = enabled && !effectivePressed ? spec.topInnerShadow : null;
  const activeBottomInner = enabled
    ? effectivePressed
      ? spec.bottomInnerShadowPressed
      : spec.bottomInnerShadow
    : null;

  const handleLayout = (e: LayoutChangeEvent) => {
    const h = e.nativeEvent.layout.height;
    if (h > 0 && Math.abs(h - measuredHeight) > 0.5) {
      setMeasuredHeight(h);
    }
  };

  const svgH = Math.max(buttonHeight, measuredHeight);
  const softTopFrac = Math.min(1, 4 / svgH);
  const softBotFrac = Math.max(0, 1 - 4 / svgH);

  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? text}
      accessibilityState={{ disabled: !enabled, busy: loading }}
      disabled={!clickable}
      onPress={onPress}
      onPressIn={() => {
        if (clickable) setPressed(true);
      }}
      onPressOut={() => setPressed(false)}
      onLayout={handleLayout}
      style={[
        styles.base,
        {
          height: buttonHeight,
          minHeight: buttonHeight,
          borderRadius: cornerRadius,
          opacity: enabled ? 1 : 0.5,
          paddingHorizontal: hPad,
          justifyContent: isLeftAligned ? 'flex-start' : 'center',
        },
        enabled && stops ? styles.outerShadow : null,
        style,
      ]}>
      {stops && (
        <View
          pointerEvents="none"
          style={[StyleSheet.absoluteFill, { borderRadius: cornerRadius, overflow: 'hidden' }]}>
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id={ids.bg} x1="0" y1="0" x2="0" y2="1">
                {stops.map((s, idx) => (
                  <Stop key={idx} offset={`${s.fraction * 100}%`} stopColor={s.color} />
                ))}
              </LinearGradient>
              {activeTopInner?.soft && (
                <LinearGradient id={ids.topSoft} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset="0%" stopColor={activeTopInner.soft} stopOpacity={1} />
                  <Stop offset={`${softTopFrac * 100}%`} stopColor={activeTopInner.soft} stopOpacity={0} />
                </LinearGradient>
              )}
              {activeBottomInner?.soft && (
                <LinearGradient id={ids.botSoft} x1="0" y1="0" x2="0" y2="1">
                  <Stop offset={`${softBotFrac * 100}%`} stopColor={activeBottomInner.soft} stopOpacity={0} />
                  <Stop offset="100%" stopColor={activeBottomInner.soft} stopOpacity={1} />
                </LinearGradient>
              )}
            </Defs>

            <Rect
              x={0}
              y={0}
              width="100%"
              height="100%"
              rx={cornerRadius}
              ry={cornerRadius}
              fill={`url(#${ids.bg})`}
            />

            {activeTopInner?.soft && (
              <Rect x={0} y={0} width="100%" height={4} fill={`url(#${ids.topSoft})`} />
            )}
            {activeTopInner?.crisp && (
              <Rect x={0} y={0} width="100%" height={1} fill={activeTopInner.crisp} />
            )}

            {activeBottomInner?.soft && (
              <Rect x={0} y={Math.max(0, svgH - 4)} width="100%" height={4} fill={`url(#${ids.botSoft})`} />
            )}
            {activeBottomInner?.crisp && (
              <Rect x={0} y={Math.max(0, svgH - 1)} width="100%" height={1} fill={activeBottomInner.crisp} />
            )}
          </Svg>
        </View>
      )}

      {loading ? (
        <ActivityIndicator size={24} color={fgColor} />
      ) : children ? (
        children
      ) : (
        <View style={[styles.rowContent, { gap: isLeftAligned ? 16 : 8 }]}>
          {leadingIcon && (
            <SvgDrawable
              name={leadingIcon}
              width={iconWidth}
              tintColor={tintLeadingIcon ? fgColor : undefined}
            />
          )}
          {!!text && (
            <Text
              numberOfLines={maxLines}
              ellipsizeMode="tail"
              style={[
                {
                  color: fgColor,
                  fontFamily,
                  fontSize,
                  lineHeight: Math.max(fontSize + 4, lineHeight),
                  textAlign: isLeftAligned ? 'left' : 'center',
                },
                spec.foregroundShadow
                  ? {
                      textShadowColor: spec.foregroundShadow,
                      textShadowOffset: { width: 0, height: 1 },
                      textShadowRadius: 4,
                    }
                  : null,
              ]}>
              {text}
            </Text>
          )}
        </View>
      )}
    </Pressable>
  );
};

export interface ChessIconButtonProps {
  icon: SvgDrawableName;
  onPress: () => void;
  size?: ChessIconButtonSizeKey;
  color?: ChessIconButtonColorKey;
  tintIcon?: boolean;
  tintColorOverride?: string;
  enabled?: boolean;
  loading?: boolean;
  accessibilityLabel?: string;
  style?: StyleProp<ViewStyle>;
}

/**
 * Exact React Native translation of com.chess.palette.core.component.c0 (IconButton).
 */
export const ChessIconButton: React.FC<ChessIconButtonProps> = ({
  icon,
  onPress,
  size = 'MEDIUM',
  color = 'PRIMARY',
  tintIcon = true,
  tintColorOverride,
  enabled = true,
  loading = false,
  accessibilityLabel,
  style,
}) => {
  const sizeSpec = CHESS_ICON_BUTTON_SIZES[size];
  const colorSpec = CHESS_BUTTON_COLORS[color];

  return (
    <ChessButton
      onPress={onPress}
      color={color}
      size={sizeSpec.mappedButtonSize}
      enabled={enabled}
      loading={loading}
      customHeight={sizeSpec.size}
      customIconSize={sizeSpec.iconSize}
      customHorizontalPadding={sizeSpec.horizontalPadding}
      customRadius={sizeSpec.radius}
      accessibilityLabel={accessibilityLabel}
      style={[{ width: sizeSpec.size }, style]}>
      <SvgDrawable
        name={icon}
        width={sizeSpec.iconSize}
        tintColor={tintColorOverride ?? (tintIcon ? colorSpec.text : undefined)}
      />
    </ChessButton>
  );
};

interface Chess3DButtonProps {
  text: string;
  onPress: () => void;
  tone?: ChessButtonTone;
  iconName?: SvgDrawableName;
  tintIcon?: boolean;
  enabled?: boolean;
  loading?: boolean;
  height?: number;
  fontSize?: number;
  size?: ChessButtonSizeKey;
  style?: StyleProp<ViewStyle>;
}

/**
 * Compatibility wrapper preserving existing screen/test call sites while delegating
 * strictly to com.chess Button implementation.
 */
export const Chess3DButton: React.FC<Chess3DButtonProps> = ({
  text,
  onPress,
  tone = 'PRIMARY',
  iconName,
  tintIcon = false,
  enabled = true,
  loading = false,
  height,
  fontSize,
  size,
  style,
}) => {
  const resolvedColor = normalizeButtonColor(tone);
  const resolvedSize = size ?? (height != null ? mapHeightToSize(height) : 'LARGE');

  return (
    <ChessButton
      text={text}
      onPress={onPress}
      color={resolvedColor}
      size={resolvedSize}
      leadingIcon={iconName}
      tintLeadingIcon={tintIcon}
      enabled={enabled}
      loading={loading}
      customHeight={height}
      customFontSize={fontSize}
      style={style}
    />
  );
};

const styles = StyleSheet.create({
  base: {
    flexDirection: 'row',
    alignItems: 'center',
    overflow: 'visible',
  },
  outerShadow: {
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.24,
    shadowRadius: 4,
    elevation: 2,
  },
  rowContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
});
