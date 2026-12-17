import {
  BotChatMessage,
  BotEmotion,
  BotProfile,
  ChessMove,
  colOf,
  GameStatus,
  GameVariant,
  isGameOverStatus,
  MoveQuality,
  MoveRecord,
  moveToUci,
  RetryMistakePrompt,
  Side,
} from '../types/chess';
import { searchBestMove } from './ChessAi';
import { BoardState } from './ChessEngine';

export interface CeeBotSpeechOutput {
  text: string;
  triggerLabel: string;
  personality?: string;
  audioUrlHash?: string | null;
  hintedMoveUci?: string | null;
  rawJson?: string | null;
}

const RIVE_TRIGGER_MAP: Record<BotEmotion, string> = {
  IDLE: 'idle',
  HAPPY: 'happy',
  SURPRISED: 'surprised',
  IMPRESSED: 'impressed',
  SHOCKED: 'shocked',
  THINKING: 'thinking',
  CONCERNED: 'concerned',
  SAD: 'sad',
};

function isHumanWinner(state: BoardState, humanSide: Side): boolean {
  if (humanSide === 'WHITE') {
    return (
      state.status === 'CHECKMATE_WHITE_WINS' ||
      state.status === 'VARIANT_WHITE_WINS' ||
      state.status === 'RESIGN_BLACK' ||
      state.status === 'TIMEOUT_BLACK_WINS'
    );
  }
  return (
    state.status === 'CHECKMATE_BLACK_WINS' ||
    state.status === 'VARIANT_BLACK_WINS' ||
    state.status === 'RESIGN_WHITE' ||
    state.status === 'TIMEOUT_WHITE_WINS'
  );
}

function isDrawStatus(status: GameStatus): boolean {
  return (
    status === 'STALEMATE' ||
    status === 'DRAW_REPETITION' ||
    status === 'DRAW_FIFTY_MOVE' ||
    status === 'DRAW_INSUFFICIENT_MATERIAL' ||
    status === 'DRAW_AGREEMENT'
  );
}

function terminalEmotion(state: BoardState, humanSide: Side): BotEmotion {
  if (isDrawStatus(state.status)) return 'HAPPY';
  return isHumanWinner(state, humanSide) ? 'SAD' : 'IMPRESSED';
}

function emotionForTrigger(
  label: string,
  state: BoardState | null,
  humanSide: Side,
  quality: MoveQuality | null,
): BotEmotion {
  if (state && isGameOverStatus(state.status)) {
    return terminalEmotion(state, humanSide);
  }
  if (label.includes('BLUNDER')) return 'SHOCKED';
  if (label.includes('MISTAKE')) return 'CONCERNED';
  if (label.includes('BRILLIANT') || label.includes('EXCELLENT') || label.includes('GREAT')) {
    return 'IMPRESSED';
  }
  if (label.includes('GREETING') || label.includes('GAME_START') || label.includes('CASTLE')) {
    return 'HAPPY';
  }
  if (label.includes('MATE') || label.includes('QUEEN')) return 'SURPRISED';
  if (label.includes('CHECK')) return 'CONCERNED';
  if (label.includes('WIN')) return 'HAPPY';
  if (label.includes('LOS') || label.includes('DEFEAT')) return 'SAD';
  if (quality === 'BLUNDER') return 'SHOCKED';
  if (quality === 'MISTAKE') return 'CONCERNED';
  return 'THINKING';
}

function blunderLine(bot: BotProfile, san: string): string {
  let pool: string[];
  if (bot.id === 'novice' || bot.id === 'jimmy') {
    pool = [
      `Whoa, did you mean to play ${san}? Looks risky!`,
      `Oops! ${san} leaves something undefended.`,
    ];
  } else if (bot.id === 'david') {
    pool = [
      `Pause and check your threats after ${san} — there's a tactic against you.`,
      `${san} drops material or control. Let's look closer!`,
    ];
  } else {
    pool = [
      `Aha! ${san} gives me a big opening — are you sure about that?`,
      `Wait a second... ${san} walks right into trouble!`,
    ];
  }
  return pool[Math.floor(Math.random() * pool.length)];
}

