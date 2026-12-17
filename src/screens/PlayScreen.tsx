import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SvgDrawableName } from '../assets/svgDrawables';
import { ChessAudioBridge, ChessSfxName } from '../audio/nativeBridge';
import { BotPortraitImage } from '../components/BotPortraitImage';
import { Chess3DButton } from '../components/ChessButton';
import { ChessBoard } from '../components/ChessBoard';
import {
  BotSpeechBubble,
  CapturedMaterialStrip,
  ChessCard,
  OptionSwitchRow,
} from '../components/ChessComponents';
import { EvalBar } from '../components/EvalBar';
import { ClickAndHoldButton, HorizontalMovesRow } from '../components/HorizontalMovesRow';
import { LottieEffectOverlay } from '../components/LottieOverlay';
import { SvgDrawable } from '../components/SvgDrawable';
import { CeeRuntime } from '../cee/CeeRuntime';
import { BotCatalog } from '../data/BotAndPuzzleData';
import { BotChatEngine } from '../engine/BotChatEngine';
import { classifyMove, evaluateStatic, searchBestMove } from '../engine/ChessAi';
import {
  boardFromFen,
  BoardState,
  boardToFen,
  capturedSummary,
  makeMove,
  newGame,
  repetitionKey,
  STANDARD_FEN,
} from '../engine/ChessEngine';
import {
  BotChatTiming,
  greetingForStandardBot,
} from '../engine/StandardBotChatEvaluator';
import {
  ChessColors,
  ChessFonts,
  formatClock,
  playHistoryNavigationAudio,
  playMoveAudio,
} from '../theme/ChessTheme';
import {
  BoardAnimStyle,
  BoardTheme,
  BotChatMessage,
  BotProfile,
  ChessMove,
  GameStatus,
  GameVariant,
  isGameOverStatus,
  MoveRecord,
  moveToUci,
  oppositeSide,
  PieceSet,
  Side,
  TIME_CONTROLS,
  TimeControl,
  VARIANT_META,
} from '../types/chess';
import { BotDirectoryModal } from './BotDirectoryModal';

export type PlayMode = 'BOTS' | 'COACH' | 'PASS_AND_PLAY';
type SideChoice = 'WHITE' | 'RANDOM' | 'BLACK';

interface PlayScreenProps {
  theme: BoardTheme;
  pieceSet: PieceSet;
  animStyle: BoardAnimStyle;
  showCoords: boolean;
  showLegal: boolean;
  showLiveEval: boolean;
  autoFlipPassPlay: boolean;
  botVoiceEnabled: boolean;
  botChatEnabled: boolean;
  selectedBot: BotProfile;
  selectedVariant: GameVariant;
  launchSeq?: number;
  launchMode?: PlayMode | null;
  launchTimeControl?: TimeControl | null;
  launchAutoStart?: boolean;
  isSpeaking?: boolean;
  activeViseme?: string | null;
  onSelectBot: (bot: BotProfile) => void;
  onSelectVariant: (variant: GameVariant) => void;
  onPlaySfx?: (sfx: ChessSfxName) => void;
  onSpeakBot?: (text: string, audioUrlHash?: string | null) => void;
  onStopSpeech?: () => void;
  onToggleBotVoice: () => void;
  onToggleBotChat: () => void;
  onToggleLiveEval?: (v: boolean) => void;
  onToggleLegal?: (v: boolean) => void;
  onToggleCoords?: (v: boolean) => void;
  onGameCompleted: (humanWon: boolean) => void;
  onOpenAnalyze: (startFen: string, variant: GameVariant, moves: MoveRecord[]) => void;
}

