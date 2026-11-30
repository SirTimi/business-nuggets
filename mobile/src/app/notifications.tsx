import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { ActivityIndicator, Alert, Pressable, RefreshControl, ScrollView, StyleSheet, Text, View } from 'react-native';
import { brand } from '@/constants/brand';
import { useSession } from '@/lib/session';
import { request } from '@/lib/api';
import { serif } from '@/components/archive/ArchiveUI';
import Shell from '@/components/archive/Shell';

type Notice={id:number;type?:string|null;title:string;message:string;href?:string|null;readAt?:string|null;createdAt:string};
function groupOf(value:string){const date=new Date(value),now=new Date(),today=new Date(now.getFullYear(),now.getMonth(),now.getDate()),yesterday=new Date(now.getFullYear(),now.getMonth(),now.getDate()-1);return date>=today?'Today':date>=yesterday?'Yesterday':'Earlier';}
function timeLabel(value:string){const date=new Date(value);if(!Number.isFinite(date.getTime()))return '';return groupOf(value)==='Today'?date.toLocaleTimeString(undefined,{hour:'numeric',minute:'2-digit'}):groupOf(value)==='Yesterday'?'Yesterday':date.toLocaleDateString(undefined,{month:'short',day:'numeric'});}
function glyph(type?:string|null){const value=(type||'').toLowerCase();return value.includes('musical')?'♫':value.includes('nugget')?'▤':value.includes('topic')?'◎':'♧';}
function navigateNotice(href?:string|null){
 if(!href||!href.startsWith('/')||href.startsWith('//')||/[\\\u0000-\u001f]/.test(href))return false;
 const path=href.split(/[?#]/)[0];
 const match=/^\/(nugget|collection|topics|challenges)\/([^/]+)(?:\/(reader|audio|musical))?\/?$/.exec(path);
 if(match){let slug:string;try{slug=decodeURIComponent(match[2]);}catch{return false;}if(!slug||/[\/\\]/.test(slug))return false;
  if(match[1]==='nugget'){router.push({pathname:match[3]==='reader'?'/reader/[slug]':'/nugget/[slug]',params:{slug}});return true;}
  if(match[1]==='collection'){router.push({pathname:'/collection/[slug]',params:{slug}});return true;}
  if(match[1]==='topics'){router.push({pathname:'/topic/[slug]',params:{slug}});return true;}
  router.push({pathname:'/challenge/[slug]',params:{slug}});return true;
 }
 if(path==='/home'||path==='/library'||path==='/profile'||path==='/search'){router.push(path);return true;}
 if(path==='/library/playlist'){router.push('/playlists');return true;}
 if(path==='/library/personal-notes'){router.push('/notes');return true;}
 if(path==='/library/account'){router.push('/profile');return true;}
 if(path==='/library/saved-nuggets'){router.push('/saved');return true;}
 return false;
}
export default function NotificationsRoute(){const {session}=useSession();return <Shell active="Profile">{session?<Inbox key={session.user.id} token={session.token}/>:<View style={styles.content}><Text style={styles.title}>Notifications</Text><Text style={styles.muted}>Sign in to see your notifications.</Text><Pressable onPress={()=>router.push('/login')} style={styles.button}><Text style={styles.accent}>Sign In</Text></Pressable></View>}</Shell>;}
function Inbox({token}:{token:string}){
 const [items,setItems]=useState<Notice[]>([]),[loading,setLoading]=useState(true),[busy,setBusy]=useState(false),[error,setError]=useState(''),[attempt,setAttempt]=useState(0);
 useEffect(()=>{let active=true;setLoading(true);setError('');void request<Notice[]>('/notifications',{token}).then(data=>{if(!Array.isArray(data))throw Error('Invalid notification response.');if(active)setItems(data);}).catch(cause=>{if(active)setError(cause instanceof Error?cause.message:'Could not load notifications.');}).finally(()=>{if(active)setLoading(false);});return()=>{active=false;};},[token,attempt]);
 const unread=items.filter(item=>!item.readAt).length;
 async function mark(item?:Notice){if(busy)return;setBusy(true);setError('');try{if(!item||!item.readAt){await request(item?'/notifications/'+item.id+'/read':'/notifications/read-all',{token,method:'PATCH'});const readAt=new Date().toISOString();setItems(current=>current.map(n=>!item||n.id===item.id?{...n,readAt:n.readAt||readAt}:n));}if(item&&!navigateNotice(item.href))Alert.alert(item.title,item.message);}catch(cause){setError(cause instanceof Error?cause.message:'Could not update notification.');}finally{setBusy(false);}}
 return <ScrollView contentContainerStyle={styles.content} refreshControl={<RefreshControl refreshing={loading} onRefresh={()=>setAttempt(n=>n+1)} tintColor={brand.accent} colors={[brand.accent]}/>}>
  <View style={styles.header}><Text accessibilityRole="header" style={styles.title}>Notifications</Text><Pressable disabled={busy||loading||!unread} onPress={()=>void mark()} style={[styles.button,(!unread||busy||loading)&&{opacity:.5}]}><Text style={styles.accent}>{busy?'Updating…':'Mark All Read'}</Text></Pressable></View>
  {!!error&&<><Text accessibilityRole="alert" style={styles.error}>{error}</Text><Pressable onPress={()=>setAttempt(n=>n+1)}><Text style={styles.retry}>Try again</Text></Pressable></>}
  {loading?<ActivityIndicator color={brand.accent}/>:!items.length&&!error?<Text style={styles.muted}>You’re all caught up. New updates will appear here.</Text>:['Today','Yesterday','Earlier'].map(label=>{const group=items.filter(n=>groupOf(n.createdAt)===label);return group.length?<View key={label} style={styles.group}><Text style={styles.label}>{label.toUpperCase()}</Text>{group.map(item=><Pressable key={item.id} disabled={busy} onPress={()=>void mark(item)} accessibilityRole="button" accessibilityLabel={(item.readAt?'':'Unread: ')+item.title} style={[styles.card,!item.readAt&&styles.unread]}>
   <View style={styles.icon}><Text style={styles.glyph}>{glyph(item.type)}</Text></View><View style={styles.body}><View style={styles.top}><Text numberOfLines={2} style={styles.name}>{item.title}</Text><Text style={styles.date}>{timeLabel(item.createdAt)}</Text></View><Text numberOfLines={2} style={styles.message}>{item.message}</Text></View>{!item.readAt&&<View style={styles.dot}/>}
  </Pressable>)}</View>:null;})}
 </ScrollView>;
}
const styles=StyleSheet.create({content:{padding:16,paddingBottom:24,gap:18},header:{flexDirection:'row',alignItems:'center',flexWrap:'wrap',gap:10},title:{flex:1,fontFamily:serif,fontSize:28,fontWeight:'700',color:brand.ink},button:{backgroundColor:brand.surface,minHeight:44,paddingHorizontal:12,borderRadius:7,alignItems:'center',justifyContent:'center'},accent:{color:'#FFC46B',fontSize:12,fontWeight:'700'},group:{gap:9},label:{color:brand.accentOnCream,fontSize:11,fontWeight:'700',letterSpacing:.8},card:{backgroundColor:brand.surface,borderColor:'#332C24',borderWidth:1,borderRadius:8,flexDirection:'row',alignItems:'center',gap:9,padding:10,minHeight:74},unread:{borderColor:'#B47A24'},icon:{height:36,width:36,borderRadius:7,backgroundColor:'#34291B',alignItems:'center',justifyContent:'center'},glyph:{color:'#FFC46B',fontSize:20},body:{flex:1,minWidth:0,gap:5},top:{flexDirection:'row',alignItems:'flex-start',gap:6},name:{flex:1,color:brand.ivory,fontSize:13,fontWeight:'700',lineHeight:18},date:{color:brand.lightMuted,fontSize:10},message:{color:brand.lightMuted,fontSize:12,lineHeight:17},dot:{width:6,height:6,borderRadius:3,backgroundColor:brand.accent},muted:{color:brand.muted,lineHeight:22,fontSize:14},error:{color:'#9B2929',lineHeight:20},retry:{color:brand.accentOnCream,fontWeight:'700'}});
