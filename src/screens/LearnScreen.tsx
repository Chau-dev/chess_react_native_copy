import React, { useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { ChessAudioBridge, ChessSfxName } from '../audio/nativeBridge';
import { BottomActionsBar, BottomButton } from '../components/BottomActionsBar';
import { ChessButton } from '../components/ChessButton';
import { ChessBoard } from '../components/ChessBoard';
import { ChessCard } from '../components/ChessComponents';
import { SvgDrawable } from '../components/SvgDrawable';
import { OPENINGS } from '../data/OpeningsCatalog';
import {
  boardToFen,
  findMoveFromUci,
  makeMove,
  newGame,
  STANDARD_FEN,
} from '../engine/ChessEngine';
import { ChessColors, ChessFonts } from '../theme/ChessTheme';
import {
  BoardAnimStyle,
  BoardTheme,
  GameVariant,
  MoveRecord,
  OpeningLine,
  PieceSet,
} from '../types/chess';
import { AnalyzeScreen } from './AnalyzeScreen';

interface LearnScreenProps {
  theme: BoardTheme;
  pieceSet: PieceSet;
  animStyle: BoardAnimStyle;
  showCoords: boolean;
  showLegal: boolean;
  reviewStartFen: string;
  reviewVariant: GameVariant;
  reviewMoves: MoveRecord[];
  onLoadLineIntoReview: (startFen: string, variant: GameVariant, moves: MoveRecord[]) => void;
  onPlaySfx?: (sfx: ChessSfxName) => void;
}

export const LearnScreen: React.FC<LearnScreenProps> = ({
  theme,
  pieceSet,
  animStyle,
  showCoords,
  showLegal,
  reviewStartFen,
  reviewVariant,
  reviewMoves,
  onLoadLineIntoReview,
  onPlaySfx = (s) => ChessAudioBridge.playSfx(s),
}) => {
  const { width: screenW } = useWindowDimensions();
  const [subTab, setSubTab] = useState<'REVIEW' | 'OPENINGS'>('REVIEW');
  const [selectedOpening, setSelectedOpening] = useState<OpeningLine>(OPENINGS[0]);
  const [openingPly, setOpeningPly] = useState(4);

  const openingRecords = useMemo(() => {
    let st = newGame('STANDARD');
    const list: MoveRecord[] = [];
    for (let i = 0; i < selectedOpening.uciMoves.length; i++) {
      const mv = findMoveFromUci(st, selectedOpening.uciMoves[i]);
      if (!mv) break;
      const [next, san] = makeMove(st, mv);
      list.push({
        ply: i + 1,
        move: mv,
        san,
        fenAfter: boardToFen(next),
        evalCpAfter: 0,
      });
      st = next;
    }
    return list;
  }, [selectedOpening]);

  const previewBoard = useMemo(() => {
    let st = newGame('STANDARD');
    const count = Math.min(openingPly, openingRecords.length);
    for (let i = 0; i < count; i++) {
      st = makeMove(st, openingRecords[i].move)[0];
    }
    return st;
  }, [openingPly, openingRecords]);

  const lastOpeningMove =
    openingPly > 0 && openingPly <= openingRecords.length
      ? openingRecords[openingPly - 1].move
      : null;

  return (
    <View style={styles.root}>
      {/* Sub-navigation bar */}
      <View style={styles.subTabRow}>
        <Pressable
          onPress={() => {
            onPlaySfx('CLICK');
            setSubTab('REVIEW');
          }}
          style={[styles.subTabBtn, subTab === 'REVIEW' && styles.subTabActive]}>
          <SvgDrawable name="color_magnifier_analysis" width={18} />
          <Text style={[styles.subTabText, subTab === 'REVIEW' && styles.subTabTextActive]}>
            Game Review
          </Text>
        </Pressable>
        <Pressable
          onPress={() => {
            onPlaySfx('CLICK');
            setSubTab('OPENINGS');
          }}
          style={[styles.subTabBtn, subTab === 'OPENINGS' && styles.subTabActive]}>
          <SvgDrawable name="color_explorer" width={18} />
          <Text style={[styles.subTabText, subTab === 'OPENINGS' && styles.subTabTextActive]}>
            Openings Explorer
          </Text>
        </Pressable>
      </View>

      {subTab === 'REVIEW' ? (
        <AnalyzeScreen
          theme={theme}
          pieceSet={pieceSet}
          animStyle={animStyle}
          showCoords={showCoords}
          showLegal={showLegal}
          initialStartFen={reviewStartFen}
          initialVariant={reviewVariant}
          initialMoves={reviewMoves}
          onPlaySfx={onPlaySfx}
        />
      ) : (
        <ScrollView
          style={styles.root}
          contentContainerStyle={styles.openingsContent}
          showsVerticalScrollIndicator={false}>
          <ChessCard>
            <View style={styles.openingHeader}>
              <View style={styles.ecoPill}>
                <Text style={styles.ecoText}>{selectedOpening.eco}</Text>
              </View>
              <View style={{ flex: 1 }}>
                <Text style={styles.openingTitle}>{selectedOpening.name}</Text>
                <Text style={styles.openingSub}>{selectedOpening.subtitle}</Text>
              </View>
            </View>
            <Text style={styles.openingIdea}>{selectedOpening.idea}</Text>

            <View style={styles.previewWrap}>
              <ChessBoard
                boardState={previewBoard}
                theme={theme}
                pieceSet={pieceSet}
                animStyle={animStyle}
                interactive={false}
                showCoords={showCoords}
                showLegalMoves={false}
                boardSize={Math.min(screenW - 72, 290)}
                lastMove={lastOpeningMove}
                historyMoves={openingRecords.map((r) => r.move)}
                currentPly={openingPly}
              />
            </View>

            <BottomActionsBar style={styles.stepRow}>
              <BottomButton
                label="Prev"
                icon="glyph_arrow_chevron_left"
                enabled={openingPly > 0}
                onHoldChanged={() => {}}
                onPress={() => {
                  onPlaySfx('MOVE_SELF');
                  setOpeningPly((p) => Math.max(0, p - 1));
                }}
              />
              <Text style={styles.plyCounter}>
                Ply {openingPly} / {openingRecords.length}
              </Text>
              <BottomButton
                label="Next"
                icon="glyph_arrow_chevron_right"
                enabled={openingPly < openingRecords.length}
                onHoldChanged={() => {}}
                onPress={() => {
                  onPlaySfx('MOVE_SELF');
                  setOpeningPly((p) => Math.min(openingRecords.length, p + 1));
                }}
              />
            </BottomActionsBar>

            <ChessButton
              text="Study Full Line in Review"
              leadingIcon="color_magnifier_analysis"
              tintLeadingIcon={false}
              color="PRIMARY"
              size="LARGE"
              onPress={() => {
                onPlaySfx('CLICK');
                onLoadLineIntoReview(STANDARD_FEN, 'STANDARD', openingRecords);
                setSubTab('REVIEW');
              }}
              style={{ marginTop: 10 }}
            />
          </ChessCard>

          <Text style={styles.catalogHeader}>Classic Repertoire ({OPENINGS.length})</Text>
          {OPENINGS.map((op) => {
            const active = op.id === selectedOpening.id;
            return (
              <Pressable
                key={op.id}
                onPress={() => {
                  onPlaySfx('CLICK');
                  setSelectedOpening(op);
                  setOpeningPly(Math.min(4, op.uciMoves.length));
                }}
                style={[styles.opListCard, active && styles.opListCardActive]}>
                <View style={styles.ecoPill}>
                  <Text style={styles.ecoText}>{op.eco}</Text>
                </View>
                <View style={{ flex: 1 }}>
                  <Text style={styles.opListTitle}>{op.name}</Text>
                  <Text style={styles.opListSub} numberOfLines={1}>
                    {op.subtitle}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </ScrollView>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: ChessColors.BgPrimary,
  },
  subTabRow: {
    flexDirection: 'row',
    gap: 8,
    paddingHorizontal: 12,
    paddingTop: 10,
  },
  subTabBtn: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: ChessColors.BgCard,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: ChessColors.Border,
    paddingVertical: 9,
  },
  subTabActive: {
    backgroundColor: ChessColors.BgElevated,
    borderColor: ChessColors.AccentGreen,
    borderWidth: 1.5,
  },
  subTabText: {
    color: ChessColors.TextSecondary,
    fontFamily: ChessFonts.bold,
    fontSize: 13,
  },
  subTabTextActive: {
    color: '#FFFFFF',
  },
  openingsContent: {
    padding: 12,
    gap: 10,
    paddingBottom: 24,
  },
  openingHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  ecoPill: {
    backgroundColor: 'rgba(129,182,76,0.2)',
    borderRadius: 6,
    paddingHorizontal: 8,
    paddingVertical: 4,
  },
  ecoText: {
    color: ChessColors.AccentGreen,
    fontFamily: ChessFonts.extrabold,
    fontSize: 12,
  },
  openingTitle: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.bold,
    fontSize: 16,
  },
  openingSub: {
    color: ChessColors.TextSecondary,
    fontFamily: ChessFonts.regular,
    fontSize: 12,
  },
  openingIdea: {
    color: ChessColors.TextBolder,
    fontFamily: ChessFonts.regular,
    fontSize: 12,
    lineHeight: 17,
    marginTop: 8,
  },
  previewWrap: {
    alignItems: 'center',
    marginVertical: 12,
  },
  stepRow: {
    backgroundColor: ChessColors.BgOpaque,
    borderRadius: 10,
    paddingHorizontal: 4,
    gap: 8,
  },
  plyCounter: {
    flex: 1,
    textAlign: 'center',
    color: ChessColors.TextSecondary,
    fontFamily: ChessFonts.bold,
    fontSize: 12,
  },
  catalogHeader: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.bold,
    fontSize: 15,
    marginTop: 4,
  },
  opListCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: ChessColors.BgCard,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ChessColors.Border,
    padding: 12,
  },
  opListCardActive: {
    backgroundColor: ChessColors.BgElevated,
    borderColor: ChessColors.AccentGreen,
    borderWidth: 1.5,
  },
  opListTitle: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.bold,
    fontSize: 14,
  },
  opListSub: {
    color: ChessColors.TextSecondary,
    fontFamily: ChessFonts.regular,
    fontSize: 12,
  },
});
