import { useEffect, useMemo, useState } from 'react';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { brand } from '@/constants/brand';
import { useSession } from '@/lib/session';
import { request } from '@/lib/api';
import { loadFeed, topicLabel, useArchive, type Nugget } from '@/lib/archive';
import { getCurrentCategories, getOnboardingNuggetChoices, type UserPreferences } from '@/lib/personalization';
import { serif, Chip } from '@/components/archive/ArchiveUI';
import SessionGate from '@/components/auth/SessionGate';

export default function OnboardingRoute(){
 const {session,loading,restoreError}=useSession();
 const {edit}=useLocalSearchParams<{edit?:string}>();
 if(loading||restoreError)return <SessionGate/>;
 if(!session)return <Redirect href="/login"/>;
 return <Onboarding key={session.user.id} token={session.token} editing={edit==='1'}/>;
}
function Onboarding({token,editing}:{token:string;editing:boolean}){
 const archive=useArchive();
 const [prefs,setPrefs]=useState<UserPreferences>({interests:[],wisdomNeeds:[]});
 const [nuggets,setNuggets]=useState<Nugget[]>([]);
 const [popular,setPopular]=useState<string[]>([]);
 const [loading,setLoading]=useState(true);
 const [saving,setSaving]=useState(false);
 const [ready,setReady]=useState(false);
 const [error,setError]=useState('');
 const [attempt,setAttempt]=useState(0);
 useEffect(()=>{
  let active=true;setLoading(true);setReady(false);setError('');
  async function load(){
   try{
    const [preferences,feed,ranking]=await Promise.all([
     request<UserPreferences>('/users/me/preferences',{token}),
     loadFeed(token),
     request<{data?:{nuggetId?:string}[]}>('/discovery/popular-nuggets?limit=5&days=30',{token}).catch(()=>({data:[]})),
    ]);
    if(!active)return;
    if(!Array.isArray(preferences?.interests)||!Array.isArray(preferences?.wisdomNeeds))throw new Error('Could not load your saved onboarding choices.');
    setPrefs(preferences);setNuggets(feed.nuggets);setPopular(Array.isArray(ranking.data)?ranking.data.map(x=>x.nuggetId).filter((id):id is string=>!!id):[]);setReady(true);
   }catch(cause){if(active)setError(cause instanceof Error?cause.message:'Could not load onboarding choices.');}
   finally{if(active)setLoading(false);}
  }
  void load();return()=>{active=false;};
 },[token,attempt]);
 const categories=useMemo(()=>getCurrentCategories(nuggets),[nuggets]);
 const choices=useMemo(()=>getOnboardingNuggetChoices(nuggets,prefs.interests,popular,5),[nuggets,prefs.interests,popular]);
 function toggle(field:keyof UserPreferences,value:string){
  if(saving||!ready)return;
  if(!prefs[field].includes(value)&&(prefs[field].length>=20||value.length>80)){setError('Select up to 20 choices, each at most 80 characters.');return;}
  setError('');setPrefs(current=>({...current,[field]:current[field].includes(value)?current[field].filter(item=>item!==value):[...current[field],value]}));
 }
 async function save(){
  if(!ready||saving||!prefs.interests.length)return;
  setSaving(true);setError('');
  try{await request('/users/me/preferences',{token,method:'PATCH',body:prefs});archive.reload();router.replace('/onboarding-complete');}
  catch(cause){setError(cause instanceof Error?cause.message:'Could not save your onboarding choices.');}
  finally{setSaving(false);}
 }
 return <SafeAreaView style={styles.safe}><StatusBar style="dark"/>
  <ScrollView contentContainerStyle={styles.content}>
   <Text style={styles.step}>STEP 2 OF 3</Text><Text style={styles.caption}>Customizing your wisdom stream</Text>
   <Text accessibilityRole="header" style={styles.title}>What interests you?</Text><Text style={styles.description}>Select the current Business Nuggets categories that match your work, leadership and marketplace interests.</Text>
   {loading?<ActivityIndicator color={brand.accent}/>:ready?<>
    <Text style={styles.heading}>Choose Your Categories</Text><View style={styles.chips}>{categories.map(value=><Chip key={value} label={topicLabel(value)} active={prefs.interests.includes(value)} onPress={()=>toggle('interests',value)}/>)}</View>
    {!categories.length&&<Text style={styles.description}>No published Nugget categories are available yet.</Text>}
    <View style={styles.panel}><Text style={styles.panelTitle}>Choose Nuggets for Your Wisdom Stream</Text><Text style={styles.panelText}>These five options are refreshed from popular Nuggets, recent Nuggets and Nuggets inside the categories you selected.</Text>
     {choices.map(({nugget,source})=>{const selected=prefs.wisdomNeeds.includes(nugget.title);return <Pressable key={nugget.id} accessibilityRole="checkbox" accessibilityState={{checked:selected,disabled:saving}} disabled={saving} onPress={()=>toggle('wisdomNeeds',nugget.title)} style={[styles.choice,selected&&styles.selected]}><View style={[styles.check,selected&&styles.checked]}><Text style={styles.checkText}>{selected?'✓':''}</Text></View><View style={{flex:1,minWidth:0,gap:4}}><Text style={styles.choiceTitle}>{nugget.title}</Text><Text style={styles.panelText}>{source==='category'?'From your categories':source==='popular'?'Popular':'Recent'} · {topicLabel(nugget.topic||'Wisdom')}</Text></View></Pressable>;})}
    </View>
   </>:<Pressable onPress={()=>setAttempt(n=>n+1)} style={styles.secondary}><Text style={styles.link}>Retry loading choices</Text></Pressable>}
   {!!error&&<Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
  </ScrollView>
  <View style={styles.footer}><Pressable disabled={saving} onPress={()=>router.replace(editing?'/onboarding-complete':'/onboarding-complete')} style={styles.secondary}><Text style={styles.link}>Skip for now</Text></Pressable><Pressable disabled={saving||!ready||!prefs.interests.length} onPress={()=>void save()} style={[styles.button,(saving||!ready||!prefs.interests.length)&&{opacity:.45}]}><Text style={styles.buttonText}>{saving?'Saving…':'Save & Continue'}</Text></Pressable></View>
 </SafeAreaView>;
}
const styles=StyleSheet.create({safe:{flex:1,backgroundColor:brand.cream},content:{padding:20,paddingTop:30,gap:14,paddingBottom:24},step:{alignSelf:'center',backgroundColor:brand.accent,color:brand.dark,fontWeight:'700',fontSize:11,paddingHorizontal:12,paddingVertical:6,borderRadius:20},caption:{textAlign:'center',color:brand.muted,fontSize:12},title:{fontFamily:serif,color:brand.ink,fontSize:32,fontWeight:'700',textAlign:'center',marginTop:10},description:{color:brand.muted,lineHeight:22,textAlign:'center',fontSize:14},heading:{fontFamily:serif,color:brand.ink,fontSize:21,fontWeight:'700',marginTop:12},chips:{flexDirection:'row',flexWrap:'wrap',gap:8},panel:{backgroundColor:brand.surface,borderRadius:12,padding:15,gap:12},panelTitle:{fontFamily:serif,fontSize:20,color:brand.ivory,fontWeight:'700'},panelText:{color:brand.lightMuted,fontSize:12,lineHeight:18},choice:{flexDirection:'row',gap:10,borderWidth:1,borderColor:'#39332C',borderRadius:8,padding:12,backgroundColor:'#181818'},selected:{borderColor:brand.accent,backgroundColor:'#34291B'},check:{width:20,height:20,borderWidth:1,borderColor:brand.lightMuted,borderRadius:4,alignItems:'center',justifyContent:'center'},checked:{backgroundColor:brand.accent,borderColor:brand.accent},checkText:{color:brand.dark,fontWeight:'700'},choiceTitle:{color:brand.ivory,fontSize:14,lineHeight:20},error:{color:'#9B2929',fontSize:13},footer:{flexDirection:'row',gap:10,padding:16,borderTopWidth:1,borderTopColor:'#D8CFC1'},secondary:{minHeight:48,paddingHorizontal:12,justifyContent:'center',alignItems:'center'},link:{color:brand.accentOnCream,fontWeight:'700'},button:{flex:1,minHeight:48,borderRadius:8,backgroundColor:brand.accent,alignItems:'center',justifyContent:'center'},buttonText:{color:brand.dark,fontWeight:'700'}});
