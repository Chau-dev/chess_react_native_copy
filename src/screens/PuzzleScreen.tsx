import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { ChessAudioBridge, ChessSfxName } from '../audio/nativeBridge';
import { Chess3DButton } from '../components/ChessButton';
import { ChessBoard } from '../components/ChessBoard';
import { LottieEffectOverlay } from '../components/LottieOverlay';
import { SvgDrawable } from '../components/SvgDrawable';
import { PuzzleCatalog } from '../data/BotAndPuzzleData';
import { boardFromFen, findMoveFromUci, makeMove } from '../engine/ChessEngine';
import { ChessColors, ChessFonts, formatClock } from '../theme/ChessTheme';
import {
  BoardAnimStyle,
  BoardTheme,
  ChessMove,
  moveToUci,
  PieceSet,
} from '../types/chess';

type PuzzleTabMode = 'RATED' | 'DAILY' | 'RUSH';

interface PuzzleScreenProps {
  theme: BoardTheme;
  pieceSet: PieceSet;
  animStyle: BoardAnimStyle;
  showCoords: boolean;
  showLegal: boolean;
  puzzleRating: number;
  startMode?: PuzzleTabMode;
  onUpdatePuzzleRating: (delta: number) => void;
  onPlaySfx?: (sfx: ChessSfxName) => void;
}

