import { router,useLocalSearchParams } from 'expo-router';
import { ScrollView,StyleSheet,Text,View } from 'react-native';
import { brand } from '@/constants/brand';
import { useArchive } from '@/lib/archive';
import { challengeDescriptions,challengeUnits,relatedChallenges,slugify } from '@/lib/discovery';
import { ArchiveState,Chip,serif } from '@/components/archive/ArchiveUI';
import { Back,DiscoveryRow,Empty,FollowButton } from '@/components/archive/DiscoveryUI';
import Shell from '@/components/archive/Shell';

export default function ChallengeRoute(){
  const {slug}=useLocalSearchParams<{slug:string}>();
  const {nuggets}=useArchive();
  const challenge=[...new Set(nuggets.flatMap(n=>n.challenges||[]))].find(value=>slugify(value)===slug);
  const units=challenge?challengeUnits(challenge,nuggets):[];
  const related=challenge?relatedChallenges(challenge,nuggets):[];
  return <Shell active="Search"><ArchiveState><ScrollView contentContainerStyle={styles.content}>
    <Back label="Search"/>
    {challenge?<><Text style={styles.eyebrow}>WISDOM FINDER</Text><Text accessibilityRole="header" style={styles.title}>I Need Wisdom About...{'\n'}{challenge}</Text><Text style={styles.description}>{challengeDescriptions[challenge]||'Explore biblical business wisdom and practical marketplace principles for navigating '+challenge.toLowerCase()+'.'}</Text><FollowButton key={challenge} kind="Challenge" value={challenge}/>
      <Text style={styles.label}>CURATED SOLUTIONS</Text>{units.length?units.map(item=><DiscoveryRow key={item.id} item={item}/>):<Empty>No published solutions yet.</Empty>}
      {related.length>0&&<><Text style={styles.label}>RELATED CHALLENGES</Text><View style={styles.chips}>{related.map(value=><Chip key={value} label={value} onPress={()=>router.push({pathname:'/challenge/[slug]',params:{slug:slugify(value)}})}/>)}</View></>}
    </>:<Empty>Challenge unavailable.</Empty>}
  </ScrollView></ArchiveState></Shell>;
}
const styles=StyleSheet.create({content:{padding:16,paddingBottom:28,gap:12},eyebrow:{color:brand.accentOnCream,fontWeight:'700',fontSize:11,letterSpacing:1},title:{fontFamily:serif,fontSize:29,lineHeight:37,fontWeight:'700',color:brand.ink},description:{color:brand.muted,fontSize:14,lineHeight:22},label:{color:brand.muted,fontWeight:'700',fontSize:11,letterSpacing:.8,marginTop:12},chips:{flexDirection:'row',flexWrap:'wrap',gap:7}});
