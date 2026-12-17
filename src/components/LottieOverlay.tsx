import React from 'react';
import { StyleSheet, View } from 'react-native';
import LottieView from 'lottie-react-native';

export type LottieAssetKey = 'confetti.json' | 'sparkles.json' | 'lesson_complete.json' | 'daily_bonus.json' | 'hardest_puzzle_solved.json';

const LOTTIE_SOURCES: Record<LottieAssetKey, any> = {
  'confetti.json': require('../assets/lottie/confetti.json'),
  'sparkles.json': require('../assets/lottie/sparkles.json'),
  'lesson_complete.json': require('../assets/lottie/lesson_complete.json'),
  'daily_bonus.json': require('../assets/lottie/daily_bonus.json'),
  'hardest_puzzle_solved.json': require('../assets/lottie/hardest_puzzle_solved.json'),
};

interface LottieOverlayProps {
  assetName: LottieAssetKey;
  playKey: number;
}

export const LottieEffectOverlay: React.FC<LottieOverlayProps> = ({ assetName, playKey }) => {
  if (playKey <= 0) return null;
  const src = LOTTIE_SOURCES[assetName];
  if (!src) return null;
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <LottieView
        key={`${assetName}_${playKey}`}
        source={src}
        autoPlay
        loop={false}
        style={StyleSheet.absoluteFill}
      />
    </View>
  );
};
