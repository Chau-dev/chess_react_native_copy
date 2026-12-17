import React, { useEffect, useState } from 'react';
import { StatusBar, StyleSheet, View } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { ChessAudioBridge, ChessSfxName } from './src/audio/nativeBridge';
import { AppTab, ChessBottomNavBar, ChessTopBar } from './src/components/ChessComponents';
import { BotCatalog } from './src/data/BotAndPuzzleData';
import { STANDARD_FEN } from './src/engine/ChessEngine';
import { BotDirectoryModal } from './src/screens/BotDirectoryModal';
import { HomeScreen } from './src/screens/HomeScreen';
import { LearnScreen } from './src/screens/LearnScreen';
import { MoreScreen } from './src/screens/MoreScreen';
import { PlayMode, PlayScreen } from './src/screens/PlayScreen';
import { PuzzleScreen } from './src/screens/PuzzleScreen';
import { ChessColors } from './src/theme/ChessTheme';
import {
  BOARD_THEMES,
  BoardAnimStyle,
  BoardTheme,
  BotProfile,
  GameVariant,
  MoveRecord,
  PieceSet,
  TimeControl,
} from './src/types/chess';

const PREFS_KEY = 'chess_replicated_rn_prefs_v1';

interface PersistedPrefs {
  themeId?: string;
  pieceSet?: PieceSet;
  animStyle?: BoardAnimStyle;
  soundEnabled?: boolean;
  botChatEnabled?: boolean;
  botVoiceEnabled?: boolean;
  showCoords?: boolean;
  showLegal?: boolean;
  showLiveEval?: boolean;
  autoFlipPassPlay?: boolean;
  puzzleRating?: number;
  gamesPlayed?: number;
  wins?: number;
  streak?: number;
}

