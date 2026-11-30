import { useEffect, useMemo, useState } from 'react';
import { useLocalSearchParams, router } from 'expo-router';
import { FlatList, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { brand } from '@/constants/brand';
import { slugify } from '@/lib/discovery';
import { topicLabel, useArchive, type Nugget } from '@/lib/archive';
import { ArchiveState, Chip, NuggetCard, serif } from '@/components/archive/ArchiveUI';
import Shell from '@/components/archive/Shell';

const tabs = ['All','Topics','Challenges','Scripture','Collections'] as const;
type Tab = typeof tabs[number];
export default function LibraryScreen() {
  const params = useLocalSearchParams<{ topic?: string; category?: string }>();
  const [tab,setTab] = useState<Tab>('All');
  const [filter,setFilter] = useState('');
  const [sort,setSort] = useState<'recent'|'title'>('recent');
  const archive = useArchive();
  const { nuggets, topics, categories, collections, loading, reload } = archive;
  useEffect(() => { if (params.topic || params.category) { setTab('Topics'); setFilter(params.topic || params.category || ''); } }, [params.topic,params.category]);
  const choices = useMemo(() => {
    if (tab === 'Topics') return [...new Set([...categories.map(t=>t.name),...topics.map(t=>t.name),...nuggets.map(n=>n.topic).filter(Boolean)])];
    if (tab === 'Challenges') return [...new Set(nuggets.flatMap(n=>n.challenges || []))];
    if (tab === 'Scripture') return [...new Set(nuggets.map(n=>n.book || '').filter(Boolean))];
    if (tab === 'Collections') return collections.map(c=>c.slug);
    return [];
  }, [tab,topics,categories,nuggets,collections]);
  const data = useMemo(() => {
    let result = nuggets;
    if (filter) {
      if (tab === 'Topics') {
        const category = categories.find(c=>c.name===filter);
        const names = category ? topics.filter(t=>t.categoryId===category.id).map(t=>t.name).concat(filter) : [filter];
        result = nuggets.filter(n=>names.includes(n.topic));
      }
      if (tab === 'Challenges') result = nuggets.filter(n=>n.challenges?.includes(filter));
      if (tab === 'Scripture') result = nuggets.filter(n=>n.book===filter);
      if (tab === 'Collections') { const c = collections.find(c=>c.slug===filter); result = nuggets.filter(n=>c?.nuggetIds?.includes(n.id) || c?.nuggetSlugs?.includes(n.slug)); }
    }
    return sort==='title' ? [...result].sort((a,b)=>a.title.localeCompare(b.title)) : result;
  },[nuggets,filter,tab,sort,categories,topics,collections]);
  function choose(value: string) {
    if (tab === 'Collections') { router.push({pathname:'/collection/[slug]',params:{slug:value}}); return; }
    if (tab === 'Challenges') { router.push({pathname:'/challenge/[slug]',params:{slug:slugify(value)}}); return; }
    if (tab === 'Topics') { const category = categories.find(t=>t.name===value); const topic = topics.find(t=>t.name===value); router.push({pathname:'/topic/[slug]',params:{slug:category?.slug || topic?.slug || slugify(value),kind:category?'category':'topic'}}); return; }
    setFilter(value);
  }
  return <Shell active="Library">
    <View style={styles.header}><Text accessibilityRole="header" style={styles.title}>Library</Text><Pressable accessibilityLabel="Search library" onPress={()=>router.push('/search')} style={styles.icon}><Text style={styles.iconText}>⌕</Text></Pressable><Pressable accessibilityLabel={sort==='recent'?'Sort alphabetically':'Sort by newest'} onPress={()=>setSort(s=>s==='recent'?'title':'recent')} style={styles.icon}><Text style={styles.sort}>{sort==='recent'?'Newest':'A–Z'} ↕</Text></Pressable></View>
    <View style={{paddingHorizontal:16,paddingBottom:10,flexDirection:"row",gap:12}}><Pressable onPress={()=>router.push("/playlists")} style={{minHeight:36,justifyContent:"center"}}><Text style={styles.sort}>My Playlists</Text></Pressable></View>
    <View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.chips}>{tabs.map(value=><Chip key={value} label={value} active={tab===value} onPress={()=>{setTab(value);setFilter('');}}/>)}</ScrollView></View>
    {tab!=='All' && <View><ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.filters}><Chip label="All" active={!filter} onPress={()=>setFilter('')}/>{choices.map(value=><Chip key={value} label={tab==='Collections'?(collections.find(c=>c.slug===value)?.title || value):topicLabel(value)} active={filter===value} onPress={()=>choose(value)}/>)}</ScrollView></View>}
    <ArchiveState><FlatList<Nugget> data={data} keyExtractor={item=>item.id} renderItem={({item})=><NuggetCard item={item}/>} contentContainerStyle={styles.list} ItemSeparatorComponent={()=> <View style={{height:10}}/>} refreshing={loading} onRefresh={reload} ListEmptyComponent={<Text style={styles.empty}>No Nuggets match this selection.</Text>}/></ArchiveState>
  </Shell>;
}
const styles=StyleSheet.create({header:{paddingHorizontal:16,paddingTop:12,paddingBottom:14,flexDirection:'row',alignItems:'center',gap:8},title:{flex:1,color:brand.ink,fontFamily:serif,fontSize:29,fontWeight:'700'},icon:{minHeight:42,minWidth:42,alignItems:'center',justifyContent:'center',paddingHorizontal:5},iconText:{fontSize:26,color:brand.ink},sort:{fontSize:11,color:brand.accentOnCream,fontWeight:'700'},chips:{gap:7,paddingHorizontal:16,paddingBottom:12},filters:{gap:7,paddingHorizontal:16,paddingBottom:12},list:{paddingHorizontal:16,paddingBottom:20},empty:{color:brand.muted,padding:18,textAlign:'center'}});
