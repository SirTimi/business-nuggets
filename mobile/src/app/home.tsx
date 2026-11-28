import { router } from 'expo-router';
import { Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { brand } from '@/constants/brand';
import { slugify } from '@/lib/discovery';
import { rankPersonalizedNuggets } from '@/lib/personalization';
import { useSession } from '@/lib/session';
import { topicLabel, useArchive } from '@/lib/archive';
import { ArchiveState, Artwork, Chip, Heading, NuggetCard, openNugget, serif } from '@/components/archive/ArchiveUI';
import Shell from '@/components/archive/Shell';

export default function HomeScreen() {
  const { session } = useSession();
  const archive = useArchive();
  const { nuggets, history, interests, wisdomNeeds, following, categories, topics, loading, reload } = archive;
  const signals = [...following, ...interests, ...wisdomNeeds].map(s => s.toLowerCase());
  const personalized = nuggets.filter(n => signals.some(s => s && [n.topic, n.tag, n.title, ...(n.challenges || [])].join(' ').toLowerCase().includes(s)));
  const recentHistory = [...history].sort((a,b) => (b.lastOpenedAt || '').localeCompare(a.lastOpenedAt || '')).find(h => (h.progress || 0) < 100 && nuggets.some(n => n.id === h.nuggetId));
  const resume = nuggets.find(n => n.id === recentHistory?.nuggetId);
  const featured = nuggets.slice(0,3).find(n => n.featured && !n.isGold) || nuggets.slice(0,3).find(n => !n.isGold) || nuggets[0];
  const needs = [...new Set(nuggets.flatMap(n => n.challenges || []))].slice(0,8);
  const primaryFollowing = following.find(topic => nuggets.some(n => n.topic?.trim().toLowerCase() === topic.trim().toLowerCase() && n.id !== resume?.id));
  const followItems = (primaryFollowing ? nuggets.filter(n => n.topic?.trim().toLowerCase() === primaryFollowing.trim().toLowerCase()) : personalized).filter(n => n.id !== resume?.id).slice(0, 6);
  const suggested = rankPersonalizedNuggets(nuggets.filter(n => n.id !== resume?.id && !followItems.some(f => f.id === n.id)), { interests, wisdomNeeds }, following, 4);
  const coreTopics = categories.length ? categories : topics;
  function search(query: string) { router.push({ pathname: '/search', params: { q: query } }); }
  function browseTopic(name: string, isCategory: boolean) { const record = (isCategory ? categories : topics).find(t=>t.name===name); router.push({pathname:'/topic/[slug]',params:{slug:record?.slug || slugify(name),kind:isCategory?'category':'topic'}}); }
  return <Shell active="Home">
    <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={loading} onRefresh={reload} tintColor={brand.accent} colors={[brand.accent]} />}>
      {session ? <View style={styles.memberHeader}>
        <View style={{ flex: 1 }}><Text style={styles.eyebrow}>SHALOM, {session.user.name.split(' ')[0].toUpperCase()}</Text><Text style={styles.welcome}>Welcome Back</Text></View>
        <Pressable accessibilityRole="button" accessibilityLabel="Notifications" onPress={()=>router.push('/notifications')} style={styles.avatar}><Text style={styles.avatarText}>♧</Text></Pressable>
        <Pressable accessibilityLabel="Profile" onPress={() => router.push('/profile')} style={styles.avatar}><Text style={styles.avatarText}>{session.user.name.charAt(0).toUpperCase()}</Text></Pressable>
      </View> : <>
        <View style={styles.header}><View style={styles.logo}><View style={styles.mark}><Text style={styles.markText}>B</Text></View><View><Text style={styles.logoText}>BUSINESS NUGGETS</Text><Text style={styles.logoTag}>from the Bible</Text></View></View><Pressable onPress={() => router.push('/login')} style={styles.login}><Text style={styles.loginText}>Login</Text></Pressable></View>
        <View style={styles.hero}>
          <Artwork image={featured?.image} style={StyleSheet.absoluteFill} /><View style={[StyleSheet.absoluteFill, styles.overlay]} />
          <Text style={styles.heroEyebrow}>TIMELESS MARKETPLACE WISDOM</Text><Text style={styles.heroTitle}>Command Your Business with Absolute Clarity</Text>
          <Pressable accessibilityRole="button" onPress={() => search('')} style={styles.search}><Text style={styles.searchText}>Search scriptures or challenges…</Text><Text style={styles.searchIcon}>⌕</Text></Pressable>
        </View>
      </>}
      <ArchiveState>
        {session ? <>
          <Heading>Continue Listening</Heading>
          {resume ? <Pressable onPress={() => openNugget(resume)} style={styles.resume}>
            <View style={styles.resumeRow}><Artwork image={resume.image} style={styles.resumeImage}/><View style={{ flex: 1, minWidth: 0 }}><Text numberOfLines={2} style={styles.resumeTitle}>{resume.title}</Text><Text style={styles.resumeMeta}>{resume.scriptureRef} · {resume.duration || 'Audio teaching'}</Text></View><View style={styles.play}><Text style={styles.playText}>▶</Text></View></View>
            <View style={styles.progress}><View style={[styles.progressFill, {width: (Math.min(100,Math.max(0,recentHistory?.progress || 0)) + '%') as `${number}%`}]} /></View><Text style={styles.resumeMeta}>{Math.round(recentHistory?.progress || 0)}% completed</Text>
          </Pressable> : <Text style={styles.empty}>Your recent listening history will appear here.</Text>}
          <Heading>{primaryFollowing && followItems.length ? 'Because You Follow ' + topicLabel(primaryFollowing) : followItems.length ? 'Based on Your Interests' : 'Latest Business Nuggets'}</Heading>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontal}>{(followItems.length ? followItems : nuggets.slice(0,5)).map(item => <View key={item.id} style={styles.tile}><NuggetCard item={item} variant="tile"/></View>)}</ScrollView>
          <Heading>Recommended For You</Heading><View style={styles.list}>{suggested.map(item => <NuggetCard key={item.id} item={item}/>)}</View>
        </> : <>
          <Heading>Today’s Business Nugget</Heading>
          {featured ? <NuggetCard item={featured} variant="featured"/> : <Text style={styles.empty}>No published Nuggets yet.</Text>}
          <Heading>I Need Wisdom About...</Heading>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.horizontal}>{needs.map(need => <Chip key={need} label={need} onPress={() => router.push({pathname:'/challenge/[slug]',params:{slug:slugify(need)}})}/>)}</ScrollView>
          <Heading>Browse by Core Topic</Heading>
          <View style={styles.list}>{coreTopics.slice(0,10).map(topic => <Pressable key={topic.id} onPress={() => browseTopic(topic.name, categories.length > 0)} style={styles.topic}><Text style={styles.topicIcon}>◎</Text><Text style={styles.topicName}>{topicLabel(topic.name)}</Text><Text style={styles.topicCount}>{topic.nuggetCount} Nuggets</Text></Pressable>)}</View>
        </>}
      </ArchiveState>
    </ScrollView>
  </Shell>;
}
const styles=StyleSheet.create({
 content:{padding:16,paddingBottom:24},header:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',marginBottom:16},logo:{flexDirection:'row',alignItems:'center',gap:8},mark:{height:33,width:33,borderRadius:7,backgroundColor:brand.accent,alignItems:'center',justifyContent:'center'},markText:{fontFamily:serif,fontSize:22,fontWeight:'700',color:brand.dark},logoText:{fontSize:10,fontWeight:'800',color:brand.ink},logoTag:{fontFamily:serif,fontSize:10,fontStyle:'italic',color:brand.accentOnCream},login:{backgroundColor:brand.accent,paddingHorizontal:18,minHeight:38,borderRadius:7,justifyContent:'center'},loginText:{color:brand.dark,fontSize:13,fontWeight:'700'},
 hero:{position:'relative',overflow:'hidden',borderRadius:12,backgroundColor:brand.dark,padding:18,paddingVertical:30,gap:16},overlay:{backgroundColor:'rgba(8,8,8,0.65)'},heroEyebrow:{textAlign:'center',fontSize:10,letterSpacing:1.1,fontWeight:'700',color:'#FFC46B'},heroTitle:{fontFamily:serif,fontSize:29,lineHeight:36,fontWeight:'700',textAlign:'center',color:brand.ivory},search:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:8,backgroundColor:brand.surface,borderColor:'#3A3329',borderWidth:1,borderRadius:7,minHeight:44,paddingHorizontal:12},searchText:{color:brand.lightMuted,fontSize:12,flex:1},searchIcon:{color:brand.ivory,fontSize:24},
 memberHeader:{flexDirection:'row',alignItems:'center',gap:12,paddingTop:8},eyebrow:{fontSize:11,letterSpacing:1,color:brand.accentOnCream,fontWeight:'700'},welcome:{fontFamily:serif,fontSize:28,color:brand.ink,fontWeight:'700',marginTop:4},avatar:{height:42,width:42,borderRadius:21,backgroundColor:brand.surface,alignItems:'center',justifyContent:'center'},avatarText:{color:'#FFC46B',fontSize:18,fontWeight:'700'},resume:{backgroundColor:brand.surface,borderRadius:10,padding:12,gap:10},resumeRow:{flexDirection:'row',alignItems:'center',gap:10},resumeImage:{width:52,height:52},resumeTitle:{fontFamily:serif,color:brand.ivory,fontSize:16},resumeMeta:{color:brand.lightMuted,fontSize:11},play:{height:35,width:35,borderRadius:18,backgroundColor:brand.accent,alignItems:'center',justifyContent:'center'},playText:{color:brand.dark},progress:{height:4,borderRadius:2,backgroundColor:'#49453E',overflow:'hidden'},progressFill:{height:4,backgroundColor:brand.accent},empty:{color:brand.muted,fontSize:13,lineHeight:20},horizontal:{gap:10,paddingRight:10},tile:{width:165},list:{gap:10},topic:{minHeight:54,flexDirection:'row',alignItems:'center',gap:9,backgroundColor:brand.surface,borderRadius:8,paddingHorizontal:12},topicIcon:{color:'#FFC46B',fontSize:18},topicName:{flex:1,fontFamily:serif,fontSize:14,color:brand.ivory},topicCount:{color:'#FFC46B',fontSize:10}
});
