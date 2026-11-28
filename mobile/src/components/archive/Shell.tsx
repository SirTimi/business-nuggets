import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { brand } from '@/constants/brand';
import { useSession } from '@/lib/session';
import SessionGate from '@/components/auth/SessionGate';
import { MiniPlayer } from '@/lib/playback';

const tabs = [
  { name: 'Home', icon: '⌂', href: '/home' },
  { name: 'Library', icon: '▥', href: '/library' },
  { name: 'Search', icon: '⌕', href: '/search' },
  { name: 'Saved', icon: '♧', href: '/saved' },
  { name: 'Profile', icon: '◎', href: '/profile' },
] as const;
export default function Shell({ active, children }: { active: typeof tabs[number]['name']; children: React.ReactNode }) {
  const { loading, restoreError } = useSession();
  if (loading || restoreError) return <SessionGate />;
  return <SafeAreaView style={styles.safe}>
    <StatusBar style="dark" />
    <View style={styles.body}>{children}</View>
    <MiniPlayer />
    <View style={styles.tabs}>{tabs.map(tab => <Pressable key={tab.name} accessibilityRole="tab" accessibilityState={{ selected: active === tab.name }} onPress={() => { if (active !== tab.name) router.replace(tab.href); }} style={styles.tab}>
      <Text style={[styles.icon, active === tab.name && styles.active]}>{tab.icon}</Text><Text style={[styles.label, active === tab.name && styles.active]}>{tab.name}</Text>
    </Pressable>)}</View>
  </SafeAreaView>;
}
const styles=StyleSheet.create({safe:{flex:1,backgroundColor:brand.cream},body:{flex:1},tabs:{backgroundColor:brand.surface,flexDirection:'row',borderTopWidth:1,borderTopColor:'#302B24',paddingTop:7,paddingBottom:5},tab:{flex:1,minHeight:49,alignItems:'center',justifyContent:'center',gap:2},icon:{fontSize:24,lineHeight:27,color:brand.lightMuted},label:{fontSize:10,color:brand.lightMuted},active:{color:'#FFC46B',fontWeight:'700'}});
