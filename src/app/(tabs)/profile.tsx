import Constants from 'expo-constants';
import { router } from 'expo-router';
import { useState } from 'react';

import { Avatar, Button, Card, Divider, Field, ListItem, Row, Screen, SectionTitle, Segmented, Spacer, Text, confirmAsync, notify } from '@/components/ui';
import { api } from '@/lib/api';
import { APP_NAME } from '@/lib/config';
import { errorMessage } from '@/lib/errors';
import { supabase } from '@/lib/supabase';
import { useAuth } from '@/providers/auth';
import { useAppData, useRefresh } from '@/providers/data';
import { useTheme, type ThemeMode } from '@/providers/theme';

export default function Profile() {
  const { session } = useAuth();
  const { colors, mode, setMode } = useTheme();
  const { data } = useAppData();
  const refresh = useRefresh();
  const uid = session?.user.id;
  const profile = data.profiles.find((p) => p.id === uid);
  const [name, setName] = useState(profile?.display_name ?? '');
  const [savingName, setSavingName] = useState(false);
  const [password, setPassword] = useState('');
  const [savingPw, setSavingPw] = useState(false);

  const [synced, setSynced] = useState(profile?.display_name);
  if (synced !== profile?.display_name) {
    setSynced(profile?.display_name);
    setName(profile?.display_name ?? '');
  }

  const saveName = async () => {
    if (!uid) return;
    setSavingName(true);
    try {
      await api.updateProfileName(uid, name);
      // atualiza também o nome nas contas ativas onde participa
      const mine = data.members.filter((m) => m.user_id === uid && !m.removed_at && !data.groups.find((g) => g.id === m.group_id)?.archived_at);
      await Promise.all(mine.map((m) => api.updateMember(m.id, name.trim()).catch(() => {})));
      await refresh();
      notify('Nome atualizado');
    } catch (e) {
      notify('Erro', errorMessage(e));
    } finally {
      setSavingName(false);
    }
  };

  const changePassword = async () => {
    if (password.length < 8) return notify('Palavra-passe curta', 'Usa pelo menos 8 caracteres.');
    setSavingPw(true);
    const { error } = await supabase.auth.updateUser({ password });
    setSavingPw(false);
    if (error) return notify('Erro', errorMessage(error));
    setPassword('');
    notify('Palavra-passe alterada');
  };

  const signOut = async () => {
    if (await confirmAsync('Terminar sessão?', 'Podes voltar a entrar a qualquer momento.', 'Sair')) await supabase.auth.signOut();
  };

  const archived = data.groups.filter((g) => g.archived_at).length;

  return (
    <Screen title="Perfil">
      <Card>
        <Row>
          <Avatar name={profile?.display_name || session?.user.email || '?'} seed={uid} size={56} />
          <Text variant="h2" style={{ flex: 1 }} numberOfLines={1}>
            {profile?.display_name || 'Sem nome'}
          </Text>
        </Row>
        <Text muted style={{ marginTop: 8 }}>
          {session?.user.email}
        </Text>
      </Card>

      <SectionTitle>O teu nome</SectionTitle>
      <Field value={name} onChangeText={setName} maxLength={60} placeholder="Como te chamam" />
      <Button title="Guardar nome" small variant="secondary" disabled={!name.trim() || name.trim() === profile?.display_name} loading={savingName} onPress={saveName} />

      <SectionTitle>Aparência</SectionTitle>
      <Segmented<ThemeMode>
        value={mode}
        onChange={setMode}
        options={[
          { value: 'system', label: 'Automático' },
          { value: 'light', label: 'Claro' },
          { value: 'dark', label: 'Escuro' },
        ]}
      />

      <SectionTitle>Atalhos</SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        <ListItem title="Todas as despesas" subtitle="Pesquisar, filtrar e ordenar" onPress={() => router.push('/history')} />
        <Divider />
        <ListItem title="Contas arquivadas" subtitle={`${archived} ${archived === 1 ? 'conta' : 'contas'}`} onPress={() => router.push('/groups')} />
      </Card>

      <SectionTitle>Segurança</SectionTitle>
      <Field value={password} onChangeText={setPassword} secureTextEntry placeholder="Nova palavra-passe" autoComplete="new-password" />
      <Button title="Alterar palavra-passe" small variant="secondary" disabled={!password} loading={savingPw} onPress={changePassword} />

      <Spacer h={28} />
      <Button title="Terminar sessão" icon="log-out-outline" variant="danger" onPress={signOut} />
      <Spacer h={16} />
      <Text variant="caption" center color={colors.faint}>
        {`${APP_NAME} · versão ${Constants.expoConfig?.version ?? '1.0.0'}`}
      </Text>
    </Screen>
  );
}
