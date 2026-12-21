import * as Clipboard from 'expo-clipboard';
import { Linking, Platform, Share } from 'react-native';

import { notify } from '@/components/ui';

import { WEB_URL } from './config';

export const inviteUrl = (token: string) => `${WEB_URL}/invite/${token}`;

export function inviteMessage(groupName: string, token: string) {
  return `Junta-te à conta "${groupName}" para partilharmos despesas: ${inviteUrl(token)}`;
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
    notify('Link copiado', 'Cola-o numa mensagem (WhatsApp, SMS, email…) para enviares.');
    return;
  }
  await Share.share({ message });
}

export async function openInviteEmail(email: string, groupName: string, token: string) {
  const subject = encodeURIComponent(`Convite para a conta "${groupName}"`);
  const body = encodeURIComponent(
    `Olá!\n\nConvidei-te para a conta "${groupName}" na app Despesas Partilhadas, onde registamos e dividimos as nossas despesas.\n\nAbre este link para entrares (cria a tua conta com este email: ${email}):\n${inviteUrl(token)}\n\nAté já!`,
  );
  const url = `mailto:${email}?subject=${subject}&body=${body}`;
  try {
    await Linking.openURL(url);
  } catch {
    await Clipboard.setStringAsync(inviteUrl(token));
    notify('Link copiado', 'Não foi possível abrir o email. O link do convite foi copiado.');
  }
}