function terminalReaction(
  bot: BotProfile,
  state: BoardState,
  humanSide: Side,
): BotChatMessage {
  const humanWon = isHumanWinner(state, humanSide);
  const draw = isDrawStatus(state.status);
  const pl = bot.phraseList;
  if (draw) {
    return {
      triggerLabel: 'SPEECH_TRIGGER_LABEL_GAME_DRAW',
      text: pl?.draw || 'A hard-fought draw! Well played.',
      emotion: 'HAPPY',
      riveTrigger: 'happy',
    };
  }
  if (humanWon) {
    return {
      triggerLabel: 'SPEECH_TRIGGER_LABEL_PLAYER_WINS',
      text: pl?.lost || `Well played! You beat ${bot.name} — ready for a tougher challenge?`,
      emotion: 'SAD',
      riveTrigger: 'sad',
    };
  }
  return {
    triggerLabel: 'SPEECH_TRIGGER_LABEL_BOT_WINS',
    text: pl?.won || 'Good game! Want to review where the turning point happened?',
    emotion: 'IMPRESSED',
    riveTrigger: 'impressed',
  };
}

export const BotChatEngine = {
  fromCeeOutput(
    output: CeeBotSpeechOutput,
    afterState: BoardState | null,
    humanSide: Side,
    quality: MoveQuality | null,
    retryMistake: RetryMistakePrompt | null,
  ): BotChatMessage {
    const label = output.triggerLabel.toUpperCase();
    const emotion = emotionForTrigger(label, afterState, humanSide, quality);
    const riveTrigger =
      label.includes('GAME_START') || label.includes('GREETING')
        ? 'greeting'
        : RIVE_TRIGGER_MAP[emotion];
    return {
      triggerLabel: output.triggerLabel,
      text: output.text,
      emotion,
      retryMistake,
      riveTrigger,
      audioUrlHash: output.audioUrlHash ?? null,
      hintedMoveUci: output.hintedMoveUci ?? null,
      fromCeeNative: true,
    };
  },

  greetingForBot(bot: BotProfile, variant: GameVariant, humanSide: Side): BotChatMessage {
    const v1Greeting = bot.phraseList?.greeting?.trim();
    if (v1Greeting && variant === 'STANDARD') {
      return {
        triggerLabel: 'SPEECH_TRIGGER_LABEL_GAME_START',
        text: v1Greeting,
        emotion: 'HAPPY',
        riveTrigger: 'greeting',
      };
    }
    const sideNote =
      humanSide === 'WHITE'
        ? 'You have White — make the first move!'
        : "I'll open with White. Good luck!";
    let variantNote = sideNote;
    if (variant === 'CHESS960') {
      variantNote = 'Chess960! Let’s see how you handle a scrambled back rank.';
    } else if (variant === 'KING_OF_THE_HILL') {
      variantNote = 'Race your king to the center squares!';
    } else if (variant === 'THREE_CHECK') {
      variantNote = 'Three checks wins it — protect your king!';
    }
    let pool: string[];
    switch (bot.id) {
      case 'novice':
        pool = [
          `Hey there! I'm Martin. Ready to play? ${variantNote}`,
          "Don't go too hard on me — I just learned how the knight jumps!",
        ];
        break;
      case 'jimmy':
        pool = [
          `Hi! I'm Jimmy. Let's have a fun game! ${variantNote}`,
          "Love this matchup! Let's see what opening you pick.",
        ];
        break;
      case 'wendy':
        pool = [
          "I'm Wendy — watch your tactics, I love sharp attacks!",
          "Ready when you are. Let's keep the board spicy!",
        ];
        break;
      case 'antonio':
        pool = [
          `Greetings. Let's aim for clean positional chess. ${variantNote}`,
          'Control the center and develop smoothly. Your move!',
        ];
        break;
      case 'david':
        pool = [
          "Focus on piece activity and king safety — let's play!",
          "Let's test your fundamentals today. Play your best moves!",
        ];
        break;
      default:
        pool = [
          `${bot.name} here. ${variantNote}`,
          v1Greeting || 'Ready for a great game of chess — your move!',
        ];
    }
    return {
      triggerLabel: 'SPEECH_TRIGGER_LABEL_GAME_START',
      text: pool[Math.floor(Math.random() * pool.length)],
      emotion: 'HAPPY',
      riveTrigger: 'greeting',
    };
  },

  reactionForMove(params: {
    bot: BotProfile;
    beforeState: BoardState;
    afterState: BoardState;
    move: ChessMove;
    san: string;
    mover: Side;
    humanSide: Side;
    quality: MoveQuality;
    evalWhiteCp: number;
    history: MoveRecord[];
  }): BotChatMessage | null {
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
      history,
    } = params;

    if (isGameOverStatus(afterState.status)) {
      return terminalReaction(bot, afterState, humanSide);
    }

    const isHumanMove = mover === humanSide;
    const moverIsWinning = humanSide === 'WHITE' ? evalWhiteCp >= 180 : evalWhiteCp <= -180;
    const botIsWinning = humanSide === 'WHITE' ? evalWhiteCp <= -200 : evalWhiteCp >= 200;
    const ply = history.length;
    const movedPiece = beforeState.squares[move.from]?.type;
    const pl = bot.phraseList;

    if (isHumanMove && (quality === 'BLUNDER' || quality === 'MISTAKE')) {
      const best = searchBestMove(beforeState, 3, 280).bestMove;
      const line =
        quality === 'BLUNDER'
          ? blunderLine(bot, san)
          : `Careful with ${san} — there's a stronger continuation here.`;
      const emotion: BotEmotion = quality === 'BLUNDER' ? 'SHOCKED' : 'CONCERNED';
      return {
        triggerLabel: `SPEECH_TRIGGER_LABEL_CLASSIFICATION_${quality}`,
        text: line,
        emotion,
        riveTrigger: RIVE_TRIGGER_MAP[emotion],
        retryMistake: {
          message: 'Want to take that move back and look again?',
          bestMove: best,
        },
      };
    }

    if (ply <= 8 && beforeState.variant === 'STANDARD') {
      if (
        ply === 2 &&
        history.length >= 2 &&
        moveToUci(history[0].move) === 'e2e4' &&
        moveToUci(history[1].move) === 'e7e5'
      ) {
        return {
          triggerLabel: 'SPEECH_TRIGGER_LABEL_OPENING_E4_E5_KINGS_PAWN',
          text:
            pl?.openingE4E5 || "Classic King's Pawn opening — fighting right for the center!",
          emotion: 'HAPPY',
          riveTrigger: 'happy',
        };
      }
      if (ply === 1 && moveToUci(move) === 'e2e4' && pl?.openingE4) {
        return {
          triggerLabel: 'SPEECH_TRIGGER_LABEL_OPENING_E4',
          text: pl.openingE4,
          emotion: 'HAPPY',
          riveTrigger: 'happy',
        };
      }
      if (ply === 1 && moveToUci(move) === 'd2d4' && pl?.openingD4) {
        return {
          triggerLabel: 'SPEECH_TRIGGER_LABEL_OPENING_D4',
          text: pl.openingD4,
          emotion: 'THINKING',
          riveTrigger: 'thinking',
        };
      }
      if (movedPiece === 'PAWN' && colOf(move.from) === 5 && isHumanMove) {
        return {
          triggerLabel: 'SPEECH_TRIGGER_LABEL_BAD_F_PAWN_MOVE_IN_OPENING',
          text: "Moving the f-pawn early weakens your king's diagonal — watch out!",
          emotion: 'CONCERNED',
          riveTrigger: 'concerned',
        };
      }
      if (movedPiece === 'QUEEN' && ply <= 6 && isHumanMove) {
        return {
          triggerLabel: 'SPEECH_TRIGGER_LABEL_QUEEN_DEVELOPED_TOO_EARLY',
          text: 'Bringing the queen out early can make it a target for minor pieces.',
          emotion: 'SURPRISED',
          riveTrigger: 'surprised',
        };
      }
      if (
        movedPiece === 'ROOK' &&
        ply <= 8 &&
        !move.isCastleKingside &&
        !move.isCastleQueenside &&
        isHumanMove
      ) {
        return {
          triggerLabel: 'SPEECH_TRIGGER_LABEL_ROOK_DEVELOPED_TOO_EARLY',
          text: 'Develop knights and bishops before launching the rook!',
          emotion: 'THINKING',
          riveTrigger: 'thinking',
        };
      }
    }

    if (move.promotion) {
      const txt = isHumanMove ? pl?.playerPawnPromote : pl?.promotingPawn;
      const emotion: BotEmotion = isHumanMove ? 'SURPRISED' : 'HAPPY';
      return {
        triggerLabel: 'SPEECH_TRIGGER_LABEL_PAWN_PROMOTION',
        text:
          txt ||
          (isHumanMove
            ? `A new ${move.promotion.toLowerCase()} hits the board — huge upgrade!`
            : 'My pawn makes it all the way! Promotion time.'),
        emotion,
        riveTrigger: RIVE_TRIGGER_MAP[emotion],
      };
    }

    if (move.isCastleKingside || move.isCastleQueenside) {
      return {
        triggerLabel: 'SPEECH_TRIGGER_LABEL_TAG_CASTLES',
        text: isHumanMove
          ? 'Smart castling — tucking the king away safely.'
          : 'King safely tucked away and my rook joins the game.',
        emotion: 'HAPPY',
        riveTrigger: 'happy',
      };
    }

    if (san.includes('+')) {
      const txt = isHumanMove ? pl?.beingChecked : pl?.givingCheck;
      const emotion: BotEmotion = isHumanMove ? 'CONCERNED' : 'IMPRESSED';
      return {
        triggerLabel: 'SPEECH_TRIGGER_LABEL_CHECK',
        text:
          txt ||
          (isHumanMove
            ? "Check! You're keeping the pressure on my king."
            : 'Check! Where is your king going next?'),
        emotion,
        riveTrigger: RIVE_TRIGGER_MAP[emotion],
      };
    }

    if (move.captured && move.captured.type === 'QUEEN') {
      const txt = isHumanMove ? pl?.queenCaptured : pl?.capturingQueen;
      const emotion: BotEmotion = isHumanMove ? 'SAD' : 'HAPPY';
      return {
        triggerLabel: 'SPEECH_TRIGGER_LABEL_QUEEN_CAPTURE',
        text:
          txt ||
          (isHumanMove ? 'Ouch! Losing my queen hurts.' : 'Thanks for the queen!'),
        emotion,
        riveTrigger: RIVE_TRIGGER_MAP[emotion],
      };
    }

    if (
      move.captured &&
      (move.captured.type === 'ROOK' || move.captured.type === 'QUEEN')
    ) {
      const emotion: BotEmotion = isHumanMove ? 'SAD' : 'HAPPY';
      return {
        triggerLabel: 'SPEECH_TRIGGER_LABEL_CAPTURE_HIGH_VALUE',
        text: isHumanMove
          ? `Ouch! Losing my ${move.captured.type.toLowerCase()} hurts.`
          : `Thanks for the ${move.captured.type.toLowerCase()}!`,
        emotion,
        riveTrigger: RIVE_TRIGGER_MAP[emotion],
      };
    }

    if (isHumanMove && (quality === 'BEST' || quality === 'EXCELLENT') && ply % 3 === 0) {
      const lines = [
        `Strong move with ${san} — great eye!`,
        `${san} keeps everything solid. Nicely played!`,
        `Coach approved! ${san} puts your pieces to work.`,
      ];
      return {
        triggerLabel: 'SPEECH_TRIGGER_LABEL_CLASSIFICATION_EXCELLENT',
        text: lines[Math.floor(Math.random() * lines.length)],
        emotion: 'IMPRESSED',
        riveTrigger: 'impressed',
      };
    }

    if (!isHumanMove && ply % 4 === 0) {
      const text = moverIsWinning
        ? pl?.losing || "You've got the upper hand right now — let's see if I can defend."
        : botIsWinning
          ? pl?.winning || `Things are looking good for me after ${san}!`
          : pl?.random || "It's an even battle so far. Your turn!";
      const emotion: BotEmotion = moverIsWinning ? 'CONCERNED' : 'THINKING';
      return {
        triggerLabel:
          moverIsWinning || botIsWinning
            ? 'SPEECH_TRIGGER_LABEL_CREATES_CRITICAL_POSITION'
            : 'SPEECH_TRIGGER_LABEL_ADVANTAGE_EQUAL_MATERIAL',
        text,
        emotion,
        riveTrigger: RIVE_TRIGGER_MAP[emotion],
      };
    }

    return null;
  },
};
