import { router } from 'expo-router';
import { SymbolView } from 'expo-symbols';
import { StatusBar } from 'expo-status-bar';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { brand } from '@/constants/brand';
import { useSession } from '@/lib/session';
import SessionGate from '@/components/auth/SessionGate';
import { MiniPlayer } from '@/lib/playback';

const tabs = [
  { name: 'Home', icon: { ios: 'house', android: 'home', web: 'home' }, href: '/home' },
  { name: 'Library', icon: { ios: 'books.vertical', android: 'local_library', web: 'local_library' }, href: '/library' },
  { name: 'Search', icon: { ios: 'magnifyingglass', android: 'search', web: 'search' }, href: '/search' },
  { name: 'Saved', icon: { ios: 'bookmark', android: 'bookmark', web: 'bookmark' }, href: '/saved' },
  { name: 'Profile', icon: { ios: 'person.crop.circle', android: 'account_circle', web: 'account_circle' }, href: '/profile' },
] as const;
export default function Shell({ active, children }: { active: typeof tabs[number]['name']; children: React.ReactNode }) {
  const { loading, restoreError } = useSession();
  if (loading || restoreError) return <SessionGate />;
  return <SafeAreaView style={styles.safe}>
    <StatusBar style="dark" />
    <View style={styles.body}>{children}</View>
    <MiniPlayer />
    <View style={styles.tabs}>{tabs.map(tab => <Pressable key={tab.name} accessibilityRole="tab" accessibilityState={{ selected: active === tab.name }} onPress={() => { if (active !== tab.name) router.replace(tab.href); }} style={styles.tab}>
      <SymbolView name={tab.icon} size={22} tintColor={active === tab.name ? "#FFC46B" : brand.lightMuted} /><Text style={[styles.label, active === tab.name && styles.active]}>{tab.name}</Text>
    </Pressable>)}</View>
  </SafeAreaView>;
}
const styles=StyleSheet.create({safe:{flex:1,backgroundColor:brand.cream},body:{flex:1},tabs:{backgroundColor:brand.surface,flexDirection:'row',borderTopWidth:1,borderTopColor:'#302B24',paddingTop:7,paddingBottom:5},tab:{flex:1,minHeight:49,alignItems:'center',justifyContent:'center',gap:2},label:{fontSize:10,color:brand.lightMuted},active:{color:'#FFC46B',fontWeight:'700'}});
