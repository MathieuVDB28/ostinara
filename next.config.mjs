import withPWA from 'next-pwa';
import createNextIntlPlugin from 'next-intl/plugin';

// La configuration des langues : src/i18n/request.ts
const withNextIntl = createNextIntlPlugin('./src/i18n/request.ts');

/** @type {import('next').NextConfig} */
const nextConfig = {
  turbopack: {},
  experimental: {
    serverActions: {
      bodySizeLimit: "200mb",
    },
    // Cache client-side navigation: pages are reused without a server round-trip
    // for up to 30s (dynamic) or 5min (static) after the first visit
    staleTimes: {
      dynamic: 30,
      static: 300,
    },
  },
  // Les polices portent une empreinte dans leur nom (src/app/fonts.css).
  async headers() {
    return [
      {
        source: "/fonts/:file*.woff2",
        headers: [{ key: "Cache-Control", value: "public, max-age=31536000, immutable" }],
      },
    ];
  },
  images: {
    remotePatterns: [
      {
        protocol: "https",
        hostname: "*.supabase.co",
      },
      // Pochettes et photos du catalogue (Deezer)
      {
        protocol: "https",
        hostname: "*.dzcdn.net",
      },
      // Pochettes enregistrees du temps de Spotify, tant qu'il en reste
      {
        protocol: "https",
        hostname: "i.scdn.co",
      },
    ],
  },
};

