// Push notification handler for service worker
// This file is imported by the main service worker

// Handle push events
self.addEventListener('push', function (event) {
  console.log('Push event received:', event);

  if (!event.data) {
    console.log('Push event has no data');
    return;
  }

  try {
    const data = event.data.json();
    console.log('Push notification data:', data);

    const title = data.title || 'Ostinara';
    const options = {
      body: data.body || '',
      icon: data.icon || '/icons/android/android-launchericon-192-192.png',
      badge: data.badge || '/icons/android/android-launchericon-96-96.png',
      tag: data.tag || 'notification',
      renotify: data.renotify === true,
      data: data.data || {},
      vibrate: [200, 100, 200],
      requireInteraction: false,
    };

    // La page concernee est deja a l'ecran (le chat d'une jam) : la
    // notification s'affiche sans son ni vibration. Elle s'affiche quand
    // meme : un push sans notification peut couter l'abonnement (Safari).
    const quietPath = options.data.quietWhenVisible;
    event.waitUntil(
      (quietPath
        ? clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
            return clientList.some(function (client) {
              return client.visibilityState === 'visible' && new URL(client.url).pathname === quietPath;
            });
          })
        : Promise.resolve(false)
      ).then(function (quiet) {
        if (quiet) {
          options.silent = true;
          options.renotify = false;
          delete options.vibrate;
        }
        return self.registration.showNotification(title, options);
      })
    );
  } catch (error) {
    console.error('Error handling push event:', error);
  }
});

// Handle notification click events
self.addEventListener('notificationclick', function (event) {
  console.log('Notification clicked:', event);

  event.notification.close();

  const urlToOpen = event.notification.data?.url || '/feed';

  event.waitUntil(
    clients.matchAll({ type: 'window', includeUncontrolled: true }).then(function (clientList) {
      // If there's already a window open, focus it
      for (let i = 0; i < clientList.length; i++) {
        const client = clientList[i];
        if (client.url === urlToOpen && 'focus' in client) {
          return client.focus();
        }
      }

      // Otherwise, open a new window
      if (clients.openWindow) {
        return clients.openWindow(urlToOpen);
      }
    })
  );
});

console.log('Ostinara push notification handler loaded');
