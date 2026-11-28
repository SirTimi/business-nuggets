import { router } from 'expo-router';
import { FlatList, Pressable, StyleSheet, Text, View } from 'react-native';
import { brand } from '@/constants/brand';
import { useSession } from '@/lib/session';
import { useArchive, type Nugget } from '@/lib/archive';
import { ArchiveState, NuggetCard, serif } from '@/components/archive/ArchiveUI';
import Shell from '@/components/archive/Shell';

export default function SavedScreen(){
  const {session}=useSession(); const {nuggets,saved,loading,reload}=useArchive();
  return <Shell active="Saved"><Text style={styles.heading}>Saved Nuggets</Text>{!session?<View style={styles.message}><Text style={styles.text}>Sign in to view your saved Nuggets.</Text><Pressable style={styles.button} onPress={()=>router.push('/login')}><Text style={styles.buttonText}>Sign In</Text></Pressable></View>:<ArchiveState><FlatList<Nugget> data={nuggets.filter(n=>saved.includes(n.id))} keyExtractor={n=>n.id} renderItem={({item})=><NuggetCard item={item}/>} contentContainerStyle={styles.list} ItemSeparatorComponent={()=> <View style={{height:10}}/>} refreshing={loading} onRefresh={reload} ListEmptyComponent={<Text style={styles.text}>No saved Nuggets yet.</Text>}/></ArchiveState>}</Shell>;
}
const styles=StyleSheet.create({heading:{fontFamily:serif,fontSize:29,fontWeight:'700',color:brand.ink,padding:16},message:{padding:20,gap:16},text:{color:brand.muted,fontSize:14,textAlign:'center'},button:{backgroundColor:brand.accent,minHeight:48,justifyContent:'center',alignItems:'center',borderRadius:8},buttonText:{color:brand.dark,fontWeight:'700'},list:{paddingHorizontal:16,paddingBottom:20}});
