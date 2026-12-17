import React, { useMemo, useState } from 'react';
import {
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
import { ChessFonts } from '../theme/ChessTheme';
import { SvgDrawable } from './SvgDrawable';

export interface ButtonColorStop {
  fraction: number;
  color: string;
}

export type ChessButtonColorKey =
  | 'PRIMARY'
  | 'SECONDARY'
  | 'DANGER'
  | 'PREMIUM'
  | 'DANGER_SECONDARY'
  | 'GHOST'
  | 'GHOST_LINK'
  | 'STREAMING'
  | 'GOLD';

interface ChessButtonColorSpec {
  text: string;
  textPressed: string;
  bgStops: ButtonColorStop[] | null;
  bgPressedStops: ButtonColorStop[] | null;
  topInnerCrisp: string | null;
  topInnerSoft: string | null;
  bottomInnerCrisp: string | null;
  bottomInnerPressedCrisp: string | null;
  foregroundShadow: string | null;
  usesLargeXLargeDisplayFont: boolean;
}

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
    topInnerCrisp: 'rgba(178,224,104,0.40)',
    topInnerSoft: 'rgba(178,224,104,0.50)',
    bottomInnerCrisp: '#45753C',
    bottomInnerPressedCrisp: 'rgba(129,182,76,0.40)',
    foregroundShadow: 'rgba(0,0,0,0.20)',
    usesLargeXLargeDisplayFont: true,
  },
  SECONDARY: {
    text: 'rgba(255,255,255,0.85)',
    textPressed: 'rgba(255,255,255,0.85)',
    bgStops: [
      { fraction: 0, color: 'rgba(255,255,255,0.10)' },
      { fraction: 1, color: 'rgba(255,255,255,0.05)' },
    ],
    bgPressedStops: [
      { fraction: 0, color: 'rgba(255,255,255,0.14)' },
      { fraction: 1, color: 'rgba(255,255,255,0.02)' },
    ],
    topInnerCrisp: 'rgba(255,255,255,0.08)',
    topInnerSoft: null,
    bottomInnerCrisp: null,
    bottomInnerPressedCrisp: 'rgba(255,255,255,0.10)',
    foregroundShadow: 'rgba(0,0,0,0.20)',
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
    topInnerCrisp: 'rgba(255,177,150,0.40)',
    topInnerSoft: 'rgba(255,138,117,0.50)',
    bottomInnerCrisp: '#AD1F24',
    bottomInnerPressedCrisp: 'rgba(224,40,40,0.40)',
    foregroundShadow: 'rgba(0,0,0,0.20)',
    usesLargeXLargeDisplayFont: false,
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
    topInnerCrisp: 'rgba(77,195,234,0.40)',
    topInnerSoft: 'rgba(0,159,217,0.50)',
    bottomInnerCrisp: '#0B548C',
    bottomInnerPressedCrisp: 'rgba(0,140,209,0.50)',
    foregroundShadow: 'rgba(0,0,0,0.20)',
    usesLargeXLargeDisplayFont: true,
  },
  DANGER_SECONDARY: {
    text: '#FA412D',
    textPressed: '#E02828',
    bgStops: [
      { fraction: 0, color: 'rgba(255,255,255,0.10)' },
      { fraction: 1, color: 'rgba(255,255,255,0.05)' },
    ],
    bgPressedStops: [
      { fraction: 0, color: 'rgba(255,255,255,0.14)' },
      { fraction: 1, color: 'rgba(255,255,255,0.02)' },
    ],
    topInnerCrisp: 'rgba(255,255,255,0.08)',
    topInnerSoft: null,
    bottomInnerCrisp: null,
    bottomInnerPressedCrisp: 'rgba(255,255,255,0.10)',
    foregroundShadow: 'rgba(0,0,0,0.20)',
    usesLargeXLargeDisplayFont: true,
  },
  GHOST: {
    text: 'rgba(255,255,255,0.72)',
    textPressed: 'rgba(255,255,255,0.85)',
    bgStops: null,
    bgPressedStops: null,
    topInnerCrisp: null,
    topInnerSoft: null,
    bottomInnerCrisp: null,
    bottomInnerPressedCrisp: null,
    foregroundShadow: 'rgba(0,0,0,0.20)',
    usesLargeXLargeDisplayFont: false,
  },
  GHOST_LINK: {
    text: '#009FD9',
    textPressed: '#009FD9',
    bgStops: null,
    bgPressedStops: null,
    topInnerCrisp: null,
    topInnerSoft: null,
    bottomInnerCrisp: null,
    bottomInnerPressedCrisp: null,
    foregroundShadow: 'rgba(0,0,0,0.20)',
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
    topInnerCrisp: 'rgba(201,172,255,0.40)',
    topInnerSoft: 'rgba(152,129,242,0.50)',
    bottomInnerCrisp: '#303D8A',
    bottomInnerPressedCrisp: '#5E53D9',
    foregroundShadow: 'rgba(0,0,0,0.20)',
    usesLargeXLargeDisplayFont: true,
  },
  GOLD: {
    text: '#312E2B',
    textPressed: '#312E2B',
    bgStops: [
      { fraction: 0, color: '#F7C631' },
      { fraction: 1, color: '#CF8D1B' },
    ],
    bgPressedStops: [
      { fraction: 0, color: '#F7C631' },
      { fraction: 1, color: '#99580E' },
    ],
    topInnerCrisp: 'rgba(252,226,106,0.40)',
    topInnerSoft: 'rgba(252,226,106,0.50)',
    bottomInnerCrisp: '#99580E',
    bottomInnerPressedCrisp: 'rgba(207,141,27,0.40)',
    foregroundShadow: null,
    usesLargeXLargeDisplayFont: true,
  },
};

