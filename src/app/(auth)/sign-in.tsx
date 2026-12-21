import Ionicons from '@expo/vector-icons/Ionicons';
import { Link, router } from 'expo-router';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, View } from 'react-native';

import { Button, Field, Screen, Spacer, Text } from '@/components/ui';
import { APP_NAME } from '@/lib/config';
import { errorMessage } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { useTheme } from '@/providers/theme';

export default function SignIn() {
  const { colors } = useTheme();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const submit = async () => {
    setError(null);
    setLoading(true);
    const { error: err } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
    setLoading(false);
    if (err) setError(errorMessage(err));
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <Screen>
        <View style={{ flex: 1, justifyContent: 'center', maxWidth: 420, width: '100%', alignSelf: 'center', paddingVertical: 40 }}>
          <View style={{ alignItems: 'center', marginBottom: 32 }}>
            <View style={{ width: 72, height: 72, borderRadius: 24, backgroundColor: colors.primary, alignItems: 'center', justifyContent: 'center', marginBottom: 16 }}>
              <Ionicons name="people" size={36} color={colors.onPrimary} />
            </View>
            <Text variant="title">{APP_NAME}</Text>
            <Text muted center style={{ marginTop: 6 }}>
              Despesas em conjunto, contas sempre certas.
            </Text>
          </View>
          <Field label="Email" value={email} onChangeText={setEmail} autoCapitalize="none" keyboardType="email-address" autoComplete="email" placeholder="nome@exemplo.pt" />
          <Field label="Palavra-passe" value={password} onChangeText={setPassword} secureTextEntry autoComplete="password" placeholder="••••••••" onSubmitEditing={submit} error={error} />
          <Button title="Entrar" onPress={submit} loading={loading} disabled={!email || !password} />
          <Spacer h={14} />
          <Link href="/forgot-password" style={{ alignSelf: 'center' }}>
            <Text color={colors.primary}>Esqueci-me da palavra-passe</Text>
          </Link>
          <Spacer h={28} />
          <Text muted center>
            Ainda não tens conta?
          </Text>
          <Spacer h={8} />
          <Button title="Criar conta" variant="secondary" onPress={() => router.push('/sign-up')} />
        </View>
      </Screen>
    </KeyboardAvoidingView>
  );
}
