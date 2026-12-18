'use client';

import { usePathname } from 'next/navigation';
import { useShowInstallPrompt } from '@/lib/pwa-install';
import { InstallPrompt } from './install-prompt';
import { NotificationPrompt } from './notification-prompt';

/**
 * Un seul encart a la fois en tete de page. Sur l'Accueil, « Installe
 * Ostinara » passe avant « Activer les rappels ? » : sur iPhone, les
 * notifications n'existent de toute facon qu'une fois l'app installee.
 */
export function PwaPrompts() {
  const pathname = usePathname();
  const showInstall = useShowInstallPrompt();

  if (pathname === '/accueil' && showInstall) return <InstallPrompt />;
  return <NotificationPrompt />;
}
