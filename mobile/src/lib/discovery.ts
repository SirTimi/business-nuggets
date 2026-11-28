import { type Nugget, type Collection, type Topic } from './archive';

export const normalize = (value: string) => value.trim().toLowerCase();
export const slugify = (value: string) => normalize(value).replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
export function collectionUnits(collection: Collection, nuggets: Nugget[]) {
  const bySlug = new Map(nuggets.map(n => [n.slug, n]));
  const byId = new Map(nuggets.map(n => [n.id, n]));
  const ordered = collection.nuggetSlugs?.length ? collection.nuggetSlugs.map(slug => bySlug.get(slug)) : (collection.nuggetIds || []).map(id => byId.get(id));
  return [...new Map(ordered.filter((item): item is Nugget => !!item).map(item => [item.id, item])).values()];
}
export function topicUnits(record: Topic, category: boolean, topics: Topic[], nuggets: Nugget[]) {
  const names = new Set([record.name, ...(category ? topics.filter(t => t.categoryId === record.id).map(t => t.name) : [])].map(normalize));
  return nuggets.filter(n => names.has(normalize(n.topic || '')));
}
export function challengeUnits(challenge: string, nuggets: Nugget[]) {
  return nuggets.filter(n => n.challenges?.some(value => normalize(value) === normalize(challenge)));
}
export function relatedChallenges(challenge: string, nuggets: Nugget[]) {
  const count = new Map<string, number>();
  for (const item of challengeUnits(challenge, nuggets)) for (const related of new Set(item.challenges || [])) {
    if (normalize(related) !== normalize(challenge)) count.set(related, (count.get(related) || 0) + 1);
  }
  return [...count].sort((a,b) => b[1] - a[1] || a[0].localeCompare(b[0])).slice(0,6).map(([name]) => name);
}
export function durationSeconds(value?: string) {
  const text = (value || '').trim().toLowerCase();
  if (/^\d+:\d{2}(?::\d{2})?$/.test(text)) {
    const parts = text.split(':').map(Number);
    if (parts.slice(1).some(n => n >= 60)) return null;
    return parts.reduce((total,n) => total*60+n,0);
  }
  const minutes = /^(\d+(?:\.\d+)?)\s*(?:min(?:ute)?s?|m)(?:\s+(\d+)\s*(?:sec(?:ond)?s?|s))?$/.exec(text);
  return minutes ? Number(minutes[1])*60+Number(minutes[2] || 0) : null;
}
export function totalDuration(items: Nugget[]) {
  const durations = items.map(n => durationSeconds(n.duration));
  return items.length && durations.every(n => n !== null) ? Math.ceil(durations.reduce<number>((sum,n)=>sum+(n || 0),0)/60) + ' min total' : '';
}
export const challengeDescriptions: Record<string,string> = {
 'Starting a Business': 'Build on a strong foundation with biblical wisdom for planning, stewardship, launch and sustainable growth.',
 'Money & Cashflow Problems': 'Explore biblical blueprints for strategic prudence, debt management and navigating capital struggles.',
 'Managing Difficult People': 'Explore biblical principles for accountability, communication, boundaries, delegation and healthier working relationships.',
 'Strategic Decision Making': 'Approach important decisions with biblical wisdom for counsel, risk, preparation, timing and long-term thinking.',
 'Scaling & Growth Pressures': 'Discover principles for delegation, structure, stewardship and sustainable expansion.',
 'Leadership Burnout': 'Explore biblical wisdom for sustainable leadership, rest, delegation and resilience.',
};