export type ChessButtonSizeKey = 'XX_LARGE' | 'X_LARGE' | 'LARGE' | 'MEDIUM' | 'SMALL';

const BUTTON_SIZE_META: Record<
  ChessButtonSizeKey,
  { height: number; radius: number; iconSize: number; hPad: number }
> = {
  XX_LARGE: { height: 64, radius: 10, iconSize: 32, hPad: 16 },
  X_LARGE: { height: 56, radius: 10, iconSize: 24, hPad: 16 },
  LARGE: { height: 48, radius: 10, iconSize: 24, hPad: 16 },
  MEDIUM: { height: 40, radius: 5, iconSize: 20, hPad: 16 },
  SMALL: { height: 32, radius: 5, iconSize: 16, hPad: 16 },
};

function fontSpecFor(size: ChessButtonSizeKey, color: ChessButtonColorSpec) {
  switch (size) {
    case 'XX_LARGE':
      return { fontSize: 22, lineHeight: 28, extraBold: true };
    case 'X_LARGE':
      return color.usesLargeXLargeDisplayFont
        ? { fontSize: 22, lineHeight: 28, extraBold: true }
        : { fontSize: 17, lineHeight: 20, extraBold: true };
    case 'LARGE':
      return { fontSize: 17, lineHeight: 20, extraBold: false };
    case 'MEDIUM':
    case 'SMALL':
      return { fontSize: 14, lineHeight: 20, extraBold: false };
  }
}

export type ChessButtonTone = 'PRIMARY' | 'SECONDARY' | 'GOLD' | 'BLUE' | 'DANGER';

function mapToneToColor(tone: ChessButtonTone): ChessButtonColorKey {
  switch (tone) {
    case 'PRIMARY':
      return 'PRIMARY';
    case 'SECONDARY':
      return 'SECONDARY';
    case 'GOLD':
      return 'GOLD';
    case 'BLUE':
      return 'PREMIUM';
    case 'DANGER':
      return 'DANGER';
  }
}

function mapHeightToSize(height: number): ChessButtonSizeKey {
  if (height >= 60) return 'XX_LARGE';
  if (height >= 52) return 'X_LARGE';
  if (height >= 44) return 'LARGE';
  if (height >= 36) return 'MEDIUM';
  return 'SMALL';
}

interface ChessButtonProps {
  text: string;
  onPress: () => void;
  color?: ChessButtonColorKey;
  size?: ChessButtonSizeKey;
  leadingIcon?: SvgDrawableName;
  tintLeadingIcon?: boolean;
  enabled?: boolean;
  heightOverride?: number;
  fontSizeOverride?: number;
  isLeftAligned?: boolean;
  style?: StyleProp<ViewStyle>;
}

let gradientSeq = 0;

