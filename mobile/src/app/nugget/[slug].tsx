import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { brand } from '@/constants/brand';
import { useSession } from '@/lib/session';
import { topicLabel, useArchive } from '@/lib/archive';
import { useTeaching, audioSource, teachingText } from '@/lib/teaching';
import { usePlayback } from '@/lib/playback';
import { Artwork, serif } from '@/components/archive/ArchiveUI';
import Shell from '@/components/archive/Shell';
import TeachingActions from '@/components/teaching/TeachingActions';
import TeachingText, { SectionTitle } from '@/components/teaching/TeachingText';

export default function NuggetDetailsRoute() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  return <NuggetDetails key={slug} slug={slug || ''} />;
}
function NuggetDetails({ slug }: { slug: string }) {
  const archive=useArchive();
  const {session}=useSession();
  const {item,detail,eligible,allowed,busy,error,open,expired}=useTeaching(slug);
  const playback=usePlayback();
  const [audioError,setAudioError]=useState('');
  const [starting,setStarting]=useState(false);
  async function listen(kind:'commentary'|'musical'){
    if(starting||!allowed)return;
    setStarting(true);setAudioError('');
    try { const result=detail || await open(); if(!result)return;
      await playback.play(result,kind,archive.history.find(h=>h.nuggetId===result.id)?.progress || 0);router.push('/player');
    } catch(cause){setAudioError(cause instanceof Error?cause.message:'Could not play audio.');}
    finally{setStarting(false);}
  }
  return <Shell active="Library">
    <ScrollView contentContainerStyle={styles.content}>
      {!item ? <View style={styles.body}><Pressable onPress={()=>router.canGoBack()?router.back():router.replace('/library')} style={styles.back}><Text style={styles.link}>← Library</Text></Pressable>{archive.loading?<ActivityIndicator color={brand.accent}/>:<Text style={styles.bodyText}>{archive.error || 'This Nugget is unavailable.'}</Text>}</View> : <>
        <View style={styles.hero}><Artwork image={item.image} style={StyleSheet.absoluteFill}/><View style={[StyleSheet.absoluteFill,styles.overlay]}/>
          <Pressable accessibilityLabel="Go back" onPress={()=>router.canGoBack()?router.back():router.replace('/library')} style={styles.heroBack}><Text style={styles.heroBackText}>‹</Text></Pressable>
          <View style={styles.heroText}><Text style={styles.eyebrow}>{item.number?'NUGGET #'+item.number+' · ':''}{topicLabel(item.topic || 'Wisdom')}</Text><Text accessibilityRole="header" style={styles.title}>{item.title}</Text><Text style={styles.heroMeta}>{item.scriptureRef}</Text></View>
        </View>
        <View style={styles.body}>
          <TeachingActions key={(session?.user.id || 'guest')+':'+item.id} item={item} allowNote={!!detail && archive.premium}/>
          {detail ? <>
            <View style={styles.modeRow}><Pressable onPress={()=>router.push({pathname:'/reader/[slug]',params:{slug:item.slug}})} style={styles.primary}><Text style={styles.primaryText}>Read Wisdom</Text></Pressable><Pressable disabled={starting || !audioSource(detail,'commentary')} onPress={()=>void listen('commentary')} style={styles.outline}><Text style={styles.link}>▶ Listen</Text></Pressable></View>
            {!!teachingText(detail.scriptureText)&&<View style={styles.scriptureCard}><Text style={styles.quote}>“{teachingText(detail.scriptureText)}”</Text><Text style={styles.reference}>{detail.scriptureRef}</Text></View>}
            {!!teachingText(detail.keyPrinciple)&&<><SectionTitle>Key Principle</SectionTitle><TeachingText value={detail.keyPrinciple} preview/></>}
            {!!teachingText(detail.marketplaceApplication)&&<><SectionTitle>Marketplace Application</SectionTitle><TeachingText value={detail.marketplaceApplication} preview/></>}
            <Pressable onPress={()=>router.push({pathname:'/reader/[slug]',params:{slug:item.slug}})} style={styles.primary}><Text style={styles.primaryText}>Open Interactive Reader</Text></Pressable>
            {(audioSource(detail,'commentary')||audioSource(detail,'musical'))&&<><SectionTitle>Listen to this Nugget</SectionTitle>
              {(['commentary','musical'] as const).filter(kind=>!!audioSource(detail,kind)).map(kind=><Pressable key={kind} disabled={starting} onPress={()=>void listen(kind)} style={styles.audio}><Artwork image={item.image} style={styles.audioArt}/><View style={styles.audioInfo}><Text style={styles.audioTitle}>{kind==='commentary'?'Nugget Commentary':'Wisdom Musical'}</Text><Text style={styles.heroMeta}>{item.title}</Text></View><Text style={styles.audioPlay}>▶</Text></Pressable>)}
            </>}
          </> : <View style={styles.gate}>
            {busy?<ActivityIndicator color={brand.accent}/>:<Text style={styles.gateText}>{expired?'Your access has expired.':!eligible?'This teaching requires Premium access.':!allowed?'This teaching is not currently available under your access allowance.':'Open this Nugget to view its teaching and available audio. Opening a new teaching may use one of your selections.'}</Text>}
            {!busy&&allowed&&<Pressable onPress={()=>void open()} style={styles.primary}><Text style={styles.primaryText}>Open Nugget</Text></Pressable>}
            {!session&&!eligible&&<Pressable onPress={()=>router.push('/login')} style={styles.primary}><Text style={styles.primaryText}>Sign In</Text></Pressable>}
            {!!session&&!eligible&&<Text style={styles.gateText}>Manage your subscription on the Business Nuggets website.</Text>}
          </View>}
          {!!(error||audioError)&&<Text accessibilityRole="alert" style={styles.error}>{error||audioError}</Text>}
        </View>
      </>}
    </ScrollView>
  </Shell>;
}
const styles=StyleSheet.create({content:{paddingBottom:24},hero:{height:270,backgroundColor:brand.dark,overflow:'hidden',justifyContent:'flex-end',padding:18},overlay:{backgroundColor:'rgba(8,8,8,.55)'},heroBack:{position:'absolute',top:10,left:12,width:44,height:44,alignItems:'center',justifyContent:'center',borderRadius:22,backgroundColor:'rgba(0,0,0,.45)'},heroBackText:{color:brand.ivory,fontSize:36,lineHeight:39},heroText:{gap:7},eyebrow:{color:'#FFC46B',fontSize:10,fontWeight:'700',textTransform:'uppercase'},title:{fontFamily:serif,fontSize:29,lineHeight:36,fontWeight:'700',color:brand.ivory},heroMeta:{color:brand.lightMuted,fontSize:12},body:{padding:16,gap:14},back:{minHeight:44,justifyContent:'center'},link:{color:brand.accentOnCream,fontWeight:'700'},bodyText:{color:brand.muted,lineHeight:22},modeRow:{flexDirection:'row',gap:10},primary:{flexGrow:1,minHeight:46,backgroundColor:brand.accent,borderRadius:8,paddingHorizontal:12,justifyContent:'center',alignItems:'center'},primaryText:{color:brand.dark,fontWeight:'700'},outline:{flex:1,minHeight:46,borderRadius:8,borderWidth:1,borderColor:'#C8BAA5',justifyContent:'center',alignItems:'center'},scriptureCard:{padding:16,backgroundColor:brand.surface,borderRadius:10,borderWidth:1,borderColor:'#4C3B25',gap:8},quote:{fontFamily:serif,fontStyle:'italic',color:brand.ivory,fontSize:17,lineHeight:26},reference:{fontSize:11,color:'#FFC46B',fontWeight:'700',textTransform:'uppercase'},gate:{backgroundColor:brand.surface,borderRadius:10,padding:16,gap:12},gateText:{color:brand.ivory,lineHeight:22,fontSize:14},error:{color:'#9B2929',lineHeight:21},audio:{flexDirection:'row',alignItems:'center',padding:10,gap:10,backgroundColor:brand.surface,borderRadius:8},audioArt:{height:56,width:56},audioInfo:{flex:1,minWidth:0,gap:5},audioTitle:{color:brand.ivory,fontWeight:'700'},audioPlay:{color:'#FFC46B',fontSize:23}});
