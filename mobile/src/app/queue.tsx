import { useState } from 'react';
import { router } from 'expo-router';
import { Alert, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { brand } from '@/constants/brand';
import { canPreview, useArchive, type Nugget } from '@/lib/archive';
import { usePlayback } from '@/lib/playback';
import { audioSource, isCurrentAccess } from '@/lib/teaching';
import { Artwork, serif } from '@/components/archive/ArchiveUI';
import Shell from '@/components/archive/Shell';

export default function QueueScreen(){
 const archive=useArchive(), playback=usePlayback();
 const {track,seriesIds}=playback;
 const [query,setQuery]=useState(''),[busy,setBusy]=useState(false),[error,setError]=useState('');
 const currentIndex=track?seriesIds.indexOf(track.item.id):-1;
 const upcoming=track&&currentIndex>=0?seriesIds.slice(currentIndex+1):[];
 const byId=new Map(archive.nuggets.map(item=>[item.id,item]));
 const kind=track?.kind||'commentary';
 const search=query.trim().toLowerCase();
 const choices=search?archive.nuggets.filter(n=>n.id!==track?.item.id&&!upcoming.includes(n.id)&&canPreview(n,archive)&&!n.locked&&!n.accessLocked&&n.accessAvailable!==false&&isCurrentAccess(n)&&!!audioSource(n,kind)&&[n.title,n.topic,n.scriptureRef].join(' ').toLowerCase().includes(search)).slice(0,15):[];
 async function add(item:Nugget){if(busy)return;setBusy(true);setError('');try{await playback.addToQueue(item);setQuery('');}catch(cause){setError(cause instanceof Error?cause.message:'Could not add track.');}finally{setBusy(false);}}
 function clear(){Alert.alert('Clear queue?','Your current track will continue playing.',[{text:'Cancel',style:'cancel'},{text:'Clear Queue',style:'destructive',onPress:playback.clearQueue}]);}
 return <Shell active="Home"><ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
  <View style={styles.header}><Pressable accessibilityLabel="Back" onPress={()=>router.canGoBack()?router.back():router.replace('/home')} style={styles.icon}><Text style={styles.back}>‹</Text></Pressable><Text accessibilityRole="header" style={styles.title}>Up Next</Text><Pressable disabled={busy||!upcoming.length} onPress={clear} style={[styles.clear,!upcoming.length&&styles.disabled]}><Text style={styles.accent}>Clear Queue</Text></Pressable></View>
  <TextInput accessibilityLabel="Search to add to queue" value={query} onChangeText={setQuery} placeholder="Search to add to queue…" placeholderTextColor={brand.lightMuted} style={styles.input}/>
  {!!search&&<View style={styles.list}>{choices.map(item=><Pressable key={item.id} disabled={busy} onPress={()=>void add(item)} style={styles.row}><Artwork image={item.image} style={styles.art}/><View style={styles.info}><Text style={styles.name}>{item.title}</Text><Text style={styles.meta}>{item.scriptureRef}</Text></View><Text style={styles.accent}>＋</Text></Pressable>)}{!choices.length&&<Text style={styles.muted}>No accessible {kind} matches this search.</Text>}</View>}
  <Text style={styles.label}>NOW PLAYING</Text>
  {track?<Pressable onPress={()=>router.push('/player')} style={[styles.row,styles.now]}><Artwork image={track.item.image} style={styles.art}/><View style={styles.info}><Text style={styles.name}>{track.item.title}</Text><Text style={styles.meta}>{track.item.scriptureRef} · {playback.playing?'Playing':'Paused'}</Text></View><Text style={styles.accent}>♫</Text></Pressable>:<Text style={styles.muted}>No track playing. Search above to start listening.</Text>}
  <Text style={styles.label}>UPCOMING ({upcoming.length})</Text>
  {upcoming.map((id,index)=>{const item=byId.get(id);return <View key={id} style={styles.row}>
    <View style={styles.move}><Pressable accessibilityLabel="Move track up" disabled={busy||index===0} onPress={()=>playback.moveInQueue(id,-1)} style={styles.moveButton}><Text style={[styles.accent,index===0&&styles.disabled]}>⌃</Text></Pressable><Pressable accessibilityLabel="Move track down" disabled={busy||index===upcoming.length-1} onPress={()=>playback.moveInQueue(id,1)} style={styles.moveButton}><Text style={[styles.accent,index===upcoming.length-1&&styles.disabled]}>⌄</Text></Pressable></View>
    <Artwork image={item?.image} style={styles.art}/><View style={styles.info}><Text numberOfLines={2} style={styles.name}>{item?.title||'Unavailable track'}</Text><Text style={styles.meta}>{item?.duration||item?.scriptureRef||'Not in current archive'}</Text></View>
    <Pressable accessibilityLabel="Remove track" disabled={busy} onPress={()=>playback.removeFromQueue(id)} style={styles.icon}><Text style={styles.accent}>×</Text></Pressable>
  </View>;})}
  {!upcoming.length&&<Text style={styles.muted}>Your queue is empty. Add accessible tracks using search.</Text>}
  {!!(error||playback.seriesError)&&<Text accessibilityRole="alert" style={styles.error}>{error||playback.seriesError}</Text>}
 </ScrollView></Shell>;
}
const styles=StyleSheet.create({content:{padding:16,paddingBottom:24,gap:12},header:{flexDirection:'row',alignItems:'center',gap:7},title:{flex:1,fontFamily:serif,fontSize:29,color:brand.ink,fontWeight:'700'},back:{color:brand.ink,fontSize:30},clear:{minHeight:44,paddingHorizontal:10,borderRadius:7,backgroundColor:brand.surface,alignItems:'center',justifyContent:'center'},disabled:{opacity:.35},accent:{color:'#FFC46B',fontWeight:'700',fontSize:13},input:{backgroundColor:brand.surface,color:brand.ivory,borderColor:'#3A3329',borderWidth:1,borderRadius:8,minHeight:48,paddingHorizontal:12},label:{fontSize:11,fontWeight:'700',letterSpacing:.8,color:brand.accentOnCream,marginTop:12},list:{gap:8},row:{flexDirection:'row',alignItems:'center',gap:8,backgroundColor:brand.surface,borderColor:'#332C24',borderWidth:1,borderRadius:8,padding:9},now:{borderColor:brand.accent},art:{width:48,height:48},info:{flex:1,minWidth:0,gap:4},name:{color:brand.ivory,fontWeight:'600',fontSize:14},meta:{color:brand.lightMuted,fontSize:11},icon:{minWidth:36,minHeight:44,alignItems:'center',justifyContent:'center'},move:{width:30},moveButton:{minHeight:26,alignItems:'center',justifyContent:'center'},muted:{color:brand.muted,lineHeight:20,fontSize:13},error:{color:'#9B2929',lineHeight:20}});
