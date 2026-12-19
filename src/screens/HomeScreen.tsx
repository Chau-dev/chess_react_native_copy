import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SvgDrawableName } from '../assets/svgDrawables';
import { BotPortraitImage } from '../components/BotPortraitImage';
import { ChessButton } from '../components/ChessButton';
import { ChessBoard } from '../components/ChessBoard';
import { ChessCard } from '../components/ChessComponents';
import { AnimatedCoachAvatar } from '../components/CoachAvatar';
import { SvgDrawable } from '../components/SvgDrawable';
import { BotCatalog, PuzzleCatalog } from '../data/BotAndPuzzleData';
import { boardFromFen } from '../engine/ChessEngine';
import { ChessColors, ChessFonts } from '../theme/ChessTheme';
import {
  BoardTheme,
  BotProfile,
  GameVariant,
  PieceSet,
  TIME_CONTROLS,
  TimeControl,
} from '../types/chess';

interface HomeScreenProps {
  theme: BoardTheme;
  pieceSet: PieceSet;
  selectedBot: BotProfile;
  puzzleRating: number;
  gamesPlayed: number;
  wins: number;
  streak: number;
  isSpeaking?: boolean;
  activeViseme?: string | null;
  onStartQuickPlay: (tc: TimeControl) => void;
  onPlayCoach: () => void;
  onPlayBot: (bot: BotProfile) => void;
  onOpenBotDirectory: () => void;
  onOpenDailyPuzzle: () => void;
  onOpenVariant: (variant: GameVariant) => void;
  onOpenAnalyze: () => void;
  onOpenSettings: () => void;
}

