// Le hors ligne que Workbox ne sait pas faire seul.
// Importe par le service worker principal (next.config.mjs), donc avant lui :
// ces ecouteurs passent les premiers.

/** Les fichiers des versions precedentes de l'app (meme nom dans next.config.mjs). */
const PREVIOUS_BUILDS = 'previous-builds';
const KEPT_AT = 'x-ostinara-kept-at';
/** Un jour de plus que les pages du cache `pages` : leurs fichiers leur survivent. */
const KEEP_MS = 8 * 24 * 60 * 60 * 1000;
const START_TIMEOUT_MS = 3000;

/*
 * Une page gardee demande les JS et CSS de la version qui l'a rendue. Une mise
 * en production les retire du precache : la page s'ouvrait alors sans style ni
 * bouton. On les met de cote avant que la nouvelle version prenne la main.
 */
async function keepPreviousBuild() {
  const names = (await caches.keys()).filter((name) => name.startsWith('workbox-precache'));
  const kept = await caches.open(PREVIOUS_BUILDS);
  const now = Date.now();

  for (const name of names) {
    const precache = await caches.open(name);
    const files = (await precache.keys()).filter((request) =>
      new URL(request.url).pathname.startsWith('/_next/static/')
    );
    await Promise.all(
      files.map(async (request) => {
        const response = await precache.match(request);
        if (!response) return;
        const url = new URL(request.url);
        const headers = new Headers(response.headers);
        headers.set(KEPT_AT, String(now));
        await kept.put(url.origin + url.pathname, new Response(await response.blob(), { headers }));
      })
    );
  }

  for (const request of await kept.keys()) {
    const response = await kept.match(request);
    const keptAt = Number(response?.headers.get(KEPT_AT) ?? 0);
    if (now - keptAt > KEEP_MS) await kept.delete(request);
  }
}

self.addEventListener('install', (event) => {
  // Un appareil plein ne doit pas empecher la mise a jour.
  event.waitUntil(
    keepPreviousBuild().catch((error) => console.error('Previous build not kept:', error))
  );
});

self.addEventListener('activate', (event) => {
  // L'ancienne copie de « / » : une page blanche.
  event.waitUntil(caches.delete('start-url'));
});

/*
 * L'app installee s'ouvre sur « / », qui renvoie vers /accueil. Une redirection
 * ne se garde pas en cache : sans reseau, on renvoie nous-memes vers la copie
 * de l'accueil, a defaut on montre la page hors ligne.
 */
async function openStart(request) {
  const network = fetch(request);
  const home = await (await caches.open('pages')).match('/accueil');
  try {
    if (!home) return await network;
    return await Promise.race([
      network,
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), START_TIMEOUT_MS)),
    ]);
  } catch {
    network.catch(() => undefined);
    if (home) return Response.redirect('/accueil', 302);
    return (await caches.match('/offline', { ignoreSearch: true })) ?? Response.error();
  }
}

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate' || event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || url.pathname !== '/') return;
  // Workbox ne doit pas repondre une seconde fois.
  event.stopImmediatePropagation();
  event.respondWith(openStart(event.request));
});
