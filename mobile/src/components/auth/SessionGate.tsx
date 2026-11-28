import { useState } from 'react';
import { ActivityIndicator, Pressable, StyleSheet, Text, View } from 'react-native';
import { useSession } from '@/lib/session';
import { brand } from '@/constants/brand';

export default function SessionGate() {
  const { loading, restoreError, retry, signOut } = useSession();
  const [error, setError] = useState('');
  return <View style={styles.container}>
    {loading ? <ActivityIndicator size="large" color={brand.accent} /> : <>
      <Text style={styles.message}>{error || restoreError}</Text>
      <Pressable style={styles.button} onPress={() => { setError(''); void retry(); }}><Text style={styles.buttonText}>Try again</Text></Pressable>
      <Pressable onPress={() => { void signOut().catch(() => setError('Could not clear the saved session. Try again.')); }}><Text style={styles.link}>Return to sign in</Text></Pressable>
    </>}
  </View>;
}
const styles = StyleSheet.create({
  container: { flex: 1, backgroundColor: brand.cream, alignItems: 'center', justifyContent: 'center', padding: 24, gap: 18 },
  message: { color: brand.ink, fontSize: 15, textAlign: 'center', lineHeight: 23 },
  button: { backgroundColor: brand.accent, paddingVertical: 14, paddingHorizontal: 24, borderRadius: 8 },
  buttonText: { color: brand.dark, fontWeight: '700' },
  link: { color: brand.accentOnCream, padding: 12, fontWeight: '600' },
});
