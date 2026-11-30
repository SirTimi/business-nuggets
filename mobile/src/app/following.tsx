import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { brand } from '@/constants/brand';
import { useSession } from '@/lib/session';
import { topicLabel, useArchive } from '@/lib/archive';
import { request } from '@/lib/api';
import { challengeUnits, collectionUnits, slugify, topicUnits } from '@/lib/discovery';
import { readLocalFollow, writeLocalFollow, type LocalFollowKind } from '@/lib/local-follows';
import { serif } from '@/components/archive/ArchiveUI';
import { WorkspaceGuest, WorkspaceHeader, WorkspaceStatus } from '@/components/archive/WorkspaceUI';
import Shell from '@/components/archive/Shell';

type Entry = { kind: LocalFollowKind; value: string };
type Row = { kind: 'Topic' | LocalFollowKind; value: string; title: string; count: number; open: () => void };
export default function FollowingRoute() {
  const { session } = useSession();
  return <Shell active="Profile">{session ? <Following key={session.user.id} token={session.token} userId={session.user.id}/> : <><WorkspaceHeader title="Following"/><WorkspaceGuest message="Sign in to manage followed content."/></>}</Shell>;
}
function Following({token,userId}:{token:string;userId:number}) {
  const archive=useArchive();
  const [local,setLocal]=useState<Entry[]>([]),[loading,setLoading]=useState(true),[error,setError]=useState(''),[busy,setBusy]=useState(false),[revision,setRevision]=useState(0);
  const {nuggets,collections,topics,categories}=archive;
  useFocusEffect(useCallback(()=>{
    if(archive.loading)return;
    let active=true;setLoading(true);setError('');
    const candidates:Entry[]=[...collections.map(c=>({kind:'Collection' as const,value:c.slug})),...[...new Set(nuggets.flatMap(n=>n.challenges||[]))].map(value=>({kind:'Challenge' as const,value}))];
    void Promise.all(candidates.map(async entry=>({entry,followed:await readLocalFollow(userId,entry.kind,entry.value)}))).then(rows=>{if(active)setLocal(rows.filter(row=>row.followed).map(row=>row.entry));}).catch(()=>{if(active)setError('Could not load device follows.');}).finally(()=>{if(active)setLoading(false);});
    return()=>{active=false;};
  },[userId,collections,nuggets,archive.loading,revision]));
  const followedTopics:Row[]=archive.following.map(value=>{
    const category=categories.find(t=>t.name===value), topic=topics.find(t=>t.name===value), record=category||topic;
    return {kind:'Topic',value,title:topicLabel(value),count:record?topicUnits(record,!!category,topics,nuggets).length:nuggets.filter(n=>n.topic===value).length,open:()=>router.push({pathname:'/topic/[slug]',params:{slug:record?.slug||slugify(value),kind:category?'category':'topic'}})};
  });
  const followedChallenges:Row[]=local.filter(e=>e.kind==='Challenge').map(e=>({kind:e.kind,value:e.value,title:e.value,count:challengeUnits(e.value,nuggets).length,open:()=>router.push({pathname:'/challenge/[slug]',params:{slug:slugify(e.value)}})}));
  const followedCollections:Row[]=local.filter(e=>e.kind==='Collection').map(e=>{const c=collections.find(x=>x.slug===e.value);return {kind:e.kind,value:e.value,title:c?.title||e.value,count:c?collectionUnits(c,nuggets).length:0,open:()=>router.push({pathname:'/collection/[slug]',params:{slug:e.value}})};});
  async function unfollow(row:Row){
    if(busy)return;setBusy(true);setError('');
    try{
      if(row.kind==='Topic'){await request('/following/topics/'+encodeURIComponent(row.value),{token,method:'DELETE'});archive.updateFollowing(row.value,false);}
      else{await writeLocalFollow(userId,row.kind,row.value,false);setLocal(current=>current.filter(e=>e.kind!==row.kind||e.value!==row.value));}
    }catch(cause){setError(cause instanceof Error?cause.message:'Could not unfollow this item.');}
    finally{setBusy(false);}
  }
  function refresh(){archive.reload();setRevision(n=>n+1);}
  const groups=[{title:'TOPICS',rows:followedTopics},{title:'CHALLENGES',rows:followedChallenges},{title:'COLLECTIONS',rows:followedCollections}];
  return <><WorkspaceHeader title="Following"/><ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={archive.loading||loading} onRefresh={refresh} colors={[brand.accent]} tintColor={brand.accent}/>}>
    <WorkspaceStatus loading={archive.loading||loading} error={error||archive.error||archive.followingError} reload={refresh}/>
    {groups.map(group=><View key={group.title} style={styles.group}><Text style={styles.label}>{group.title}</Text>{group.rows.map(row=><View key={row.kind+':'+row.value} style={styles.card}>
      <Pressable onPress={row.open} style={styles.open}><View style={styles.icon}><Text style={styles.glyph}>▱</Text></View><View style={styles.info}><Text numberOfLines={2} style={styles.title}>{row.title}</Text><Text style={styles.meta}>{row.count} {row.count===1?'Nugget':'Nuggets'}</Text></View></Pressable>
      <Pressable accessibilityLabel={'Unfollow '+row.title} disabled={busy} onPress={()=>Alert.alert('Unfollow?',row.title,[{text:'Cancel',style:'cancel'},{text:'Unfollow',style:'destructive',onPress:()=>void unfollow(row)}])} style={styles.button}><Text style={styles.buttonText}>Unfollow</Text></Pressable>
    </View>)}{!group.rows.length&&!loading&&!archive.loading&&<Text style={styles.empty}>Nothing followed here yet.</Text>}</View>)}
    <Text style={styles.empty}>Topics sync with your account. Collection and challenge follows are stored on this device.</Text>
  </ScrollView></>;
}
const styles=StyleSheet.create({content:{padding:16,paddingBottom:24,gap:18},group:{gap:9},label:{color:brand.accentOnCream,fontSize:11,fontWeight:'700',letterSpacing:.7},card:{backgroundColor:brand.surface,borderColor:'#332C24',borderWidth:1,borderRadius:9,padding:10,flexDirection:'row',alignItems:'center',gap:8},open:{flex:1,minWidth:0,flexDirection:'row',alignItems:'center',gap:10},icon:{width:42,height:42,borderRadius:8,backgroundColor:'#34291B',alignItems:'center',justifyContent:'center'},glyph:{color:'#FFC46B',fontSize:24},info:{flex:1,minWidth:0,gap:5},title:{color:brand.ivory,fontFamily:serif,fontSize:16,fontWeight:'700',lineHeight:21},meta:{color:brand.lightMuted,fontSize:11},button:{minHeight:44,paddingHorizontal:10,borderRadius:6,borderWidth:1,borderColor:'#514B42',justifyContent:'center'},buttonText:{color:brand.ivory,fontSize:11,fontWeight:'600'},empty:{color:brand.muted,lineHeight:20,fontSize:12}});
