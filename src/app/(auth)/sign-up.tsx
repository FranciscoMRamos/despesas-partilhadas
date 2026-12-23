import { router } from 'expo-router';
import { useState } from 'react';

import { Button, Card, Field, Screen, Spacer, Text } from '@/components/ui';
import { WEB_URL } from '@/lib/config';
import { errorMessage } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { useI18n } from '@/providers/i18n';

export default function SignUp() {
  const { t } = useI18n();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const submit = async () => {
    setError(null);
    if (password.length < 8) return setError(t('auth.passwordMin'));
    setLoading(true);
    const { data, error: err } = await supabase.auth.signUp({
      email: email.trim(),
      password,
      options: { data: { display_name: name.trim() }, emailRedirectTo: WEB_URL },
    });
    setLoading(false);
    if (err) return setError(errorMessage(err));
    // se a confirmação por email estiver ativa, ainda não há sessão
    if (!data.session) setSent(true);
  };

  if (sent)
    return (
      <Screen>
        <Card style={{ marginTop: 24 }}>
          <Text variant="h2">{t('auth.confirmEmail')}</Text>
          <Spacer h={8} />
          <Text muted>{t('auth.confirmText', { email: email.trim() })}</Text>
          <Spacer />
          <Button title={t('auth.backToSignIn')} onPress={() => router.replace('/sign-in')} />
        </Card>
      </Screen>
    );

  return (
    <Screen>
      <Spacer h={8} />
      <Text muted>{t('auth.signUpText')}</Text>
      <Spacer />
      <Field label={t('auth.yourName')} value={name} onChangeText={setName} placeholder={t('auth.namePh')} autoComplete="name" />
      <Field label={t('auth.email')} value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder={t('auth.emailPh')} />
      <Field label={t('auth.password')} value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" placeholder={t('auth.passwordPh')} error={error} />
      <Button title={t('auth.signUp')} onPress={submit} loading={loading} disabled={!name.trim() || !email || !password} />
    </Screen>
  );
}
