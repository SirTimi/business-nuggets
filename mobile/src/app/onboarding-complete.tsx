import { useEffect, useState } from 'react';
import { Redirect, router } from 'expo-router';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { brand } from '@/constants/brand';
import { useSession } from '@/lib/session';
import { request } from '@/lib/api';
import { topicLabel } from '@/lib/archive';
import { type UserPreferences } from '@/lib/personalization';
import { serif } from '@/components/archive/ArchiveUI';
import SessionGate from '@/components/auth/SessionGate';
export default function CompleteRoute(){const {session,loading,restoreError}=useSession();if(loading||restoreError)return <SessionGate/>;if(!session)return <Redirect href="/login"/>;return <Complete key={session.user.id} token={session.token}/>;}
function Complete({token}:{token:string}){
 const [prefs,setPrefs]=useState<UserPreferences|null>(null);const [error,setError]=useState('');const [attempt,setAttempt]=useState(0);
 useEffect(()=>{let active=true;setError('');void request<UserPreferences>('/users/me/preferences',{token}).then(data=>{if(!Array.isArray(data?.interests)||!Array.isArray(data?.wisdomNeeds))throw Error('Could not verify saved choices.');if(active)setPrefs(data);}).catch(()=>{if(active)setError('Could not load your choices.');});return()=>{active=false;};},[token,attempt]);
 return <SafeAreaView style={styles.safe}><StatusBar style="dark"/><ScrollView contentContainerStyle={styles.content}>
  <Text style={styles.step}>STEP 3 OF 3</Text><Text style={styles.check}>✓</Text><Text accessibilityRole="header" style={styles.title}>Your Wisdom Stream Is Ready</Text>
  <Text style={styles.description}>Your homepage and recommendations will use the categories and Nuggets you selected. You can adjust them at any time.</Text>
  {error?<><Text style={styles.description}>{error}</Text><Pressable onPress={()=>setAttempt(n=>n+1)}><Text style={styles.link}>Try again</Text></Pressable></>:!prefs?<ActivityIndicator color={brand.accent}/>:<>
   <View style={styles.panel}><Text style={styles.panelTitle}>Your Selected Interests</Text>{prefs.interests.length?prefs.interests.map(value=><Text key={value} style={styles.item}>✓  {topicLabel(value)}</Text>):<Text style={styles.panelText}>You skipped category selection. You can add interests whenever you are ready.</Text>}</View>
   {!!prefs.wisdomNeeds.length&&<View style={styles.panel}><Text style={styles.panelTitle}>Your Starting Nuggets</Text><Text style={styles.panelText}>These choices receive extra weight in your recommendations.</Text>{prefs.wisdomNeeds.map(value=><Text key={value} style={styles.item}>{value}</Text>)}</View>}
  </>}
  <Pressable onPress={()=>router.replace('/home')} style={styles.button}><Text style={styles.buttonText}>Go to My Homepage</Text></Pressable><Pressable onPress={()=>router.replace({pathname:'/onboarding',params:{edit:'1'}})} style={styles.secondary}><Text style={styles.link}>Adjust Interests</Text></Pressable>
  <Pressable onPress={()=>router.push('/recommendations')} style={styles.secondary}><Text style={styles.link}>Understand your recommendations →</Text></Pressable>
 </ScrollView></SafeAreaView>;
}
const styles=StyleSheet.create({safe:{flex:1,backgroundColor:brand.cream},content:{padding:20,paddingTop:32,gap:16},step:{color:brand.accentOnCream,textAlign:'center',fontWeight:'700',fontSize:12},check:{alignSelf:'center',fontSize:28,color:brand.accentOnCream,borderWidth:1,borderColor:brand.accent,borderRadius:28,width:56,height:56,textAlign:'center',textAlignVertical:'center',lineHeight:54},title:{fontFamily:serif,color:brand.ink,fontSize:32,fontWeight:'700',textAlign:'center'},description:{color:brand.muted,lineHeight:22,textAlign:'center'},panel:{backgroundColor:brand.surface,borderRadius:10,padding:16,gap:12},panelTitle:{color:brand.ivory,fontFamily:serif,fontSize:21,fontWeight:'700'},panelText:{color:brand.lightMuted,lineHeight:21},item:{color:'#FFC46B',fontSize:14,lineHeight:20},button:{backgroundColor:brand.accent,borderRadius:8,minHeight:48,alignItems:'center',justifyContent:'center'},buttonText:{color:brand.dark,fontWeight:'700'},secondary:{minHeight:44,alignItems:'center',justifyContent:'center'},link:{color:brand.accentOnCream,fontWeight:'700',textAlign:'center'}});
