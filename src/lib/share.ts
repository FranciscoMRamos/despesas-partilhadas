import * as Clipboard from 'expo-clipboard';
import { Linking, Platform, Share } from 'react-native';

import { notify } from '@/components/ui';
import { tr } from '@/i18n';

import { WEB_URL } from './config';

export const inviteUrl = (token: string) => `${WEB_URL}/invite/${token}`;

export function inviteMessage(groupName: string, token: string) {
  return tr('share.message', { group: groupName, url: inviteUrl(token) });
}

/** Abre a folha de partilha do telemóvel; na Web, partilha ou copia o link. */
export async function shareText(message: string, url?: string) {
  if (Platform.OS === 'web') {
    const nav = typeof navigator !== 'undefined' ? (navigator as Navigator & { share?: (d: object) => Promise<void> }) : undefined;
    if (nav?.share) {
      try {
        await nav.share({ text: message, url });
        return;
      } catch {
        /* cancelado — copia em alternativa */
      }
    }
    await Clipboard.setStringAsync(url ?? message);
    notify(tr('share.copied'), tr('share.copiedText'));
    return;
  }
  await Share.share({ message });
}

export async function openInviteEmail(email: string, groupName: string, token: string) {
  const subject = encodeURIComponent(tr('share.subject', { group: groupName }));
  const body = encodeURIComponent(tr('share.body', { group: groupName, email, url: inviteUrl(token) }));
  const url = `mailto:${email}?subject=${subject}&body=${body}`;
  try {
    await Linking.openURL(url);
  } catch {
    await Clipboard.setStringAsync(inviteUrl(token));
    notify(tr('share.copied'), tr('share.copiedNoEmail'));
  }
}
