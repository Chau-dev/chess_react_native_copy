import React, { useEffect } from 'react';
import {
  Pressable,
  StyleProp,
  StyleSheet,
  Switch,
  Text,
  View,
  ViewStyle,
} from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';
import { SvgDrawableName } from '../assets/svgDrawables';
import { ChessColors, ChessFonts, pieceSvgName } from '../theme/ChessTheme';
import {
  BOT_EMOTION_META,
  BotChatMessage,
  BotProfile,
  PieceSet,
  PieceType,
  Side,
} from '../types/chess';
import { BotPortraitImage } from './BotPortraitImage';
import { AnimatedCoachAvatar } from './CoachAvatar';
import { SvgDrawable } from './SvgDrawable';

export type AppTab = 'HOME' | 'PLAY' | 'PUZZLES' | 'LEARN' | 'MORE';

export const ChessCard: React.FC<{
  children: React.ReactNode;
  style?: StyleProp<ViewStyle>;
}> = ({ children, style }) => (
  <View style={[styles.card, style]}>{children}</View>
);

interface ChessTopBarProps {
  title?: string;
  streakCount: number;
  badgeText: string;
  onOpenSettings: () => void;
}

export const ChessTopBar: React.FC<ChessTopBarProps> = ({
  title = 'Chess',
  streakCount,
  badgeText,
  onOpenSettings,
}) => (
  <View style={styles.topBar}>
    <View style={styles.topBarLeft}>
      <SvgDrawable name="color_pawn_green" width={26} />
      <Text style={styles.topBarTitle}>{title}</Text>
      <View style={styles.badgePill}>
        <Text style={styles.badgeText}>{badgeText}</Text>
      </View>
    </View>
    <View style={styles.topBarRight}>
      <View style={styles.streakPill}>
        <SvgDrawable name="glyph_element_fire" width={14} tintColor={ChessColors.AccentOrange} />
        <Text style={styles.streakText}>{streakCount}</Text>
      </View>
      <Pressable onPress={onOpenSettings} hitSlop={8} style={styles.iconBtn}>
        <SvgDrawable name="glyph_board_cogwheel" width={22} tintColor={ChessColors.TextSecondary} />
      </Pressable>
    </View>
  </View>
);

interface NavTabItem {
  key: AppTab;
  label: string;
  icon: SvgDrawableName;
}

const NAV_TABS: NavTabItem[] = [
  { key: 'HOME', label: 'Home', icon: 'glyph_piece_pawn_chunky' },
  { key: 'PLAY', label: 'Play', icon: 'glyph_game_type_computer' },
  { key: 'PUZZLES', label: 'Puzzles', icon: 'glyph_game_type_puzzle' },
  { key: 'LEARN', label: 'Learn', icon: 'glyph_game_lesson' },
  { key: 'MORE', label: 'More', icon: 'glyph_mark_menu' },
];

const NavTabButton: React.FC<{
  item: NavTabItem;
  selected: boolean;
  onSelect: () => void;
}> = ({ item, selected, onSelect }) => {
  const scale = useSharedValue(1);

  useEffect(() => {
    if (selected) {
      scale.value = withSequence(
        withTiming(1.15, { duration: 100 }),
        withSpring(1.0, { damping: 10, stiffness: 260 }),
      );
    } else {
      scale.value = 1;
    }
  }, [selected, scale]);

  const animStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  const tint = selected ? ChessColors.AccentGreen : ChessColors.TextSecondary;
  return (
    <Pressable onPress={onSelect} style={styles.navItem}>
      <Animated.View style={animStyle}>
        <SvgDrawable name={item.icon} width={22} tintColor={tint} />
      </Animated.View>
      <Text
        style={[
          styles.navLabel,
          {
            color: selected ? ChessColors.AccentGreen : ChessColors.TextSecondary,
            fontFamily: selected ? ChessFonts.bold : ChessFonts.medium,
          },
        ]}>
        {item.label}
      </Text>
    </Pressable>
  );
};

