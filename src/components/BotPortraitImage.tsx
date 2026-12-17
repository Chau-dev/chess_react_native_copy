import React, { useState } from 'react';
import { Image, ImageSourcePropType, StyleSheet, View } from 'react-native';
import { BotProfile } from '../types/chess';

const FALLBACK_IMAGES: Record<string, ImageSourcePropType> = {
  bot_novice: require('../assets/images/bot_novice.png'),
  bot_jimmy: require('../assets/images/bot_jimmy.png'),
  bot_wendy: require('../assets/images/bot_wendy.png'),
  bot_antonio: require('../assets/images/bot_antonio.png'),
  bot_david: require('../assets/images/bot_david.png'),
  bot_danny: require('../assets/images/bot_danny.png'),
};

interface BotPortraitImageProps {
  bot: BotProfile;
  size: number;
  circular?: boolean;
  borderRadius?: number;
}

export const BotPortraitImage: React.FC<BotPortraitImageProps> = React.memo(
  ({ bot, size, circular = false, borderRadius = 8 }) => {
    const [assetFailed, setAssetFailed] = useState(false);
    const fallbackSrc = FALLBACK_IMAGES[bot.avatarName] ?? FALLBACK_IMAGES.bot_danny;
    const useAsset = !!bot.avatarAssetPath && !assetFailed;
    const source: ImageSourcePropType = useAsset
      ? { uri: `asset:/${bot.avatarAssetPath}` }
      : fallbackSrc;

    const radius = circular ? size / 2 : borderRadius;

    return (
      <View
        style={[
          styles.frame,
          { width: size, height: size, borderRadius: radius },
        ]}>
        <Image
          source={source}
          resizeMode="cover"
          onError={() => setAssetFailed(true)}
          style={{ width: size, height: size, borderRadius: radius }}
        />
      </View>
    );
  },
);

const styles = StyleSheet.create({
  frame: {
    overflow: 'hidden',
    backgroundColor: '#3C3A36',
  },
});
