import { useEffect, useState } from 'react';
import * as SecureStore from 'expo-secure-store';
import { router } from 'expo-router';
import { Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { brand } from '@/constants/brand';
import { request } from '@/lib/api';
import { useSession } from '@/lib/session';
import { canPreview, useArchive, type Nugget } from '@/lib/archive';
import { Artwork, openNugget, serif } from './ArchiveUI';

const webFollows = new Set<string>();
export function Back({ label = 'Library', light = false }: { label?: string; light?: boolean }) {
  return <Pressable accessibilityRole="button" accessibilityLabel={'Back to '+label} onPress={()=>{if(router.canGoBack())router.back();else router.replace(label==='Search'?'/search':'/library');}} style={styles.back}><Text style={[styles.backText,light&&styles.light]}>‹  {label}</Text></Pressable>;
}
export function FollowButton({ kind, value }: { kind:'Topic'|'Collection'|'Challenge'; value:string }) {
  const {session}=useSession();const archive=useArchive();
  const [local,setLocal]=useState<{key:string;followed:boolean}|null>(null);
  const [busy,setBusy]=useState(false);const [error,setError]=useState('');
  const key='bn.follow.'+(session?.user.id || 'guest')+'.'+kind.toLowerCase()+'.'+Array.from(value).map(c=>c.codePointAt(0)?.toString(16)).join('_');
  const followed=kind==='Topic'?archive.following.includes(value):local?.key===key&&local.followed;
  const ready=kind==='Topic'?!archive.loading&&!archive.followingError:local?.key===key;
  useEffect(()=>{
    if(kind==='Topic')return;
    let active=true;setError('');
    async function load(){try{const saved=Platform.OS==='web'?webFollows.has(key):(await SecureStore.getItemAsync(key))==='1';if(active)setLocal({key,followed:saved});}catch{if(active)setError('Could not load this device preference.');}}
    void load();return()=>{active=false;};
  },[key,kind]);
  async function toggle(){
    if(busy)return;
    if(kind==='Topic'&&!session){router.push('/login');return;}
    if(!ready)return;
    setBusy(true);setError('');
    try{
      if(kind==='Topic'){
        if(!session)return;
        await request(followed?'/following/topics/'+encodeURIComponent(value):'/following/topics',{token:session.token,method:followed?'DELETE':'POST',...(followed?{}:{body:{topic:value}})});
        archive.updateFollowing(value,!followed);
      }else{
        if(Platform.OS==='web'){if(followed)webFollows.delete(key);else webFollows.add(key);}
        else if(followed)await SecureStore.deleteItemAsync(key);else await SecureStore.setItemAsync(key,'1');
        setLocal({key,followed:!followed});
      }
    }catch(cause){setError(cause instanceof Error?cause.message:'Could not update follow status.');}
    finally{setBusy(false);}
  }
  return <View style={{gap:4}}><Pressable accessibilityRole="button" accessibilityState={{selected:!!followed,disabled:busy||!ready}} disabled={busy||!ready} onPress={()=>void toggle()} style={[styles.follow,followed&&styles.followed]}><Text style={styles.followText}>{busy?'Saving…':followed?'✓ Following '+kind:'+ Follow '+kind}</Text></Pressable>{!!(error||kind==='Topic'&&archive.followingError)&&<Text style={styles.error}>{error||archive.followingError}</Text>}</View>;
}
export function DiscoveryRow({item,index}:{item:Nugget;index?:number}){
  const archive=useArchive();
  const locked=!canPreview(item,archive)||item.accessAvailable===false;
  return <Pressable accessibilityRole="button" accessibilityLabel={item.title} onPress={()=>openNugget(item)} style={styles.row}>
    {index!==undefined&&<Text style={styles.index}>{index+1}</Text>}
    <Artwork image={item.image} style={styles.art}/>
    <View style={styles.info}><Text numberOfLines={2} style={styles.title}>{item.title}</Text><Text numberOfLines={1} style={styles.meta}>{item.scriptureRef||item.book||'Wisdom'}</Text></View>
    <View style={styles.end}>{!!item.duration&&<Text style={styles.duration}>{item.duration}</Text>}<Text style={styles.arrow}>{locked?'Locked':'›'}</Text></View>
  </Pressable>;
}
export function Empty({children}:{children:string}){return <Text style={styles.empty}>{children}</Text>;}
const styles=StyleSheet.create({back:{minHeight:44,justifyContent:'center',alignSelf:'flex-start'},backText:{color:brand.accentOnCream,fontWeight:'700',fontSize:14},light:{color:brand.ivory},follow:{borderWidth:1,borderColor:'#B47A24',backgroundColor:brand.surface,borderRadius:7,minHeight:44,paddingHorizontal:12,alignItems:'center',justifyContent:'center',alignSelf:'flex-start'},followed:{borderColor:brand.accent,backgroundColor:'#34291B'},followText:{color:'#FFC46B',fontWeight:'700',fontSize:12},error:{color:'#9B2929',fontSize:12},row:{flexDirection:'row',alignItems:'center',gap:10,backgroundColor:brand.surface,borderWidth:1,borderColor:'#332C24',borderRadius:9,padding:9,minHeight:70},index:{color:'#FFC46B',fontSize:14,fontWeight:'700',width:18,textAlign:'center'},art:{width:50,height:50},info:{flex:1,minWidth:0,gap:5},title:{fontFamily:serif,color:brand.ivory,fontSize:15,lineHeight:20,fontWeight:'600'},meta:{fontSize:11,color:brand.lightMuted},end:{alignItems:'flex-end',gap:5},duration:{color:brand.lightMuted,fontSize:10},arrow:{color:'#FFC46B',fontSize:12},empty:{color:brand.muted,fontSize:14,lineHeight:22,paddingVertical:8}});
