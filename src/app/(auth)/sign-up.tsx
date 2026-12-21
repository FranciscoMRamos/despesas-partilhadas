import { router } from 'expo-router';
import { useState } from 'react';

import { Button, Card, Field, Screen, Spacer, Text } from '@/components/ui';
import { WEB_URL } from '@/lib/config';
import { errorMessage } from '@/lib/errors';
import { supabase } from '@/lib/supabase';

export default function SignUp() {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [sent, setSent] = useState(false);

  const submit = async () => {
    setError(null);
    if (password.length < 8) return setError('A palavra-passe deve ter pelo menos 8 caracteres.');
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
          <Text variant="h2">Confirma o teu email</Text>
          <Spacer h={8} />
          <Text muted>{`Enviámos um link para ${email.trim()}. Abre-o para ativar a conta e depois volta aqui para entrar.`}</Text>
          <Spacer />
          <Button title="Voltar a entrar" onPress={() => router.replace('/sign-in')} />
        </Card>
      </Screen>
    );

  return (
    <Screen>
      <Spacer h={8} />
      <Text muted>Cria a tua conta para partilhar despesas com a família e amigos.</Text>
      <Spacer />
      <Field label="O teu nome" value={name} onChangeText={setName} placeholder="Ex.: Francisco" autoComplete="name" />
      <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="nome@exemplo.pt" />
      <Field label="Palavra-passe" value={password} onChangeText={setPassword} secureTextEntry autoComplete="new-password" placeholder="Mínimo 8 caracteres" error={error} />
      <Button title="Criar conta" onPress={submit} loading={loading} disabled={!name.trim() || !email || !password} />
    </Screen>
  );
}
