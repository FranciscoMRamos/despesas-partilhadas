import { Linking, Platform } from 'react-native';

import { Button, Spacer, Text } from '@/components/ui';
import { ANDROID_INSTALL_URL } from '@/lib/config';
import { useI18n } from '@/providers/i18n';

const isIOS = () => typeof navigator !== 'undefined' && /iPhone|iPad|iPod/i.test(navigator.userAgent);

/** Botão para instalar a app Android. Só aparece na versão Web e nunca em iPhone/iPad. */
export function InstallAndroid({ text }: { text: string }) {
  const { t } = useI18n();
  if (Platform.OS !== 'web' || isIOS()) return null;
  return (
    <>
      <Spacer h={24} />
      <Text variant="caption" muted center style={{ marginBottom: 8 }}>
        {text}
      </Text>
      <Button title={t('inv.install')} icon="logo-android" variant="secondary" onPress={() => Linking.openURL(ANDROID_INSTALL_URL)} />
    </>
  );
}
