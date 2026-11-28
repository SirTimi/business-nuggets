import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from 'react';
import { request } from './api';
import { useSession } from './session';

export type Nugget = { id: string; slug: string; title: string; number?: number; topic: string; tag?: string; book?: string; scriptureRef?: string; scriptureText?: string; image?: string; keyPrinciple?: string; details?: string | null; marketplaceApplication?: string; practicalActionPlan?: string[]; musicalAudioUrl?: string | null; duration?: string; challenges?: string[]; publishedAt?: string; featured?: boolean; isGold?: boolean; locked?: boolean; accessLocked?: boolean; accessAvailable?: boolean; accessReason?: string; accessExpiresAt?: string | null; nuggetAudioUrl?: string | null; audioUrl?: string | null };
export type Topic = { id: number; name: string; slug: string; nuggetCount: number; categoryId?: number | null; description?: string | null; image?: string | null };
export type Collection = { id: string; title: string; slug: string; description?: string; image?: string | null; nuggetIds?: string[]; nuggetSlugs?: string[] };
export type History = { nuggetId: string; progress?: number; lastOpenedAt?: string };
export type SavedRecord = { nuggetId: string; createdAt?: string };
type Catalog = { topics: Topic[]; categories: Topic[] };
type Feed = { data: Nugget[]; access?: { premium?: boolean }; pagination?: { hasNextPage?: boolean; totalPages?: number } };
type Archive = { nuggets: Nugget[]; topics: Topic[]; categories: Topic[]; collections: Collection[]; history: History[]; interests: string[]; wisdomNeeds: string[]; following: string[]; saved: string[]; savedRecords: SavedRecord[]; savedError: string; premium: boolean; loading: boolean; error: string; reload: () => void; updateSaved: (id: string, saved: boolean) => void; markOpened: (item: Nugget) => void; updateFollowing: (topic: string, following: boolean) => void; followingError: string };
const ArchiveContext = createContext<Archive | null>(null);
const empty = { nuggets: [] as Nugget[], topics: [] as Topic[], categories: [] as Topic[], collections: [] as Collection[], history: [] as History[], interests: [] as string[], wisdomNeeds: [] as string[], following: [] as string[], followingError: '', saved: [] as string[], savedRecords: [] as SavedRecord[], savedError: '', premium: false };

