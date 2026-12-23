import { useState } from 'react';

import { Button, Field, Screen, Spacer, Text, notify } from '@/components/ui';
import { errorMessage } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth';
import { useI18n } from '@/providers/i18n';

export default function ResetPassword() {
  const { clearRecovering } = useAuth();
  const { t } = useI18n();
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (password.length < 8) return setError(t('auth.passwordMin'));
    setLoading(true);
    const { error: err } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (err) return setError(errorMessage(err));
    notify(t('auth.passwordChanged'), t('auth.passwordChangedText'));
    clearRecovering();
  };

  return (
    <Screen>
      <Spacer h={8} />
      <Text muted>{t('auth.newPasswordText')}</Text>
      <Spacer />
      <Field label={t('auth.newPassword')} value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" error={error} />
      <Button title={t('common.save')} onPress={submit} loading={loading} disabled={!password} />
    </Screen>
  );
}
