import { useEffect, useMemo, useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SymbolView } from 'expo-symbols';
import { brand } from '@/constants/brand';
import { topicLabel, useArchive, type Nugget } from '@/lib/archive';
import { ArchiveState, Chip, NuggetCard, serif } from '@/components/archive/ArchiveUI';
import Shell from '@/components/archive/Shell';

const normalize = (value: string) => value.toLowerCase().replace(/[–—]/g, '-').replace(/\s+/g, ' ').trim();

export default function SearchScreen() {
  const { q } = useLocalSearchParams<{ q?: string }>();
  const [query, setQuery] = useState(q || '');
  const [showSuggestions, setShowSuggestions] = useState(true);
  const { nuggets, topics, categories } = useArchive();
  useEffect(() => { setQuery(q || ''); setShowSuggestions(true); }, [q]);
  const search = normalize(query);
  const terms = useMemo(() => [...new Set([...categories.map(t => t.name), ...topics.map(t => t.name), ...nuggets.flatMap(n => n.challenges || []), ...nuggets.map(n => n.topic).filter(Boolean)])].filter(Boolean), [categories, topics, nuggets]);
  const matches = useMemo(() => {
    if (!search) return [];
    const words = search.split(' ');
    return nuggets.filter(n => {
      const text = normalize([n.title, n.topic, n.tag, n.book, n.scriptureRef, ...(n.challenges || [])].filter(Boolean).join(' '));
      return words.every(word => text.includes(word));
    });
  }, [nuggets, search]);
  const suggestions = search ? [...new Set(matches.map(n => [n.scriptureRef, n.title].filter(Boolean).join(' — ')))].slice(0, 3) : [];
  function choose(value: string) { setQuery(value); setShowSuggestions(false); }

  return <Shell active="Search">
    <View style={styles.searchArea}>
      <View style={styles.inputBox}>
        <SymbolView name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }} size={18} tintColor="#FFC46B" />
        <TextInput accessibilityLabel="Search scriptures, topics or challenges" autoCapitalize="none" autoCorrect={false} returnKeyType="search" value={query}
          onChangeText={value => { setQuery(value); setShowSuggestions(true); }} onSubmitEditing={() => setShowSuggestions(false)}
          placeholder="Search scriptures or challenges…" placeholderTextColor={brand.lightMuted} style={styles.input} />
        {!!query && <Pressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => { setQuery(''); setShowSuggestions(true); }} style={styles.clear}><Text style={styles.clearText}>×</Text></Pressable>}
      </View>
    </View>
    <ArchiveState>
      <FlatList<Nugget> data={matches} keyboardShouldPersistTaps="handled" keyExtractor={n => n.id}
        renderItem={({ item }) => <NuggetCard item={item} />}
        ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
        contentContainerStyle={styles.list}
        ListHeaderComponent={<View style={styles.header}>
          {showSuggestions && suggestions.length > 0 && <View style={styles.suggestions}>
            {suggestions.map((value, i) => <Pressable key={value} onPress={() => choose(matches[i]?.title || value)} style={styles.suggestion}>
              <SymbolView name={{ ios: 'magnifyingglass', android: 'search', web: 'search' }} size={14} tintColor={brand.lightMuted} />
              <Text numberOfLines={2} style={styles.suggestionText}>{value}</Text>
            </Pressable>)}
          </View>}
          <Text accessibilityRole="header" style={styles.heading}>Explore Biblical Search Terms</Text>
          <View style={styles.chips}>{terms.slice(0, 6).map(term => <Chip key={term} label={topicLabel(term)} active={query === term} onPress={() => choose(term)} />)}</View>
          <Text style={styles.resultsLabel}>SEARCH RESULTS{search ? ' · ' + matches.length : ''}</Text>
        </View>}
        ListEmptyComponent={<Text style={styles.empty}>{search ? 'No matching Nuggets. Try a different scripture or topic.' : 'Search by title, scripture, topic or business challenge.'}</Text>} />
    </ArchiveState>
  </Shell>;
}
const styles = StyleSheet.create({
  searchArea: { padding: 16, paddingBottom: 10 },
  inputBox: { backgroundColor: brand.surface, minHeight: 48, borderRadius: 8, borderWidth: 1, borderColor: '#B47A24', flexDirection: 'row', alignItems: 'center', paddingHorizontal: 12, gap: 9 },
  input: { flex: 1, minWidth: 0, color: brand.ivory, fontSize: 14, paddingVertical: 12 },
  clear: { minWidth: 36, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  clearText: { color: brand.lightMuted, fontSize: 24 },
  list: { paddingHorizontal: 16, paddingBottom: 24 },
  header: { gap: 12, paddingBottom: 12 },
  suggestions: { backgroundColor: brand.surface, borderRadius: 8, borderWidth: 1, borderColor: '#332C24', padding: 8 },
  suggestion: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 42, paddingHorizontal: 5 },
  suggestionText: { flex: 1, color: brand.ivory, fontSize: 12, lineHeight: 18 },
  heading: { fontFamily: serif, fontSize: 22, fontWeight: '700', color: brand.ink, marginTop: 8 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 7 },
  resultsLabel: { color: brand.muted, fontSize: 10, fontWeight: '700', letterSpacing: 1, marginTop: 6 },
  empty: { color: brand.muted, fontSize: 13, lineHeight: 20, padding: 12, textAlign: 'center' },
});
