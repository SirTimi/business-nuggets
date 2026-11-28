import { useState } from 'react';
import { Redirect } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { brand } from '@/constants/brand';
import { useSession } from '@/lib/session';
import SessionGate from '@/components/auth/SessionGate';

export default function HomeScreen() {
  const { session, loading, restoreError, signOut } = useSession();
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  if (loading || restoreError) return <SessionGate />;
  if (!session) return <Redirect href="/login" />;
  async function logout() {
    setBusy(true);
    try { await signOut(); }
    catch { setError('Could not sign out. Please try again.'); }
    finally { setBusy(false); }
  }
  return <SafeAreaView style={styles.safe}>
    <StatusBar style="dark" />
    <View style={styles.content}>
      <Text style={styles.brand}>BUSINESS NUGGETS</Text>
      <Text accessibilityRole="header" style={styles.heading}>Welcome, {session.user.name}</Text>
      <Text style={styles.description}>Biblical principles. Practical wisdom. Purposeful enterprise.</Text>
      <View style={styles.card}>
        <Text style={styles.cardTitle}>Your Wisdom Workspace</Text>
        <Text style={styles.cardText}>You are signed in to your Business Nuggets account.</Text>
      </View>
      {error !== '' && <Text style={styles.error}>{error}</Text>}
      <Pressable accessibilityRole="button" disabled={busy} onPress={() => void logout()} style={styles.button}><Text style={styles.buttonText}>{busy ? 'Signing out…' : 'Sign out'}</Text></Pressable>
    </View>
  </SafeAreaView>;
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.cream },
  content: { width: '100%', maxWidth: 520, alignSelf: 'center', padding: 24, gap: 16 },
  brand: { color: brand.accentOnCream, fontWeight: '700', letterSpacing: 1.4, fontSize: 12 },
  heading: { color: brand.ink, fontSize: 30, fontWeight: '700' },
  description: { color: brand.muted, fontSize: 15, lineHeight: 23 },
  card: { backgroundColor: brand.surface, borderRadius: 12, padding: 20, gap: 10 },
  cardTitle: { color: brand.ivory, fontSize: 18, fontWeight: '600' },
  cardText: { color: brand.lightMuted, fontSize: 14, lineHeight: 21 },
  error: { color: '#9B2929' },
  button: { backgroundColor: brand.accent, borderRadius: 8, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: brand.dark, fontWeight: '700' },
});
