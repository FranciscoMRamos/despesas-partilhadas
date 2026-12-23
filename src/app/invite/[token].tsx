import AsyncStorage from '@react-native-async-storage/async-storage';
import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';

import { InstallAndroid } from '@/components/install-android';
import { Avatar, Button, Card, EmptyState, IconCircle, ListItem, Loading, Screen, SectionTitle, Spacer, Text } from '@/components/ui';
import { api } from '@/lib/api';
import { PENDING_INVITE_KEY } from '@/lib/config';
import { errorMessage } from '@/lib/errors';
import { useAuth } from '@/providers/auth';
import { useRefresh } from '@/providers/data';
import { useI18n } from '@/providers/i18n';
import { useTheme } from '@/providers/theme';

export default function Invite() {
  const { token } = useLocalSearchParams<{ token: string }>();
  const { session } = useAuth();
  const { colors } = useTheme();
  const { t } = useI18n();
  const refresh = useRefresh();
  const [choice, setChoice] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // sem sessão: guarda o convite para continuar depois de entrar
  useEffect(() => {
    if (!session && token) AsyncStorage.setItem(PENDING_INVITE_KEY, token).catch(() => {});
  }, [session, token]);

  const preview = useQuery({ queryKey: ['invite', token], queryFn: () => api.getInvite(token!), enabled: !!session && !!token });


  if (!session)
    return (
      <Screen>
        <Card style={{ marginTop: 16 }}>
          <EmptyState
            icon="mail-open-outline"
            title={t('inv.invited')}
            text={t('inv.invitedText')}
            action={
              <>
                <Button title={t('auth.signUp')} onPress={() => router.replace('/sign-up')} style={{ alignSelf: 'stretch' }} />
                <Button title={t('inv.haveAccount')} variant="secondary" onPress={() => router.replace('/sign-in')} style={{ alignSelf: 'stretch' }} />
              </>
            }
          />
        </Card>
        <InstallAndroid text={t('inv.androidFirst')} />
      </Screen>
    );

  if (preview.isLoading) return <Loading />;
  const p = preview.data;
  if (!p)
    return (
      <Screen>
        <EmptyState
          icon="close-circle-outline"
          title={t('inv.invalid')}
          text={t('inv.invalidText')}
          action={<Button title={t('inv.goHome')} onPress={() => router.replace('/')} />}
        />
        <InstallAndroid text={t('inv.androidAccepted')} />
      </Screen>
    );

  const join = async () => {
    setError(null);
    setJoining(true);
    try {
      const gid = await api.acceptInvite(token!, p.member_id ?? choice);
      await refresh();
      router.replace(`/group/${gid}`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setJoining(false);
    }
  };

  if (p.already_member)
    return (
      <Screen>
        <EmptyState
          icon="checkmark-circle-outline"
          title={t('inv.already', { name: p.group_name })}
          action={<Button title={t('inv.open')} onPress={() => router.replace(`/group/${p.group_id}`)} />}
        />
        <InstallAndroid text={t('inv.android')} />
      </Screen>
    );

  return (
    <Screen>
      <Card style={{ alignItems: 'center', paddingVertical: 24 }}>
        <IconCircle icon={p.group_icon} color={p.group_color} size={64} />
        <Spacer h={12} />
        <Text variant="h2" center>
          {p.group_name}
        </Text>
        {p.invited_by && (
          <Text muted center style={{ marginTop: 4 }}>
            {t('inv.by', { name: p.invited_by })}
          </Text>
        )}
      </Card>

      {p.placeholders.length > 0 && !p.member_id && (
        <>
          <SectionTitle>{t('inv.who')}</SectionTitle>
          <Text variant="caption" muted style={{ marginBottom: 8 }}>
            {t('inv.whoText')}
          </Text>
          <Card style={{ paddingVertical: 4 }}>
            {p.placeholders.map((ph) => (
              <ListItem
                key={ph.id}
                left={<Avatar name={ph.name} seed={ph.id} size={32} />}
                title={ph.name}
                right={<Text color={choice === ph.id ? colors.primary : colors.faint}>{choice === ph.id ? '●' : '○'}</Text>}
                onPress={() => setChoice(choice === ph.id ? null : ph.id)}
              />
            ))}
            <ListItem title={t('inv.none')} right={<Text color={!choice ? colors.primary : colors.faint}>{!choice ? '●' : '○'}</Text>} onPress={() => setChoice(null)} />
          </Card>
        </>
      )}
      <Spacer h={20} />
      {error && (
        <Text color={colors.danger} style={{ marginBottom: 10 }}>
          {error}
        </Text>
      )}
      <Button title={t('inv.join')} icon="enter-outline" onPress={join} loading={joining} />
      <InstallAndroid text={t('inv.androidFirst')} />
    </Screen>
  );
}
