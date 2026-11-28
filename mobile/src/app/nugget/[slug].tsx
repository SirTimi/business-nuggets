import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { brand } from '@/constants/brand';
import { useSession } from '@/lib/session';
import { useArchive, canPreview, plain, topicLabel, type Nugget } from '@/lib/archive';
import { request } from '@/lib/api';
import { MiniPlayer, usePlayback } from '@/lib/playback';
import { Artwork, serif } from '@/components/archive/ArchiveUI';
import SessionGate from '@/components/auth/SessionGate';

export default function NuggetPreviewRoute() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  return <NuggetPreview key={slug} slug={slug || ''} />;
}
function NuggetPreview({ slug }: { slug: string }) {
  const archive = useArchive();
  const {session,loading,restoreError} = useSession();
  const playback = usePlayback();
  const [opened,setOpened] = useState<{ item:Nugget; owner?:string }|null>(null);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const item = archive.nuggets.find(n=>n.slug===slug);
  const token = session?.token;
  const detail = opened && opened.owner===token && (!opened.item.accessExpiresAt || Date.parse(opened.item.accessExpiresAt)>Date.now()) ? opened.item : null;
  const allowed = !!item && canPreview(item,archive) && (item.accessAvailable!==false || !!detail);
  const saved=!!item && archive.saved.includes(item.id);
  if(loading || restoreError) return <SessionGate />;

  async function openTeaching(kind?: 'commentary'|'musical') {
    if(!item || !allowed || busy)return;
    setBusy(true);setError('');
    try {
      // Opening this endpoint can consume an allowance. Only call after an explicit tap.
      const result = detail || await request<Nugget>('/nuggets/'+encodeURIComponent(item.slug),{token});
      if(!result?.id)throw new Error('Could not open this Nugget.');
      setOpened({item:result,owner:token});
      if(kind) {
        const history=archive.history.find(h=>h.nuggetId===item.id);
        await playback.play(result,kind,history?.progress || 0);
      }
    } catch(cause) {setError(cause instanceof Error?cause.message:'Could not open this teaching.');}
    finally {setBusy(false);}
  }
  async function toggleSaved(){
    if(!item)return;
    if(!token){router.push('/login');return;}
    setBusy(true);setError('');
    try {
      await request(saved?'/saved-nuggets/'+encodeURIComponent(item.id):'/saved-nuggets',{token,method:saved?'DELETE':'POST',...(saved?{}:{body:{nuggetId:item.id}})});
      archive.reload();
    }catch(cause){setError(cause instanceof Error?cause.message:'Could not update saved Nuggets.');}
    finally{setBusy(false);}
  }
  return <SafeAreaView style={styles.safe}><StatusBar style="dark"/>
    <ScrollView contentContainerStyle={styles.content}>
      <Pressable onPress={()=>{if(router.canGoBack())router.back();else router.replace('/library');}} style={styles.back}><Text style={styles.link}>← Back</Text></Pressable>
      {archive.loading && !item ? <ActivityIndicator color={brand.accent}/> : !item ? <Text style={styles.description}>{archive.error || 'This Nugget is unavailable.'}</Text> : <>
        <Artwork image={item.image} style={styles.art}/>
        <Text style={styles.category}>{topicLabel(item.topic || 'Wisdom')}</Text>
        <Text style={styles.heading}>{item.title}</Text>
        <Text style={styles.description}>{item.scriptureRef || item.book}{item.duration?' · '+item.duration:''}</Text>
        {!allowed ? <View style={styles.card}><Text style={styles.cardText}>{item.accessAvailable===false && item.accessReason!=='PREMIUM_REQUIRED' ? 'This Nugget is not currently available under your access allowance.' : 'This Nugget is available to Premium members.'}</Text>{!session&&<Pressable onPress={()=>router.push('/login')} style={styles.primary}><Text style={styles.primaryText}>Sign In</Text></Pressable>}</View> : <>
          {detail ? <View style={styles.card}>{!!plain(detail.scriptureText)&&<Text style={styles.scripture}>{plain(detail.scriptureText)}</Text>}{!!plain(detail.keyPrinciple)&&<Text style={styles.cardText}>{plain(detail.keyPrinciple)}</Text>}<Text style={styles.cardMeta}>Full reader coming in the next screen set.</Text></View> : <Pressable disabled={busy} onPress={()=>void openTeaching()} style={styles.primary}><Text style={styles.primaryText}>{busy?'Opening…':'Open Nugget'}</Text></Pressable>}
          {(detail?.nuggetAudioUrl || !detail) && <Pressable disabled={busy} onPress={()=>void openTeaching('commentary')} style={styles.secondary}><Text style={styles.link}>▶ Listen to Commentary</Text></Pressable>}
          {!!detail?.audioUrl && <Pressable disabled={busy} onPress={()=>void openTeaching('musical')} style={styles.secondary}><Text style={styles.link}>♫ Listen to Musical</Text></Pressable>}
        </>}
        <Pressable disabled={busy} onPress={()=>void toggleSaved()} style={styles.secondary}><Text style={styles.link}>{saved?'Remove from Saved':'Save Nugget'}</Text></Pressable>
        {!!error&&<Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      </>}
    </ScrollView><MiniPlayer/>
  </SafeAreaView>;
}
const styles=StyleSheet.create({safe:{flex:1,backgroundColor:brand.cream},content:{padding:16,gap:14,paddingBottom:28},back:{minHeight:40,justifyContent:'center'},link:{color:brand.accentOnCream,fontWeight:'700',fontSize:14},art:{height:210},category:{color:brand.accentOnCream,fontSize:11,fontWeight:'700',textTransform:'uppercase'},heading:{fontFamily:serif,fontSize:30,lineHeight:37,color:brand.ink,fontWeight:'700'},description:{color:brand.muted,fontSize:14,lineHeight:22},card:{backgroundColor:brand.surface,borderRadius:10,padding:16,gap:12},cardText:{color:brand.ivory,fontSize:15,lineHeight:24},cardMeta:{color:brand.lightMuted,fontSize:12},scripture:{color:brand.ivory,fontFamily:serif,fontSize:17,fontStyle:'italic',lineHeight:25},primary:{minHeight:48,backgroundColor:brand.accent,borderRadius:8,alignItems:'center',justifyContent:'center'},primaryText:{color:brand.dark,fontWeight:'700'},secondary:{borderColor:'#C8BAA5',borderWidth:1,minHeight:48,borderRadius:8,alignItems:'center',justifyContent:'center'},error:{color:'#9B2929',fontSize:14,lineHeight:22}});
