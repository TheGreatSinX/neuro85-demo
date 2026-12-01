const DEFAULT_CANARY_TOKEN_PATH =
  '//canarytokens.com/images/feedback/articles/80ol847fcuphze1ni1bnwley2/post.jsp';

const DEFAULT_ALLOWED_HOSTS = [
  'webdev-cybernetics.workers.dev',
  '*.webdev-cybernetics.workers.dev',
  'ais-dev-ujo7cuudjbntxbcle4ky7j-54199208035.asia-southeast1.run.app',
  'ais-pre-ujo7cuudjbntxbcle4ky7j-54199208035.asia-southeast1.run.app',
  'localhost',
  '127.0.0.1',
];

export function runClonedSiteCanaryCheck(): void {
  if (typeof window === 'undefined') return;

  const host = window.location.hostname.toLowerCase();
  if (!host) return;

  const envAllowedRaw = (import.meta.env.VITE_CANARY_ALLOWED_HOSTS || '').trim();
  const extraAllowed = envAllowedRaw
    ? envAllowedRaw
        .split(',')
        .map((h: string) => h.trim().toLowerCase())
        .filter(Boolean)
    : [];

  const allowedHosts = [...DEFAULT_ALLOWED_HOSTS, ...extraAllowed];

  const isAllowed = allowedHosts.some(
    (allowed: string) =>
      host === allowed || (allowed.startsWith('*.') && host.endsWith(allowed.slice(1)))
  );

  if (isAllowed) return;

  const envUrl = (import.meta.env.VITE_CANARY_CLONED_TOKEN_URL || '').trim();
  const protocol = window.location.protocol.startsWith('http')
    ? window.location.protocol
    : 'https:';
  const baseBeaconUrl = envUrl || `${protocol}${DEFAULT_CANARY_TOKEN_PATH}`;

  try {
    const parsed = new URL(baseBeaconUrl);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return;
  } catch {
    return;
  }

  const separator = baseBeaconUrl.includes('?') ? '&' : '?';
  const beacon = new Image();
  beacon.src = `${baseBeaconUrl}${separator}l=${encodeURIComponent(window.location.href)}&r=${encodeURIComponent(document.referrer)}`;
}
