const TRACKING_PARAMS = new Set(['fbclid', 'gclid', 'mc_cid', 'mc_eid', 'ref_src']);

export const DEFAULT_OPTIONS = { ignoreFragment: false, allowList: [] };

function hostMatches(host, domain) {
  return host === domain || host.endsWith('.' + domain);
}

// Returns a comparable key, or null when the URL must never be deduplicated.
export function urlKey(rawUrl, options = DEFAULT_OPTIONS) {
  let url;
  try {
    url = new URL(rawUrl);
  } catch {
    return null;
  }
  if (url.protocol !== 'http:' && url.protocol !== 'https:') return null;

  const host = url.hostname.toLowerCase().replace(/^www\./, '');
  if (host === 'localhost' || host === '127.0.0.1' || host === '[::1]') return null;
  const allowList = (options.allowList ?? []).map((d) => d.trim().toLowerCase().replace(/^www\./, '')).filter(Boolean);
  if (allowList.some((d) => hostMatches(host, d))) return null;

  const params = [...url.searchParams]
    .filter(([name]) => !name.toLowerCase().startsWith('utm_') && !TRACKING_PARAMS.has(name.toLowerCase()))
    .sort(([a, av], [b, bv]) => (a === b ? av.localeCompare(bv) : a.localeCompare(b)));
  const query = params.length ? '?' + new URLSearchParams(params).toString() : '';

  const path = url.pathname.length > 1 ? url.pathname.replace(/\/+$/, '') : '';
  const fragment = options.ignoreFragment || url.hash === '#' ? '' : url.hash;

  return host + (url.port ? ':' + url.port : '') + path + query + fragment;
}