export const ChessBottomNavBar: React.FC<{
  selectedTab: AppTab;
  onSelect: (tab: AppTab) => void;
}> = ({ selectedTab, onSelect }) => (
  <View style={styles.bottomBar}>
    {NAV_TABS.map((item) => (
      <NavTabButton
        key={item.key}
        item={item}
        selected={selectedTab === item.key}
        onSelect={() => onSelect(item.key)}
      />
    ))}
  </View>
);

interface BotSpeechBubbleProps {
  bot: BotProfile;
  message: BotChatMessage | null;
  triggerSeq: number;
  voiceEnabled: boolean;
  isSpeaking?: boolean;
  activeViseme?: string | null;
  useAnimatedCoach?: boolean;
  textOnly?: boolean;
  onToggleVoice?: () => void;
  onReplayVoice?: (text: string) => void;
  onRetryMistake?: () => void;
}

export const BotSpeechBubble: React.FC<BotSpeechBubbleProps> = React.memo(({
  bot,
  message,
  triggerSeq,
  voiceEnabled,
  isSpeaking = false,
  activeViseme = null,
  useAnimatedCoach = false,
  textOnly = false,
  onToggleVoice,
  onReplayVoice,
  onRetryMistake,
}) => {
  const emotion = message?.emotion ?? 'IDLE';
  const emotionMeta = BOT_EMOTION_META[emotion];
  const riveTrigger = message?.riveTrigger ?? emotionMeta.riveTrigger;

  return (
    <View style={styles.speechRow}>
      {useAnimatedCoach ? (
        <AnimatedCoachAvatar
          size={42}
          emotionTrigger={riveTrigger}
          triggerSeq={triggerSeq}
          isSpeaking={isSpeaking}
          activeViseme={activeViseme}
        />
      ) : (
        <BotPortraitImage bot={bot} size={42} circular />
      )}

      <View style={styles.speechBubble}>
        <View style={styles.speechHeader}>
          <Text style={styles.speechName} numberOfLines={1}>
            {bot.name} ({bot.elo})
          </Text>
          {!textOnly && (
            <View style={styles.speechMetaRow}>
              <View style={[styles.emotionPill, { backgroundColor: emotionMeta.badgeColor + '29' }]}>
                <Text style={[styles.emotionPillText, { color: emotionMeta.badgeColor }]}>
                  {emotionMeta.emoji} {emotionMeta.label}
                </Text>
              </View>
              {onToggleVoice && (
                <Pressable onPress={onToggleVoice} hitSlop={8}>
                  <SvgDrawable
                    name={
                      voiceEnabled
                        ? 'glyph_media_audio_speaker'
                        : 'glyph_media_audio_speaker_mute'
                    }
                    width={16}
                    tintColor={ChessColors.TextSpeech}
                  />
                </Pressable>
              )}
            </View>
          )}
        </View>

        <Pressable
          disabled={textOnly || !message || !onReplayVoice}
          onPress={() => message && onReplayVoice?.(message.text)}>
          <Text style={styles.speechBody} numberOfLines={3}>
            {message?.text ?? bot.tagline}
          </Text>
        </Pressable>

        {!textOnly && message?.retryMistake && onRetryMistake && (
          <Pressable onPress={onRetryMistake} style={styles.retryRow}>
            <SvgDrawable name="glyph_arrow_spin_undo" width={14} tintColor={ChessColors.AccentOrange} />
            <Text style={styles.retryText}>Retry move • See better line</Text>
          </Pressable>
        )}
      </View>
    </View>
  );
});

