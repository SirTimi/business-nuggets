import { Redirect } from 'expo-router';
import { useSession } from '@/lib/session';
import SessionGate from '@/components/auth/SessionGate';

export default function IndexScreen() {
  const { session, loading, restoreError } = useSession();
  if (loading || restoreError) return <SessionGate />;
  return <Redirect href={session ? '/home' : '/login'} />;
}
