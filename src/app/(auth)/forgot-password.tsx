import { useState } from 'react';

import { Button, Card, Field, Screen, Spacer, Text } from '@/components/ui';
import { WEB_URL } from '@/lib/config';
import { errorMessage } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/providers/i18n';

export default function ForgotPassword() {
  const { t } = useI18n();
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const submit = async () => {
    setError(null);
    setLoading(true);
    const { error: err } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: WEB_URL });
    setLoading(false);
    if (err) setError(errorMessage(err));
    else setSent(true);
  };

  return (
    <Screen>
      {sent ? (
        <Card style={{ marginTop: 16 }}>
          <Text variant="h3">{t('auth.checkEmail')}</Text>
          <Spacer h={6} />
          <Text muted>{t('auth.recoverSent')}</Text>
        </Card>
      ) : (
        <>
          <Spacer h={8} />
          <Text muted>{t('auth.recoverText')}</Text>
          <Spacer />
          <Field label={t('auth.email')} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" error={error} />
          <Button title={t('auth.sendLink')} onPress={submit} loading={loading} disabled={!email.includes('@')} />
        </>
      )}
    </Screen>
  );
}
