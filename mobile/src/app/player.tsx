import { useEffect, useRef, useState } from 'react';
import { router } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { brand } from '@/constants/brand';
import { useSession } from '@/lib/session';
import { canPreview, useArchive, type Nugget } from '@/lib/archive';
import { request } from '@/lib/api';
import { playbackRates, usePlayback } from '@/lib/playback';
import { audioSource, isCurrentAccess, teachingText } from '@/lib/teaching';
import { Artwork, serif } from '@/components/archive/ArchiveUI';
import TeachingActions from '@/components/teaching/TeachingActions';
import SessionGate from '@/components/auth/SessionGate';

function time(value: number) { const seconds=Math.max(0,Math.floor(Number.isFinite(value)?value:0));return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0'); }
export default function FullPlayer() {
  const playback=usePlayback();
  const archive=useArchive();
  const {session,loading,restoreError}=useSession();
  const [showQueue,setShowQueue]=useState(false);
  const [error,setError]=useState('');
  const [busy,setBusy]=useState(false);
  const [width,setWidth]=useState(0);
  const requestId=useRef(0);
  useEffect(() => () => { requestId.current++; }, [session?.token]);
  const {track,playing,currentTime,duration,speed,repeating}=playback;
  const available=track?archive.nuggets.filter(item=>item.id===track.item.id || (canPreview(item,archive)&&!item.locked&&!item.accessLocked&&item.accessAvailable!==false&&isCurrentAccess(item)&&!!audioSource(item,track.kind))):[];
  const queue=playback.seriesIds.length?playback.seriesIds.flatMap(id=>available.find(n=>n.id===id)|| (track && track.item.id===id?track.item:[])):available;
  const index=queue.findIndex(item=>item.id===track?.item.id);
  const percent=duration>0?Math.min(100,Math.max(0,currentTime/duration*100)):0;
  function collapse(){requestId.current++;if(router.canGoBack())router.back();else router.replace('/library');}
  async function action(fn:()=>Promise<void>){try{setError('');await fn();}catch(cause){setError(cause instanceof Error?cause.message:'Could not complete this action.');}}
  async function switchTrack(item:Nugget){
    if(!track||busy||item.id===track.item.id)return;
    if(!queue.some(n=>n.id===item.id))return;
    setBusy(true);setError('');
    const id=++requestId.current;
    try{
      // Only already-accessible queue items are included; fetch fresh playback URLs on an explicit tap.
      const result=await request<Nugget>('/nuggets/'+encodeURIComponent(item.slug),{token:session?.token});
      if(requestId.current!==id)return;
      if(result?.id!==item.id||!isCurrentAccess(result))throw new Error('This track is not available.');
      await playback.play(result,track.kind,0,playback.seriesIds.length>0);
    }catch(cause){if(requestId.current===id)setError(cause instanceof Error?cause.message:'Could not load track.');}
    finally{if(requestId.current===id)setBusy(false);}
  }
  function step(direction:number){const next=queue[index+direction];if(next)void switchTrack(next);}
  if(loading||restoreError)return <SessionGate/>;
  return <SafeAreaView style={styles.safe}><StatusBar style="dark"/>
    <View style={styles.header}><Pressable accessibilityLabel="Minimize player" onPress={collapse} style={styles.headerButton}><Text style={styles.headerIcon}>⌄</Text></Pressable>
      <Text style={styles.eyebrow}>NOW PLAYING</Text>
      <Pressable accessibilityLabel="Playback options" onPress={()=>setShowQueue(value=>!value)} style={styles.headerButton}><Text style={styles.headerIcon}>•••</Text></Pressable>
    </View>
    {!track?<View style={styles.empty}><Text style={[styles.title,{color:brand.ink}]}>Nothing playing</Text><Text style={styles.subtle}>Choose a Nugget from the Library to start listening.</Text><Pressable onPress={()=>router.replace('/library')} style={styles.back}><Text style={styles.link}>Browse Library</Text></Pressable></View>:
      <ScrollView contentContainerStyle={styles.content}>
        <View style={styles.panel}>
          <Artwork image={track.item.image} style={styles.art}/>
          <Text style={styles.kind}>{track.kind==='musical'?'WISDOM MUSICAL':'NUGGET COMMENTARY'}</Text>
          <Text accessibilityRole="header" style={styles.title}>{track.item.title}</Text>
          {!!teachingText(track.item.scriptureText)&&<Text numberOfLines={3} style={styles.quote}>“{teachingText(track.item.scriptureText)}”</Text>}
          <Text style={styles.reference}>{track.item.scriptureRef}</Text>
          <Pressable accessibilityRole="adjustable" accessibilityLabel="Playback position" accessibilityValue={{min:0,max:100,now:Math.round(percent)}} accessibilityActions={[{name:'increment'},{name:'decrement'}]}
            onAccessibilityAction={event=>void action(()=>playback.seek(currentTime+(event.nativeEvent.actionName==='increment'?10:-10)))}
            onLayout={event=>setWidth(event.nativeEvent.layout.width)} onPress={event=>{if(width>0&&duration>0)void action(()=>playback.seek(event.nativeEvent.locationX/width*duration));}} style={styles.seek}>
            <View pointerEvents="none" style={styles.rail}><View style={[styles.fill,{width:(percent+'%') as `${number}%`}]}/><View style={[styles.thumb,{left:(percent+'%') as `${number}%`}]}/></View>
          </Pressable>
          <View style={styles.times}><Text style={styles.time}>{time(currentTime)}</Text><Text style={styles.time}>−{time(duration-currentTime)}</Text></View>
          <View style={styles.controls}>
            <Pressable accessibilityLabel="Change playback speed" onPress={()=>void action(()=>playback.setSpeed(playbackRates[(playbackRates.findIndex(rate=>rate===speed)+1)%playbackRates.length]))} style={styles.small}><Text style={styles.controlText}>{speed}×</Text></Pressable>
            <Pressable accessibilityLabel="Previous track" disabled={busy||index<=0} onPress={()=>step(-1)} style={styles.small}><Text style={[styles.controlText,(busy||index<=0)&&styles.disabled]}>|◀</Text></Pressable>
            <Pressable accessibilityLabel="Back 10 seconds" onPress={()=>void action(()=>playback.seek(currentTime-10))} style={styles.small}><Text style={styles.controlText}>↶10</Text></Pressable>
            <Pressable accessibilityLabel={playing?'Pause':'Play'} onPress={playback.toggle} style={styles.play}><Text style={styles.playText}>{playing?'Ⅱ':'▶'}</Text></Pressable>
            <Pressable accessibilityLabel="Forward 10 seconds" onPress={()=>void action(()=>playback.seek(currentTime+10))} style={styles.small}><Text style={styles.controlText}>10↷</Text></Pressable>
            <Pressable accessibilityLabel="Next track" disabled={busy||index<0||index>=queue.length-1} onPress={()=>step(1)} style={styles.small}><Text style={[styles.controlText,(busy||index<0||index>=queue.length-1)&&styles.disabled]}>▶|</Text></Pressable>
            <Pressable accessibilityLabel="Repeat track" accessibilityState={{selected:repeating}} onPress={()=>playback.setRepeat(!repeating)} style={styles.small}><Text style={[styles.controlText,repeating&&styles.selected]}>↻</Text></Pressable>
          </View>
          <Pressable onPress={()=>setShowQueue(value=>!value)} style={styles.queueButton}><Text style={styles.queueText}>{showQueue?'Hide Queue':'Show Queue'} · {queue.length} available</Text></Pressable>
        </View>
        {showQueue&&<View style={styles.queue}><Text style={styles.queueHeading}>Listening Queue</Text><Text style={styles.subtle}>Only currently accessible tracks are included.</Text>{queue.map(item=><Pressable key={item.id} disabled={busy||item.id===track.item.id} onPress={()=>void switchTrack(item)} style={styles.queueRow}><Artwork image={item.image} style={styles.queueArt}/><Text numberOfLines={2} style={styles.queueTitle}>{item.title}</Text><Text style={styles.link}>{item.id===track.item.id?'Playing':'▶'}</Text></Pressable>)}</View>}
        <TeachingActions key={(session?.user.id||'guest')+':'+track.item.id} item={track.item} allowNote={archive.premium}/>
        <Pressable accessibilityLabel="Offline download availability" onPress={()=>Alert.alert('Offline listening','Downloads are not yet enabled in this build.')} style={styles.back}><Text style={styles.link}>↓ Download availability</Text></Pressable>
        <Pressable onPress={()=>router.push({pathname:'/reader/[slug]',params:{slug:track.item.slug}})} style={styles.back}><Text style={styles.link}>Open Interactive Reader View</Text></Pressable>
        {!!(error||playback.seriesError)&&<Text accessibilityRole="alert" style={styles.error}>{error||playback.seriesError}</Text>}
      </ScrollView>}
  </SafeAreaView>;
}
const styles=StyleSheet.create({safe:{flex:1,backgroundColor:brand.cream},header:{minHeight:52,flexDirection:'row',alignItems:'center',paddingHorizontal:12},headerButton:{height:44,width:44,alignItems:'center',justifyContent:'center'},headerIcon:{color:brand.ink,fontSize:25},eyebrow:{flex:1,textAlign:'center',fontSize:11,letterSpacing:1.5,color:brand.accentOnCream,fontWeight:'700'},content:{padding:16,paddingBottom:28,gap:14},panel:{backgroundColor:brand.surface,borderRadius:13,padding:14,gap:9,alignItems:'stretch'},art:{width:'100%',aspectRatio:1,borderRadius:12},kind:{color:'#FFC46B',textAlign:'center',fontSize:10,fontWeight:'700',marginTop:10,letterSpacing:1},title:{fontFamily:serif,color:brand.ivory,fontWeight:'700',fontSize:25,lineHeight:32,textAlign:'center'},quote:{fontFamily:serif,fontStyle:'italic',color:brand.lightMuted,textAlign:'center',fontSize:14,lineHeight:22},reference:{color:'#FFC46B',fontSize:11,textAlign:'center'},seek:{height:30,justifyContent:'center',marginHorizontal:5},rail:{height:4,backgroundColor:'#514B42',borderRadius:2},fill:{height:4,backgroundColor:brand.accent,borderRadius:2},thumb:{position:'absolute',top:-4,marginLeft:-6,width:12,height:12,borderRadius:6,backgroundColor:brand.accent},times:{flexDirection:'row',justifyContent:'space-between',marginTop:-9},time:{color:brand.lightMuted,fontSize:11},controls:{flexDirection:'row',alignItems:'center',justifyContent:'space-between',gap:2,marginTop:6},small:{flex:1,minWidth:0,minHeight:44,justifyContent:'center',alignItems:'center'},controlText:{color:brand.ivory,fontSize:12,fontWeight:'600'},disabled:{opacity:.35},selected:{color:'#FFC46B'},play:{height:54,width:54,borderRadius:27,backgroundColor:brand.accent,alignItems:'center',justifyContent:'center'},playText:{color:brand.dark,fontSize:25,fontWeight:'700'},queueButton:{minHeight:44,alignItems:'center',justifyContent:'center'},queueText:{color:'#FFC46B',fontSize:12,fontWeight:'700'},queue:{gap:10},queueHeading:{fontFamily:serif,color:brand.ink,fontSize:21,fontWeight:'700'},queueRow:{flexDirection:'row',alignItems:'center',gap:10,padding:9,backgroundColor:'#FFFDF8',borderWidth:1,borderColor:'#DDD5C8',borderRadius:8},queueArt:{height:45,width:45},queueTitle:{flex:1,color:brand.ink,fontSize:14},back:{minHeight:44,justifyContent:'center',alignItems:'center'},link:{color:brand.accentOnCream,fontWeight:'700',fontSize:13},error:{color:'#9B2929',fontSize:13},empty:{padding:24,gap:14},subtle:{color:brand.muted,lineHeight:20,fontSize:13}});
