import { useState } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { FlatList, StyleSheet, Text, TextInput, View } from 'react-native';
import { brand } from '@/constants/brand';
import { useArchive, type Nugget } from '@/lib/archive';
import { ArchiveState, NuggetCard, serif } from '@/components/archive/ArchiveUI';
import Shell from '@/components/archive/Shell';

export default function SearchScreen() {
  const { q } = useLocalSearchParams<{ q?: string }>();
  const [query,setQuery]=useState(q || '');
  const {nuggets}=useArchive();
  const search=query.trim().toLowerCase();
  const results=search?nuggets.filter(n=>[n.title,n.topic,n.tag,n.book,n.scriptureRef,...(n.challenges||[])].join(' ').toLowerCase().includes(search)):[];
  return <Shell active="Search"><View style={styles.header}><Text style={styles.title}>Search</Text><TextInput accessibilityLabel="Search scriptures, topics or challenges" autoCapitalize="none" value={query} onChangeText={setQuery} placeholder="Search scriptures or challenges…" placeholderTextColor={brand.muted} style={styles.input}/></View><ArchiveState><FlatList<Nugget> data={results} keyboardShouldPersistTaps="handled" keyExtractor={n=>n.id} renderItem={({item})=><NuggetCard item={item}/>} ItemSeparatorComponent={()=> <View style={{height:10}}/>} contentContainerStyle={styles.list} ListEmptyComponent={<Text style={styles.empty}>{search?'No matching Nuggets.':'Find wisdom by title, topic or scripture.'}</Text>}/></ArchiveState></Shell>;
}
const styles=StyleSheet.create({header:{padding:16,gap:14},title:{fontFamily:serif,color:brand.ink,fontSize:29,fontWeight:'700'},input:{height:48,borderRadius:8,borderWidth:1,borderColor:'#D8CFC1',backgroundColor:'#FFFDF8',color:brand.ink,paddingHorizontal:14,fontSize:14},list:{paddingHorizontal:16,paddingBottom:20},empty:{color:brand.muted,padding:12,textAlign:'center'}});