export default withNextIntl(withPWA({
  dest: 'public',
  register: true,
  skipWaiting: true,
  disable: process.env.NODE_ENV === 'development', // Disable in dev, enable in production
  importScripts: ['/sw-push-handler.js', '/sw-offline.js'],
  // « / » redirige vers /accueil : next-pwa en gardait une copie vide, et l'app
  // s'ouvrait sur une page blanche sans reseau. public/sw-offline.js s'en charge.
  cacheStartUrl: false,
  dynamicStartUrl: false,
  // Le moteur PDF (1,3 Mo) ne sert qu'aux partitions : mis en cache au premier
  // usage (regle pdf-worker), pas a l'installation de l'app.
  buildExcludes: [/app-build-manifest\.json$/, /pdf\.worker.*\.mjs$/],
  // Les videos (public/videos) ne partent pas dans le precache : plusieurs
  // Mo telecharges a l'installation du service worker, pour rien.
  publicExcludes: ['!robots.txt', '!sitemap.xml', '!videos/**/*', '!fonts/*.txt'],
  /*
   * Le repli hors ligne.
   *
   * L'app etait installable et se declarait PWA, mais aucune regle ne
   * couvrait les navigations : une page demandee sans reseau tombait sur
   * l'erreur du navigateur. /offline est pre-rendue au build, donc mise
   * en cache a l'installation du service worker — elle lit ensuite la
   * bibliotheque et le journal depuis IndexedDB.
   */
  fallbacks: {
    document: '/offline',
  },
  runtimeCaching: [
    {
      /*
       * Le mode scene, en reseau d'abord ; les autres pages passent par
       * public/sw-offline.js, qui ouvre la version hors ligne.
       *
       * Trois secondes d'attente maximum : au sous-sol, une requete qui
       * n'aboutit pas met une minute a expirer, et l'app reste blanche
       * tout ce temps alors que la reponse est deja en cache.
       */
      urlPattern: ({ request, url }) => request.mode === 'navigate' && url.pathname.startsWith('/scene/'),
      handler: 'NetworkFirst',
      options: {
        cacheName: 'pages',
        networkTimeoutSeconds: 3,
        expiration: {
          maxEntries: 50,
          maxAgeSeconds: 60 * 60 * 24 * 7, // 7 jours
        },
        cacheableResponse: {
          statuses: [200],
        },
      },
    },
    {
      /*
       * L'instantane hors ligne : bibliotheque + journal, en une reponse.
       *
       * La copie en cache sert de secours immediat pendant que le reseau
       * repond — et de seule source quand il ne repond pas.
       */
      urlPattern: /\/api\/offline\/snapshot$/i,
      handler: 'NetworkFirst',
      options: {
        cacheName: 'offline-snapshot',
        networkTimeoutSeconds: 5,
        expiration: {
          maxEntries: 1,
          maxAgeSeconds: 60 * 60 * 24 * 30, // 30 jours : mieux vaut vieux que rien
        },
        cacheableResponse: {
          statuses: [200],
        },
      },
    },
    {
      /*
       * Les pochettes servies par Supabase Storage.
       *
       * La regle `supabase-api` ci-dessous les couvrait avec un TTL de
       * cinq minutes : une bibliotheque consultee hors ligne s'affichait
       * sans aucune pochette des le lendemain. Les fichiers du Storage
       * sont immuables, ils meritent leur propre regle.
       */
      urlPattern: /^https:\/\/.*\.supabase\.co\/storage\/v1\/object\/public\/.*/i,
      handler: 'CacheFirst',
      options: {
        cacheName: 'supabase-storage',
        expiration: {
          maxEntries: 300,
          maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
        },
        cacheableResponse: {
          statuses: [0, 200],
        },
      },
    },
    {
      /*
       * Les fichiers des covers, par liens signes (bucket prive) : chaque
       * lien porte un jeton qui expire, et une video ne tient pas dans le
       * cache de l'API. Toujours le reseau.
       */
      urlPattern: /^https:\/\/.*\.supabase\.co\/storage\/v1\/object\/sign\/.*/i,
      handler: 'NetworkOnly',
      // next-pwa ecrit options.precacheFallback sur chaque regle (page
      // /offline) : sans `options`, le build plante.
      options: {
        cacheName: 'cover-media',
      },
    },
    {
      urlPattern: /^https:\/\/.*\.supabase\.co\/.*/i,
      handler: 'NetworkFirst',
      options: {
        cacheName: 'supabase-api',
        networkTimeoutSeconds: 10,
        expiration: {
          maxEntries: 100,
          maxAgeSeconds: 60 * 5, // 5 minutes
        },
        cacheableResponse: {
          statuses: [0, 200],
        },
      },
    },
    {
      urlPattern: /^https:\/\/([a-z0-9-]+\.dzcdn\.net|i\.scdn\.co)\/.*/i,
      handler: 'CacheFirst',
      options: {
        cacheName: 'catalog-images',
        expiration: {
          maxEntries: 200,
          maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
        },
        cacheableResponse: {
          statuses: [0, 200],
        },
      },
    },
    {
      urlPattern: /^https:\/\/fonts\.(?:gstatic|googleapis)\.com\/.*/i,
      handler: 'CacheFirst',
      options: {
        cacheName: 'google-fonts',
        expiration: {
          maxEntries: 10,
          maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
        },
      },
    },
    {
      /*
       * Les JS et CSS des versions precedentes, mis de cote par
       * public/sw-offline.js : ceux de la version en cours sont dans le
       * precache, qui repond avant cette regle.
       */
      urlPattern: ({ url }) =>
        url.origin === self.location.origin &&
        url.pathname.startsWith('/_next/static/') &&
        !url.pathname.includes('pdf.worker'),
      handler: 'CacheFirst',
      options: {
        cacheName: 'previous-builds',
        cacheableResponse: {
          statuses: [200],
        },
      },
    },
    {
      urlPattern: /\.(?:eot|otf|ttc|ttf|woff|woff2|font\.css)$/i,
      handler: 'StaleWhileRevalidate',
      options: {
        cacheName: 'static-font-assets',
        expiration: {
          maxEntries: 10,
          maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
        },
      },
    },
    {
      urlPattern: /\.(?:jpg|jpeg|gif|png|svg|ico|webp)$/i,
      handler: 'StaleWhileRevalidate',
      options: {
        cacheName: 'static-image-assets',
        expiration: {
          maxEntries: 100,
          maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
        },
      },
    },
    {
      urlPattern: /\/_next\/image\?url=.+$/i,
      handler: 'StaleWhileRevalidate',
      options: {
        cacheName: 'next-image',
        expiration: {
          maxEntries: 100,
          maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
        },
      },
    },
    {
      // Nom avec empreinte : le contenu ne change jamais pour une meme adresse.
      urlPattern: /\/pdf\.worker[^/]*\.mjs$/i,
      handler: 'CacheFirst',
      options: {
        cacheName: 'pdf-worker',
        expiration: {
          maxEntries: 2,
          maxAgeSeconds: 60 * 60 * 24 * 365, // 1 year
        },
        cacheableResponse: {
          statuses: [200],
        },
      },
    },
    {
      urlPattern: /\.(?:js)$/i,
      handler: 'StaleWhileRevalidate',
      options: {
        cacheName: 'static-js-assets',
        expiration: {
          maxEntries: 50,
          maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
        },
      },
    },
    {
      urlPattern: /\.(?:css|less)$/i,
      handler: 'StaleWhileRevalidate',
      options: {
        cacheName: 'static-style-assets',
        expiration: {
          maxEntries: 50,
          maxAgeSeconds: 60 * 60 * 24 * 30, // 30 days
        },
      },
    },
  ],
})(nextConfig));
