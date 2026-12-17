import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Modal,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
  useWindowDimensions,
} from 'react-native';
import { ChessAudioBridge, ChessSfxName } from '../audio/nativeBridge';
import { Chess3DButton, ChessButton } from '../components/ChessButton';
import { BoardArrow, ChessBoard } from '../components/ChessBoard';
import { CapturedMaterialStrip } from '../components/ChessComponents';
import { EvalBar } from '../components/EvalBar';
import { ClickAndHoldButton, HorizontalMovesRow } from '../components/HorizontalMovesRow';
import { SvgDrawable } from '../components/SvgDrawable';
import { SvgDrawableName } from '../assets/svgDrawables';
import { classifyMove, evaluateStatic, searchBestMove } from '../engine/ChessAi';
import {
  boardFromFen,
  boardToFen,
  capturedSummary,
  makeMove,
  STANDARD_FEN,
} from '../engine/ChessEngine';
import {
  ChessColors,
  ChessFonts,
  classificationSvgName,
  playHistoryNavigationAudio,
  playMoveAudio,
} from '../theme/ChessTheme';
import {
  BoardAnimStyle,
  BoardTheme,
  ChessMove,
  GameVariant,
  MOVE_QUALITY_META,
  MoveRecord,
  PieceSet,
} from '../types/chess';

interface AnalyzeScreenProps {
  theme: BoardTheme;
  pieceSet: PieceSet;
  animStyle: BoardAnimStyle;
  showCoords: boolean;
  showLegal: boolean;
  initialStartFen: string;
  initialVariant: GameVariant;
  initialMoves: MoveRecord[];
  onPlaySfx?: (sfx: ChessSfxName) => void;
}

