import * as SecureStore from 'expo-secure-store';
import { Platform } from 'react-native';
export type LocalFollowKind = 'Collection' | 'Challenge';
const webFollows = new Set<string>();
function key(userId: number | undefined, kind: LocalFollowKind, value: string) {
  return 'bn.follow.' + (userId || 'guest') + '.' + kind.toLowerCase() + '.' + Array.from(value).map(c => c.codePointAt(0)?.toString(16)).join('_');
}
export async function readLocalFollow(userId: number | undefined, kind: LocalFollowKind, value: string) {
  const id = key(userId, kind, value);
  return Platform.OS === 'web' ? webFollows.has(id) : (await SecureStore.getItemAsync(id)) === '1';
}
export async function writeLocalFollow(userId: number | undefined, kind: LocalFollowKind, value: string, followed: boolean) {
  const id = key(userId, kind, value);
  if (Platform.OS === 'web') { if (followed) webFollows.add(id); else webFollows.delete(id); }
  else if (followed) await SecureStore.setItemAsync(id, '1');
  else await SecureStore.deleteItemAsync(id);
}