export const PuzzleScreen: React.FC<PuzzleScreenProps> = ({
  theme,
  pieceSet,
  animStyle,
  showCoords,
  showLegal,
  puzzleRating,
  startMode = 'RATED',
  onUpdatePuzzleRating,
  onPlaySfx = (s) => ChessAudioBridge.playSfx(s),
}) => {
  const { width: screenW } = useWindowDimensions();
  const [mode, setMode] = useState<PuzzleTabMode>(startMode);
  const [puzzleIdx, setPuzzleIdx] = useState(0);
  const [stepIdx, setStepIdx] = useState(0);
  const [solved, setSolved] = useState(false);
  const [feedback, setFeedback] = useState<string>('Find the best move!');
  const [hintMove, setHintMove] = useState<ChessMove | null>(null);
  const [celebrationKey, setCelebrationKey] = useState(0);

  // Rush state
  const [rushActive, setRushActive] = useState(false);
  const [rushSeconds, setRushSeconds] = useState(180);
  const [rushScore, setRushScore] = useState(0);
  const [rushStrikes, setRushStrikes] = useState(0);

  const puzzles = PuzzleCatalog.PUZZLES;
  const activePuzzle = useMemo(() => {
    if (mode === 'DAILY') return PuzzleCatalog.dailyPuzzle();
    return puzzles[puzzleIdx % puzzles.length];
  }, [mode, puzzleIdx, puzzles]);

  const initialBoard = useMemo(() => boardFromFen(activePuzzle.fen), [activePuzzle.fen]);
  const [boardState, setBoardState] = useState(initialBoard);
  const [lastMove, setLastMove] = useState<ChessMove | null>(null);
  const autoReplyRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const loadPuzzleState = useCallback(() => {
    if (autoReplyRef.current) clearTimeout(autoReplyRef.current);
    setBoardState(boardFromFen(activePuzzle.fen));
    setStepIdx(0);
    setSolved(false);
    setLastMove(null);
    setHintMove(null);
    setFeedback(`${activePuzzle.theme} • Your move`);
  }, [activePuzzle]);

  useEffect(() => {
    loadPuzzleState();
  }, [loadPuzzleState]);

  useEffect(() => {
    setMode(startMode);
  }, [startMode]);

  useEffect(() => {
    if (!rushActive) return;
    const id = setInterval(() => {
      setRushSeconds((prev) => {
        if (prev <= 1) {
          setRushActive(false);
          onPlaySfx('GAME_END');
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(id);
  }, [rushActive, onPlaySfx]);

  const startRush = () => {
    onPlaySfx('GAME_START');
    setMode('RUSH');
    setPuzzleIdx(0);
    setRushScore(0);
    setRushStrikes(0);
    setRushSeconds(180);
    setRushActive(true);
  };

  const handleMoveCommitted = (move: ChessMove) => {
    if (solved) return;
    const expectedUci = activePuzzle.solutionUci[stepIdx];
    const playedUci = moveToUci(move);

    if (playedUci !== expectedUci) {
      onPlaySfx('PUZZLE_INCORRECT');
      setFeedback('Not quite — try another tactic!');
      if (mode === 'RUSH' && rushActive) {
        const nextStrikes = rushStrikes + 1;
        setRushStrikes(nextStrikes);
        if (nextStrikes >= 3) {
          setRushActive(false);
          setFeedback(`Rush over! Score: ${rushScore}`);
        }
      } else {
        onUpdatePuzzleRating(-8);
      }
      return;
    }

    const [afterPlayer] = makeMove(boardState, move);
    setBoardState(afterPlayer);
    setLastMove(move);
    setHintMove(null);
    const nextStep = stepIdx + 1;

    if (nextStep >= activePuzzle.solutionUci.length) {
      onPlaySfx('PUZZLE_CORRECT');
      setSolved(true);
      setStepIdx(nextStep);
      setCelebrationKey((k) => k + 1);
      setFeedback('Solved! Brilliant tactical vision!');
      if (mode === 'RUSH' && rushActive) {
        setRushScore((s) => s + 1);
        autoReplyRef.current = setTimeout(() => {
          setPuzzleIdx((idx) => idx + 1);
        }, 700);
      } else {
        onUpdatePuzzleRating(14);
      }
      return;
    }

    onPlaySfx('MOVE_SELF');
    setStepIdx(nextStep);
    setFeedback('Good move! Keep going...');
    const oppUci = activePuzzle.solutionUci[nextStep];
    autoReplyRef.current = setTimeout(() => {
      const oppMove = findMoveFromUci(afterPlayer, oppUci);
      if (oppMove) {
        const [afterOpp] = makeMove(afterPlayer, oppMove);
        setBoardState(afterOpp);
        setLastMove(oppMove);
        setStepIdx(nextStep + 1);
        onPlaySfx('MOVE_OPPONENT');
      }
    }, 350);
  };

  const boardPx = Math.min(screenW - 24, 420);

  return (
    <ScrollView
      style={styles.root}
      contentContainerStyle={styles.content}
      showsVerticalScrollIndicator={false}>
      {/* Mode Switch Tabs */}
      <View style={styles.tabRow}>
        <ModeTabBtn
          label="Rated"
          icon="color_crown_gold"
          active={mode === 'RATED'}
          onPress={() => {
            onPlaySfx('CLICK');
            setRushActive(false);
            setMode('RATED');
          }}
        />
        <ModeTabBtn
          label="Daily"
          icon="color_calendar_dailypuzzle"
          active={mode === 'DAILY'}
          onPress={() => {
            onPlaySfx('CLICK');
            setRushActive(false);
            setMode('DAILY');
          }}
        />
        <ModeTabBtn
          label="Rush"
          icon="color_puzzle_rush"
          active={mode === 'RUSH'}
          onPress={() => {
            onPlaySfx('CLICK');
            setMode('RUSH');
          }}
        />
      </View>

      {/* Status Header */}
      <View style={styles.statusCard}>
        <View style={styles.statusLeft}>
          <Text style={styles.puzzleTitle}>{activePuzzle.title}</Text>
          <Text style={styles.feedbackText}>{feedback}</Text>
        </View>
        {mode === 'RUSH' ? (
          <View style={styles.rushBadges}>
            <Text style={styles.rushClock}>{formatClock(rushSeconds)}</Text>
            <Text style={styles.rushScore}>
              {rushScore} pts • {'✕'.repeat(rushStrikes)}
            </Text>
          </View>
        ) : (
          <View style={styles.eloBox}>
            <Text style={styles.eloLbl}>Rating</Text>
            <Text style={styles.eloVal}>{puzzleRating}</Text>
          </View>
        )}
      </View>

      {/* Interactive Puzzle Board */}
      <View style={styles.boardCenter}>
        <ChessBoard
          boardState={boardState}
          theme={theme}
          pieceSet={pieceSet}
          animStyle={animStyle}
          interactive={!solved && (mode !== 'RUSH' || rushActive)}
          showCoords={showCoords}
          showLegalMoves={showLegal}
          boardSize={boardPx}
          lastMove={lastMove}
          hintMove={hintMove}
          onMoveCommitted={handleMoveCommitted}
          onIllegalAttempt={() => onPlaySfx('ILLEGAL')}
        />
        <LottieEffectOverlay assetName="sparkles.json" playKey={celebrationKey} />
      </View>

      {/* Action Buttons */}
      <View style={styles.btnRow}>
        {mode === 'RUSH' ? (
          <Chess3DButton
            text={rushActive ? 'Restart Rush' : 'Start 3m Rush'}
            iconName="color_puzzle_rush"
            tone="GOLD"
            height={44}
            fontSize={14}
            onPress={startRush}
            style={{ flex: 1 }}
          />
        ) : (
          <>
            <Chess3DButton
              text="Hint"
              iconName="color_puzzle_hint"
              tone="SECONDARY"
              height={44}
              fontSize={14}
              enabled={!solved}
              onPress={() => {
                onPlaySfx('CLICK');
                const expected = activePuzzle.solutionUci[stepIdx];
                const mv = expected ? findMoveFromUci(boardState, expected) : null;
                if (mv) setHintMove(mv);
              }}
              style={{ flex: 0.7 }}
            />
            <Chess3DButton
              text="Retry"
              iconName="glyph_rectangle_fill_retry"
              tintIcon
              tone="SECONDARY"
              height={44}
              fontSize={14}
              onPress={() => {
                onPlaySfx('CLICK');
                loadPuzzleState();
              }}
              style={{ flex: 0.65 }}
            />
            <Chess3DButton
              text="Next Puzzle"
              tone="PRIMARY"
              height={44}
              fontSize={14}
              onPress={() => {
                onPlaySfx('CLICK');
                setMode('RATED');
                setPuzzleIdx((idx) => idx + 1);
              }}
              style={{ flex: 1 }}
            />
          </>
        )}
      </View>
    </ScrollView>
  );
};

const ModeTabBtn: React.FC<{
  label: string;
  icon: any;
  active: boolean;
  onPress: () => void;
}> = ({ label, icon, active, onPress }) => (
  <Pressable
    onPress={onPress}
    style={[styles.modeTab, active && styles.modeTabActive]}>
    <SvgDrawable name={icon} width={18} />
    <Text style={[styles.modeText, active && styles.modeTextActive]}>{label}</Text>
  </Pressable>
);

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: ChessColors.BgPrimary,
  },
  content: {
    padding: 12,
    gap: 10,
    paddingBottom: 24,
  },
  tabRow: {
    flexDirection: 'row',
    gap: 8,
  },
  modeTab: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    backgroundColor: ChessColors.BgCard,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: ChessColors.Border,
    paddingVertical: 10,
  },
  modeTabActive: {
    backgroundColor: ChessColors.BgElevated,
    borderColor: ChessColors.AccentGreen,
    borderWidth: 1.5,
  },
  modeText: {
    color: ChessColors.TextSecondary,
    fontFamily: ChessFonts.bold,
    fontSize: 13,
  },
  modeTextActive: {
    color: '#FFFFFF',
  },
  statusCard: {
    backgroundColor: ChessColors.BgCard,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ChessColors.Border,
    padding: 12,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 10,
  },
  statusLeft: {
    flex: 1,
  },
  puzzleTitle: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.bold,
    fontSize: 15,
  },
  feedbackText: {
    color: ChessColors.AccentGreen,
    fontFamily: ChessFonts.semibold,
    fontSize: 12,
    marginTop: 2,
  },
  eloBox: {
    alignItems: 'flex-end',
  },
  eloLbl: {
    color: ChessColors.TextMuted,
    fontFamily: ChessFonts.medium,
    fontSize: 10,
  },
  eloVal: {
    color: ChessColors.AccentGold,
    fontFamily: ChessFonts.extrabold,
    fontSize: 17,
  },
  rushBadges: {
    alignItems: 'flex-end',
  },
  rushClock: {
    color: ChessColors.AccentGold,
    fontFamily: ChessFonts.extrabold,
    fontSize: 16,
  },
  rushScore: {
    color: ChessColors.AccentRed,
    fontFamily: ChessFonts.bold,
    fontSize: 11,
  },
  boardCenter: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  btnRow: {
    flexDirection: 'row',
    gap: 8,
  },
});