export const HomeScreen: React.FC<HomeScreenProps> = ({
  theme,
  pieceSet,
  selectedBot,
  puzzleRating,
  gamesPlayed,
  wins,
  streak,
  isSpeaking = false,
  activeViseme = null,
  onStartQuickPlay,
  onPlayCoach,
  onPlayBot,
  onOpenBotDirectory,
  onOpenDailyPuzzle,
  onOpenVariant,
  onOpenAnalyze,
  onOpenSettings,
}) => {
  const dailyPuzzle = React.useMemo(() => PuzzleCatalog.dailyPuzzle(), []);
  const dailyState = React.useMemo(() => boardFromFen(dailyPuzzle.fen), [dailyPuzzle.fen]);
  const totalBots = BotCatalog.getBots().length;

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.scrollContent}
      showsVerticalScrollIndicator={false}>
      {/* Coach David Hero Card */}
      <ChessCard style={styles.coachCard}>
        <View style={styles.coachTopRow}>
          <View style={styles.avatarRing}>
            <AnimatedCoachAvatar
              size={66}
              emotionTrigger="greeting"
              triggerSeq={1}
              isSpeaking={isSpeaking}
              activeViseme={activeViseme}
            />
          </View>
          <View style={styles.coachTextCol}>
            <Text style={styles.coachName}>Coach David</Text>
            <Text style={styles.coachBadge}>Play with Talking Coach</Text>
            <Text style={styles.coachDesc}>
              Real-time feedback, mistake coaching, and interactive retake prompts.
            </Text>
          </View>
        </View>
        <View style={styles.coachActionRow}>
          <ChessButton
            text="Play Coach"
            leadingIcon="color_coach_david"
            tintLeadingIcon={false}
            color="PRIMARY"
            size="LARGE"
            onPress={onPlayCoach}
            style={{ flex: 1 }}
          />
          <ChessButton
            text={`Bots (${totalBots})`}
            leadingIcon="color_bots"
            tintLeadingIcon={false}
            color="SECONDARY"
            size="LARGE"
            onPress={onOpenBotDirectory}
            style={{ flex: 0.78 }}
          />
        </View>
      </ChessCard>

      {/* Featured Bot Opponent Card */}
      <ChessCard>
        <View style={styles.botRow}>
          <BotPortraitImage bot={selectedBot} size={52} borderRadius={12} />
          <View style={{ flex: 1 }}>
            <Text style={styles.cardTitle}>
              {selectedBot.name} ({selectedBot.elo})
            </Text>
            <Text style={styles.cardSub} numberOfLines={2}>
              {selectedBot.tagline}
            </Text>
          </View>
          <ChessButton
            text="Change"
            color="GHOST_LINK"
            size="SMALL"
            customHorizontalPadding={6}
            onPress={onOpenBotDirectory}
          />
        </View>
        <ChessButton
          text={`Challenge ${selectedBot.name}`}
          leadingIcon="color_bots"
          tintLeadingIcon={false}
          color="PRIMARY"
          size="LARGE"
          onPress={() => onPlayBot(selectedBot)}
          style={{ marginTop: 10 }}
        />
      </ChessCard>

      {/* Daily Puzzle Card */}
      <ChessCard>
        <View style={styles.dailyHeader}>
          <SvgDrawable name="color_calendar_dailypuzzle" width={20} />
          <Text style={styles.cardTitle}>Daily Puzzle</Text>
          <Text style={styles.dailyMeta}>★ {dailyPuzzle.rating}</Text>
        </View>
        <View style={styles.dailyBody}>
          <ChessBoard
            boardState={dailyState}
            theme={theme}
            pieceSet={pieceSet}
            interactive={false}
            showCoords={false}
            showLegalMoves={false}
            boardSize={114}
          />
          <View style={styles.dailyInfoCol}>
            <Text style={styles.dailyTitle}>{dailyPuzzle.title}</Text>
            <Text style={styles.dailyTheme}>{dailyPuzzle.theme}</Text>
            <ChessButton
              text="Solve Today's Puzzle"
              color="PREMIUM"
              size="MEDIUM"
              onPress={onOpenDailyPuzzle}
            />
          </View>
        </View>
      </ChessCard>

      {/* Quick Play & Variants */}
      <Text style={styles.sectionHeader}>Quick Play & Variants</Text>
      <View style={styles.quickGrid}>
        <QuickActionTile
          label="1 min"
          sub="Bullet"
          icon="color_time_bullet"
          onPress={() => onStartQuickPlay(TIME_CONTROLS[0])}
        />
        <QuickActionTile
          label="3 | 2"
          sub="Blitz"
          icon="color_time_blitz"
          onPress={() => onStartQuickPlay(TIME_CONTROLS[2])}
        />
        <QuickActionTile
          label="10 min"
          sub="Rapid"
          icon="color_time_rapid"
          onPress={() => onStartQuickPlay(TIME_CONTROLS[4])}
        />
      </View>
      <View style={styles.quickGrid}>
        <QuickActionTile
          label="Chess960"
          sub="Freestyle"
          icon="color_variant_960"
          onPress={() => onOpenVariant('CHESS960')}
        />
        <QuickActionTile
          label="King Hill"
          sub="Center win"
          icon="color_variant_king_of_the_hill"
          onPress={() => onOpenVariant('KING_OF_THE_HILL')}
        />
        <QuickActionTile
          label="3-Check"
          sub="Tactics"
          icon="color_variant_3_check"
          onPress={() => onOpenVariant('THREE_CHECK')}
        />
      </View>

      {/* Learn & Tools */}
      <View style={styles.twoColRow}>
        <Pressable onPress={onOpenAnalyze} style={styles.toolTile}>
          <SvgDrawable name="color_magnifier_analysis" width={28} />
          <View style={{ flex: 1 }}>
            <Text style={styles.toolTitle}>Game Review</Text>
            <Text style={styles.toolSub}>Engine lines & accuracy</Text>
          </View>
        </Pressable>
        <Pressable onPress={onOpenSettings} style={styles.toolTile}>
          <SvgDrawable name="color_settings" width={28} />
          <View style={{ flex: 1 }}>
            <Text style={styles.toolTitle}>Board & Sets</Text>
            <Text style={styles.toolSub}>Themes & 3D pieces</Text>
          </View>
        </Pressable>
      </View>

      {/* Career Stats */}
      <ChessCard>
        <View style={styles.statsHeader}>
          <SvgDrawable name="color_rating_stats" width={18} />
          <Text style={styles.cardTitle}>Your Stats</Text>
        </View>
        <View style={styles.statsRow}>
          <StatColumn value={String(gamesPlayed)} label="Games" />
          <StatColumn value={String(wins)} label="Wins" color={ChessColors.AccentGreen} />
          <StatColumn value={String(puzzleRating)} label="Puzzle Elo" color={ChessColors.AccentGold} />
          <StatColumn value={`${streak}d`} label="Streak" color={ChessColors.AccentOrange} />
        </View>
      </ChessCard>
    </ScrollView>
  );
};