export const ChessButton: React.FC<ChessButtonProps> = ({
  text,
  onPress,
  color = 'PRIMARY',
  size = 'LARGE',
  leadingIcon,
  tintLeadingIcon = true,
  enabled = true,
  heightOverride,
  fontSizeOverride,
  isLeftAligned = false,
  style,
}) => {
  const [pressed, setPressed] = useState(false);
  const [dims, setDims] = useState({ width: 0, height: heightOverride ?? BUTTON_SIZE_META[size].height });
  const gradId = useMemo(() => `cbtn_grad_${++gradientSeq}`, []);

  const spec = CHESS_BUTTON_COLORS[color];
  const sizeMeta = BUTTON_SIZE_META[size];
  const buttonHeight = heightOverride ?? sizeMeta.height;
  const cornerRadius = sizeMeta.radius;
  const fontSpec = fontSpecFor(size, spec);
  const fontSize = fontSizeOverride ?? fontSpec.fontSize;
  const effectivePressed = pressed && enabled;
  const stops = effectivePressed ? spec.bgPressedStops : spec.bgStops;
  const fgColor = effectivePressed ? spec.textPressed : spec.text;

  const handleLayout = (e: LayoutChangeEvent) => {
    const { width, height } = e.nativeEvent.layout;
    if (width !== dims.width || height !== dims.height) {
      setDims({ width, height });
    }
  };

  return (
    <Pressable
      disabled={!enabled}
      onPress={onPress}
      onPressIn={() => setPressed(true)}
      onPressOut={() => setPressed(false)}
      onLayout={handleLayout}
      style={[
        styles.base,
        {
          minHeight: buttonHeight,
          height: buttonHeight,
          borderRadius: cornerRadius,
          opacity: enabled ? 1 : 0.5,
          paddingHorizontal: sizeMeta.hPad,
          justifyContent: isLeftAligned ? 'flex-start' : 'center',
        },
        enabled && stops ? styles.outerElevation : null,
        style,
      ]}>
      {stops && dims.width > 0 && dims.height > 0 && (
        <View style={[StyleSheet.absoluteFill, { borderRadius: cornerRadius, overflow: 'hidden' }]}>
          <Svg width={dims.width} height={dims.height}>
            <Defs>
              <LinearGradient id={gradId} x1="0" y1="0" x2="0" y2="1">
                {stops.map((s, idx) => (
                  <Stop key={idx} offset={`${s.fraction * 100}%`} stopColor={s.color} />
                ))}
              </LinearGradient>
            </Defs>
            <Rect
              x={0}
              y={0}
              width={dims.width}
              height={dims.height}
              rx={cornerRadius}
              ry={cornerRadius}
              fill={`url(#${gradId})`}
            />
          </Svg>
          {!effectivePressed && spec.topInnerCrisp && (
            <View
              pointerEvents="none"
              style={[
                styles.bevelTop,
                {
                  backgroundColor: spec.topInnerCrisp,
                  borderTopLeftRadius: cornerRadius,
                  borderTopRightRadius: cornerRadius,
                },
              ]}
            />
          )}
          {(effectivePressed ? spec.bottomInnerPressedCrisp : spec.bottomInnerCrisp) && (
            <View
              pointerEvents="none"
              style={[
                styles.bevelBottom,
                {
                  height: effectivePressed ? 1.5 : 3,
                  backgroundColor:
                    (effectivePressed ? spec.bottomInnerPressedCrisp : spec.bottomInnerCrisp) ??
                    undefined,
                  borderBottomLeftRadius: cornerRadius,
                  borderBottomRightRadius: cornerRadius,
                },
              ]}
            />
          )}
        </View>
      )}

      <View
        style={[
          styles.rowContent,
          { gap: isLeftAligned ? 16 : 8 },
        ]}>
        {leadingIcon && (
          <SvgDrawable
            name={leadingIcon}
            width={sizeMeta.iconSize}
            tintColor={tintLeadingIcon ? fgColor : undefined}
          />
        )}
        <Text
          numberOfLines={1}
          style={[
            {
              color: fgColor,
              fontFamily: fontSpec.extraBold ? ChessFonts.extrabold : ChessFonts.bold,
              fontSize,
              lineHeight: Math.max(fontSize + 4, fontSpec.lineHeight),
            },
            spec.foregroundShadow
              ? {
                  textShadowColor: spec.foregroundShadow,
                  textShadowOffset: { width: 0, height: 1 },
                  textShadowRadius: 1,
                }
              : null,
          ]}>
          {text}
        </Text>
      </View>
    </Pressable>
  );
};

interface Chess3DButtonProps {
  text: string;
  onPress: () => void;
  tone?: ChessButtonTone;
  iconName?: SvgDrawableName;
  tintIcon?: boolean;
  enabled?: boolean;
  height?: number;
  fontSize?: number;
  style?: StyleProp<ViewStyle>;
}

export const Chess3DButton: React.FC<Chess3DButtonProps> = ({
  text,
  onPress,
  tone = 'PRIMARY',
  iconName,
  tintIcon = false,
  enabled = true,
  height = 48,
  fontSize,
  style,
}) => {
  return (
    <ChessButton
      text={text}
      onPress={onPress}
      color={mapToneToColor(tone)}
      size={mapHeightToSize(height)}
      leadingIcon={iconName}
      tintLeadingIcon={tintIcon}
      enabled={enabled}
      heightOverride={height}
      fontSizeOverride={fontSize}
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
  outerElevation: {
    elevation: 2,
  },
  rowContent: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
  },
  bevelTop: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 1.5,
  },
  bevelBottom: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
  },
});