export function topicLabel(name: string) {
  return name.replace(/^\s*B\d{2,3}T\d{2,3}(?:\s*[-–—:.)]\s*|\s+)(?=\S)/i, '').replace(/^\s*\d{1,4}(?:[.)]\s*|\s*[-–—:]\s*|(?<=\b0\d)\s+)(?=\S)/, '').trim() || name;
}
export function plain(value?: string) { return (value || '').replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim(); }
export function imageUri(value?: string) {
  if (!value) return undefined;
  if (/^https?:\/\//i.test(value)) return value;
  return value.startsWith('/') ? 'https://businessnuggets.com.ng' + value : undefined;
}
export function newest(items: Nugget[]) {
  return [...items].sort((a,b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''));
}
export function canPreview(item: Nugget, archive: Archive) {
  return archive.premium || (!item.isGold && newest(archive.nuggets).slice(0,3).some(n => n.id === item.id));
}
export async function loadFeed(token?: string) {
  const items: Nugget[] = [];
  let premium = false;
  for (let page = 1; ; page++) {
    const response = await request<Feed | Nugget[]>('/nuggets?limit=100&page=' + page, { token });
    if (Array.isArray(response)) return { nuggets: newest(response), premium: false };
    if (!Array.isArray(response?.data)) throw new Error('Invalid archive response.');
    items.push(...response.data);
    premium = response.access?.premium === true;
    if (!response.pagination?.hasNextPage || !response.data.length || page >= (response.pagination.totalPages ?? page + 1)) break;
  }
  return { nuggets: newest(items), premium };
}
export function ArchiveProvider({ children }: { children: ReactNode }) {
  const { session, loading: sessionLoading, restoreError } = useSession();
  const token = session?.token;
  const [data, setData] = useState(empty);
  const [owner, setOwner] = useState<string | undefined>(undefined);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [revision, setRevision] = useState(0);
  const reload = useCallback(() => setRevision(value => value + 1), []);
  useEffect(() => {
    if (sessionLoading || restoreError) return;
    let active = true;
    setLoading(true); setError(''); setData(empty); setOwner(token);
    async function load() {
      const optional = async <T,>(path: string, fallback: T, member = false): Promise<T> => {
        try { return await request<T>(path, { token: member ? token : undefined }); }
        catch { return fallback; }
      };
      let savedError = '';
      let followingError = '';
      try {
        const [feed,catalog,collections,history,prefs,following,saved] = await Promise.all([
          loadFeed(token),
          optional<Catalog>('/topics/catalog', { topics: [], categories: [] }),
          optional<Collection[]>('/collections', []),
          token ? optional<History[]>('/history', [], true) : Promise.resolve([]),
          token ? optional<{ interests?: string[]; wisdomNeeds?: string[] }>('/users/me/preferences', {}, true) : Promise.resolve({} as { interests?: string[]; wisdomNeeds?: string[] }),
          token ? request<(string | { topic: string })[]>('/following/topics', { token }).catch(() => { followingError = 'Could not load followed topics.'; return []; }) : Promise.resolve([]),
          token ? request<SavedRecord[]>('/saved-nuggets', { token }).catch(() => { savedError = 'Could not load saved Nuggets. Please retry.'; return []; }) : Promise.resolve([]),
        ]);
        if (!active) return;
        setData({ ...feed, topics: Array.isArray(catalog?.topics) ? catalog.topics : [], categories: Array.isArray(catalog?.categories) ? catalog.categories : [], collections: Array.isArray(collections) ? collections : [], history: Array.isArray(history) ? history : [], interests: Array.isArray(prefs?.interests) ? prefs.interests : [], wisdomNeeds: Array.isArray(prefs?.wisdomNeeds) ? prefs.wisdomNeeds : [], following: Array.isArray(following) ? following.map(x => typeof x === 'string' ? x : x.topic).filter(Boolean) : [], saved: Array.isArray(saved) ? saved.map(x => x.nuggetId) : [], savedRecords: Array.isArray(saved) ? saved : [], savedError, followingError });
      } catch (cause) { if (active) setError(cause instanceof Error ? cause.message : 'Could not load the library.'); }
      finally { if (active) setLoading(false); }
    }
    void load();
    return () => { active = false; };
  }, [token, revision, sessionLoading, restoreError]);
  const updateSaved = (id: string, saved: boolean) => {
    if (!token || owner !== token) return;
    setData(current => ({ ...current, saved: saved ? [...new Set([...current.saved, id])] : current.saved.filter(value => value !== id), savedRecords: saved ? [...current.savedRecords.filter(record => record.nuggetId !== id), { nuggetId: id, createdAt: new Date().toISOString() }] : current.savedRecords.filter(record => record.nuggetId !== id) }));
  };
  const markOpened = (item: Nugget) => {
    if (owner !== token) return;
    setData(current => ({ ...current, nuggets: current.nuggets.map(n => n.id === item.id ? { ...n, locked: false, accessLocked: false, accessAvailable: true, accessExpiresAt: item.accessExpiresAt, nuggetAudioUrl: item.nuggetAudioUrl, audioUrl: item.audioUrl, musicalAudioUrl: item.musicalAudioUrl } : n) }));
  };
  const updateFollowing = (topic: string, following: boolean) => {
    if (!token || owner !== token) return;
    setData(current => ({ ...current, following: following ? [...new Set([...current.following, topic])] : current.following.filter(value => value !== topic) }));
  };
  const current = owner === token ? data : empty;
  return <ArchiveContext.Provider value={{ ...current, loading: loading || sessionLoading || owner !== token, error: owner === token ? error : '', reload, updateSaved, markOpened, updateFollowing }}>{children}</ArchiveContext.Provider>;
}
export function useArchive() {
  const value = useContext(ArchiveContext);
  if (!value) throw new Error('ArchiveProvider missing');
  return value;
}
