// Le hors ligne que Workbox ne sait pas faire seul.
// Importe par le service worker principal (next.config.mjs), donc avant lui :
// ces ecouteurs passent les premiers.

/** Les fichiers des versions precedentes de l'app (meme nom dans next.config.mjs). */
const PREVIOUS_BUILDS = 'previous-builds';
const KEPT_AT = 'x-ostinara-kept-at';
/** Un jour de plus que les pages du cache `pages` : leurs fichiers leur survivent. */
const KEEP_MS = 8 * 24 * 60 * 60 * 1000;
/** Large : une page lente vaut mieux qu'une copie. */
const PAGE_TIMEOUT_MS = 8000;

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
 * Sans reseau, toute page ouvre la version hors ligne (/offline), qui choisit
 * l'ecran d'apres l'adresse. Un reseau qui ne repond pas compte comme absent,
 * mais seulement si cet appareil a une copie a montrer : un visiteur sans
 * compte attend, comme partout.
 */
async function openPage(request) {
  const network = fetch(request);
  const hasCopy = Boolean(await (await caches.open('offline-snapshot')).match('/api/offline/snapshot'));
  try {
    if (!hasCopy) return await network;
    return await Promise.race([
      network,
      new Promise((_, reject) => setTimeout(() => reject(new Error('timeout')), PAGE_TIMEOUT_MS)),
    ]);
  } catch {
    network.catch(() => undefined);
    return (await caches.match('/offline', { ignoreSearch: true })) ?? Response.error();
  }
}

/** Restent a Workbox ou au navigateur : la page hors ligne, la scene, les fichiers de l'API. */
const NOT_PAGES = /^\/(offline$|scene\/|api\/|auth\/|_next\/)/;

self.addEventListener('fetch', (event) => {
  if (event.request.mode !== 'navigate' || event.request.method !== 'GET') return;
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin || NOT_PAGES.test(url.pathname)) return;
  // Workbox ne doit pas repondre une seconde fois.
  event.stopImmediatePropagation();
  event.respondWith(openPage(event.request));
});