export default function App() {
  const [selectedTab, setSelectedTab] = useState<AppTab>('HOME');
  const [theme, setTheme] = useState<BoardTheme>(BOARD_THEMES[0]);
  const [pieceSet, setPieceSet] = useState<PieceSet>('NEO');
  const [animStyle, setAnimStyle] = useState<BoardAnimStyle>('DASH');
  const [soundEnabled, setSoundEnabled] = useState(true);
  const [botChatEnabled, setBotChatEnabled] = useState(true);
  const [botVoiceEnabled, setBotVoiceEnabled] = useState(true);
  const [showCoords, setShowCoords] = useState(true);
  const [showLegal, setShowLegal] = useState(true);
  const [showLiveEval, setShowLiveEval] = useState(false);
  const [autoFlipPassPlay, setAutoFlipPassPlay] = useState(false);

  const [puzzleRating, setPuzzleRating] = useState(800);
  const [gamesPlayed, setGamesPlayed] = useState(0);
  const [wins, setWins] = useState(0);
  const [streak, setStreak] = useState(1);

  const [selectedBot, setSelectedBot] = useState<BotProfile>(() => BotCatalog.defaultBot());
  const [selectedVariant, setSelectedVariant] = useState<GameVariant>('STANDARD');
  const [showHomeBotDirectory, setShowHomeBotDirectory] = useState(false);
  const [puzzleStartMode, setPuzzleStartMode] = useState<'RATED' | 'DAILY' | 'RUSH'>('RATED');

  const [launchSeq, setLaunchSeq] = useState(0);
  const [launchMode, setLaunchMode] = useState<PlayMode | null>(null);
  const [launchTc, setLaunchTc] = useState<TimeControl | null>(null);
  const [launchAutoStart, setLaunchAutoStart] = useState(false);

  const [reviewStartFen, setReviewStartFen] = useState(STANDARD_FEN);
  const [reviewVariant, setReviewVariant] = useState<GameVariant>('STANDARD');
  const [reviewMoves, setReviewMoves] = useState<MoveRecord[]>([]);

  const [isSpeaking, setIsSpeaking] = useState(false);
  const [activeViseme, setActiveViseme] = useState<string | null>(null);

  useEffect(() => {
    BotCatalog.loadOfficialCatalog().then((bots) => {
      if (bots.length > 0) {
        setSelectedBot(BotCatalog.defaultBot());
      }
    });

    AsyncStorage.getItem(PREFS_KEY)
      .then((raw) => {
        if (!raw) return;
        const p = JSON.parse(raw) as PersistedPrefs;
        if (p.themeId) {
          const found = BOARD_THEMES.find((t) => t.id === p.themeId);
          if (found) setTheme(found);
        }
        if (p.pieceSet) setPieceSet(p.pieceSet);
        if (p.animStyle) setAnimStyle(p.animStyle);
        if (typeof p.soundEnabled === 'boolean') setSoundEnabled(p.soundEnabled);
        if (typeof p.botChatEnabled === 'boolean') setBotChatEnabled(p.botChatEnabled);
        if (typeof p.botVoiceEnabled === 'boolean') setBotVoiceEnabled(p.botVoiceEnabled);
        if (typeof p.showCoords === 'boolean') setShowCoords(p.showCoords);
        if (typeof p.showLegal === 'boolean') setShowLegal(p.showLegal);
        if (typeof p.showLiveEval === 'boolean') setShowLiveEval(p.showLiveEval);
        if (typeof p.autoFlipPassPlay === 'boolean') setAutoFlipPassPlay(p.autoFlipPassPlay);
        if (typeof p.puzzleRating === 'number') setPuzzleRating(p.puzzleRating);
        if (typeof p.gamesPlayed === 'number') setGamesPlayed(p.gamesPlayed);
        if (typeof p.wins === 'number') setWins(p.wins);
        if (typeof p.streak === 'number') setStreak(p.streak);
      })
      .catch(() => {});

    const unsub = ChessAudioBridge.subscribeSpeechState((st) => {
      setIsSpeaking(st.isSpeaking);
      setActiveViseme(st.activeViseme);
    });
    return unsub;
  }, []);

  useEffect(() => {
    ChessAudioBridge.setSoundEnabled(soundEnabled);
  }, [soundEnabled]);

  useEffect(() => {
    ChessAudioBridge.setVoiceEnabled(botVoiceEnabled);
  }, [botVoiceEnabled]);

  useEffect(() => {
    const payload: PersistedPrefs = {
      themeId: theme.id,
      pieceSet,
      animStyle,
      soundEnabled,
      botChatEnabled,
      botVoiceEnabled,
      showCoords,
      showLegal,
      showLiveEval,
      autoFlipPassPlay,
      puzzleRating,
      gamesPlayed,
      wins,
      streak,
    };
    AsyncStorage.setItem(PREFS_KEY, JSON.stringify(payload)).catch(() => {});
  }, [
    theme.id,
    pieceSet,
    animStyle,
    soundEnabled,
    botChatEnabled,
    botVoiceEnabled,
    showCoords,
    showLegal,
    showLiveEval,
    autoFlipPassPlay,
    puzzleRating,
    gamesPlayed,
    wins,
    streak,
  ]);

  const playSfx = (sfx: ChessSfxName) => {
    ChessAudioBridge.playSfx(sfx);
  };

  return (
    <GestureHandlerRootView style={styles.flexOne}>
      <SafeAreaProvider>
        <StatusBar barStyle="light-content" />
        <SafeAreaView style={styles.root} edges={['top', 'bottom']}>
          <ChessTopBar
            title="Chess"
            streakCount={streak}
            badgeText={String(puzzleRating)}
            onOpenSettings={() => {
              playSfx('CLICK');
              setSelectedTab('MORE');
            }}
          />

          <View style={styles.contentArea}>
            {selectedTab === 'HOME' && (
              <HomeScreen
                theme={theme}
                pieceSet={pieceSet}
                selectedBot={selectedBot}
                puzzleRating={puzzleRating}
                gamesPlayed={gamesPlayed}
                wins={wins}
                streak={streak}
                isSpeaking={isSpeaking}
                activeViseme={activeViseme}
                onStartQuickPlay={(tc) => {
                  setLaunchMode('BOTS');
                  setLaunchTc(tc);
                  setLaunchAutoStart(true);
                  setLaunchSeq((s) => s + 1);
                  setSelectedTab('PLAY');
                }}
                onPlayCoach={() => {
                  setLaunchMode('COACH');
                  setLaunchTc(null);
                  setLaunchAutoStart(true);
                  setLaunchSeq((s) => s + 1);
                  setSelectedTab('PLAY');
                }}
                onPlayBot={(bot) => {
                  setSelectedBot(bot);
                  setSelectedVariant('STANDARD');
                  setLaunchMode('BOTS');
                  setLaunchTc(null);
                  setLaunchAutoStart(true);
                  setLaunchSeq((s) => s + 1);
                  setSelectedTab('PLAY');
                }}
                onOpenBotDirectory={() => {
                  playSfx('CLICK');
                  setShowHomeBotDirectory(true);
                }}
                onOpenDailyPuzzle={() => {
                  setPuzzleStartMode('DAILY');
                  setSelectedTab('PUZZLES');
                }}
                onOpenVariant={(v) => {
                  setSelectedVariant(v);
                  setLaunchMode('PASS_AND_PLAY');
                  setLaunchTc(null);
                  setLaunchAutoStart(false);
                  setLaunchSeq((s) => s + 1);
                  setSelectedTab('PLAY');
                }}
                onOpenAnalyze={() => setSelectedTab('LEARN')}
                onOpenSettings={() => setSelectedTab('MORE')}
              />
            )}

            {selectedTab === 'PLAY' && (
              <PlayScreen
                theme={theme}
                pieceSet={pieceSet}
                animStyle={animStyle}
                showCoords={showCoords}
                showLegal={showLegal}
                showLiveEval={showLiveEval}
                autoFlipPassPlay={autoFlipPassPlay}
                botVoiceEnabled={botVoiceEnabled}
                botChatEnabled={botChatEnabled}
                selectedBot={selectedBot}
                selectedVariant={selectedVariant}
                launchSeq={launchSeq}
                launchMode={launchMode}
                launchTimeControl={launchTc}
                launchAutoStart={launchAutoStart}
                isSpeaking={isSpeaking}
                activeViseme={activeViseme}
                onSelectBot={setSelectedBot}
                onSelectVariant={setSelectedVariant}
                onPlaySfx={playSfx}
                onSpeakBot={(t, hash) => ChessAudioBridge.speak(t, { audioUrlHash: hash })}
                onStopSpeech={() => ChessAudioBridge.stopSpeech()}
                onToggleBotVoice={() => {
                  playSfx('CLICK');
                  setBotVoiceEnabled((v) => !v);
                }}
                onToggleBotChat={() => {
                  playSfx('CLICK');
                  setBotChatEnabled((v) => !v);
                }}
                onToggleLiveEval={setShowLiveEval}
                onToggleLegal={setShowLegal}
                onToggleCoords={setShowCoords}
                onGameCompleted={(humanWon) => {
                  setGamesPlayed((g) => g + 1);
                  if (humanWon) {
                    setWins((w) => w + 1);
                    setStreak((s) => s + 1);
                  }
                }}
                onOpenAnalyze={(fen, variant, moves) => {
                  setReviewStartFen(fen);
                  setReviewVariant(variant);
                  setReviewMoves(moves);
                  setSelectedTab('LEARN');
                }}
              />
            )}

            {selectedTab === 'PUZZLES' && (
              <PuzzleScreen
                theme={theme}
                pieceSet={pieceSet}
                animStyle={animStyle}
                showCoords={showCoords}
                showLegal={showLegal}
                puzzleRating={puzzleRating}
                startMode={puzzleStartMode}
                onUpdatePuzzleRating={(delta) =>
                  setPuzzleRating((r) => Math.max(100, Math.min(3500, r + delta)))
                }
                onPlaySfx={playSfx}
              />
            )}

            {selectedTab === 'LEARN' && (
              <LearnScreen
                theme={theme}
                pieceSet={pieceSet}
                animStyle={animStyle}
                showCoords={showCoords}
                showLegal={showLegal}
                reviewStartFen={reviewStartFen}
                reviewVariant={reviewVariant}
                reviewMoves={reviewMoves}
                onLoadLineIntoReview={(fen, variant, moves) => {
                  setReviewStartFen(fen);
                  setReviewVariant(variant);
                  setReviewMoves(moves);
                }}
                onPlaySfx={playSfx}
              />
            )}

            {selectedTab === 'MORE' && (
              <MoreScreen
                theme={theme}
                pieceSet={pieceSet}
                animStyle={animStyle}
                soundEnabled={soundEnabled}
                botChatEnabled={botChatEnabled}
                botVoiceEnabled={botVoiceEnabled}
                showCoords={showCoords}
                showLegal={showLegal}
                showLiveEval={showLiveEval}
                autoFlipPassPlay={autoFlipPassPlay}
                gamesPlayed={gamesPlayed}
                wins={wins}
                puzzleRating={puzzleRating}
                streak={streak}
                onSelectTheme={(t) => {
                  playSfx('CLICK');
                  setTheme(t);
                }}
                onSelectPieceSet={(ps) => {
                  playSfx('CLICK');
                  setPieceSet(ps);
                }}
                onSelectAnimStyle={(st) => {
                  playSfx('CLICK');
                  setAnimStyle(st);
                }}
                onToggleSound={(v) => {
                  setSoundEnabled(v);
                  if (v) ChessAudioBridge.playSfx('CLICK');
                }}
                onToggleBotChat={(v) => {
                  playSfx('CLICK');
                  setBotChatEnabled(v);
                }}
                onToggleVoice={(v) => {
                  playSfx('CLICK');
                  setBotVoiceEnabled(v);
                }}
                onToggleCoords={(v) => {
                  playSfx('CLICK');
                  setShowCoords(v);
                }}
                onToggleLegal={(v) => {
                  playSfx('CLICK');
                  setShowLegal(v);
                }}
                onToggleLiveEval={(v) => {
                  playSfx('CLICK');
                  setShowLiveEval(v);
                }}
                onToggleAutoFlip={(v) => {
                  playSfx('CLICK');
                  setAutoFlipPassPlay(v);
                }}
              />
            )}
          </View>

          <ChessBottomNavBar
            selectedTab={selectedTab}
            onSelect={(tab) => {
              playSfx('CLICK');
              if (tab !== 'PLAY') ChessAudioBridge.stopSpeech();
              setSelectedTab(tab);
            }}
          />

          <BotDirectoryModal
            visible={showHomeBotDirectory}
            selectedBot={selectedBot}
            onSelect={(bot) => {
              playSfx('CLICK');
              setShowHomeBotDirectory(false);
              setSelectedBot(bot);
              setSelectedVariant('STANDARD');
              setLaunchMode('BOTS');
              setLaunchTc(null);
              setLaunchAutoStart(true);
              setLaunchSeq((s) => s + 1);
              setSelectedTab('PLAY');
            }}
            onDismiss={() => setShowHomeBotDirectory(false)}
          />
        </SafeAreaView>
      </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}

const styles = StyleSheet.create({
  flexOne: {
    flex: 1,
  },
  root: {
    flex: 1,
    backgroundColor: ChessColors.BgOpaque,
  },
  contentArea: {
    flex: 1,
    backgroundColor: ChessColors.BgPrimary,
  },
});
