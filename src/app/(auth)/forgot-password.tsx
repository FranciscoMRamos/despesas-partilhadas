import { useState } from 'react';

import { Button, Card, Field, Screen, Spacer, Text } from '@/components/ui';
import { WEB_URL } from '@/lib/config';
import { errorMessage } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

export default function ForgotPassword() {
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
          <Text variant="h3">Verifica o teu email</Text>
          <Spacer h={6} />
          <Text muted>Se existir uma conta com este email, vais receber um link para definires uma nova palavra-passe.</Text>
        </Card>
      ) : (
        <>
          <Spacer h={8} />
          <Text muted>Indica o email da tua conta. Vamos enviar-te um link para criares uma nova palavra-passe.</Text>
          <Spacer />
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" error={error} />
          <Button title="Enviar link" onPress={submit} loading={loading} disabled={!email.includes('@')} />
        </>
      )}
    </Screen>
  );
}
