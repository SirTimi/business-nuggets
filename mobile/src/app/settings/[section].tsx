import { useEffect, useState } from 'react';
import { Redirect, router, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, KeyboardAvoidingView, Linking, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { StatusBar } from 'expo-status-bar';
import { brand } from '@/constants/brand';
import { useSession } from '@/lib/session';
import { request, type Member } from '@/lib/api';
import { topicLabel, useArchive } from '@/lib/archive';
import { Chip, serif } from '@/components/archive/ArchiveUI';
import SessionGate from '@/components/auth/SessionGate';
import { MiniPlayer, playbackRates, usePlayback } from '@/lib/playback';

const titles = { personal: 'Personal Details', interests: 'Interests & Topics', following: 'Following Topics', playback: 'Playback Preferences', downloads: 'Download Settings', notifications: 'Notification Preferences' } as const;
type Section = keyof typeof titles;
type Preferences = { interests: string[]; wisdomNeeds: string[] };

export default function SettingsRoute() {
  const { section } = useLocalSearchParams<{ section: string }>();
  const { session, loading, restoreError } = useSession();
  if (loading || restoreError) return <SessionGate />;
  if (!session) return <Redirect href="/login" />;
  if (!section || !Object.prototype.hasOwnProperty.call(titles, section)) return <Redirect href="/profile" />;
  return <Settings key={session.user.id + ':' + section} section={section as Section} token={session.token} user={session.user} />;
}

function Settings({ section, token, user }: { section: Section; token: string; user: Member }) {
  const { updateMember } = useSession();
  const archive = useArchive();
  const playback = usePlayback();
  const [name,setName] = useState(user.name);
  const [email,setEmail] = useState(user.email);
  const [prefs,setPrefs] = useState<Preferences>({ interests: [], wisdomNeeds: [] });
  const [following,setFollowing] = useState<string[]>([]);
  const [loading,setLoading] = useState(section === 'interests' || section === 'following');
  const [loadError,setLoadError] = useState('');
  const [retry,setRetry] = useState(0);
  const [busy,setBusy] = useState(false);
  const [error,setError] = useState('');
  const [message,setMessage] = useState('');
  useEffect(() => {
    if (section !== 'interests' && section !== 'following') return;
    let active = true;
    setLoading(true); setLoadError('');
    async function load() {
      try {
        if (section === 'interests') {
          const data = await request<Preferences>('/users/me/preferences', { token });
          if (!Array.isArray(data?.interests) || !Array.isArray(data?.wisdomNeeds)) throw new Error('Invalid preferences response.');
          if (active) setPrefs(data);
        } else {
          const data = await request<(string | { topic: string })[]>('/following/topics', { token });
          if (!Array.isArray(data)) throw new Error('Invalid followed topics response.');
          if (active) setFollowing(data.map(row => typeof row === 'string' ? row : row.topic).filter(Boolean));
        }
      } catch (cause) { if (active) setLoadError(cause instanceof Error ? cause.message : 'Could not load settings.'); }
      finally { if (active) setLoading(false); }
    }
    void load(); return () => { active = false; };
  }, [section, token, retry]);
  async function run(action: () => Promise<void>, success: string) {
    if (busy) return;
    setBusy(true); setError(''); setMessage('');
    try { await action(); setMessage(success); }
    catch (cause) { setError(cause instanceof Error ? cause.message : 'Could not save your settings.'); }
    finally { setBusy(false); }
  }
  function savePersonal() {
    if (name.trim().length < 2 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) { setError('Enter a valid name and email address.'); return; }
    void run(async () => {
      const data = await request<Member>('/users/me', { token, method: 'PATCH', body: { name: name.trim(), email: email.trim() } });
      if (!data?.id) throw new Error('Incomplete profile response.');
      updateMember(data, token);
    }, 'Personal details saved.');
  }
  function toggleInterest(topic: string) {
    if (busy || loading) return;
    if (!prefs.interests.includes(topic) && prefs.interests.length >= 20) { setError('Select up to 20 interests.'); return; }
    if (!prefs.interests.includes(topic) && topic.length > 80) { setError('This topic cannot be saved as an interest.'); return; }
    setError(''); setMessage('');
    setPrefs(current => ({ ...current, interests: current.interests.includes(topic) ? current.interests.filter(value => value !== topic) : [...current.interests, topic] }));
  }
  const choices = [...new Set([...prefs.interests, ...archive.nuggets.map(n => n.topic).filter(Boolean), ...archive.topics.map(t => t.name)])];
  return <SafeAreaView style={styles.safe}><StatusBar style="dark" />
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
        <Pressable onPress={() => { if (router.canGoBack()) router.back(); else router.replace('/profile'); }} style={styles.back}><Text style={styles.link}>← Profile</Text></Pressable>
        <Text accessibilityRole="header" style={styles.title}>{titles[section]}</Text>
        {loading ? <ActivityIndicator color={brand.accent} /> : loadError ? <><Text style={styles.error}>{loadError}</Text><Pressable onPress={() => setRetry(value => value + 1)}><Text style={styles.link}>Try again</Text></Pressable></> : <>
          {section === 'personal' && <View style={styles.panel}>
            <Text style={styles.label}>FULL NAME</Text><TextInput accessibilityLabel="Full name" value={name} onChangeText={setName} editable={!busy} style={styles.input} maxLength={120} />
            <Text style={styles.label}>EMAIL ADDRESS</Text><TextInput accessibilityLabel="Email address" keyboardType="email-address" autoCapitalize="none" autoCorrect={false} value={email} onChangeText={setEmail} editable={!busy} style={styles.input} maxLength={254} />
            <Pressable disabled={busy} onPress={savePersonal} style={styles.button}><Text style={styles.buttonText}>{busy ? 'Saving…' : 'Save Changes'}</Text></Pressable>
          </View>}
          {section === 'interests' && <>
            <Text style={styles.description}>Choose the business topics you want to see in your recommendations.</Text>
            {archive.error && <Text style={styles.error}>{archive.error}</Text>}
            <View style={styles.chips}>{choices.map(topic => <Chip key={topic} label={topicLabel(topic)} active={prefs.interests.includes(topic)} onPress={() => toggleInterest(topic)} />)}</View>
            <Pressable disabled={busy} onPress={() => void run(async () => {
              await request('/users/me/preferences', { token, method: 'PATCH', body: { interests: prefs.interests, wisdomNeeds: prefs.wisdomNeeds } });
              archive.reload();
            }, 'Interests saved.')} style={styles.button}><Text style={styles.buttonText}>{busy ? 'Saving…' : 'Save Interests'}</Text></Pressable>
          </>}
          {section === 'following' && <>
            <Text style={styles.description}>Manage the topics you follow. These are shared with your web account.</Text>
            {following.length ? <View style={styles.panel}>{following.map(topic => <View key={topic} style={styles.followRow}><Text style={styles.followName}>{topicLabel(topic)}</Text><Pressable disabled={busy} onPress={() => void run(async () => {
              await request('/following/topics/' + encodeURIComponent(topic), { token, method: 'DELETE' });
              setFollowing(current => current.filter(value => value !== topic)); archive.reload();
            }, 'Topic unfollowed.')} style={styles.smallButton}><Text style={styles.smallText}>Unfollow</Text></Pressable></View>)}</View> : <Text style={styles.description}>You are not following any topics yet.</Text>}
            <Text style={styles.subheading}>Explore Topics</Text><View style={styles.chips}>{choices.filter(topic => !following.includes(topic)).map(topic => <Chip key={topic} label={'+ ' + topicLabel(topic)} onPress={() => void run(async () => { await request('/following/topics', { token, method: 'POST', body: { topic } }); setFollowing(current => [...current, topic]); archive.reload(); }, 'Topic followed.')} />)}</View>
          </>}
          {section === 'playback' && <>
            <Text style={styles.description}>Set the default audio speed on this device. Applies to the current and future playback.</Text>
            <View style={styles.chips}>{playbackRates.map(rate => <Chip key={rate} label={rate + '×'} active={playback.speed === rate} onPress={() => void run(() => playback.setSpeed(rate), 'Playback speed saved.')} />)}</View>
            <Text style={styles.description}>Automatic next-track playback will be available when the listening queue is implemented.</Text>
          </>}
          {section === 'downloads' && <View style={styles.panel}><Text style={styles.panelTitle}>Offline listening</Text><Text style={styles.panelText}>Downloads are not enabled in this build. Audio is streamed online. Wi-Fi-only download controls will be available with offline listening.</Text></View>}
          {section === 'notifications' && <View style={styles.panel}><Text style={styles.panelTitle}>Notification delivery</Text><Text style={styles.panelText}>Native push notification preferences are not connected yet. You can review this app’s device permissions in system settings.</Text>
            {Platform.OS !== 'web' && <Pressable style={styles.button} onPress={() => void Linking.openSettings().catch(() => setError('Could not open device settings.'))}><Text style={styles.buttonText}>Open Device Settings</Text></Pressable>}</View>}
        </>}
        {!!error && <Text accessibilityRole="alert" style={styles.error}>{error}</Text>}
        {!!message && <Text style={styles.success}>{message}</Text>}
      </ScrollView>
    </KeyboardAvoidingView><MiniPlayer />
  </SafeAreaView>;
}
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: brand.cream }, content: { padding: 16, paddingBottom: 28, gap: 16 }, back: { minHeight: 44, justifyContent: 'center' }, link: { color: brand.accentOnCream, fontWeight: '700' },
  title: { fontFamily: serif, fontSize: 28, color: brand.ink, fontWeight: '700' }, subheading: { fontFamily: serif, fontSize: 20, color: brand.ink, fontWeight: '700' }, description: { color: brand.muted, fontSize: 14, lineHeight: 22 },
  panel: { backgroundColor: brand.surface, borderRadius: 10, padding: 16, gap: 12 }, label: { fontSize: 11, color: brand.lightMuted, fontWeight: '600' }, input: { minHeight: 48, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: '#3A3329', color: brand.ivory, backgroundColor: brand.dark, fontSize: 15 },
  button: { minHeight: 48, backgroundColor: brand.accent, borderRadius: 8, justifyContent: 'center', alignItems: 'center', paddingHorizontal: 12 }, buttonText: { color: brand.dark, fontWeight: '700' }, chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  followRow: { flexDirection: 'row', alignItems: 'center', gap: 10, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#3A3329', paddingVertical: 6 }, followName: { flex: 1, color: brand.ivory, fontSize: 14 }, smallButton: { minHeight: 44, paddingHorizontal: 8, justifyContent: 'center' }, smallText: { color: '#FFC46B', fontWeight: '600' }, panelTitle: { color: brand.ivory, fontSize: 17, fontWeight: '700' }, panelText: { color: brand.lightMuted, fontSize: 14, lineHeight: 22 }, error: { color: '#9B2929', fontSize: 14 }, success: { color: brand.accentOnCream, fontSize: 14, fontWeight: '600' },
});
