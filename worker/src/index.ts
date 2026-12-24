type Release = { app: string; version: string; date: string; notes: string; pictures?: string[] };

interface Env {
  ASC_ISSUER_ID: string;
  ASC_KEY_ID: string;
  ASC_PRIVATE_KEY: string;
}

// todo connect red thread
// todo connect cod

const FEEDS = [
  { app: 'koi', name: 'Koi', url: 'https://update.koi.surf/changelog.json' },
  { app: 'mergemole', name: 'MergeMole', url: 'https://downloads.mergemole.app/changelog.json' },
  { app: 'urchin', name: 'Urchin', url: 'https://update.urchin.awln.dev/changelog.json' },
];

const STORE = [
  { app: 'kaboodle', id: '6756287217' },
  { app: 'chinese-grandpa', id: '6834966222' },
];

const LIVE = new Set(['READY_FOR_DISTRIBUTION', 'REPLACED_WITH_NEW_VERSION']);

const CACHE_SECONDS = 900;
const CACHE_SECONDS_PARTIAL = 60;

export default {
  async fetch(request, env, ctx): Promise<Response> {
    if (request.method !== 'GET') return new Response(null, { status: 405 });

    const key = new Request(new URL('/', request.url));
    const cached = await caches.default.match(key);
    if (cached) return cached;

    const auth = token(env);
    const results = await Promise.allSettled([...FEEDS.map(feed), ...STORE.map((app) => store(auth, app))]);

    const releases: Release[] = [];
    for (const result of results) {
      if (result.status === 'fulfilled') releases.push(...result.value);
      else console.error('changelog: a source failed:', result.reason);
    }
    releases.sort(newestFirst);

    const partial = results.some((r) => r.status === 'rejected');
    const response = Response.json(releases, {
      headers: {
        'Cache-Control': `public, max-age=${partial ? CACHE_SECONDS_PARTIAL : CACHE_SECONDS}`,
        'Access-Control-Allow-Origin': '*',
      },
    });
    ctx.waitUntil(caches.default.put(key, response.clone()));
    return response;
  },
} satisfies ExportedHandler<Env>;

async function feed({ app, name, url }: (typeof FEEDS)[number]): Promise<Release[]> {
  const list = await (await get(url)).json<(Omit<Release, 'app'> & { picture?: string })[]>();
  return list.map(({ version, date, notes, picture, pictures = [] }) => ({
    ...release(app, version, date, withoutTitle(notes, `${name} ${version}`)),
    pictures: [picture ?? [], pictures].flat().map((path) => new URL(path, url).href),
  }));
}

type Versions = {
  data: {
    attributes: { versionString: string; appVersionState: string; createdDate: string };
    relationships: { appStoreVersionLocalizations: { data: { id: string }[] } };
  }[];
  included?: { id: string; attributes: { locale: string; whatsNew: string | null } }[];
};

async function store(auth: Promise<string>, { app, id }: (typeof STORE)[number]): Promise<Release[]> {
  const url = `https://api.appstoreconnect.apple.com/v1/apps/${id}/appStoreVersions?limit=200&include=appStoreVersionLocalizations&fields[appStoreVersionLocalizations]=locale,whatsNew`;
  const versions = await (await get(url, { Authorization: `Bearer ${await auth}` })).json<Versions>();
  const localizations = new Map(versions.included?.map((l) => [l.id, l.attributes]));

  return versions.data
    .filter((v) => LIVE.has(v.attributes.appVersionState))
    .map((v) => {
      const locales = v.relationships.appStoreVersionLocalizations.data.map((l) => localizations.get(l.id));
      const english = locales.find((l) => l?.locale.startsWith('en')) ?? locales[0];
      return release(app, v.attributes.versionString, v.attributes.createdDate, english?.whatsNew ?? '');
    });
}

function release(app: string, version: string, date: string, notes: string): Release {
  return { app, version, date: date.slice(0, 10), notes: tidy(notes) };
}

function tidy(notes: string): string {
  return notes
    .split('\n')
    .map((line) => line.trim().replace(/^[•·]\s*/, '- '))
    .join('\n')
    .trim();
}

function withoutTitle(notes: string, title: string): string {
  const [first, ...rest] = notes.trim().split('\n');
  return first?.trim() === title ? rest.join('\n') : notes;
}

function newestFirst(a: Release, b: Release): number {
  return b.date.localeCompare(a.date) || b.version.localeCompare(a.version, 'en', { numeric: true });
}

async function get(url: string, headers?: Record<string, string>): Promise<Response> {
  const response = await fetch(url, { headers });
  if (!response.ok) throw new Error(`${url}: ${response.status}`);
  return response;
}

async function token(env: Env): Promise<string> {
  const der = Uint8Array.from(atob(env.ASC_PRIVATE_KEY.replace(/-----[^-]+-----|\s/g, '')), (c) => c.charCodeAt(0));
  const key = await crypto.subtle.importKey('pkcs8', der, { name: 'ECDSA', namedCurve: 'P-256' }, false, ['sign']);
  const now = Math.floor(Date.now() / 1000);
  const header = encode({ alg: 'ES256', kid: env.ASC_KEY_ID, typ: 'JWT' });
  const payload = encode({ iss: env.ASC_ISSUER_ID, iat: now, exp: now + 300, aud: 'appstoreconnect-v1' });
  const signature = await crypto.subtle.sign(
    { name: 'ECDSA', hash: 'SHA-256' },
    key,
    new TextEncoder().encode(`${header}.${payload}`),
  );
  return `${header}.${payload}.${base64url(new Uint8Array(signature))}`;
}

function encode(json: object): string {
  return base64url(new TextEncoder().encode(JSON.stringify(json)));
}

function base64url(bytes: Uint8Array): string {
  return btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');
}
