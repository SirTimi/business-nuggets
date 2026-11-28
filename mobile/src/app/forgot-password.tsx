import { useState } from 'react';
import { router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, KeyboardAvoidingView, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { brand } from '@/constants/brand';
import { memberApi } from '@/lib/api';

export default function ForgotPasswordScreen() {
  const [email, setEmail] = useState('');
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  const [error, setError] = useState('');
  async function submit() {
    if (busy) return;
    setError('');
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError('Enter a valid email address.'); return; }
    setBusy(true);
    try { await memberApi.forgotPassword(email.trim()); setSent(true); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not send the reset request.'); }
    finally { setBusy(false); }
  }
  return <SafeAreaView style={styles.safe}>
    <StatusBar style="dark" />
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <Pressable accessibilityRole="link" onPress={() => router.replace('/login')} style={styles.back}><Text style={styles.link}>← Back to Sign In</Text></Pressable>
        <Text accessibilityRole="header" style={styles.heading}>{sent ? 'Check Your Email' : 'Forgot Password?'}</Text>
        <Text style={styles.description}>{sent ? 'If an account exists for that email, you will receive a password reset link. Follow the link to reset your password.' : 'Enter your account email to request a secure password reset link.'}</Text>
        {!sent && <>
          <Text style={styles.label}>EMAIL ADDRESS</Text>
          <TextInput accessibilityLabel="Email address" autoComplete="email" autoCapitalize="none" autoCorrect={false} keyboardType="email-address" placeholder="john@example.com" placeholderTextColor={brand.muted} value={email} onChangeText={setEmail} maxLength={254} editable={!busy} style={styles.input} />
          {error !== '' && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          <Pressable accessibilityRole="button" disabled={busy} onPress={() => void submit()} style={styles.button}>{busy ? <ActivityIndicator color={brand.dark} /> : <Text style={styles.buttonText}>Send Reset Link</Text>}</Pressable>
        </>}
        {sent && <Pressable accessibilityRole="button" onPress={() => router.replace('/login')} style={styles.button}><Text style={styles.buttonText}>Return to Sign In</Text></Pressable>}
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.cream },
  content: { padding: 24, paddingTop: 32, width: '100%', maxWidth: 440, alignSelf: 'center', gap: 16 },
  back: { minHeight: 44, justifyContent: 'center' },
  link: { color: brand.accentOnCream, fontWeight: '600' },
  heading: { color: brand.ink, fontSize: 30, fontWeight: '700' },
  description: { color: brand.muted, fontSize: 15, lineHeight: 23 },
  label: { color: brand.muted, fontSize: 11, fontWeight: '600' },
  input: { backgroundColor: '#FFFFFF', borderColor: '#D8D0C5', borderWidth: 1, borderRadius: 9, minHeight: 48, paddingHorizontal: 14, color: brand.ink, fontSize: 15 },
  button: { backgroundColor: brand.accent, borderRadius: 9, minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  buttonText: { color: brand.dark, fontWeight: '700', fontSize: 15 },
  error: { color: '#9B2929', fontSize: 13 },
});
