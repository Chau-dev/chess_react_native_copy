import { NativeEventEmitter, NativeModules } from 'react-native';

export type ChessSfxName =
  | 'MOVE_SELF'
  | 'MOVE_OPPONENT'
  | 'CHECK'
  | 'CAPTURE'
  | 'CASTLE'
  | 'PROMOTE'
  | 'ILLEGAL'
  | 'GAME_START'
  | 'GAME_END'
  | 'GAME_WIN'
  | 'GAME_LOSE'
  | 'GAME_DRAW'
  | 'PUZZLE_CORRECT'
  | 'PUZZLE_INCORRECT'
  | 'TEN_SECONDS'
  | 'CLICK'
  | 'BRILLIANT'
  | 'LESSON_PASS';

export interface SpeechStatePayload {
  isSpeaking: boolean;
  activeViseme: string | null;
}

const nativeMod = NativeModules?.ChessNative;
const speechEmitter = nativeMod ? new NativeEventEmitter(nativeMod) : null;

export const ChessAudioBridge = {
  playSfx(sfx: ChessSfxName): void {
    nativeMod?.playSfx?.(sfx);
  },

  setSoundEnabled(enabled: boolean): void {
    nativeMod?.setSoundEnabled?.(enabled);
  },

  setVoiceEnabled(enabled: boolean): void {
    nativeMod?.setVoiceEnabled?.(enabled);
  },

  speak(
    text: string,
    opts?: {
      pitch?: number;
      rate?: number;
      voiceId?: string | null;
      audioUrlHash?: string | null;
      locale?: string;
    },
  ): void {
    nativeMod?.speak?.(
      text,
      opts?.pitch ?? 1.0,
      opts?.rate ?? 1.04,
      opts?.voiceId ?? null,
      opts?.audioUrlHash ?? null,
      opts?.locale ?? 'en-US',
    );
  },

  stopSpeech(): void {
    nativeMod?.stopSpeech?.();
  },

  subscribeSpeechState(cb: (state: SpeechStatePayload) => void): () => void {
    if (!speechEmitter) return () => {};
    nativeMod?.startSpeechEvents?.();
    const sub = speechEmitter.addListener('ChessSpeechState', (payload: unknown) => {
      cb(payload as SpeechStatePayload);
    });
    return () => sub.remove();
  },
};
