import { useCallback, useEffect, useRef, useState } from 'react';
import { useSession } from './session';
import { canPreview, useArchive, type Nugget } from './archive';
import { request } from './api';

export function isCurrentAccess(item: Nugget) {
  return !item.accessExpiresAt || Date.parse(item.accessExpiresAt) > Date.now();
}
export function audioSource(item: Nugget, kind: 'commentary' | 'musical') {
  return kind === 'commentary' ? item.nuggetAudioUrl : item.musicalAudioUrl || item.audioUrl;
}
// Never render executable HTML. Preserve paragraph breaks, lists and basic inline emphasis.
export function teachingText(value?: string | null) {
  return (value || '').replace(/\r\n?/g, '\n').replace(/<(script|style)\b[^>]*>[\s\S]*?<\/\1>/gi, '')
    .replace(/<br\s*\/?\s*>/gi, '\n').replace(/<li\b[^>]*>/gi, '• ')
    .replace(/<\/(?:p|div|section|h[1-6]|blockquote|li|ul|ol)>/gi, '\n\n')
    .replace(/<[^>]*>/g, '').replace(/&(?:nbsp|amp|quot|apos|lt|gt|#39);/gi, entity => (({ '&nbsp;':' ', '&amp;':'&', '&quot;':'"', '&apos;':"'", '&#39;':"'", '&lt;':'<', '&gt;':'>' } as Record<string,string>)[entity.toLowerCase()] || entity))
    .replace(/^#{1,6}\s+/gm, '').replace(/\n{3,}/g, '\n\n').trim();
}
export function useTeaching(slug: string, reader = false) {
  const archive = useArchive();
  const { session } = useSession();
  const token = session?.token;
  const item = archive.nuggets.find(n => n.slug === slug);
  const [opened, setOpened] = useState<{ owner?: string; item: Nugget } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [expired, setExpired] = useState(false);
  const active = useRef(true);
  const generation = useRef(0);
  const running = useRef(false);
  useEffect(() => { active.current = true; return () => { active.current = false; generation.current++; }; }, []);
  useEffect(() => { generation.current++; running.current = false; setOpened(null); setBusy(false); setError(''); setExpired(false); }, [slug, token]);
  const eligible = !!item && (reader ? !!token && archive.premium : canPreview(item, archive));
  const detail = eligible && opened && opened.owner === token && opened.item.slug === slug && !expired && isCurrentAccess(opened.item) ? opened.item : null;
  const allowed = eligible && (item?.accessAvailable !== false || !!detail);
  const open = useCallback(async () => {
    if (!item || !allowed || running.current) return null;
    if (detail) return detail;
    const id = ++generation.current;
    running.current = true;
    setBusy(true); setError(''); setExpired(false);
    try {
      const result = await request<Nugget>('/nuggets/' + encodeURIComponent(slug), { token });
      if (!active.current || generation.current !== id) return null;
      if (result?.id !== item.id || result.slug !== slug) throw new Error('Could not verify this Nugget.');
      if (!isCurrentAccess(result)) throw new Error('This teaching’s access period has expired.');
      setOpened({ owner: token, item: result });
      archive.markOpened(result);
      return result;
    } catch (cause) {
      if (active.current && generation.current === id) setError(cause instanceof Error ? cause.message : 'Could not open this teaching.');
      return null;
    } finally {
      if (active.current && generation.current === id) { running.current = false; setBusy(false); }
    }
  }, [item, allowed, detail, slug, token, archive.markOpened]);
  // Already granted content can be read on entry. Never automatically consume a new allowance.
  const attempted = useRef('');
  useEffect(() => {
    const key = (token || 'guest') + ':' + slug;
    if (allowed && !detail && item && !item.accessLocked && !item.locked && isCurrentAccess(item) && attempted.current !== key) {
      attempted.current = key; void open();
    }
  }, [allowed, detail, item, open, slug, token]);
  useEffect(() => {
    if (!detail?.accessExpiresAt) return;
    const delay = Date.parse(detail.accessExpiresAt) - Date.now();
    if (delay <= 0) { setExpired(true); return; }
    const timer = setTimeout(() => { if (!isCurrentAccess(detail)) setExpired(true); }, Math.min(delay, 2147483647));
    return () => clearTimeout(timer);
  }, [detail]);
  return { item, detail, eligible, allowed, busy, error, open, expired };
}
