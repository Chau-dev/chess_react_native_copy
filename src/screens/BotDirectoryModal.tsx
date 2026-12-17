import React, { useMemo, useState } from 'react';
import {
  FlatList,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { BotPortraitImage } from '../components/BotPortraitImage';
import { BotCatalog } from '../data/BotAndPuzzleData';
import { ChessColors, ChessFonts } from '../theme/ChessTheme';
import { BotProfile } from '../types/chess';

interface BotDirectoryModalProps {
  visible: boolean;
  selectedBot: BotProfile;
  onSelect: (bot: BotProfile) => void;
  onDismiss: () => void;
}

export const BotDirectoryModal: React.FC<BotDirectoryModalProps> = ({
  visible,
  selectedBot,
  onSelect,
  onDismiss,
}) => {
  const [search, setSearch] = useState('');
  const [activeGroup, setActiveGroup] = useState('All');
  const bots = BotCatalog.getBots();

  const groupNames = useMemo(() => {
    const seen = new Set<string>();
    const list = ['All'];
    for (const b of bots) {
      const g = b.groupName?.trim() || 'General';
      if (!seen.has(g)) {
        seen.add(g);
        list.push(g);
      }
    }
    return list;
  }, [bots]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bots.filter((bot) => {
      const groupOk =
        activeGroup === 'All' ||
        (bot.groupName || 'General').toLowerCase() === activeGroup.toLowerCase();
      if (!groupOk) return false;
      if (!q) return true;
      return (
        bot.name.toLowerCase().includes(q) ||
        bot.tagline.toLowerCase().includes(q) ||
        String(bot.elo).includes(q) ||
        bot.groupName.toLowerCase().includes(q)
      );
    });
  }, [bots, search, activeGroup]);

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onDismiss}>
      <View style={styles.backdrop}>
        <View style={styles.sheet}>
          <View style={styles.header}>
            <Text style={styles.title}>Select Bot ({filtered.length})</Text>
            <Pressable onPress={onDismiss} style={styles.closeBtn}>
              <Text style={styles.closeText}>Done</Text>
            </Pressable>
          </View>

          <TextInput
            value={search}
            onChangeText={setSearch}
            placeholder="Search bots by name, rating, style..."
            placeholderTextColor={ChessColors.TextMuted}
            style={styles.searchInput}
          />

          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.groupRow}
            style={styles.groupScroll}>
            {groupNames.map((g) => {
              const active = g === activeGroup;
              return (
                <Pressable
                  key={g}
                  onPress={() => setActiveGroup(g)}
                  style={[
                    styles.groupChip,
                    active && styles.groupChipActive,
                  ]}>
                  <Text
                    style={[
                      styles.groupText,
                      active && styles.groupTextActive,
                    ]}>
                    {g}
                  </Text>
                </Pressable>
              );
            })}
          </ScrollView>

          <FlatList
            data={filtered}
            keyExtractor={(item) => `${item.id}_${item.username}`}
            showsVerticalScrollIndicator={false}
            contentContainerStyle={styles.listContent}
            renderItem={({ item }) => {
              const isSelected =
                item.id === selectedBot.id && item.username === selectedBot.username;
              return (
                <Pressable
                  onPress={() => onSelect(item)}
                  style={[
                    styles.botRow,
                    isSelected && styles.botRowSelected,
                  ]}>
                  <BotPortraitImage bot={item} size={46} borderRadius={10} />
                  <View style={styles.botInfo}>
                    <View style={styles.nameRow}>
                      <Text style={styles.botName} numberOfLines={1}>
                        {item.name}
                      </Text>
                      <View style={styles.eloPill}>
                        <Text style={styles.eloText}>{item.elo}</Text>
                      </View>
                      {item.isV2 && (
                        <View style={styles.v2Badge}>
                          <Text style={styles.v2Text}>V2</Text>
                        </View>
                      )}
                    </View>
                    <Text style={styles.botTagline} numberOfLines={2}>
                      {item.tagline}
                    </Text>
                  </View>
                </Pressable>
              );
            }}
          />
        </View>
      </View>
    </Modal>
  );
};

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(0,0,0,0.65)',
    justifyContent: 'center',
    padding: 14,
  },
  sheet: {
    height: '86%',
    backgroundColor: ChessColors.BgPrimary,
    borderRadius: 18,
    borderWidth: 1,
    borderColor: ChessColors.Border,
    padding: 14,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: 10,
  },
  title: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.extrabold,
    fontSize: 18,
  },
  closeBtn: {
    paddingHorizontal: 10,
    paddingVertical: 5,
    borderRadius: 8,
    backgroundColor: ChessColors.BgElevated,
  },
  closeText: {
    color: ChessColors.AccentGreen,
    fontFamily: ChessFonts.bold,
    fontSize: 13,
  },
  searchInput: {
    backgroundColor: ChessColors.BgCard,
    borderWidth: 1,
    borderColor: ChessColors.Border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 9,
    color: '#FFFFFF',
    fontFamily: ChessFonts.medium,
    fontSize: 14,
    marginBottom: 10,
  },
  groupScroll: {
    maxHeight: 36,
    marginBottom: 10,
  },
  groupRow: {
    gap: 8,
    alignItems: 'center',
  },
  groupChip: {
    backgroundColor: ChessColors.BgCard,
    borderRadius: 16,
    paddingHorizontal: 12,
    paddingVertical: 6,
    borderWidth: 1,
    borderColor: ChessColors.Border,
  },
  groupChipActive: {
    backgroundColor: ChessColors.AccentGreen,
    borderColor: ChessColors.AccentGreen,
  },
  groupText: {
    color: ChessColors.TextSecondary,
    fontFamily: ChessFonts.semibold,
    fontSize: 12,
  },
  groupTextActive: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.bold,
  },
  listContent: {
    gap: 8,
    paddingBottom: 12,
  },
  botRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: ChessColors.BgCard,
    borderRadius: 12,
    borderWidth: 1,
    borderColor: ChessColors.Border,
    padding: 10,
  },
  botRowSelected: {
    backgroundColor: ChessColors.BgElevated,
    borderColor: ChessColors.AccentGreen,
    borderWidth: 1.5,
  },
  botInfo: {
    flex: 1,
    gap: 3,
  },
  nameRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  botName: {
    color: '#FFFFFF',
    fontFamily: ChessFonts.bold,
    fontSize: 15,
    flexShrink: 1,
  },
  eloPill: {
    backgroundColor: 'rgba(247,198,49,0.16)',
    borderRadius: 6,
    paddingHorizontal: 6,
    paddingVertical: 2,
  },
  eloText: {
    color: ChessColors.AccentGold,
    fontFamily: ChessFonts.bold,
    fontSize: 11,
  },
  v2Badge: {
    backgroundColor: 'rgba(38,194,163,0.18)',
    borderRadius: 5,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  v2Text: {
    color: ChessColors.AccentTeal,
    fontFamily: ChessFonts.extrabold,
    fontSize: 10,
  },
  botTagline: {
    color: ChessColors.TextSecondary,
    fontFamily: ChessFonts.regular,
    fontSize: 12,
    lineHeight: 16,
  },
});
