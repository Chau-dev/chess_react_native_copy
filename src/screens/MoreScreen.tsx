import React, { useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { Chess3DButton } from '../components/ChessButton';
import { ChessCard, OptionSwitchRow } from '../components/ChessComponents';
import { SvgDrawable } from '../components/SvgDrawable';
import { ChessColors, ChessFonts } from '../theme/ChessTheme';
import {
  BOARD_ANIM_STYLE_META,
  BOARD_THEMES,
  BoardAnimStyle,
  BoardTheme,
  PIECE_SET_META,
  PieceSet,
} from '../types/chess';

interface MoreScreenProps {
  theme: BoardTheme;
  pieceSet: PieceSet;
  animStyle: BoardAnimStyle;
  soundEnabled: boolean;
  botChatEnabled: boolean;
  botVoiceEnabled: boolean;
  showCoords: boolean;
  showLegal: boolean;
  showLiveEval: boolean;
  autoFlipPassPlay: boolean;
  gamesPlayed: number;
  wins: number;
  puzzleRating: number;
  streak: number;
  onSelectTheme: (t: BoardTheme) => void;
  onSelectPieceSet: (ps: PieceSet) => void;
  onSelectAnimStyle: (st: BoardAnimStyle) => void;
  onToggleSound: (v: boolean) => void;
  onToggleBotChat: (v: boolean) => void;
  onToggleVoice: (v: boolean) => void;
  onToggleCoords: (v: boolean) => void;
  onToggleLegal: (v: boolean) => void;
  onToggleLiveEval: (v: boolean) => void;
  onToggleAutoFlip: (v: boolean) => void;
}

export const MoreScreen: React.FC<MoreScreenProps> = ({
  theme,
  pieceSet,
  animStyle,
  soundEnabled,
  botChatEnabled,
  botVoiceEnabled,
  showCoords,
  showLegal,
  showLiveEval,
  autoFlipPassPlay,
  gamesPlayed,
  wins,
  puzzleRating,
  streak,
  onSelectTheme,
  onSelectPieceSet,
  onSelectAnimStyle,
  onToggleSound,
  onToggleBotChat,
  onToggleVoice,
  onToggleCoords,
  onToggleLegal,
  onToggleLiveEval,
  onToggleAutoFlip,
}) => {
  const [showRulesModal, setShowRulesModal] = useState(false);

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}>
      {/* Stats Overview */}
      <ChessCard>
        <View style={styles.sectionHeader}>
          <SvgDrawable name="color_rating_stats" width={20} />
          <Text style={styles.sectionTitle}>Player Profile</Text>
        </View>
        <View style={styles.statsRow}>
          <StatBox label="Games" value={String(gamesPlayed)} />
          <StatBox label="Wins" value={String(wins)} color={ChessColors.AccentGreen} />
          <StatBox label="Puzzle Elo" value={String(puzzleRating)} color={ChessColors.AccentGold} />
          <StatBox label="Streak" value={`${streak}d`} color={ChessColors.AccentOrange} />
        </View>
      </ChessCard>

      {/* Piece Style */}
      <ChessCard>
        <View style={styles.sectionHeader}>
          <SvgDrawable name="color_board_pieces" width={20} />
          <Text style={styles.sectionTitle}>Piece Style</Text>
        </View>
        <View style={styles.twoColRow}>
          {(['NEO', 'ANGLED_3D'] as PieceSet[]).map((ps) => {
            const active = ps === pieceSet;
            const meta = PIECE_SET_META[ps];
            return (
              <Pressable
                key={ps}
                onPress={() => onSelectPieceSet(ps)}
                style={[styles.choiceTile, active && styles.choiceTileActive]}>
                <SvgDrawable
                  name={ps === 'ANGLED_3D' ? 'piece_3d_wn' : 'piece_wn'}
                  width={36}
                />
                <Text style={styles.choiceTitle}>{meta.displayName}</Text>
                <Text style={styles.choiceSub}>{meta.description}</Text>
              </Pressable>
            );
          })}
        </View>
      </ChessCard>

      {/* Board Theme */}
      <ChessCard>
        <View style={styles.sectionHeader}>
          <SvgDrawable name="color_board_theme" width={20} />
          <Text style={styles.sectionTitle}>Board Theme</Text>
        </View>
        <View style={styles.themesRow}>
          {BOARD_THEMES.map((t) => {
            const active = t.id === theme.id;
            return (
              <Pressable
                key={t.id}
                onPress={() => onSelectTheme(t)}
                style={[styles.themeChip, active && styles.themeChipActive]}>
                <View style={styles.swatchGrid}>
                  <View style={[styles.swatchSq, { backgroundColor: t.lightSquare }]} />
                  <View style={[styles.swatchSq, { backgroundColor: t.darkSquare }]} />
                  <View style={[styles.swatchSq, { backgroundColor: t.darkSquare }]} />
                  <View style={[styles.swatchSq, { backgroundColor: t.lightSquare }]} />
                </View>
                <Text style={styles.themeLabel} numberOfLines={1}>
                  {t.name.split(' ')[0]}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ChessCard>

      {/* Move Animation Style */}
      <ChessCard>
        <View style={styles.sectionHeader}>
          <SvgDrawable name="color_board_2x2_green" width={20} />
          <Text style={styles.sectionTitle}>Move Animations</Text>
        </View>
        <View style={styles.animRow}>
          {(['DASH', 'SLIDE', 'INSTANT'] as BoardAnimStyle[]).map((st) => {
            const active = st === animStyle;
            return (
              <Pressable
                key={st}
                onPress={() => onSelectAnimStyle(st)}
                style={[styles.animChip, active && styles.animChipActive]}>
                <Text style={[styles.animText, active && styles.animTextActive]}>
                  {BOARD_ANIM_STYLE_META[st].displayName}
                </Text>
              </Pressable>
            );
          })}
        </View>
      </ChessCard>

      {/* Toggles */}
      <ChessCard>
        <View style={styles.sectionHeader}>
          <SvgDrawable name="color_audio_speaker" width={20} />
          <Text style={styles.sectionTitle}>Sound & Board Settings</Text>
        </View>
        <OptionSwitchRow label="Board Sound Effects" value={soundEnabled} onValueChange={onToggleSound} />
        <OptionSwitchRow label="Bot Chat (Standard Bots)" value={botChatEnabled} onValueChange={onToggleBotChat} />
        <OptionSwitchRow label="Coach David Voice" value={botVoiceEnabled} onValueChange={onToggleVoice} />
        <OptionSwitchRow label="Legal Move Dots" value={showLegal} onValueChange={onToggleLegal} />
        <OptionSwitchRow label="Board Coordinates" value={showCoords} onValueChange={onToggleCoords} />
        <OptionSwitchRow label="Live Evaluation Bar" value={showLiveEval} onValueChange={onToggleLiveEval} />
        <OptionSwitchRow
          label="Auto-Flip Pass & Play"
          value={autoFlipPassPlay}
          onValueChange={onToggleAutoFlip}
        />
      </ChessCard>

      <Chess3DButton
        text="Chess Rules & Variant Guide"
        iconName="color_chess_rules"
        tone="SECONDARY"
        height={44}
        fontSize={14}
        onPress={() => setShowRulesModal(true)}
      />

      <Modal
        visible={showRulesModal}
        transparent
        animationType="fade"
        onRequestClose={() => setShowRulesModal(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Rules & Variants</Text>
            <Text style={styles.ruleItem}>• Standard: Classic FIDE rules, castling, en passant, 50-move & repetition draws.</Text>
            <Text style={styles.ruleItem}>• Chess960: Back rank pieces randomized symmetrically. Drag King onto friendly Rook to castle.</Text>
            <Text style={styles.ruleItem}>• King of the Hill: Move your King to d4, d5, e4, or e5 for immediate victory.</Text>
            <Text style={styles.ruleItem}>• Three-Check: Deliver 3 checks against the opponent's King to win.</Text>
            <Chess3DButton
              text="Got It"
              tone="PRIMARY"
              height={40}
              fontSize={14}
              onPress={() => setShowRulesModal(false)}
              style={{ marginTop: 8 }}
            />
          </View>
        </View>
      </Modal>
    </ScrollView>
  );
};

const StatBox: React.FC<{ label: string; value: string; color?: string }> = ({
  label,
  value,
  color = '#FFFFFF',
}) => (
  <View style={styles.statBox}>
    <Text style={[styles.statValue, { color }]}>{value}</Text>
    <Text style={styles.statLabel}>{label}</Text>
  </View>
);

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: ChessColors.BgPrimary,
  },
  content: {
    padding: 12,
    gap: 12,
    paddingBottom: 28,
  },
  sectionHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    marginBottom: 8,
  },
  sectionTitle: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.bold,
    fontSize: 15,
  },
  statsRow: {
    flexDirection: 'row',
    justifyContent: 'space-around',
  },
  statBox: {
    alignItems: 'center',
  },
  statValue: {
    fontFamily: ChessFonts.extrabold,
    fontSize: 18,
  },
  statLabel: {
    color: ChessColors.TextMuted,
    fontFamily: ChessFonts.medium,
    fontSize: 11,
  },
  twoColRow: {
    flexDirection: 'row',
    gap: 10,
  },
  choiceTile: {
    flex: 1,
    backgroundColor: ChessColors.BgPrimary,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: ChessColors.Border,
    padding: 10,
    alignItems: 'center',
    gap: 4,
  },
  choiceTileActive: {
    backgroundColor: ChessColors.BgElevated,
    borderColor: ChessColors.AccentGreen,
    borderWidth: 1.5,
  },
  choiceTitle: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.bold,
    fontSize: 13,
  },
  choiceSub: {
    color: ChessColors.TextMuted,
    fontFamily: ChessFonts.regular,
    fontSize: 10,
    textAlign: 'center',
  },
  themesRow: {
    flexDirection: 'row',
    gap: 8,
  },
  themeChip: {
    flex: 1,
    alignItems: 'center',
    gap: 4,
    padding: 6,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: ChessColors.Border,
    backgroundColor: ChessColors.BgPrimary,
  },
  themeChipActive: {
    borderColor: ChessColors.AccentGreen,
    borderWidth: 1.5,
    backgroundColor: ChessColors.BgElevated,
  },
  swatchGrid: {
    width: 32,
    height: 32,
    borderRadius: 6,
    overflow: 'hidden',
    flexDirection: 'row',
    flexWrap: 'wrap',
  },
  swatchSq: {
    width: 16,
    height: 16,
  },
  themeLabel: {
    color: ChessColors.TextSecondary,
    fontFamily: ChessFonts.semibold,
    fontSize: 10,
  },
  animRow: {
    flexDirection: 'row',
    gap: 8,
  },
  animChip: {
    flex: 1,
    paddingVertical: 10,
    borderRadius: 8,
    backgroundColor: ChessColors.BgPrimary,
    borderWidth: 1,
    borderColor: ChessColors.Border,
    alignItems: 'center',
  },
  animChipActive: {
    backgroundColor: ChessColors.BgElevated,
    borderColor: ChessColors.AccentGreen,
    borderWidth: 1.5,
  },
  animText: {
    color: ChessColors.TextSecondary,
    fontFamily: ChessFonts.semibold,
    fontSize: 12,
  },
  animTextActive: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.bold,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    padding: 20,
  },
  modalSheet: {
    backgroundColor: ChessColors.BgPrimary,
    borderRadius: 16,
    borderWidth: 1,
    borderColor: ChessColors.Border,
    padding: 16,
    gap: 10,
  },
  modalTitle: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.extrabold,
    fontSize: 18,
  },
  ruleItem: {
    color: ChessColors.TextBolder,
    fontFamily: ChessFonts.regular,
    fontSize: 13,
    lineHeight: 18,
  },
});