export const CapturedMaterialStrip: React.FC<{
  capturedPieces: PieceType[];
  capturedSide: Side;
  advantage: number;
  pieceSet?: PieceSet;
}> = React.memo(({ capturedPieces, capturedSide, advantage, pieceSet = 'NEO' }) => {
  return (
    <View style={styles.capturedRow}>
      {capturedPieces.slice(0, 7).map((pt, idx) => (
        <View key={`${pt}_${idx}`} style={styles.capturedIcon}>
          <SvgDrawable name={pieceSvgName({ side: capturedSide, type: pt }, pieceSet)} width={14} />
        </View>
      ))}
      {advantage > 0 && <Text style={styles.advText}>+{advantage}</Text>}
    </View>
  );
}, (prev, next) =>
  prev.advantage === next.advantage &&
  prev.capturedSide === next.capturedSide &&
  prev.pieceSet === next.pieceSet &&
  prev.capturedPieces.length === next.capturedPieces.length &&
  prev.capturedPieces.every((p, i) => p === next.capturedPieces[i]),
);

export const OptionSwitchRow: React.FC<{
  label: string;
  value: boolean;
  onValueChange: (next: boolean) => void;
}> = ({ label, value, onValueChange }) => (
  <View style={styles.optionRow}>
    <Text style={styles.optionLabel}>{label}</Text>
    <Switch
      value={value}
      onValueChange={onValueChange}
      trackColor={{ false: '#55524E', true: ChessColors.AccentGreen }}
      thumbColor="#FFFFFF"
    />
  </View>
);

const styles = StyleSheet.create({
  card: {
    backgroundColor: ChessColors.BgCard,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ChessColors.Border,
    padding: 14,
  },
  topBar: {
    minHeight: 52,
    backgroundColor: ChessColors.BgOpaque,
    paddingHorizontal: 14,
    paddingVertical: 10,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    borderBottomWidth: 1,
    borderBottomColor: ChessColors.Border,
  },
  topBarLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  topBarTitle: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.extrabold,
    fontSize: 19,
  },
  badgePill: {
    backgroundColor: ChessColors.BgElevated,
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  badgeText: {
    color: ChessColors.AccentGreen,
    fontFamily: ChessFonts.bold,
    fontSize: 11,
  },
  topBarRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  streakPill: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: ChessColors.BgElevated,
    borderRadius: 14,
    paddingHorizontal: 8,
    paddingVertical: 3,
    gap: 4,
  },
  streakText: {
    color: ChessColors.AccentGold,
    fontFamily: ChessFonts.bold,
    fontSize: 13,
  },
  iconBtn: {
    padding: 4,
  },
  bottomBar: {
    height: 62,
    backgroundColor: ChessColors.BgOpaque,
    borderTopWidth: 1,
    borderTopColor: ChessColors.Border,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-around',
  },
  navItem: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  navLabel: {
    fontSize: 11,
    marginTop: 2,
  },
  speechRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: 10,
    width: '100%',
  },
  speechBubble: {
    flex: 1,
    backgroundColor: ChessColors.BgSpeech,
    borderRadius: 12,
    paddingHorizontal: 12,
    paddingVertical: 9,
  },
  speechHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
    marginBottom: 2,
  },
  speechName: {
    flex: 1,
    color: ChessColors.TextSpeech,
    fontFamily: ChessFonts.bold,
    fontSize: 12,
  },
  speechMetaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  emotionPill: {
    borderRadius: 8,
    paddingHorizontal: 6,
    paddingVertical: 1,
  },
  emotionPillText: {
    fontFamily: ChessFonts.bold,
    fontSize: 10,
  },
  speechBody: {
    color: ChessColors.TextSpeech,
    fontFamily: ChessFonts.medium,
    fontSize: 13,
    lineHeight: 17,
  },
  retryRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    marginTop: 5,
  },
  retryText: {
    color: ChessColors.AccentOrange,
    fontFamily: ChessFonts.bold,
    fontSize: 11,
  },
  capturedRow: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 16,
  },
  capturedIcon: {
    marginRight: 1,
  },
  advText: {
    color: ChessColors.AccentGreen,
    fontFamily: ChessFonts.bold,
    fontSize: 11,
    marginLeft: 4,
  },
  optionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: 4,
  },
  optionLabel: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.semibold,
    fontSize: 14,
  },
});
