import { useState } from 'react';

import { Button, Field, Screen, Spacer, Text, notify } from '@/components/ui';
import { errorMessage } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth';

export default function ResetPassword() {
  const { clearRecovering } = useAuth();
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    if (password.length < 8) return setError('A palavra-passe deve ter pelo menos 8 caracteres.');
    setLoading(true);
    const { error: err } = await supabase.auth.updateUser({ password });
    setLoading(false);
    if (err) return setError(errorMessage(err));
    notify('Palavra-passe alterada', 'Já podes usar a nova palavra-passe.');
    clearRecovering();
  };

  return (
    <Screen>
      <Spacer h={8} />
      <Text muted>Escolhe uma nova palavra-passe para a tua conta.</Text>
      <Spacer />
      <Field label="Nova palavra-passe" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" error={error} />
      <Button title="Guardar" onPress={submit} loading={loading} disabled={!password} />
    </Screen>
  );
}
