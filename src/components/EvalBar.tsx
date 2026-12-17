import React, { useEffect } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from 'react-native-reanimated';
import { ChessFonts } from '../theme/ChessTheme';

interface EvalBarProps {
  evalWhiteCp: number;
  mateIn?: number | null;
  flipped?: boolean;
  height?: number;
}

export const EvalBar: React.FC<EvalBarProps> = React.memo(({
  evalWhiteCp,
  mateIn = null,
  flipped = false,
  height = 240,
}) => {
  const rawFraction = 0.5 + 0.45 * Math.tanh(evalWhiteCp / 450);
  const clampedWhite = Math.max(0.05, Math.min(0.95, rawFraction));
  const whiteProgress = useSharedValue(clampedWhite);

  useEffect(() => {
    whiteProgress.value = withTiming(clampedWhite, { duration: 420 });
  }, [clampedWhite, whiteProgress]);

  const whiteBarStyle = useAnimatedStyle(() => {
    const frac = whiteProgress.value;
    return {
      position: 'absolute',
      left: 0,
      right: 0,
      bottom: flipped ? undefined : 0,
      top: flipped ? 0 : undefined,
      height: `${frac * 100}%`,
      backgroundColor: '#EEEED2',
    };
  });

  let label: string;
  if (mateIn != null) {
    label = `M${mateIn}`;
  } else {
    const pawns = evalWhiteCp / 100;
    if (Math.abs(pawns) >= 9.95) {
      label = `${pawns > 0 ? '+' : '-'}${Math.abs(Math.round(pawns))}`;
    } else {
      const sign = pawns > 0.05 ? '+' : '';
      label = `${sign}${pawns.toFixed(1)}`;
    }
  }

  const labelOnTop = flipped ? evalWhiteCp >= 0 : evalWhiteCp < 0;

  return (
    <View style={[styles.container, { height }]}>
      <Animated.View style={whiteBarStyle} />
      <Text
        style={[
          styles.evalLabel,
          {
            top: labelOnTop ? 3 : undefined,
            bottom: labelOnTop ? undefined : 3,
            color:
              labelOnTop !== flipped ? '#FFFFFF' : '#262421',
          },
        ]}>
        {label}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  container: {
    width: 18,
    backgroundColor: '#262421',
    borderRadius: 4,
    overflow: 'hidden',
    borderWidth: 1,
    borderColor: '#4B4847',
    alignItems: 'center',
  },
  evalLabel: {
    position: 'absolute',
    fontFamily: ChessFonts.bold,
    fontSize: 7,
    textAlign: 'center',
  },
});