export const AnalyzeScreen: React.FC<AnalyzeScreenProps> = ({
  theme,
  pieceSet,
  animStyle,
  showCoords,
  showLegal,
  initialStartFen,
  initialVariant,
  initialMoves,
  onPlaySfx = (s) => ChessAudioBridge.playSfx(s),
}) => {
  const { width: screenW } = useWindowDimensions();
  const [startFen, setStartFen] = useState(initialStartFen || STANDARD_FEN);
  const [variant, setVariant] = useState<GameVariant>(initialVariant);
  const [moves, setMoves] = useState<MoveRecord[]>(initialMoves);
  const [plyIdx, setPlyIdx] = useState(initialMoves.length);
  const [flipped, setFlipped] = useState(false);
  const [isScrubbingFast, setIsScrubbingFast] = useState(false);
  const [isHoldFastMoving, setIsHoldFastMoving] = useState(false);
  const [evalWhiteCp, setEvalWhiteCp] = useState(0);
  const [mateIn, setMateIn] = useState<number | null>(null);
  const [bestArrowMove, setBestArrowMove] = useState<ChessMove | null>(null);
  const [showFenDialog, setShowFenDialog] = useState(false);
  const [fenInput, setFenInput] = useState(startFen);

  useEffect(() => {
    setStartFen(initialStartFen || STANDARD_FEN);
    setVariant(initialVariant);
    setMoves(initialMoves);
    setPlyIdx(initialMoves.length);
  }, [initialStartFen, initialVariant, initialMoves]);

  const startBoard = useMemo(() => boardFromFen(startFen, variant), [startFen, variant]);

  const currentState = useMemo(() => {
    if (plyIdx <= 0 || moves.length === 0) return startBoard;
    const clamped = Math.min(plyIdx, moves.length);
    return boardFromFen(moves[clamped - 1].fenAfter, variant);
  }, [plyIdx, moves, startBoard, variant]);

  const stateBeforeLastMove = useMemo(() => {
    if (plyIdx <= 1 || moves.length === 0) return startBoard;
    const prevIdx = Math.min(plyIdx - 1, moves.length);
    return boardFromFen(moves[prevIdx - 1].fenAfter, variant);
  }, [plyIdx, moves, startBoard, variant]);

  const lastRecord = plyIdx > 0 && plyIdx <= moves.length ? moves[plyIdx - 1] : null;
  const { whiteAdv, capByWhite, capByBlack } = useMemo(
    () => capturedSummary(currentState),
    [currentState],
  );

  const historyMoves = useMemo(() => moves.map((m) => m.move), [moves]);
  const isScrubbing = isScrubbingFast || isHoldFastMoving;

  // Asynchronous search evaluation on position change (deferred while fast-scrubbing)
  useEffect(() => {
    if (isScrubbing) {
      const rec = plyIdx > 0 ? moves[plyIdx - 1] ?? null : null;
      const quickEval =
        rec != null
          ? rec.evalCpAfter
          : currentState.turn === 'WHITE'
          ? evaluateStatic(currentState)
          : -evaluateStatic(currentState);
      setEvalWhiteCp(quickEval);
      setMateIn(null);
      setBestArrowMove(null);
      return;
    }

    let active = true;
    const handle = setTimeout(() => {
      const res = searchBestMove(currentState, 3, 220);
      if (!active) return;
      setEvalWhiteCp(res.evalWhiteCp);
      setMateIn(res.mateIn ?? null);
      setBestArrowMove(res.bestMove);
    }, 150);
    return () => {
      active = false;
      clearTimeout(handle);
    };
  }, [currentState, isScrubbing, plyIdx, moves]);

  const navigateAnalyzePly = useCallback(
    (target: number) => {
      const clamped = Math.max(0, Math.min(moves.length, target));
      if (clamped === plyIdx) return;
      setPlyIdx(clamped);
      playHistoryNavigationAudio(clamped, moves, startBoard.turn, null, onPlaySfx);
    },
    [moves, plyIdx, startBoard.turn, onPlaySfx],
  );

  const handleBoardMove = useCallback(
    (move: ChessMove) => {
      const before = currentState;
      const evalBefore = before.turn === 'WHITE' ? evaluateStatic(before) : -evaluateStatic(before);
      const [after, san] = makeMove(before, move);
      const evalAfter = after.turn === 'WHITE' ? evaluateStatic(after) : -evaluateStatic(after);
      const quality = classifyMove(before.turn, evalBefore, evalAfter);

      const newRec: MoveRecord = {
        ply: plyIdx + 1,
        move,
        san,
        fenAfter: boardToFen(after),
        evalCpAfter: evalAfter,
        quality,
      };
      const truncated = moves.slice(0, plyIdx).concat(newRec);
      setMoves(truncated);
      setPlyIdx(truncated.length);

      playMoveAudio({
        stateBeforeTurn: before.turn,
        humanSide: null,
        san,
        moveCastle: !!move.isCastleKingside || !!move.isCastleQueenside,
        moveCapture: move.captured != null || !!move.isEnPassant,
        movePromo: move.promotion != null,
        isOver: after.status !== 'IN_PROGRESS',
        playSfx: onPlaySfx,
      });
    },
    [currentState, plyIdx, moves, onPlaySfx],
  );

  const boardSize = Math.min(screenW - 44, 420);
  const arrows: BoardArrow[] = useMemo(() => {
    if (!bestArrowMove) return [];
    return [{ from: bestArrowMove.from, to: bestArrowMove.to, color: ChessColors.ArrowGreen }];
  }, [bestArrowMove]);

  const evalText =
    mateIn != null
      ? `Mate in ${mateIn}`
      : `Eval ${evalWhiteCp >= 0 ? '+' : ''}${(evalWhiteCp / 100).toFixed(2)}`;

  return (
    <View style={styles.root}>
      {/* Analysis Banner */}
      <View style={styles.bannerCard}>
        <SvgDrawable name="glyph_board_analysis" width={20} tintColor={ChessColors.AccentGreen} />
        <View style={{ flex: 1 }}>
          <Text style={styles.bannerTitle}>{evalText}</Text>
          <Text style={styles.bannerSub}>
            {lastRecord
              ? `Last: ${lastRecord.san}${lastRecord.quality ? ` (${MOVE_QUALITY_META[lastRecord.quality].label})` : ''}`
              : 'Starting Position • Tap pieces or scrub moves'}
          </Text>
        </View>
        {lastRecord?.quality && (
          <SvgDrawable name={classificationSvgName(lastRecord.quality)} width={22} />
        )}
      </View>

      {/* Top Captured Strip */}
      <View style={styles.stripRow}>
        <Text style={styles.sideLabel}>{flipped ? 'White' : 'Black'}</Text>
        <CapturedMaterialStrip
          capturedPieces={flipped ? capByWhite : capByBlack}
          capturedSide={flipped ? 'BLACK' : 'WHITE'}
          advantage={flipped ? Math.max(0, whiteAdv) : Math.max(0, -whiteAdv)}
          pieceSet={pieceSet}
        />
      </View>

      {/* EvalBar + ChessBoard */}
      <View style={styles.boardRow}>
        <EvalBar
          evalWhiteCp={evalWhiteCp}
          mateIn={mateIn}
          flipped={flipped}
          height={boardSize}
        />
        <ChessBoard
          boardState={currentState}
          theme={theme}
          pieceSet={pieceSet}
          animStyle={animStyle}
          flipped={flipped}
          interactive
          showCoords={showCoords}
          showLegalMoves={showLegal}
          boardSize={boardSize}
          lastMove={lastRecord?.move ?? null}
          lastMoveQuality={lastRecord?.quality ?? null}
          arrows={arrows}
          historyMoves={historyMoves}
          currentPly={plyIdx}
          stateBeforeLastMove={stateBeforeLastMove}
          fastMoving={isScrubbingFast || isHoldFastMoving}
          onMoveCommitted={handleBoardMove}
          onIllegalAttempt={() => onPlaySfx('ILLEGAL')}
        />
      </View>

      {/* Bottom Captured Strip */}
      <View style={styles.stripRow}>
        <Text style={styles.sideLabel}>{flipped ? 'Black' : 'White'}</Text>
        <CapturedMaterialStrip
          capturedPieces={flipped ? capByBlack : capByWhite}
          capturedSide={flipped ? 'WHITE' : 'BLACK'}
          advantage={flipped ? Math.max(0, -whiteAdv) : Math.max(0, whiteAdv)}
          pieceSet={pieceSet}
        />
      </View>

      {/* Horizontal Scrubber */}
      <HorizontalMovesRow
        moves={moves}
        currentPly={plyIdx}
        startTurn={startBoard.turn}
        startFullMoveNumber={startBoard.fullMoveNumber}
        onSelectPly={navigateAnalyzePly}
        onFastMovingChanged={setIsScrubbingFast}
      />

      {/* Action Bar */}
      <View style={styles.actionRow}>
        <AnalyzeActionButton
          icon="glyph_arrow_chevron_double_left"
          enabled={plyIdx > 0}
          onPress={() => navigateAnalyzePly(0)}
        />
        <ClickAndHoldButton
          iconName="glyph_arrow_chevron_left"
          enabled={plyIdx > 0}
          onStep={() => navigateAnalyzePly(plyIdx - 1)}
          onHoldChanged={setIsHoldFastMoving}
        />
        <ClickAndHoldButton
          iconName="glyph_arrow_chevron_right"
          enabled={plyIdx < moves.length}
          onStep={() => navigateAnalyzePly(plyIdx + 1)}
          onHoldChanged={setIsHoldFastMoving}
        />
        <AnalyzeActionButton
          icon="glyph_arrow_chevron_double_right"
          enabled={plyIdx < moves.length}
          onPress={() => navigateAnalyzePly(moves.length)}
        />
        <AnalyzeActionButton
          icon="glyph_board_rotate"
          enabled
          onPress={() => {
            onPlaySfx('CLICK');
            setFlipped((f) => !f);
          }}
        />
        <AnalyzeActionButton
          icon="glyph_rectangle_fill_retry"
          enabled
          onPress={() => {
            onPlaySfx('CLICK');
            setFenInput(boardToFen(currentState));
            setShowFenDialog(true);
          }}
        />
      </View>

      <Modal
        visible={showFenDialog}
        transparent
        animationType="fade"
        onRequestClose={() => setShowFenDialog(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Position FEN / Reset</Text>
            <TextInput
              value={fenInput}
              onChangeText={setFenInput}
              style={styles.fenInput}
              multiline
            />
            <View style={styles.modalActions}>
              <Chess3DButton
                text="Load FEN"
                tone="PRIMARY"
                height={40}
                fontSize={13}
                onPress={() => {
                  const t = fenInput.trim();
                  if (t) {
                    setStartFen(t);
                    setMoves([]);
                    setPlyIdx(0);
                  }
                  setShowFenDialog(false);
                }}
                style={{ flex: 1 }}
              />
              <Chess3DButton
                text="Reset Start"
                tone="SECONDARY"
                height={40}
                fontSize={13}
                onPress={() => {
                  setStartFen(STANDARD_FEN);
                  setVariant('STANDARD');
                  setMoves([]);
                  setPlyIdx(0);
                  setShowFenDialog(false);
                }}
                style={{ flex: 1 }}
              />
            </View>
            <ChessButton
              text="Close"
              color="GHOST_LINK"
              size="MEDIUM"
              onPress={() => setShowFenDialog(false)}
            />
          </View>
        </View>
      </Modal>
    </View>
  );
};

const AnalyzeActionButton: React.FC<{
  icon: SvgDrawableName;
  enabled: boolean;
  onPress: () => void;
}> = ({ icon, enabled, onPress }) => (
  <Pressable
    disabled={!enabled}
    onPress={onPress}
    style={[styles.barBtn, { opacity: enabled ? 1 : 0.35 }]}>
    <SvgDrawable name={icon} width={20} tintColor="#FFFFFF" />
  </Pressable>
);

const styles = StyleSheet.create({
  root: {
    flex: 1,
    padding: 10,
    gap: 8,
  },
  bannerCard: {
    backgroundColor: ChessColors.BgCard,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: ChessColors.Border,
    paddingHorizontal: 12,
    paddingVertical: 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  bannerTitle: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.bold,
    fontSize: 14,
  },
  bannerSub: {
    color: ChessColors.TextSecondary,
    fontFamily: ChessFonts.regular,
    fontSize: 12,
  },
  stripRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 4,
  },
  sideLabel: {
    color: ChessColors.TextSecondary,
    fontFamily: ChessFonts.bold,
    fontSize: 12,
  },
  boardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  actionRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  barBtn: {
    flex: 1,
    height: 36,
    borderRadius: 8,
    backgroundColor: ChessColors.BgElevated,
    alignItems: 'center',
    justifyContent: 'center',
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
    gap: 12,
  },
  modalTitle: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.bold,
    fontSize: 16,
  },
  fenInput: {
    backgroundColor: ChessColors.BgCard,
    borderRadius: 8,
    borderWidth: 1,
    borderColor: ChessColors.Border,
    color: '#FFFFFF',
    fontFamily: ChessFonts.regular,
    fontSize: 12,
    padding: 10,
  },
  modalActions: {
    flexDirection: 'row',
    gap: 8,
  },
});
