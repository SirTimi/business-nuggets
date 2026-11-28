import { useState } from 'react';
import { Redirect, router } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View, type TextInputProps } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { brand } from '@/constants/brand';
import { useSession } from '@/lib/session';
import SessionGate from './SessionGate';

const serif = Platform.select({ ios: 'Georgia', android: 'serif', default: 'Georgia' });
const site = 'https://businessnuggets.com.ng';

function Field({ label, password = false, ...props }: TextInputProps & { label: string; password?: boolean }) {
  const [visible, setVisible] = useState(false);
  const [focused, setFocused] = useState(false);
  return <View style={styles.field}>
    <Text style={styles.label}>{label}</Text>
    <View style={[styles.inputShell, focused && styles.inputFocused]}>
      <TextInput {...props} accessibilityLabel={label} style={styles.input} placeholderTextColor={brand.lightMuted}
        selectionColor={brand.accent} secureTextEntry={password && !visible}
        onFocus={() => setFocused(true)} onBlur={() => setFocused(false)} />
      {password && <Pressable accessibilityRole="button" accessibilityLabel={visible ? 'Hide ' + label.toLowerCase() : 'Show ' + label.toLowerCase()}
        onPress={() => setVisible(value => !value)} style={styles.passwordToggle}>
        <Text style={styles.toggleText}>{visible ? 'Hide' : 'Show'}</Text>
      </Pressable>}
    </View>
  </View>;
}

