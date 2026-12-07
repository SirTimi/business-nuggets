const WEBSITE_URL = 'https://businessnuggets.com.ng';

// The web archive stores stable public cover references, not R2 credentials.
// Native clients can read the same image bytes directly from the configured API.
export function resolveImageUri(value: string | null | undefined, apiBase: string): string | undefined {
  const source = value?.trim();
  if (!source) return undefined;
  const api = apiBase.replace(/\/+$/, '');
  const webPath = source.replace(/^https?:\/\/(?:www\.)?businessnuggets\.com\.ng(?=\/)/i, '');
  const cover = /^\/api\/r2-image\?([^#]+)/.exec(webPath);
  if (cover) {
    const key = /(?:^|&)key=([^&]+)/.exec(cover[1])?.[1];
    if (!key) return undefined;
    try {
      return api + '/r2-images/cover?key=' + encodeURIComponent(decodeURIComponent(key.replace(/\+/g, ' ')));
    } catch {
      return undefined;
    }
  }
  if (/^\/r2-images\/cover\?/.test(source)) return api + source;
  if (/^https?:\/\//i.test(source)) return source;
  if (source.startsWith('//')) return 'https:' + source;
  return source.startsWith('/') ? WEBSITE_URL + source : undefined;
}
