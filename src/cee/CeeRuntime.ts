import { NativeModules } from 'react-native';
import {
  BotChatMessage,
  BotProfile,
  ChessMove,
  MoveQuality,
  MoveRecord,
  moveToUci,
  RetryMistakePrompt,
  Side,
} from '../types/chess';
import { BotChatEngine, CeeBotSpeechOutput } from '../engine/BotChatEngine';
import { searchBestMove } from '../engine/ChessAi';
import { BoardState, findMoveFromUci, STANDARD_FEN } from '../engine/ChessEngine';
import {
  StandardBotChatSession,
  standardSelectionToMessage,
} from '../engine/StandardBotChatEvaluator';

const standardChatSession = new StandardBotChatSession();

export const CeeRuntime = {
  resetGame(initialFen = STANDARD_FEN, humanSide: Side = 'WHITE'): void {
    NativeModules?.ChessNative?.resetCeeGame?.();
    standardChatSession.reset(initialFen, humanSide);
  },

  trimStandardChatToPlies(plyCount: number): void {
    standardChatSession.trimToPlies(plyCount);
  },

  evaluateStandardBotTimeout(
    thresholdSeconds: number,
    bot: BotProfile,
  ): BotChatMessage | null {
    const sel = standardChatSession.evaluateThinkTimeout(thresholdSeconds, bot.phraseList);
    return standardSelectionToMessage(sel);
  },

  async computeBotMove(
    bot: BotProfile,
    state: BoardState,
    initialFen: string,
    historyMoves: ChessMove[],
  ): Promise<ChessMove | null> {
    if (state.variant === 'STANDARD' && bot.elo >= 1200) {
      try {
        const mod = NativeModules?.ChessNative;
        if (mod?.computeBotMoveUci) {
          const uci: string | null = await mod.computeBotMoveUci(
            bot.elo,
            bot.book || 'balanced',
            initialFen,
            historyMoves.map(moveToUci),
          );
          if (uci) {
            const matched = findMoveFromUci(state, uci);
            if (matched) return matched;
          }
        }
      } catch {
        // Fallback to TypeScript search
      }
    }
    const historyUci = initialFen === STANDARD_FEN ? historyMoves.map(moveToUci) : [];
    const timeLimitMs = bot.elo >= 2000 ? 750 : 480;
    return searchBestMove(state, bot.depth, timeLimitMs, historyUci, bot.randomnessCp).bestMove;
  },

  async reactToMove(params: {
    bot: BotProfile;
    beforeState: BoardState;
    afterState: BoardState;
    move: ChessMove;
    san: string;
    mover: Side;
    humanSide: Side;
    quality: MoveQuality;
    evalWhiteCp: number;
    mateIn?: number | null;
    history: MoveRecord[];
    initialFen?: string;
    useNativeStandardBotCee?: boolean;
  }): Promise<BotChatMessage | null> {
    const {
      bot,
      beforeState,
      afterState,
      move,
      san,
      mover,
      humanSide,
      quality,
      evalWhiteCp,
      mateIn = null,
      history,
      initialFen = STANDARD_FEN,
      useNativeStandardBotCee = false,
    } = params;

    if (useNativeStandardBotCee) {
      try {
        const mod = NativeModules?.ChessNative;
        if (mod?.fetchBotChat) {
          const uciMoves = history.map((r) => moveToUci(r.move));
          const rawJson: string | null = await mod.fetchBotChat(
            bot.username || bot.name,
            bot.book || 'balanced',
            initialFen,
            uciMoves,
          );
          if (rawJson) {
            const ceeOut = JSON.parse(rawJson) as CeeBotSpeechOutput;
            return BotChatEngine.fromCeeOutput(ceeOut, afterState, humanSide, quality, null);
          }
        }
      } catch {
        // Fallback to local 33-rule evaluator
      }

      const sel = standardChatSession.recordAndEvaluate({
        beforeState,
        afterState,
        move,
        mover,
        evalWhiteCp,
        mateInForMover: mateIn,
        phraseList: bot.phraseList,
      });
      return standardSelectionToMessage(sel);
    }

    const isHumanMove = mover === humanSide;
    let retryPrompt: RetryMistakePrompt | null = null;
    if (isHumanMove && (quality === 'BLUNDER' || quality === 'MISTAKE')) {
      retryPrompt = {
        message: 'Want to take that move back and look again?',
        bestMove: searchBestMove(beforeState, 3, 250).bestMove,
      };
    }

    if (beforeState.variant === 'STANDARD') {
      try {
        const mod = NativeModules?.ChessNative;
        if (mod?.fetchBotChat) {
          const uciMoves = history.map((r) => moveToUci(r.move));
          const rawJson: string | null = await mod.fetchBotChat(
            bot.username || bot.name,
            bot.book || 'balanced',
            initialFen,
            uciMoves,
          );
          if (rawJson) {
            const ceeOut = JSON.parse(rawJson) as CeeBotSpeechOutput;
            return BotChatEngine.fromCeeOutput(ceeOut, afterState, humanSide, quality, retryPrompt);
          }
        }
      } catch {
        // Fallback to Coach BotChatEngine
      }
    }

    return BotChatEngine.reactionForMove({
      bot,
      beforeState,
      afterState,
      move,
      san,
      mover,
      humanSide,
      quality,
      evalWhiteCp,
      history,
    });
  },
};
