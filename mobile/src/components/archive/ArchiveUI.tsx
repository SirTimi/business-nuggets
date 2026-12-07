import { router } from 'expo-router';
import { Image } from 'expo-image';
import { useState } from 'react';
import { ActivityIndicator, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { brand } from '@/constants/brand';
import { imageUri, plain, topicLabel, type Nugget, useArchive, canPreview } from '@/lib/archive';

export const serif = Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia' });
export function Artwork({ image, style }: { image?: string; style?: import('react-native').StyleProp<import('react-native').ViewStyle> }) {
  const uri = imageUri(image);
  return <View style={[styles.art, style]}>{uri ? <RemoteArtwork key={uri} uri={uri} /> : <Text style={styles.placeholder}>B</Text>}</View>;
}
function RemoteArtwork({ uri }: { uri: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) return <Text style={styles.placeholder}>B</Text>;
  return <Image source={{ uri }} style={styles.remoteImage} contentFit="cover" cachePolicy="memory-disk"
    onError={() => { setFailed(true); if (__DEV__) console.warn('[Nugget artwork] Cover request failed'); }} />;
}
export function openNugget(item: Nugget) { router.push({ pathname: '/nugget/[slug]', params: { slug: item.slug } }); }
export function Heading({ children }: { children: string }) { return <Text accessibilityRole="header" style={styles.heading}>{children}</Text>; }
export function Chip({ label, active = false, onPress }: { label: string; active?: boolean; onPress: () => void }) {
  return <Pressable accessibilityRole="button" accessibilityState={{ selected: active }} onPress={onPress} style={[styles.chip, active && styles.chipActive]}><Text style={[styles.chipText, active && styles.chipTextActive]}>{label}</Text></Pressable>;
}
export function ArchiveState({ children }: { children: React.ReactNode }) {
  const { loading, error, reload } = useArchive();
  if (loading) return <View style={styles.state}><ActivityIndicator color={brand.accent} /><Text style={styles.muted}>Loading wisdom…</Text></View>;
  if (error) return <View style={styles.state}><Text style={styles.muted}>{error}</Text><Pressable onPress={reload}><Text style={styles.action}>Try again</Text></Pressable></View>;
  return <>{children}</>;
}
export function NuggetCard({ item, variant = 'row' }: { item: Nugget; variant?: 'row' | 'tile' | 'featured' }) {
  const archive = useArchive();
  const row = variant === 'row';
  const featured = variant === 'featured';
  const locked = !canPreview(item, archive) || item.accessAvailable === false;
  return <Pressable accessibilityRole="button" accessibilityLabel={item.title} onPress={() => openNugget(item)} style={[styles.card, row && styles.row, featured && styles.featured]}>
    <Artwork image={item.image} style={row ? styles.rowImage : featured ? styles.featuredImage : styles.tileImage} />
    <View style={[styles.cardBody, row && styles.rowBody]}>
      <View style={styles.metaRow}><Text numberOfLines={1} style={styles.category}>{topicLabel(item.tag || item.topic || 'Wisdom')}</Text>{!!item.duration && <Text style={styles.duration}>{item.duration}</Text>}</View>
      <Text numberOfLines={featured ? 3 : 2} style={[styles.title, featured && styles.featuredTitle]}>{item.title}</Text>
      <Text numberOfLines={1} style={styles.meta}>{item.scriptureRef || item.book || 'Business Nuggets'}{locked ? ' · Premium / locked' : ''}</Text>
      {featured && !locked && !item.accessLocked && !!plain(item.keyPrinciple || item.scriptureText) && <Text numberOfLines={3} style={styles.excerpt}>{plain(item.keyPrinciple || item.scriptureText)}</Text>}
    </View>
  </Pressable>;
}
const styles=StyleSheet.create({
 remoteImage:{position:'absolute',top:0,left:0,width:'100%',height:'100%'},
 art:{backgroundColor:'#302B24',overflow:'hidden',alignItems:'center',justifyContent:'center',borderRadius:8},placeholder:{fontFamily:serif,color:brand.accent,fontSize:30},
 heading:{fontFamily:serif,fontSize:21,fontWeight:'700',color:brand.ink,marginTop:24,marginBottom:12},
 chip:{minHeight:36,paddingHorizontal:13,justifyContent:'center',borderWidth:1,borderColor:'#D8CFC1',borderRadius:7,backgroundColor:'#FFFDF8'},chipActive:{backgroundColor:brand.accent,borderColor:brand.accent},chipText:{fontSize:12,color:brand.muted,fontWeight:'600'},chipTextActive:{color:brand.dark},
 card:{backgroundColor:brand.surface,borderWidth:1,borderColor:'#332C24',borderRadius:9,overflow:'hidden'},row:{flexDirection:'row',padding:9,gap:12,alignItems:'center'},featured:{padding:7,borderColor:'#B47A24'},rowImage:{width:82,height:82},tileImage:{width:'100%',height:115},featuredImage:{width:'100%',height:190},cardBody:{padding:12,gap:7},rowBody:{flex:1,minWidth:0,padding:0},metaRow:{flexDirection:'row',alignItems:'center',gap:8},category:{color:'#FFC46B',fontSize:9,fontWeight:'700',textTransform:'uppercase',flex:1},duration:{color:brand.lightMuted,fontSize:10},title:{fontFamily:serif,color:brand.ivory,fontSize:16,fontWeight:'600',lineHeight:22},featuredTitle:{fontSize:21,lineHeight:28},meta:{color:brand.lightMuted,fontSize:11},excerpt:{fontFamily:serif,fontStyle:'italic',fontSize:13,lineHeight:20,color:brand.lightMuted},state:{padding:24,gap:12,alignItems:'center'},muted:{color:brand.muted,textAlign:'center'},action:{color:brand.accentOnCream,fontWeight:'700',padding:10}
});