export const PlayScreen: React.FC<PlayScreenProps> = ({
  theme,
  pieceSet,
  animStyle,
  showCoords,
  showLegal,
  showLiveEval,
  autoFlipPassPlay,
  botVoiceEnabled,
  botChatEnabled,
  selectedBot,
  selectedVariant,
  launchSeq = 0,
  launchMode = null,
  launchTimeControl = null,
  launchAutoStart = false,
  isSpeaking = false,
  activeViseme = null,
  onSelectBot,
  onSelectVariant,
  onPlaySfx = (s) => ChessAudioBridge.playSfx(s),
  onSpeakBot = (t, h) => ChessAudioBridge.speak(t, { audioUrlHash: h }),
  onStopSpeech = () => ChessAudioBridge.stopSpeech(),
  onToggleBotVoice,
  onToggleBotChat,
  onToggleLiveEval,
  onToggleLegal,
  onToggleCoords,
  onGameCompleted,
  onOpenAnalyze,
}) => {
  const { width: screenW } = useWindowDimensions();

  const [inSetup, setInSetup] = useState(true);
  const [playMode, setPlayMode] = useState<PlayMode>('BOTS');
  const [sidePref, setSidePref] = useState<SideChoice>('WHITE');
  const [selectedTc, setSelectedTc] = useState<TimeControl>(TIME_CONTROLS[4]);
  const [showBotDirectory, setShowBotDirectory] = useState(false);

  const [humanSide, setHumanSide] = useState<Side>('WHITE');
  const [flipped, setFlipped] = useState(false);
  const [startFen, setStartFen] = useState(STANDARD_FEN);
  const [board, setBoard] = useState(() => newGame(selectedVariant));
  const [history, setHistory] = useState<MoveRecord[]>([]);
  const historyMoves = useMemo(() => history.map((h) => h.move), [history]);
  const [viewPly, setViewPly] = useState(0);
  const [isScrubbingFast, setIsScrubbingFast] = useState(false);
  const [isHoldFastMoving, setIsHoldFastMoving] = useState(false);

  const [whiteSec, setWhiteSec] = useState(600);
  const [blackSec, setBlackSec] = useState(600);
  const [evalWhiteCp, setEvalWhiteCp] = useState(0);
  const [botThinking, setBotThinking] = useState(false);
  const [hintMove, setHintMove] = useState<ChessMove | null>(null);
  const [botChat, setBotChat] = useState<BotChatMessage | null>(null);
  const [botChatSeq, setBotChatSeq] = useState(0);
  const [showOptionsDialog, setShowOptionsDialog] = useState(false);
  const [showResignConfirm, setShowResignConfirm] = useState(false);
  const [showGameOverDialog, setShowGameOverDialog] = useState(false);
  const [celebrationKey, setCelebrationKey] = useState(0);

  const coachProfile = useMemo<BotProfile>(() => {
    const bots = BotCatalog.getBots();
    return (
      bots.find((b) => b.username.toLowerCase() === 'david-bot') ?? {
        id: 'david',
        name: 'Coach David',
        elo: 1400,
        tagline: 'Interactive talking coach with real-time feedback.',
        avatarName: 'bot_david',
        depth: 3,
        randomnessCp: 25,
        username: 'David-Bot',
        groupName: 'Coach',
        book: 'positional',
        isV2: true,
      }
    );
  }, []);

  const activeOpponent = playMode === 'COACH' ? coachProfile : selectedBot;
  const timersRef = useRef<ReturnType<typeof setTimeout>[]>([]);

  const clearScheduled = useCallback(() => {
    timersRef.current.forEach((t) => clearTimeout(t));
    timersRef.current = [];
  }, []);

  const scheduleTimeout = useCallback((fn: () => void, ms: number) => {
    const id = setTimeout(fn, ms);
    timersRef.current.push(id);
    return id;
  }, []);

  const deliverBotChat = useCallback(
    (msg: BotChatMessage, mode: PlayMode) => {
      if (mode === 'PASS_AND_PLAY') return;
      if (mode === 'BOTS' && !botChatEnabled) return;
      setBotChat(msg);
      setBotChatSeq((s) => s + 1);
      if (mode === 'COACH' && botVoiceEnabled) {
        onSpeakBot(msg.text, msg.audioUrlHash ?? null);
      }
    },
    [botChatEnabled, botVoiceEnabled, onSpeakBot],
  );

  const startNewGame = useCallback(
    (
      overrideMode: PlayMode = playMode,
      overrideTc: TimeControl = selectedTc,
      overrideVariant: GameVariant = selectedVariant,
      overrideBot: BotProfile = selectedBot,
    ) => {
      clearScheduled();
      onStopSpeech();
      const resolvedHuman: Side =
        sidePref === 'WHITE'
          ? 'WHITE'
          : sidePref === 'BLACK'
            ? 'BLACK'
            : Math.random() < 0.5
              ? 'WHITE'
              : 'BLACK';
      const initial = newGame(overrideVariant);
      const fen = boardToFen(initial);

      CeeRuntime.resetGame(fen, resolvedHuman);

      setInSetup(false);
      setPlayMode(overrideMode);
      setSelectedTc(overrideTc);
      setHumanSide(resolvedHuman);
      setFlipped(overrideMode !== 'PASS_AND_PLAY' && resolvedHuman === 'BLACK');
      setStartFen(fen);
      setBoard(initial);
      setHistory([]);
      setViewPly(0);
      setWhiteSec(overrideTc.baseSeconds);
      setBlackSec(overrideTc.baseSeconds);
      setEvalWhiteCp(0);
      setBotThinking(false);
      setHintMove(null);
      setShowGameOverDialog(false);
      setShowResignConfirm(false);
      setCelebrationKey(0);
      onPlaySfx('GAME_START');

      const opp = overrideMode === 'COACH' ? coachProfile : overrideBot;
      if (overrideMode === 'COACH') {
        const g = BotChatEngine.greetingForBot(opp, overrideVariant, resolvedHuman);
        deliverBotChat(g, 'COACH');
      } else if (overrideMode === 'BOTS') {
        const g = greetingForStandardBot(opp);
        if (g) deliverBotChat(g, 'BOTS');
        else setBotChat(null);
      } else {
        setBotChat(null);
      }
    },
    [
      playMode,
      selectedTc,
      selectedVariant,
      selectedBot,
      sidePref,
      coachProfile,
      clearScheduled,
      onStopSpeech,
      onPlaySfx,
      deliverBotChat,
    ],
  );

  // External launches from Home
  const lastLaunchSeqRef = useRef(0);
  useEffect(() => {
    if (launchSeq > 0 && launchSeq !== lastLaunchSeqRef.current) {
      lastLaunchSeqRef.current = launchSeq;
      const m = launchMode ?? playMode;
      const tc = launchTimeControl ?? selectedTc;
      if (launchAutoStart) {
        startNewGame(m, tc, selectedVariant, selectedBot);
      } else {
        setPlayMode(m);
        setSelectedTc(tc);
        setInSetup(true);
      }
    }
  }, [
    launchSeq,
    launchMode,
    launchTimeControl,
    launchAutoStart,
    playMode,
    selectedTc,
    selectedVariant,
    selectedBot,
    startNewGame,
  ]);

  useEffect(() => () => clearScheduled(), [clearScheduled]);

  const finishWithStatus = useCallback(
    (status: GameStatus) => {
      clearScheduled();
      const updated: BoardState = { ...board, status };
      setBoard(updated);
      setBotThinking(false);
      setShowGameOverDialog(true);

      const humanWon =
        (humanSide === 'WHITE' &&
          (status === 'CHECKMATE_WHITE_WINS' ||
            status === 'VARIANT_WHITE_WINS' ||
            status === 'RESIGN_BLACK' ||
            status === 'TIMEOUT_BLACK_WINS')) ||
        (humanSide === 'BLACK' &&
          (status === 'CHECKMATE_BLACK_WINS' ||
            status === 'VARIANT_BLACK_WINS' ||
            status === 'RESIGN_WHITE' ||
            status === 'TIMEOUT_WHITE_WINS'));
      const isDraw =
        status === 'STALEMATE' ||
        status === 'DRAW_REPETITION' ||
        status === 'DRAW_FIFTY_MOVE' ||
        status === 'DRAW_INSUFFICIENT_MATERIAL' ||
        status === 'DRAW_AGREEMENT';

      if (isDraw) onPlaySfx('GAME_DRAW');
      else if (humanWon || playMode === 'PASS_AND_PLAY') {
        onPlaySfx('GAME_WIN');
        setCelebrationKey((k) => k + 1);
      } else {
        onPlaySfx('GAME_LOSE');
      }
      onGameCompleted(humanWon);
    },
    [board, humanSide, playMode, clearScheduled, onPlaySfx, onGameCompleted],
  );

  // Clock countdown loop
  useEffect(() => {
    if (inSetup || selectedTc.baseSeconds <= 0 || isGameOverStatus(board.status)) return;
    const id = setInterval(() => {
      if (board.turn === 'WHITE') {
        setWhiteSec((prev) => {
          if (prev <= 1) {
            finishWithStatus('TIMEOUT_BLACK_WINS');
            return 0;
          }
          if (prev === 11) onPlaySfx('TEN_SECONDS');
          return prev - 1;
        });
      } else {
        setBlackSec((prev) => {
          if (prev <= 1) {
            finishWithStatus('TIMEOUT_WHITE_WINS');
            return 0;
          }
          if (prev === 11) onPlaySfx('TEN_SECONDS');
          return prev - 1;
        });
      }
    }, 1000);
    return () => clearInterval(id);
  }, [inSetup, selectedTc.baseSeconds, board.status, board.turn, finishWithStatus, onPlaySfx]);

  // Standard Bot think timeout chat lines (15s, 60s, 180s)
  useEffect(() => {
    if (
      inSetup ||
      playMode !== 'BOTS' ||
      !botChatEnabled ||
      isGameOverStatus(board.status) ||
      board.turn !== humanSide
    ) {
      return;
    }
    const t15 = setTimeout(() => {
      const msg = CeeRuntime.evaluateStandardBotTimeout(15, activeOpponent);
      if (msg) deliverBotChat(msg, 'BOTS');
    }, 15_000);
    const t60 = setTimeout(() => {
      const msg = CeeRuntime.evaluateStandardBotTimeout(60, activeOpponent);
      if (msg) deliverBotChat(msg, 'BOTS');
    }, 60_000);
    const t180 = setTimeout(() => {
      const msg = CeeRuntime.evaluateStandardBotTimeout(180, activeOpponent);
      if (msg) deliverBotChat(msg, 'BOTS');
    }, 180_000);
    return () => {
      clearTimeout(t15);
      clearTimeout(t60);
      clearTimeout(t180);
    };
  }, [inSetup, playMode, botChatEnabled, board.status, board.turn, humanSide, activeOpponent, deliverBotChat]);

  const applyCommittedMove = useCallback(
    async (
      curBoard: BoardState,
      curHistory: MoveRecord[],
      move: ChessMove,
    ): Promise<{ nextBoard: BoardState; nextHistory: MoveRecord[]; hasChat: boolean } | null> => {
      const repMap: Record<string, number> = { [repetitionKey(boardFromFen(startFen, selectedVariant))]: 1 };
      for (const r of curHistory) {
        const key = repetitionKey(boardFromFen(r.fenAfter, selectedVariant));
        repMap[key] = (repMap[key] ?? 0) + 1;
      }

      const evalBefore = curBoard.turn === 'WHITE' ? evaluateStatic(curBoard) : -evaluateStatic(curBoard);
      const [nextBoard, san] = makeMove(curBoard, move, repMap);
      const evalAfter = nextBoard.turn === 'WHITE' ? evaluateStatic(nextBoard) : -evaluateStatic(nextBoard);
      const quality = classifyMove(curBoard.turn, evalBefore, evalAfter);

      const rec: MoveRecord = {
        ply: curHistory.length + 1,
        move,
        san,
        fenAfter: boardToFen(nextBoard),
        evalCpAfter: evalAfter,
        quality,
      };
      const nextHistory = [...curHistory, rec];

      setBoard(nextBoard);
      setHistory(nextHistory);
      setViewPly(nextHistory.length);
      setEvalWhiteCp(evalAfter);
      setHintMove(null);

      if (selectedTc.baseSeconds > 0 && selectedTc.incrementSeconds > 0) {
        if (curBoard.turn === 'WHITE') setWhiteSec((s) => s + selectedTc.incrementSeconds);
        else setBlackSec((s) => s + selectedTc.incrementSeconds);
      }

      playMoveAudio({
        stateBeforeTurn: curBoard.turn,
        humanSide: playMode === 'PASS_AND_PLAY' ? null : humanSide,
        san,
        moveCastle: !!move.isCastleKingside || !!move.isCastleQueenside,
        moveCapture: move.captured != null || !!move.isEnPassant,
        movePromo: move.promotion != null,
        isOver: isGameOverStatus(nextBoard.status),
        playSfx: onPlaySfx,
      });

      if (playMode === 'PASS_AND_PLAY' && autoFlipPassPlay && !isGameOverStatus(nextBoard.status)) {
        setFlipped(nextBoard.turn === 'BLACK');
      }

      let emittedChat = false;
      if (playMode !== 'PASS_AND_PLAY') {
        const msg = await CeeRuntime.reactToMove({
          bot: activeOpponent,
          beforeState: curBoard,
          afterState: nextBoard,
          move,
          san,
          mover: curBoard.turn,
          humanSide,
          quality,
          evalWhiteCp: evalAfter,
          history: nextHistory,
          initialFen: startFen,
          useNativeStandardBotCee: playMode === 'BOTS',
        });
        if (msg) {
          emittedChat = true;
          const delayMs = BotChatTiming.chatDelayMs(playMode === 'COACH');
          scheduleTimeout(() => deliverBotChat(msg, playMode), delayMs);
        }
      }

      if (isGameOverStatus(nextBoard.status)) {
        scheduleTimeout(() => finishWithStatus(nextBoard.status), 450);
      }

      return { nextBoard, nextHistory, hasChat: emittedChat };
    },
    [
      startFen,
      selectedVariant,
      selectedTc,
      playMode,
      humanSide,
      autoFlipPassPlay,
      activeOpponent,
      onPlaySfx,
      deliverBotChat,
      scheduleTimeout,
      finishWithStatus,
    ],
  );

  // Bot move turn orchestration
  const triggerBotTurn = useCallback(
    (curBoard: BoardState, curHistory: MoveRecord[], hasChat: boolean) => {
      if (
        playMode === 'PASS_AND_PLAY' ||
        isGameOverStatus(curBoard.status) ||
        curBoard.turn === humanSide
      ) {
        return;
      }
      setBotThinking(true);
      const waitMs = BotChatTiming.botMoveWaitMs(hasChat, playMode === 'COACH');
      scheduleTimeout(async () => {
        const bestMove = await CeeRuntime.computeBotMove(
          activeOpponent,
          curBoard,
          startFen,
          curHistory.map((h) => h.move),
        );
        setBotThinking(false);
        if (bestMove) {
          await applyCommittedMove(curBoard, curHistory, bestMove);
        }
      }, waitMs);
    },
    [playMode, humanSide, activeOpponent, startFen, scheduleTimeout, applyCommittedMove],
  );

  // Auto-start bot turn when human chose Black
  useEffect(() => {
    if (
      !inSetup &&
      playMode !== 'PASS_AND_PLAY' &&
      board.status === 'IN_PROGRESS' &&
      board.turn !== humanSide &&
      !botThinking &&
      history.length === 0
    ) {
      triggerBotTurn(board, history, false);
    }
  }, [inSetup, playMode, board, humanSide, botThinking, history, triggerBotTurn]);

  const handleHumanMove = useCallback(
    async (move: ChessMove) => {
      if (viewPly !== history.length || botThinking || isGameOverStatus(board.status)) return;
      if (playMode !== 'PASS_AND_PLAY' && board.turn !== humanSide) return;
      const res = await applyCommittedMove(board, history, move);
      if (res && !isGameOverStatus(res.nextBoard.status)) {
        triggerBotTurn(res.nextBoard, res.nextHistory, res.hasChat);
      }
    },
    [viewPly, history, botThinking, board, playMode, humanSide, applyCommittedMove, triggerBotTurn],
  );

  const handleUndo = useCallback(() => {
    if (history.length === 0 || isGameOverStatus(board.status) || botThinking) return;
    onPlaySfx('CLICK');
    clearScheduled();
    const dropCount = playMode !== 'PASS_AND_PLAY' && board.turn === humanSide && history.length >= 2 ? 2 : 1;
    const trimmed = history.slice(0, Math.max(0, history.length - dropCount));
    const targetFen = trimmed.length > 0 ? trimmed[trimmed.length - 1].fenAfter : startFen;
    setBoard(boardFromFen(targetFen, selectedVariant));
    setHistory(trimmed);
    setViewPly(trimmed.length);
    setHintMove(null);
    CeeRuntime.trimStandardChatToPlies(trimmed.length);
  }, [history, board.status, board.turn, botThinking, playMode, humanSide, startFen, selectedVariant, onPlaySfx, clearScheduled]);

  const startBoardObj = useMemo(() => boardFromFen(startFen, selectedVariant), [startFen, selectedVariant]);
  const displayBoard = useMemo(() => {
    if (viewPly <= 0 || history.length === 0) return startBoardObj;
    const idx = Math.min(viewPly, history.length) - 1;
    return boardFromFen(history[idx].fenAfter, selectedVariant);
  }, [viewPly, history, startBoardObj, selectedVariant]);

  const stateBeforeDisplayMove = useMemo(() => {
    if (viewPly <= 1 || history.length === 0) return startBoardObj;
    const idx = Math.min(viewPly - 1, history.length) - 1;
    return boardFromFen(history[idx].fenAfter, selectedVariant);
  }, [viewPly, history, startBoardObj, selectedVariant]);

  const navigatePlayPly = useCallback(
    (target: number) => {
      const clamped = Math.max(0, Math.min(history.length, target));
      if (clamped === viewPly) return;
      setViewPly(clamped);
      playHistoryNavigationAudio(
        clamped,
        history,
        startBoardObj.turn,
        playMode === 'PASS_AND_PLAY' ? null : humanSide,
        onPlaySfx,
      );
    },
    [history, viewPly, startBoardObj.turn, playMode, humanSide, onPlaySfx],
  );

  const { whiteAdv, capByWhite, capByBlack } = useMemo(
    () => capturedSummary(displayBoard),
    [displayBoard],
  );

  // SETUP HUB UI
  if (inSetup) {
    const quickBots = BotCatalog.getBots().slice(0, 6);
    return (
      <ScrollView
        style={styles.setupRoot}
        contentContainerStyle={styles.setupContent}
        showsVerticalScrollIndicator={false}>
        <Text style={styles.setupTitle}>New Game</Text>

        {/* Mode Selector */}
        <View style={styles.modeGrid}>
          <ModeTile
            label="Vs Bots"
            icon="color_bots"
            active={playMode === 'BOTS'}
            onPress={() => {
              onPlaySfx('CLICK');
              setPlayMode('BOTS');
            }}
          />
          <ModeTile
            label="Coach David"
            icon="color_coach_david"
            active={playMode === 'COACH'}
            onPress={() => {
              onPlaySfx('CLICK');
              setPlayMode('COACH');
            }}
          />
          <ModeTile
            label="Pass & Play"
            icon="color_chess_rules"
            active={playMode === 'PASS_AND_PLAY'}
            onPress={() => {
              onPlaySfx('CLICK');
              setPlayMode('PASS_AND_PLAY');
            }}
          />
        </View>

        {playMode === 'BOTS' && (
          <ChessCard>
            <View style={styles.cardHeader}>
              <Text style={styles.cardTitle}>Opponent: {selectedBot.name} ({selectedBot.elo})</Text>
              <Pressable onPress={() => setShowBotDirectory(true)}>
                <Text style={styles.linkText}>All Bots ({BotCatalog.getBots().length})</Text>
              </Pressable>
            </View>
            <Text style={styles.botSub}>{selectedBot.tagline}</Text>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 10 }}>
              <View style={styles.botStrip}>
                {quickBots.map((b) => {
                  const sel = b.id === selectedBot.id && b.username === selectedBot.username;
                  return (
                    <Pressable
                      key={`${b.id}_${b.username}`}
                      onPress={() => {
                        onPlaySfx('CLICK');
                        onSelectBot(b);
                      }}
                      style={[styles.botMini, sel && styles.botMiniSel]}>
                      <BotPortraitImage bot={b} size={46} borderRadius={10} />
                      <Text style={styles.botMiniName} numberOfLines={1}>{b.name}</Text>
                      <Text style={styles.botMiniElo}>{b.elo}</Text>
                    </Pressable>
                  );
                })}
              </View>
            </ScrollView>
          </ChessCard>
        )}

        {/* Play As Side */}
        {playMode !== 'PASS_AND_PLAY' && (
          <ChessCard>
            <Text style={styles.cardTitle}>Play As</Text>
            <View style={styles.sideRow}>
              {(['WHITE', 'RANDOM', 'BLACK'] as SideChoice[]).map((sc) => {
                const active = sc === sidePref;
                return (
                  <Pressable
                    key={sc}
                    onPress={() => {
                      onPlaySfx('CLICK');
                      setSidePref(sc);
                    }}
                    style={[styles.sideBtn, active && styles.sideBtnActive]}>
                    <SvgDrawable
                      name={sc === 'BLACK' ? 'piece_bk' : 'piece_wk'}
                      width={26}
                    />
                    <Text style={styles.sideBtnText}>{sc === 'RANDOM' ? 'Random' : sc === 'WHITE' ? 'White' : 'Black'}</Text>
                  </Pressable>
                );
              })}
            </View>
          </ChessCard>
        )}

        {/* Time Control */}
        <ChessCard>
          <Text style={styles.cardTitle}>Time Control</Text>
          <View style={styles.tcGrid}>
            {TIME_CONTROLS.map((tc) => {
              const active = tc.label === selectedTc.label;
              return (
                <Pressable
                  key={tc.label}
                  onPress={() => {
                    onPlaySfx('CLICK');
                    setSelectedTc(tc);
                  }}
                  style={[styles.tcChip, active && styles.tcChipActive]}>
                  <Text style={styles.tcLabel}>{tc.label}</Text>
                  <Text style={styles.tcCat}>{tc.category}</Text>
                </Pressable>
              );
            })}
          </View>
        </ChessCard>

        {/* Chess Variant */}
        <ChessCard>
          <Text style={styles.cardTitle}>Variant</Text>
          <View style={styles.variantRow}>
            {(Object.keys(VARIANT_META) as GameVariant[]).map((v) => {
              const active = v === selectedVariant;
              return (
                <Pressable
                  key={v}
                  onPress={() => {
                    onPlaySfx('CLICK');
                    onSelectVariant(v);
                  }}
                  style={[styles.varChip, active && styles.varChipActive]}>
                  <Text style={styles.varText}>{VARIANT_META[v].title}</Text>
                </Pressable>
              );
            })}
          </View>
        </ChessCard>

        <Chess3DButton
          text="Start Game"
          tone="PRIMARY"
          height={54}
          fontSize={18}
          onPress={() => startNewGame(playMode, selectedTc, selectedVariant, selectedBot)}
        />

        <BotDirectoryModal
          visible={showBotDirectory}
          selectedBot={selectedBot}
          onSelect={(b) => {
            onSelectBot(b);
            setShowBotDirectory(false);
          }}
          onDismiss={() => setShowBotDirectory(false)}
        />
      </ScrollView>
    );
  }

  // LIVE PLAY ARENA
  const lastRecord = viewPly > 0 && viewPly <= history.length ? history[viewPly - 1] : null;
  const isLivePosition = viewPly === history.length;
  const topSide: Side = flipped ? 'WHITE' : 'BLACK';
  const bottomSide: Side = flipped ? 'BLACK' : 'WHITE';
  const topClockSec = topSide === 'WHITE' ? whiteSec : blackSec;
  const bottomClockSec = bottomSide === 'WHITE' ? whiteSec : blackSec;
  const boardPx = Math.min(screenW - (showLiveEval ? 36 : 16), 420);

  return (
    <View style={styles.arenaRoot}>
      {/* Bot / Coach Speech Bubble */}
      {playMode !== 'PASS_AND_PLAY' && (playMode === 'COACH' || botChatEnabled) && (
        <View style={styles.speechWrap}>
          <BotSpeechBubble
            bot={activeOpponent}
            message={botChat}
            triggerSeq={botChatSeq}
            voiceEnabled={botVoiceEnabled}
            isSpeaking={isSpeaking}
            activeViseme={activeViseme}
            useAnimatedCoach={playMode === 'COACH'}
            textOnly={playMode === 'BOTS'}
            onToggleVoice={onToggleBotVoice}
            onReplayVoice={(t) => onSpeakBot(t, botChat?.audioUrlHash ?? null)}
            onRetryMistake={playMode === 'COACH' ? handleUndo : undefined}
          />
        </View>
      )}

      {/* Top Player Row */}
      <PlayerBar
        name={
          playMode === 'PASS_AND_PLAY'
            ? topSide === 'WHITE'
              ? 'White'
              : 'Black'
            : `${activeOpponent.name} (${activeOpponent.elo})`
        }
        bot={playMode !== 'PASS_AND_PLAY' ? activeOpponent : null}
        isTurn={displayBoard.turn === topSide && !isGameOverStatus(displayBoard.status)}
        capturedPieces={topSide === 'WHITE' ? capByWhite : capByBlack}
        capturedSide={oppositeSide(topSide)}
        advantage={topSide === 'WHITE' ? Math.max(0, whiteAdv) : Math.max(0, -whiteAdv)}
        clockSeconds={selectedTc.baseSeconds > 0 ? topClockSec : null}
        pieceSet={pieceSet}
      />

      {/* Board + Optional Eval Bar */}
      <View style={styles.boardRow}>
        {showLiveEval && (
          <EvalBar evalWhiteCp={evalWhiteCp} flipped={flipped} height={boardPx} />
        )}
        <ChessBoard
          boardState={displayBoard}
          theme={theme}
          pieceSet={pieceSet}
          animStyle={animStyle}
          flipped={flipped}
          interactive={
            isLivePosition &&
            !botThinking &&
            displayBoard.status === 'IN_PROGRESS' &&
            (playMode === 'PASS_AND_PLAY' || displayBoard.turn === humanSide)
          }
          showCoords={showCoords}
          showLegalMoves={showLegal}
          boardSize={boardPx}
          lastMove={lastRecord?.move ?? null}
          lastMoveQuality={playMode === 'COACH' ? lastRecord?.quality ?? null : null}
          hintMove={hintMove}
          historyMoves={historyMoves}
          currentPly={viewPly}
          stateBeforeLastMove={stateBeforeDisplayMove}
          fastMoving={isScrubbingFast || isHoldFastMoving}
          onMoveCommitted={handleHumanMove}
          onIllegalAttempt={() => onPlaySfx('ILLEGAL')}
        />
      </View>

      {/* Bottom Player Row */}
      <PlayerBar
        name={
          playMode === 'PASS_AND_PLAY'
            ? bottomSide === 'WHITE'
              ? 'White'
              : 'Black'
            : 'You'
        }
        bot={null}
        isTurn={displayBoard.turn === bottomSide && !isGameOverStatus(displayBoard.status)}
        capturedPieces={bottomSide === 'WHITE' ? capByWhite : capByBlack}
        capturedSide={oppositeSide(bottomSide)}
        advantage={bottomSide === 'WHITE' ? Math.max(0, whiteAdv) : Math.max(0, -whiteAdv)}
        clockSeconds={selectedTc.baseSeconds > 0 ? bottomClockSec : null}
        pieceSet={pieceSet}
      />

      {/* Horizontal Move Scrubber */}
      <View style={{ paddingHorizontal: 8 }}>
        <HorizontalMovesRow
          moves={history}
          currentPly={viewPly}
          startTurn={startBoardObj.turn}
          startFullMoveNumber={startBoardObj.fullMoveNumber}
          onSelectPly={navigatePlayPly}
          onFastMovingChanged={setIsScrubbingFast}
        />
      </View>

      {/* Bottom Play Controls */}
      <View style={styles.playControls}>
        <PlayActionBtn
          label="Options"
          icon="glyph_board_cogwheel"
          enabled
          onPress={() => {
            onPlaySfx('CLICK');
            setShowOptionsDialog(true);
          }}
        />
        <PlayActionBtn
          label="Hint"
          icon="glyph_device_bulb_glow"
          enabled={isLivePosition && !isGameOverStatus(board.status) && !botThinking}
          onPress={() => {
            onPlaySfx('CLICK');
            const res = searchBestMove(board, 3, 240);
            if (res.bestMove) setHintMove(res.bestMove);
          }}
        />
        <PlayActionBtn
          label="Resign"
          icon="glyph_move_circle_resign"
          enabled={!isGameOverStatus(board.status)}
          onPress={() => {
            onPlaySfx('CLICK');
            setShowResignConfirm(true);
          }}
        />
        <ClickAndHoldButton
          iconName="glyph_arrow_chevron_left"
          enabled={viewPly > 0}
          onStep={() => navigatePlayPly(viewPly - 1)}
          onHoldChanged={setIsHoldFastMoving}
        />
        <ClickAndHoldButton
          iconName="glyph_arrow_chevron_right"
          enabled={viewPly < history.length}
          onStep={() => navigatePlayPly(viewPly + 1)}
          onHoldChanged={setIsHoldFastMoving}
        />
      </View>

      <LottieEffectOverlay assetName="confetti.json" playKey={celebrationKey} />

      {/* Game Options Modal */}
      <Modal
        visible={showOptionsDialog}
        transparent
        animationType="fade"
        onRequestClose={() => setShowOptionsDialog(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Game Options</Text>
            <View style={styles.modalTwoBtn}>
              <Chess3DButton
                text="Flip Board"
                iconName="glyph_board_rotate"
                tintIcon
                tone="SECONDARY"
                height={42}
                fontSize={13}
                onPress={() => {
                  onPlaySfx('CLICK');
                  setFlipped((f) => !f);
                }}
                style={{ flex: 1 }}
              />
              <Chess3DButton
                text="Take Back"
                iconName="glyph_arrow_spin_undo"
                tintIcon
                tone="SECONDARY"
                enabled={history.length > 0 && !isGameOverStatus(board.status) && !botThinking}
                height={42}
                fontSize={13}
                onPress={() => {
                  setShowOptionsDialog(false);
                  handleUndo();
                }}
                style={{ flex: 1 }}
              />
            </View>

            {onToggleLiveEval && (
              <OptionSwitchRow label="Show Evaluation Bar" value={showLiveEval} onValueChange={onToggleLiveEval} />
            )}
            {onToggleLegal && (
              <OptionSwitchRow label="Show Legal Move Dots" value={showLegal} onValueChange={onToggleLegal} />
            )}
            {onToggleCoords && (
              <OptionSwitchRow label="Show Board Coordinates" value={showCoords} onValueChange={onToggleCoords} />
            )}
            {playMode === 'BOTS' ? (
              <OptionSwitchRow label="Bot Chat" value={botChatEnabled} onValueChange={onToggleBotChat} />
            ) : (
              <OptionSwitchRow label="Talking Bot Voice" value={botVoiceEnabled} onValueChange={onToggleBotVoice} />
            )}

            <View style={styles.modalTwoBtn}>
              {!isGameOverStatus(board.status) && (
                <Chess3DButton
                  text="Offer Draw"
                  iconName="color_hand_shake"
                  tone="SECONDARY"
                  height={42}
                  fontSize={13}
                  onPress={() => {
                    setShowOptionsDialog(false);
                    if (playMode === 'PASS_AND_PLAY' || Math.abs(evalWhiteCp) <= 80) {
                      finishWithStatus('DRAW_AGREEMENT');
                    } else if (playMode === 'COACH') {
                      deliverBotChat(
                        {
                          triggerLabel: 'DECLINE_DRAW',
                          text: "No draw — let's keep fighting this position out!",
                          emotion: 'HAPPY',
                          riveTrigger: 'happy',
                        },
                        'COACH',
                      );
                    }
                  }}
                  style={{ flex: 1 }}
                />
              )}
              <Chess3DButton
                text="New Game"
                iconName="glyph_circle_fill_plus"
                tintIcon
                tone="PRIMARY"
                height={42}
                fontSize={13}
                onPress={() => {
                  setShowOptionsDialog(false);
                  clearScheduled();
                  onStopSpeech();
                  setInSetup(true);
                }}
                style={{ flex: 1 }}
              />
            </View>
            <Chess3DButton
              text="Resume"
              tone="SECONDARY"
              height={38}
              fontSize={13}
              onPress={() => setShowOptionsDialog(false)}
            />
          </View>
        </View>
      </Modal>

      {/* Resign Confirmation */}
      <Modal
        visible={showResignConfirm}
        transparent
        animationType="fade"
        onRequestClose={() => setShowResignConfirm(false)}>
        <View style={styles.modalBackdrop}>
          <View style={styles.modalSheet}>
            <Text style={styles.modalTitle}>Resign Game?</Text>
            <Text style={styles.modalSub}>
              End the current game and award the win to your opponent?
            </Text>
            <View style={styles.modalTwoBtn}>
              <Chess3DButton
                text="Cancel"
                tone="SECONDARY"
                height={40}
                fontSize={13}
                onPress={() => setShowResignConfirm(false)}
                style={{ flex: 1 }}
              />
              <Chess3DButton
                text="Resign"
                tone="DANGER"
                height={40}
                fontSize={13}
                onPress={() => {
                  setShowResignConfirm(false);
                  const st: GameStatus =
                    playMode !== 'PASS_AND_PLAY'
                      ? humanSide === 'WHITE'
                        ? 'RESIGN_WHITE'
                        : 'RESIGN_BLACK'
                      : board.turn === 'WHITE'
                        ? 'RESIGN_WHITE'
                        : 'RESIGN_BLACK';
                  finishWithStatus(st);
                }}
                style={{ flex: 1 }}
              />
            </View>
          </View>
        </View>
      </Modal>

      {/* Game Over Review Modal */}
      {showGameOverDialog && (
        <GameOverReviewModal
          status={board.status}
          playMode={playMode}
          humanSide={humanSide}
          bot={activeOpponent}
          history={history}
          onDismiss={() => setShowGameOverDialog(false)}
          onRematch={() => startNewGame(playMode, selectedTc, selectedVariant, selectedBot)}
          onGameReview={() => {
            setShowGameOverDialog(false);
            onOpenAnalyze(startFen, selectedVariant, history);
          }}
        />
      )}
    </View>
  );
};

const ModeTile: React.FC<{
  label: string;
  icon: SvgDrawableName;
  active: boolean;
  onPress: () => void;
}> = ({ label, icon, active, onPress }) => (
  <Pressable
    onPress={onPress}
    style={[styles.modeTile, active && styles.modeTileActive]}>
    <SvgDrawable name={icon} width={28} />
    <Text style={styles.modeTileText} numberOfLines={1}>{label}</Text>
  </Pressable>
);

const PlayerBar: React.FC<{
  name: string;
  bot: BotProfile | null;
  isTurn: boolean;
  capturedPieces: any[];
  capturedSide: Side;
  advantage: number;
  clockSeconds: number | null;
  pieceSet: PieceSet;
}> = React.memo(({
  name,
  bot,
  isTurn,
  capturedPieces,
  capturedSide,
  advantage,
  clockSeconds,
  pieceSet,
}) => (
  <View style={styles.playerRow}>
    <View style={styles.playerLeft}>
      {bot ? (
        <BotPortraitImage bot={bot} size={28} borderRadius={6} />
      ) : (
        <View style={styles.playerBadge}>
          <SvgDrawable name="piece_wk" width={20} />
        </View>
      )}
      <View>
        <Text style={styles.playerName}>{name}</Text>
        <CapturedMaterialStrip
          capturedPieces={capturedPieces}
          capturedSide={capturedSide}
          advantage={advantage}
          pieceSet={pieceSet}
        />
      </View>
    </View>
    {clockSeconds != null && (
      <View style={[styles.clockPill, isTurn && styles.clockPillActive]}>
        <Text style={[styles.clockText, clockSeconds <= 10 && styles.clockDanger]}>
          {formatClock(clockSeconds)}
        </Text>
      </View>
    )}
  </View>
), (prev, next) =>
  prev.name === next.name &&
  prev.bot?.id === next.bot?.id &&
  prev.isTurn === next.isTurn &&
  prev.capturedSide === next.capturedSide &&
  prev.advantage === next.advantage &&
  prev.clockSeconds === next.clockSeconds &&
  prev.pieceSet === next.pieceSet &&
  prev.capturedPieces.length === next.capturedPieces.length &&
  prev.capturedPieces.every((p, i) => p === next.capturedPieces[i]),
);

const PlayActionBtn: React.FC<{
  label: string;
  icon: SvgDrawableName;
  enabled: boolean;
  onPress: () => void;
}> = React.memo(({ label, icon, enabled, onPress }) => (
  <Pressable
    disabled={!enabled}
    onPress={onPress}
    style={[styles.playActBtn, { opacity: enabled ? 1 : 0.35 }]}>
    <SvgDrawable name={icon} width={18} tintColor="#FFFFFF" />
    <Text style={styles.playActLbl}>{label}</Text>
  </Pressable>
));

const GameOverReviewModal: React.FC<{
  status: GameStatus;
  playMode: PlayMode;
  humanSide: Side;
  bot: BotProfile;
  history: MoveRecord[];
  onDismiss: () => void;
  onRematch: () => void;
  onGameReview: () => void;
}> = ({
  status,
  playMode,
  humanSide,
  bot,
  history,
  onDismiss,
  onRematch,
  onGameReview,
}) => {
  let winnerLabel = 'Draw';
  if (
    status === 'CHECKMATE_WHITE_WINS' ||
    status === 'VARIANT_WHITE_WINS' ||
    status === 'RESIGN_BLACK' ||
    status === 'TIMEOUT_BLACK_WINS'
  ) {
    winnerLabel =
      playMode === 'PASS_AND_PLAY'
        ? 'White Won!'
        : humanSide === 'WHITE'
          ? 'You Won!'
          : `${bot.name} Won`;
  } else if (
    status === 'CHECKMATE_BLACK_WINS' ||
    status === 'VARIANT_BLACK_WINS' ||
    status === 'RESIGN_WHITE' ||
    status === 'TIMEOUT_WHITE_WINS'
  ) {
    winnerLabel =
      playMode === 'PASS_AND_PLAY'
        ? 'Black Won!'
        : humanSide === 'BLACK'
          ? 'You Won!'
          : `${bot.name} Won`;
  }

  let subLabel = 'Game Complete';
  if (status === 'CHECKMATE_WHITE_WINS' || status === 'CHECKMATE_BLACK_WINS') subLabel = 'by Checkmate';
  else if (status === 'RESIGN_WHITE' || status === 'RESIGN_BLACK') subLabel = 'by Resignation';
  else if (status === 'TIMEOUT_WHITE_WINS' || status === 'TIMEOUT_BLACK_WINS') subLabel = 'on Time';
  else if (status === 'STALEMATE') subLabel = 'by Stalemate';
  else if (status === 'DRAW_REPETITION') subLabel = 'by Repetition';

  const yourMoves = history.filter((_, idx) => {
    const side: Side = idx % 2 === 0 ? 'WHITE' : 'BLACK';
    return playMode === 'PASS_AND_PLAY' || side === humanSide;
  });
  const bestCnt = yourMoves.filter(
    (m) => m.quality === 'BEST' || m.quality === 'BRILLIANT' || m.quality === 'GREAT',
  ).length;
  const goodCnt = yourMoves.filter(
    (m) => m.quality === 'EXCELLENT' || m.quality === 'GOOD' || m.quality === 'BOOK',
  ).length;
  const inaccCnt = yourMoves.filter((m) => m.quality === 'INACCURACY').length;
  const mistakeCnt = yourMoves.filter((m) => m.quality === 'MISTAKE').length;
  const blunderCnt = yourMoves.filter((m) => m.quality === 'BLUNDER').length;
  const accuracy =
    yourMoves.length === 0
      ? 100
      : Math.max(
          10,
          Math.min(
            99,
            Math.floor(
              (bestCnt * 100 + goodCnt * 85 + inaccCnt * 55 + mistakeCnt * 25 + blunderCnt * 5) /
                yourMoves.length,
            ),
          ),
        );

  return (
    <Modal visible transparent animationType="fade" onRequestClose={onDismiss}>
      <View style={styles.modalBackdrop}>
        <View style={[styles.modalSheet, { alignItems: 'center' }]}>
          <SvgDrawable name="color_crown_gold" width={42} />
          <Text style={styles.overTitle}>{winnerLabel}</Text>
          <Text style={styles.overSub}>{subLabel}</Text>

          <View style={styles.accuracyBox}>
            <Text style={styles.accVal}>{accuracy}%</Text>
            <Text style={styles.accLbl}>Estimated Accuracy • {history.length} Plies</Text>
          </View>

          <View style={styles.modalTwoBtn}>
            <Chess3DButton
              text="Game Review"
              iconName="color_magnifier_analysis"
              tone="BLUE"
              height={42}
              fontSize={13}
              onPress={onGameReview}
              style={{ flex: 1 }}
            />
            <Chess3DButton
              text="Rematch"
              iconName="glyph_rectangle_fill_retry"
              tintIcon
              tone="PRIMARY"
              height={42}
              fontSize={13}
              onPress={onRematch}
              style={{ flex: 1 }}
            />
          </View>
          <Chess3DButton
            text="Inspect Board"
            tone="SECONDARY"
            height={38}
            fontSize={13}
            onPress={onDismiss}
          />
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  setupRoot: {
    flex: 1,
    backgroundColor: ChessColors.BgPrimary,
  },
  setupContent: {
    padding: 12,
    gap: 12,
    paddingBottom: 28,
  },
  setupTitle: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.extrabold,
    fontSize: 22,
  },
  modeGrid: {
    flexDirection: 'row',
    gap: 8,
  },
  modeTile: {
    flex: 1,
    backgroundColor: ChessColors.BgCard,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ChessColors.Border,
    paddingVertical: 12,
    paddingHorizontal: 8,
    alignItems: 'center',
    gap: 6,
  },
  modeTileActive: {
    backgroundColor: ChessColors.BgElevated,
    borderColor: ChessColors.AccentGreen,
    borderWidth: 1.5,
  },
  modeTileText: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.bold,
    fontSize: 12,
  },
  cardHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  cardTitle: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.bold,
    fontSize: 14,
  },
  linkText: {
    color: ChessColors.AccentBlue,
    fontFamily: ChessFonts.bold,
    fontSize: 12,
  },
  botSub: {
    color: ChessColors.TextSecondary,
    fontFamily: ChessFonts.regular,
    fontSize: 12,
    marginTop: 2,
  },
  botStrip: {
    flexDirection: 'row',
    gap: 8,
  },
  botMini: {
    width: 72,
    alignItems: 'center',
    backgroundColor: ChessColors.BgPrimary,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: ChessColors.Border,
    padding: 6,
    gap: 3,
  },
  botMiniSel: {
    backgroundColor: ChessColors.BgElevated,
    borderColor: ChessColors.AccentGreen,
    borderWidth: 1.5,
  },
  botMiniName: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.bold,
    fontSize: 11,
  },
  botMiniElo: {
    color: ChessColors.AccentGold,
    fontFamily: ChessFonts.bold,
    fontSize: 10,
  },
  sideRow: {
    flexDirection: 'row',
    gap: 8,
    marginTop: 8,
  },
  sideBtn: {
    flex: 1,
    backgroundColor: ChessColors.BgPrimary,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: ChessColors.Border,
    paddingVertical: 10,
    alignItems: 'center',
    gap: 4,
  },
  sideBtnActive: {
    backgroundColor: ChessColors.BgElevated,
    borderColor: ChessColors.AccentGreen,
    borderWidth: 1.5,
  },
  sideBtnText: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.bold,
    fontSize: 12,
  },
  tcGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  tcChip: {
    width: '31%',
    backgroundColor: ChessColors.BgPrimary,
    borderRadius: 10,
    borderWidth: 1,
    borderColor: ChessColors.Border,
    paddingVertical: 8,
    alignItems: 'center',
  },
  tcChipActive: {
    backgroundColor: ChessColors.BgElevated,
    borderColor: ChessColors.AccentGreen,
    borderWidth: 1.5,
  },
  tcLabel: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.bold,
    fontSize: 13,
  },
  tcCat: {
    color: ChessColors.TextMuted,
    fontFamily: ChessFonts.medium,
    fontSize: 10,
  },
  variantRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
    marginTop: 8,
  },
  varChip: {
    paddingHorizontal: 12,
    paddingVertical: 8,
    borderRadius: 10,
    backgroundColor: ChessColors.BgPrimary,
    borderWidth: 1,
    borderColor: ChessColors.Border,
  },
  varChipActive: {
    backgroundColor: ChessColors.BgElevated,
    borderColor: ChessColors.AccentGreen,
    borderWidth: 1.5,
  },
  varText: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.bold,
    fontSize: 12,
  },
  arenaRoot: {
    flex: 1,
    backgroundColor: ChessColors.BgPrimary,
    justifyContent: 'space-between',
    paddingVertical: 6,
  },
  speechWrap: {
    paddingHorizontal: 8,
  },
  playerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  playerLeft: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  playerBadge: {
    width: 28,
    height: 28,
    borderRadius: 6,
    backgroundColor: ChessColors.BgElevated,
    alignItems: 'center',
    justifyContent: 'center',
  },
  playerName: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.bold,
    fontSize: 13,
  },
  clockPill: {
    backgroundColor: ChessColors.BgCard,
    borderRadius: 6,
    paddingHorizontal: 10,
    paddingVertical: 4,
    borderWidth: 1,
    borderColor: ChessColors.Border,
  },
  clockPillActive: {
    backgroundColor: ChessColors.BgElevated,
    borderColor: ChessColors.AccentGreen,
  },
  clockText: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.extrabold,
    fontSize: 14,
  },
  clockDanger: {
    color: ChessColors.AccentRed,
  },
  boardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
  },
  playControls: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 8,
  },
  playActBtn: {
    flex: 1,
    height: 36,
    borderRadius: 8,
    backgroundColor: ChessColors.BgElevated,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
  },
  playActLbl: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.bold,
    fontSize: 11,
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
  modalSub: {
    color: ChessColors.TextSecondary,
    fontFamily: ChessFonts.regular,
    fontSize: 13,
  },
  modalTwoBtn: {
    flexDirection: 'row',
    gap: 8,
    width: '100%',
  },
  overTitle: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.extrabold,
    fontSize: 22,
  },
  overSub: {
    color: ChessColors.TextSecondary,
    fontFamily: ChessFonts.medium,
    fontSize: 14,
  },
  accuracyBox: {
    backgroundColor: ChessColors.BgCard,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ChessColors.Border,
    paddingVertical: 10,
    paddingHorizontal: 16,
    alignItems: 'center',
    width: '100%',
  },
  accVal: {
    color: ChessColors.AccentGreen,
    fontFamily: ChessFonts.extrabold,
    fontSize: 26,
  },
  accLbl: {
    color: ChessColors.TextSecondary,
    fontFamily: ChessFonts.medium,
    fontSize: 12,
  },
});
