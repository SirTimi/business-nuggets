import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { SessionProvider } from '@/lib/session';
import { ArchiveProvider } from '@/lib/archive';
import { PlaybackProvider } from '@/lib/playback';
import { brand } from '@/constants/brand';

export default function RootLayout() {
  return <SessionProvider><ArchiveProvider><PlaybackProvider>
    <StatusBar style="dark" />
    <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: brand.cream } }} />
  </PlaybackProvider></ArchiveProvider></SessionProvider>;
}
