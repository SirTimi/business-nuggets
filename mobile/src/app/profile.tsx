import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { Image } from 'expo-image';
import { SymbolView } from 'expo-symbols';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { brand } from '@/constants/brand';
import { useSession } from '@/lib/session';
import { memberApi, request, type Member } from '@/lib/api';
import { imageUri } from '@/lib/archive';
import { serif } from '@/components/archive/ArchiveUI';
import Shell from '@/components/archive/Shell';

const menu = [
  { label: 'Personal Details', section: 'personal', icon: { ios: 'person.crop.circle', android: 'account_circle', web: 'account_circle' } },
  { label: 'Interests & Topics', section: 'interests', icon: { ios: 'book', android: 'book', web: 'book' } },
  { label: 'Following', section: 'following', icon: { ios: 'person.2', android: 'group', web: 'group' } },
  { label: 'Playback Preferences', section: 'playback', icon: { ios: 'slider.horizontal.3', android: 'tune', web: 'tune' } },
  { label: 'Download Settings', section: 'downloads', icon: { ios: 'arrow.down.circle', android: 'download', web: 'download' } },
  { label: 'Notification Preferences', section: 'notifications', icon: { ios: 'bell', android: 'notifications', web: 'notifications' } },
] as const;
function membership(member: Member) {
  const expiry = member.subscriptionExpiresAt ? Date.parse(member.subscriptionExpiresAt) : NaN;
  const paid = member.membershipTier?.toLowerCase() === 'premium' && !['cancelled','canceled','revoked','expired','suspended'].includes(member.subscriptionStatus?.toLowerCase() || '') && Number.isFinite(expiry) && expiry > Date.now();
  return paid ? 'Premium Member' : member.membershipTier ? 'Business Nuggets Member' : 'Member';
}

export default function ProfileScreen() {
  const { session, signOut, updateMember } = useSession();
  const [photo, setPhoto] = useState<{ owner: string; url: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const token = session?.token;
  useEffect(() => {
    if (!token) return;
    let active = true;
    void memberApi.me(token).then(user => { if (active && user?.id) updateMember(user, token); }).catch(() => {});
    void request<{ url?: string | null }>('/users/me/profile-image', { token }).then(result => {
      if (active && result?.url) setPhoto({ owner: token, url: result.url });
    }).catch(() => {});
    return () => { active = false; };
    // Reload profile when the authenticated account changes, not on every context update.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token]);
  const avatar = photo && photo.owner === token ? imageUri(photo.url) : undefined;
  async function logout() {
    if (busy) return;
    setBusy(true); setError('');
    try { await signOut(); router.replace('/home'); }
    catch { setError('Could not sign out. Please try again.'); }
    finally { setBusy(false); }
  }
  return <Shell active="Profile"><ScrollView contentContainerStyle={styles.content}>
    {!session ? <View style={styles.guest}><Text style={styles.guestTitle}>Your Profile</Text><Text style={styles.description}>Sign in to access your personal wisdom workspace.</Text>
      <Pressable onPress={() => router.push('/login')} style={styles.button}><Text style={styles.buttonText}>Sign In</Text></Pressable>
      <Pressable onPress={() => router.push('/register')} style={styles.secondary}><Text style={styles.link}>Create Account</Text></Pressable></View> : <>
      <View style={styles.hero}>
        <View style={styles.avatar}>{avatar ? <Image source={{ uri: avatar }} contentFit="cover" style={StyleSheet.absoluteFill} onError={() => setPhoto(null)} /> : <Text style={styles.initial}>{session.user.name.trim().charAt(0).toUpperCase() || 'B'}</Text>}</View>
        <Text accessibilityRole="header" style={styles.name}>{session.user.name}</Text>
        <Text style={styles.membership}>{membership(session.user)}</Text>
      </View>
      <View style={styles.menu}><Pressable accessibilityRole="button" onPress={()=>router.push("/notifications")} style={styles.row}><SymbolView name={{ios:"bell",android:"notifications",web:"notifications"}} size={19} tintColor="#FFC46B"/><Text style={styles.rowText}>Notifications</Text><Text style={styles.chevron}>›</Text></Pressable>{menu.map(item => <Pressable key={item.section} accessibilityRole="button" onPress={() => item.section === 'following' ? router.push('/following') : item.section === 'interests' ? router.push({pathname:'/onboarding',params:{edit:'1'}}) : router.push({ pathname: '/settings/[section]', params: { section: item.section } })} style={styles.row}>
        <SymbolView name={item.icon} tintColor="#FFC46B" size={19} /><Text style={styles.rowText}>{item.label}</Text><Text style={styles.chevron}>›</Text>
      </Pressable>)}
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => Alert.alert('Sign out?', 'You can sign in again at any time.', [{ text: 'Cancel', style: 'cancel' }, { text: 'Sign Out', style: 'destructive', onPress: () => void logout() }])} style={[styles.row, styles.last]}>
        <SymbolView name={{ ios: 'rectangle.portrait.and.arrow.right', android: 'logout', web: 'logout' }} tintColor="#F29C9C" size={19} /><Text style={[styles.rowText, styles.red]}>{busy ? 'Signing out…' : 'Sign Out'}</Text><Text style={styles.chevron}>›</Text>
      </Pressable></View>
    </>}
    {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
  </ScrollView></Shell>;
}
const styles = StyleSheet.create({
  content: { padding: 16, paddingBottom: 24, gap: 14 },
  hero: { backgroundColor: brand.surface, borderRadius: 12, alignItems: 'center', paddingVertical: 30, paddingHorizontal: 16, gap: 9 },
  avatar: { height: 80, width: 80, borderRadius: 40, overflow: 'hidden', borderColor: brand.accent, borderWidth: 1.5, backgroundColor: '#332B20', alignItems: 'center', justifyContent: 'center', marginBottom: 4 },
  initial: { color: '#FFC46B', fontFamily: serif, fontWeight: '700', fontSize: 33 }, name: { fontFamily: serif, fontSize: 24, fontWeight: '700', color: brand.ivory, textAlign: 'center' }, membership: { fontSize: 12, color: '#FFC46B' },
  menu: { backgroundColor: brand.surface, borderRadius: 10, overflow: 'hidden', paddingHorizontal: 12 },
  row: { minHeight: 56, flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 3, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#3A3329' },
  last: { borderBottomWidth: 0 }, rowText: { color: brand.ivory, fontSize: 14, fontWeight: '500', flex: 1, minWidth: 0 }, chevron: { color: brand.lightMuted, fontSize: 22 }, red: { color: '#F29C9C' },
  guest: { padding: 6, gap: 16 }, guestTitle: { color: brand.ink, fontFamily: serif, fontSize: 29, fontWeight: '700' }, description: { color: brand.muted, lineHeight: 22 },
  button: { minHeight: 48, backgroundColor: brand.accent, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }, buttonText: { color: brand.dark, fontWeight: '700' },
  secondary: { minHeight: 44, alignItems: 'center', justifyContent: 'center' }, link: { color: brand.accentOnCream, fontWeight: '600' }, error: { color: '#9B2929' },
});