const QuickActionTile: React.FC<{
  label: string;
  sub: string;
  icon: SvgDrawableName;
  onPress: () => void;
}> = ({ label, sub, icon, onPress }) => (
  <ChessButton
    color="SECONDARY"
    size="X_LARGE"
    customHeight={76}
    customHorizontalPadding={4}
    accessibilityLabel={`${label} ${sub}`}
    onPress={onPress}
    style={styles.quickTile}>
    <View style={styles.quickTileInner}>
      <SvgDrawable name={icon} width={26} />
      <Text style={styles.quickTitle} numberOfLines={1}>
        {label}
      </Text>
      <Text style={styles.quickSub} numberOfLines={1}>
        {sub}
      </Text>
    </View>
  </ChessButton>
);

const StatColumn: React.FC<{ value: string; label: string; color?: string }> = ({
  value,
  label,
  color = '#FFFFFF',
}) => (
  <View style={styles.statCol}>
    <Text style={[styles.statVal, { color }]}>{value}</Text>
    <Text style={styles.statLbl}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: ChessColors.BgPrimary,
  },
  scrollContent: {
    padding: 12,
    gap: 12,
    paddingBottom: 24,
  },
  coachCard: {
    backgroundColor: '#2A332A',
    borderColor: '#4B5B45',
  },
  coachTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  avatarRing: {
    width: 70,
    height: 70,
    borderRadius: 35,
    borderWidth: 2,
    borderColor: ChessColors.AccentGreen,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  coachTextCol: {
    flex: 1,
    gap: 2,
  },
  coachName: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.extrabold,
    fontSize: 18,
  },
  coachBadge: {
    color: ChessColors.AccentGreen,
    fontFamily: ChessFonts.bold,
    fontSize: 12,
  },
  coachDesc: {
    color: ChessColors.TextSecondary,
    fontFamily: ChessFonts.regular,
    fontSize: 12,
    lineHeight: 16,
  },
  coachActionRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 12,
  },
  botRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  cardTitle: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.bold,
    fontSize: 15,
  },
  cardSub: {
    color: ChessColors.TextSecondary,
    fontFamily: ChessFonts.regular,
    fontSize: 12,
    marginTop: 2,
  },
  linkText: {
    color: ChessColors.AccentBlue,
    fontFamily: ChessFonts.bold,
    fontSize: 13,
  },
  dailyHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  dailyMeta: {
    marginLeft: 'auto',
    color: ChessColors.AccentGold,
    fontFamily: ChessFonts.bold,
    fontSize: 12,
  },
  dailyBody: {
    flexDirection: 'row',
    gap: 12,
    alignItems: 'center',
  },
  dailyInfoCol: {
    flex: 1,
    gap: 6,
  },
  dailyTitle: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.bold,
    fontSize: 15,
  },
  dailyTheme: {
    color: ChessColors.TextSecondary,
    fontFamily: ChessFonts.regular,
    fontSize: 12,
    marginBottom: 4,
  },
  sectionHeader: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.extrabold,
    fontSize: 16,
    marginTop: 4,
  },
  quickGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  quickTile: {
    flex: 1,
  },
  quickTileInner: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 3,
  },
  quickTitle: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.bold,
    fontSize: 13,
  },
  quickSub: {
    color: ChessColors.TextMuted,
    fontFamily: ChessFonts.medium,
    fontSize: 10,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 8,
  },
  toolTile: {
    flex: 1,
    backgroundColor: ChessColors.BgCard,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ChessColors.Border,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  toolTitle: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.bold,
    fontSize: 13,
  },
  toolSub: {
    color: ChessColors.TextMuted,
    fontFamily: ChessFonts.regular,
    fontSize: 11,
  },
  statsHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 10,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  statCol: {
    alignItems: 'center',
  },
  statVal: {
    fontFamily: ChessFonts.extrabold,
    fontSize: 18,
  },
  statLbl: {
    color: ChessColors.TextMuted,
    fontFamily: ChessFonts.medium,
    fontSize: 11,
  },
});