export default function AuthForm({ mode }: { mode: 'login' | 'register' }) {
  const registering = mode === 'register';
  const { session, loading, restoreError, signIn, signUp } = useSession();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [accepted, setAccepted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  if (loading || restoreError) return <SessionGate />;
  if (session) return <Redirect href={registering ? "/onboarding" : "/home"} />;

  async function submit() {
    if (busy) return;
    setError('');
    if (registering && !name.trim()) { setError('Enter your full name.'); return; }
    const address = email.trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(address)) { setError('Enter a valid email address.'); return; }
    if (password.length < 8) { setError('Your password must contain at least 8 characters.'); return; }
    if (registering && password !== confirm) { setError('Passwords do not match.'); return; }
    if (registering && !accepted) { setError('Accept the Terms of Service and Privacy Policy to continue.'); return; }
    setBusy(true);
    try {
      if (registering) await signUp(name.trim(), address, password);
      else await signIn(address, password);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : 'Something went wrong. Please try again.');
    } finally { setBusy(false); }
  }
  function openPolicy(path: string) {
    void Linking.openURL(site + path).catch(() => setError('Could not open the page. Please visit businessnuggets.com.ng.'));
  }

  return <SafeAreaView style={styles.safe}>
    <StatusBar style="light" />
    <KeyboardAvoidingView style={styles.flex} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.scroll, registering && styles.registerScroll]}>
        <View style={styles.content}>
          <View style={styles.brand}>
            <View style={styles.mark}><Text style={styles.markText}>B</Text></View>
            <Text style={styles.brandName}>BUSINESS NUGGETS</Text>
            <Text style={styles.tagline}>from the Bible</Text>
          </View>
          <Text accessibilityRole="header" style={[styles.heading, registering && styles.registerHeading]}>{registering ? 'Create Your Account' : 'Welcome Back'}</Text>
          <View style={styles.fields}>
            {registering && <Field label="FULL NAME" placeholder="John Doe" value={name} onChangeText={setName} autoComplete="name" maxLength={120} editable={!busy} />}
            <Field label="EMAIL ADDRESS" placeholder={registering ? 'john@example.com' : 'e.g., merchant@nuggets.com'} value={email} onChangeText={setEmail} autoComplete="email" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} maxLength={254} editable={!busy} />
            <Field label="PASSWORD" placeholder={registering ? 'Min. 8 characters' : 'Enter your password'} password value={password} onChangeText={setPassword} autoComplete={registering ? 'new-password' : 'current-password'} autoCapitalize="none" autoCorrect={false} maxLength={128} editable={!busy} />
            {registering && <Field label="CONFIRM PASSWORD" placeholder="Repeat password" password value={confirm} onChangeText={setConfirm} autoComplete="new-password" autoCapitalize="none" autoCorrect={false} maxLength={128} editable={!busy} />}
          </View>
          {registering && <View style={styles.terms}>
            <Pressable accessibilityRole="checkbox" accessibilityLabel="Accept terms and privacy policy" accessibilityState={{ checked: accepted, disabled: busy }} disabled={busy}
              onPress={() => setAccepted(value => !value)} style={styles.checkTarget}>
              <View style={[styles.checkbox, accepted && styles.checked]}>{accepted && <Text style={styles.checkmark}>✓</Text>}</View>
            </Pressable>
            <Text style={styles.termsText}>I agree to the <Text accessibilityRole="link" onPress={() => openPolicy('/terms-of-use')} style={styles.linkText}>Terms of Service</Text> &amp; <Text accessibilityRole="link" onPress={() => openPolicy('/privacy-policy')} style={styles.linkText}>Privacy Policy.</Text></Text>
          </View>}
          {error !== '' && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
          <Pressable accessibilityRole="button" accessibilityState={{ disabled: busy, busy }} disabled={busy} onPress={() => void submit()} style={({ pressed }) => [styles.primary, (busy || pressed) && styles.dim]}>
            {busy ? <ActivityIndicator color={brand.dark} /> : <Text style={styles.primaryText}>{registering ? 'Create Account' : 'Sign In'}</Text>}
          </Pressable>
          {!registering && <Pressable accessibilityRole="link" onPress={() => router.push('/forgot-password')} style={styles.forgot}><Text style={[styles.linkText, styles.underline]}>Forgot Password?</Text></Pressable>}
          <View style={[styles.bottom, !registering && styles.divider]}>
            <Text style={styles.bottomText}>{registering ? 'Already have an account?' : 'New to Business Nuggets?'}</Text>
            <Pressable accessibilityRole="link" onPress={() => router.replace(registering ? '/login' : '/register')} style={styles.bottomLink}><Text style={styles.linkText}>{registering ? 'Sign In' : 'Create Account'}</Text></Pressable>
          </View>
        </View>
      </ScrollView>
    </KeyboardAvoidingView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.dark },
  flex: { flex: 1 },
  scroll: { flexGrow: 1, alignItems: 'center', paddingHorizontal: 24, paddingTop: 46, paddingBottom: 32 },
  registerScroll: { paddingTop: 28 },
  content: { width: '100%', maxWidth: 440 },
  brand: { alignItems: 'center', marginBottom: 32 },
  mark: { width: 48, height: 48, borderRadius: 10, backgroundColor: brand.accent, alignItems: 'center', justifyContent: 'center', marginBottom: 12 },
  markText: { fontFamily: serif, fontWeight: '700', fontSize: 30, color: brand.dark },
  brandName: { color: brand.ivory, fontWeight: '700', fontSize: 12, letterSpacing: 0.6 },
  tagline: { fontFamily: serif, fontStyle: 'italic', color: brand.accent, fontSize: 12, marginTop: 3 },
  heading: { fontFamily: serif, fontWeight: '700', fontSize: 29, lineHeight: 36, color: brand.ivory, textAlign: 'center', marginBottom: 32 },
  registerHeading: { fontSize: 26, marginBottom: 24 },
  fields: { gap: 16 },
  field: { gap: 7 },
  label: { fontSize: 11, fontWeight: '500', color: brand.lightMuted, letterSpacing: 0.3 },
  inputShell: { flexDirection: 'row', alignItems: 'center', minHeight: 48, borderWidth: 1, borderColor: brand.border, borderRadius: 10, backgroundColor: brand.surface },
  inputFocused: { borderColor: brand.accent },
  input: { flex: 1, minWidth: 0, paddingHorizontal: 13, paddingVertical: 12, fontSize: 14, color: brand.ivory },
  passwordToggle: { minWidth: 48, minHeight: 44, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 8 },
  toggleText: { color: brand.lightMuted, fontSize: 12, fontWeight: '600' },
  primary: { marginTop: 24, minHeight: 48, borderRadius: 10, alignItems: 'center', justifyContent: 'center', backgroundColor: brand.accent, paddingHorizontal: 16 },
  primaryText: { fontSize: 15, color: brand.dark, fontWeight: '700' },
  dim: { opacity: 0.7 },
  forgot: { alignSelf: 'center', paddingVertical: 14, minHeight: 44 },
  underline: { textDecorationLine: 'underline' },
  linkText: { color: brand.accent, fontSize: 13, fontWeight: '600' },
  terms: { marginTop: 12, flexDirection: 'row', alignItems: 'center', gap: 6 },
  checkTarget: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  checkbox: { width: 19, height: 19, borderWidth: 1.5, borderColor: brand.accent, borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  checked: { backgroundColor: brand.accent },
  checkmark: { color: brand.dark, fontSize: 13, fontWeight: '700' },
  termsText: { flex: 1, color: brand.lightMuted, fontSize: 12, lineHeight: 19 },
  error: { color: brand.error, marginTop: 14, fontSize: 13, lineHeight: 20 },
  bottom: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent: 'center', gap: 5, marginTop: 16, paddingTop: 12 },
  divider: { borderTopWidth: 1, borderTopColor: brand.border, marginTop: 10 },
  bottomText: { color: brand.lightMuted, fontSize: 13 },
  bottomLink: { minHeight: 44, justifyContent: 'center' },
});
