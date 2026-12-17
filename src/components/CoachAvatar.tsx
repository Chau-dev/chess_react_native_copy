import React from 'react';
import { Image, requireNativeComponent, StyleSheet, View, ViewStyle } from 'react-native';

interface NativeCoachRiveProps {
  emotionTrigger: string;
  triggerSeq: number;
  isSpeaking: boolean;
  activeViseme: string | null;
  autoIdle: boolean;
  style?: ViewStyle;
}

const NativeCoachRiveView = requireNativeComponent<NativeCoachRiveProps>('CoachRiveView');

interface AnimatedCoachAvatarProps {
  size: number;
  emotionTrigger?: string;
  triggerSeq?: number;
  isSpeaking?: boolean;
  activeViseme?: string | null;
  autoIdle?: boolean;
}

export const AnimatedCoachAvatar: React.FC<AnimatedCoachAvatarProps> = React.memo(
  ({
    size,
    emotionTrigger = 'idle',
    triggerSeq = 0,
    isSpeaking = false,
    activeViseme = null,
    autoIdle = true,
  }) => {
    const radius = size / 2;
    return (
      <View
        style={[
          styles.container,
          { width: size, height: size, borderRadius: radius },
        ]}>
        <Image
          source={require('../assets/images/coach_david_static.png')}
          resizeMode="cover"
          style={{
            position: 'absolute',
            width: size,
            height: size,
            borderRadius: radius,
          }}
        />
        <NativeCoachRiveView
          emotionTrigger={emotionTrigger}
          triggerSeq={triggerSeq}
          isSpeaking={isSpeaking}
          activeViseme={activeViseme}
          autoIdle={autoIdle}
          style={{ width: size, height: size }}
        />
      </View>
    );
  },
);

const styles = StyleSheet.create({
  container: {
    overflow: 'hidden',
    backgroundColor: '#2E3B33',
  },
});
