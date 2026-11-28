import { Redirect,router } from 'expo-router';
import { Pressable,ScrollView,StyleSheet,Text,View } from 'react-native';
import { brand } from '@/constants/brand';
import { useSession } from '@/lib/session';
import { useArchive } from '@/lib/archive';
import { rankPersonalizedNuggets } from '@/lib/personalization';
import { ArchiveState,NuggetCard,serif } from '@/components/archive/ArchiveUI';
import Shell from '@/components/archive/Shell';
import SessionGate from '@/components/auth/SessionGate';
export default function Recommendations(){
 const {session,loading,restoreError}=useSession();const archive=useArchive();
 if(loading||restoreError)return <SessionGate/>;if(!session)return <Redirect href="/login"/>;
 const choices=rankPersonalizedNuggets(archive.nuggets,{interests:archive.interests,wisdomNeeds:archive.wisdomNeeds},archive.following,12);
 return <Shell active="Home"><ScrollView contentContainerStyle={styles.content}><Text style={styles.title}>Recommendation Guide</Text><Text style={styles.text}>Your selected Nuggets receive the most weight, followed by your interests and followed topics. Recent teachings are used when no matching recommendations are found.</Text><Pressable onPress={()=>router.push({pathname:'/onboarding',params:{edit:'1'}})}><Text style={styles.link}>Adjust Interests →</Text></Pressable><ArchiveState><View style={{gap:10}}>{choices.map(item=><NuggetCard key={item.id} item={item}/>)}</View></ArchiveState></ScrollView></Shell>;
}
const styles=StyleSheet.create({content:{padding:16,gap:16,paddingBottom:24},title:{fontFamily:serif,color:brand.ink,fontSize:28,fontWeight:'700'},text:{color:brand.muted,lineHeight:22},link:{color:brand.accentOnCream,fontWeight:'700',paddingVertical:8}});
