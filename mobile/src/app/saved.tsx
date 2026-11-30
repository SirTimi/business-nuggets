import { useMemo, useState } from 'react';
import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { Alert, FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { brand } from '@/constants/brand';
import { useSession } from '@/lib/session';
import { request } from '@/lib/api';
import { topicLabel, useArchive, type Nugget, type SavedRecord } from '@/lib/archive';
import { ArchiveState, Artwork, Chip, openNugget, serif } from '@/components/archive/ArchiveUI';
import Shell from '@/components/archive/Shell';

type SavedItem = { item: Nugget; record: SavedRecord };
function dateLabel(date?: string) {
  if (!date) return '';
  const parsed = new Date(date);
  return Number.isFinite(parsed.getTime()) ? 'Saved ' + parsed.toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '';
}
export default function SavedScreen() {
  const { session } = useSession();
  const archive = useArchive();
  const [filter, setFilter] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState('');
  const items = useMemo(() => {
    const lookup = new Map(archive.nuggets.map(n => [n.id, n]));
    return [...archive.savedRecords].sort((a,b) => (b.createdAt || '').localeCompare(a.createdAt || '')).flatMap(record => {
      const item = lookup.get(record.nuggetId);
      return item ? [{ item, record }] : [];
    });
  }, [archive.nuggets, archive.savedRecords]);
  const choices = [...new Set(items.map(x => x.item.topic).filter(Boolean))];
  const active = choices.includes(filter) ? filter : '';
  const data = active ? items.filter(x => x.item.topic === active) : items;
  async function remove(item: Nugget) {
    if (!session || busy) return;
    setBusy(item.id); setError('');
    try { await request('/saved-nuggets/' + encodeURIComponent(item.id), { token: session.token, method: 'DELETE' }); archive.reload(); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not remove the saved Nugget.'); }
    finally { setBusy(null); }
  }
  function confirmRemove(item: Nugget) { Alert.alert('Remove saved Nugget?', item.title, [{ text: 'Cancel', style: 'cancel' }, { text: 'Remove', style: 'destructive', onPress: () => void remove(item) }]); }
  return <Shell active="Saved">
    <View style={{flexDirection:"row",alignItems:"center",paddingRight:16}}><Text accessibilityRole="header" style={[styles.heading,{flex:1}]}>Saved Nuggets</Text><Pressable accessibilityRole="button" onPress={()=>router.push("/notes")} style={{minHeight:44,justifyContent:"center",paddingHorizontal:12}}><Text style={{color:brand.accentOnCream,fontWeight:"700"}}>My Notes</Text></Pressable></View>
    {!session ? <View style={styles.message}><Text style={styles.text}>Sign in to view your saved Nuggets.</Text><Pressable style={styles.button} onPress={() => router.push('/login')}><Text style={styles.buttonText}>Sign In</Text></Pressable></View> :
      <ArchiveState>
        {archive.savedError ? <View style={styles.message}><Text style={styles.text}>{archive.savedError}</Text><Pressable onPress={archive.reload}><Text style={styles.retry}>Try again</Text></Pressable></View> : <>
          <View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}>
            <Chip label="All" active={!active} onPress={() => setFilter('')} />
            {choices.map(topic => <Chip key={topic} label={topicLabel(topic)} active={active === topic} onPress={() => setFilter(topic)} />)}
          </ScrollView></View>
          {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          <FlatList<SavedItem> data={data} keyExtractor={row => row.item.id} refreshing={archive.loading} onRefresh={archive.reload}
            contentContainerStyle={styles.list} ItemSeparatorComponent={() => <View style={{ height: 10 }} />}
            renderItem={({item: row}) => <View style={styles.card}>
              <Pressable accessibilityRole="button" accessibilityLabel={row.item.title} onPress={() => openNugget(row.item)} style={styles.open}>
                <Artwork image={row.item.image} style={styles.art} />
                <View style={styles.details}><Text numberOfLines={2} style={styles.title}>{row.item.title}</Text>
                  <Text numberOfLines={1} style={styles.scripture}>{row.item.scriptureRef || topicLabel(row.item.topic)}</Text>
                  {!!dateLabel(row.record.createdAt) && <Text style={styles.date}>{dateLabel(row.record.createdAt)}</Text>}
                </View>
              </Pressable>
              <Pressable accessibilityRole="button" accessibilityLabel={'Remove ' + row.item.title + ' from saved'} disabled={!!busy} onPress={() => confirmRemove(row.item)} style={styles.bookmark}>
                <SymbolView name={{ ios: 'bookmark.fill', android: 'bookmark', web: 'bookmark' }} size={19} tintColor={busy === row.item.id ? brand.lightMuted : '#FFC46B'} />
              </Pressable>
            </View>}
            ListEmptyComponent={<Text style={styles.text}>No saved Nuggets in this selection.</Text>} />
        </>}
      </ArchiveState>}
  </Shell>;
}
const styles = StyleSheet.create({
  heading: { fontFamily: serif, fontSize: 29, fontWeight: '700', color: brand.ink, padding: 16, paddingBottom: 12 },
  filters: { paddingHorizontal: 16, paddingBottom: 14, gap: 7 },
  message: { padding: 20, gap: 16 }, text: { color: brand.muted, fontSize: 14, lineHeight: 21, textAlign: 'center' },
  button: { backgroundColor: brand.accent, minHeight: 48, justifyContent: 'center', alignItems: 'center', borderRadius: 8 }, buttonText: { color: brand.dark, fontWeight: '700' },
  list: { paddingHorizontal: 16, paddingBottom: 20 }, card: { flexDirection: 'row', backgroundColor: brand.surface, borderRadius: 9, borderWidth: 1, borderColor: '#332C24', padding: 9, alignItems: 'center' },
  open: { flex: 1, minWidth: 0, flexDirection: 'row', gap: 11, alignItems: 'center' }, art: { width: 62, height: 62 }, details: { flex: 1, minWidth: 0, gap: 4 },
  title: { fontFamily: serif, fontSize: 16, lineHeight: 21, color: brand.ivory }, scripture: { color: '#FFC46B', fontSize: 11 }, date: { color: brand.lightMuted, fontSize: 10 },
  bookmark: { width: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' }, retry: { color: brand.accentOnCream, fontWeight: '700', textAlign: 'center' }, error: { color: '#9B2929', paddingHorizontal: 16, paddingBottom: 10 },
});
