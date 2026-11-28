import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { brand } from '@/constants/brand';
import { useArchive, canPreview } from '@/lib/archive';
import { collectionUnits,totalDuration } from '@/lib/discovery';
import { audioSource,isCurrentAccess } from '@/lib/teaching';
import { usePlayback } from '@/lib/playback';
import { ArchiveState, Artwork, serif } from '@/components/archive/ArchiveUI';
import { Back, DiscoveryRow, Empty, FollowButton } from '@/components/archive/DiscoveryUI';
import Shell from '@/components/archive/Shell';

export default function CollectionRoute(){const {slug}=useLocalSearchParams<{slug:string}>();return <CollectionDetail key={slug} slug={slug||''}/>;}
function CollectionDetail({slug}:{slug:string}){
  const archive=useArchive();const playback=usePlayback();
  const collection=archive.collections.find(c=>c.slug===slug);
  const units=collection?collectionUnits(collection,archive.nuggets):[];
  const playable=units.filter(n=>canPreview(n,archive)&&!n.locked&&!n.accessLocked&&n.accessAvailable!==false&&isCurrentAccess(n)&&!!audioSource(n,'commentary'));
  const total=totalDuration(units);
  const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  async function playAll(){if(busy||!units.length)return;setBusy(true);setError('');try{await playback.playSeries(units);router.push('/player');}catch(cause){setError(cause instanceof Error?cause.message:'Could not play the collection.');}finally{setBusy(false);}}
  return <Shell active="Library"><ArchiveState><ScrollView contentContainerStyle={styles.content}>
    {collection?<><View style={styles.hero}>
      <Artwork image={collection.image||units[0]?.image} style={StyleSheet.absoluteFill}/><View style={[StyleSheet.absoluteFill,styles.overlay]}/>
      <Back label="Collections" light/><Text accessibilityRole="header" style={styles.title}>{collection.title}</Text>
      {!!collection.description&&<Text style={styles.description}>{collection.description}</Text>}
      <Text style={styles.meta}>{units.length} {units.length===1?'NUGGET':'NUGGETS'}{total?' · '+total:''}</Text>
      <View style={styles.actions}><Pressable accessibilityRole="button" disabled={busy||!playable.length} onPress={()=>void playAll()} style={[styles.play,(busy||!playable.length)&&styles.disabled]}><Text style={styles.playText}>{busy?'Loading…':'▶ Play All'}</Text></Pressable><FollowButton kind="Collection" value={collection.slug}/></View>
      <Text style={styles.hint}>{playable.length} of {units.length} currently playable. Open locked Nuggets individually to use an allowance.</Text>
    </View><View style={styles.body}>
      {!!error&&<Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
      <Text style={styles.label}>IN THIS COLLECTION</Text>
      {units.length?units.map((item,index)=><DiscoveryRow key={item.id} item={item} index={index}/>):<Empty>No published Nuggets in this collection yet.</Empty>}
    </View></>:<View style={styles.body}><Back label="Collections"/><Empty>Collection unavailable.</Empty></View>}
  </ScrollView></ArchiveState></Shell>;
}
const styles=StyleSheet.create({content:{paddingBottom:24},hero:{minHeight:250,backgroundColor:brand.dark,padding:18,gap:12,overflow:'hidden'},overlay:{backgroundColor:'rgba(8,8,8,.72)'},title:{fontFamily:serif,fontSize:32,lineHeight:39,fontWeight:'700',color:brand.ivory},description:{fontSize:14,lineHeight:22,color:brand.lightMuted},meta:{color:'#FFC46B',fontSize:12,fontWeight:'700'},actions:{flexDirection:'row',flexWrap:'wrap',alignItems:'flex-start',gap:10},play:{minHeight:44,paddingHorizontal:18,justifyContent:'center',alignItems:'center',borderRadius:7,backgroundColor:brand.accent,flexGrow:1},playText:{color:brand.dark,fontWeight:'700',fontSize:13},disabled:{opacity:.5},hint:{color:brand.lightMuted,fontSize:11,lineHeight:17},body:{padding:16,gap:10},label:{color:brand.muted,fontSize:11,fontWeight:'700',letterSpacing:1,marginBottom:4},error:{color:'#9B2929',fontSize:13}});
