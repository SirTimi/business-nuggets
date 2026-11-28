import { useState } from 'react';
import { router } from 'expo-router';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { brand } from '@/constants/brand';
import { useSession } from '@/lib/session';
import { serif } from '@/components/archive/ArchiveUI';
import Shell from '@/components/archive/Shell';

export default function ProfileScreen(){
 const {session,signOut}=useSession();const [busy,setBusy]=useState(false);const [error,setError]=useState('');
 async function logout(){setBusy(true);try{await signOut();router.replace('/home');}catch{setError('Could not sign out. Please try again.');}finally{setBusy(false);}}
 return <Shell active="Profile"><View style={styles.content}><Text style={styles.heading}>Profile</Text>{session?<><View style={styles.card}><Text style={styles.name}>{session.user.name}</Text><Text style={styles.email}>{session.user.email}</Text></View><Pressable disabled={busy} onPress={()=>void logout()} style={styles.button}><Text style={styles.buttonText}>{busy?'Signing out…':'Sign Out'}</Text></Pressable></>:<><Text style={styles.description}>Sign in to access your personal wisdom workspace.</Text><Pressable onPress={()=>router.push('/login')} style={styles.button}><Text style={styles.buttonText}>Sign In</Text></Pressable><Pressable onPress={()=>router.push('/register')} style={styles.secondary}><Text style={styles.link}>Create Account</Text></Pressable></>}{!!error&&<Text style={styles.description}>{error}</Text>}</View></Shell>;
}
const styles=StyleSheet.create({content:{padding:16,gap:16},heading:{fontFamily:serif,fontSize:29,fontWeight:'700',color:brand.ink},card:{padding:20,borderRadius:12,backgroundColor:brand.surface,gap:8},name:{fontFamily:serif,fontSize:22,color:brand.ivory},email:{fontSize:14,color:brand.lightMuted},description:{color:brand.muted,lineHeight:22},button:{minHeight:48,backgroundColor:brand.accent,borderRadius:8,alignItems:'center',justifyContent:'center'},buttonText:{color:brand.dark,fontWeight:'700'},secondary:{minHeight:44,alignItems:'center',justifyContent:'center'},link:{color:brand.accentOnCream,fontWeight:'600'}});
