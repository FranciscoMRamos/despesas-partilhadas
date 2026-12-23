import Ionicons from '@expo/vector-icons/Ionicons';
import { useLocalSearchParams } from 'expo-router';
import { useRef, useState } from 'react';
import { View } from 'react-native';

import {
  Avatar,
  Button,
  Card,
  Divider,
  EmptyState,
  IconButton,
  ListItem,
  Loading,
  Money,
  Row,
  Screen,
  SectionTitle,
  Text,
  confirmAsync,
  notify,
} from '@/components/ui';
import { api, newClientKey } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import type { Transfer } from '@/lib/settle';
import { useGroupView, useRefresh } from '@/providers/data';
import { useI18n } from '@/providers/i18n';
import { useTheme } from '@/providers/theme';

export default function Settle() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const { t, formatMoney, formatDateLabel } = useI18n();
  const { view, ready } = useGroupView(id);
  const refresh = useRefresh();
  const [busy, setBusy] = useState<string | null>(null);
  // uma chave por transferência: tocar duas vezes nunca regista dois pagamentos
  const keys = useRef(new Map<string, string>());

  if (!ready) return <Loading />;
  if (!view) return <Screen><EmptyState icon="alert-circle-outline" title={t('group.notFound')} /></Screen>;

  const name = (mid: string) => {
    const m = view.memberById.get(mid);
    return m ? (m.id === view.me?.id ? t('common.you', { name: m.display_name }) : m.display_name) : '—';
  };
  const creditors = view.activeMembers.filter((m) => (view.balances.get(m.id) ?? 0) > 0);
  const debtors = view.activeMembers.filter((m) => (view.balances.get(m.id) ?? 0) < 0);
  const archived = !!view.group.archived_at;

  const markPaid = async (tf: Transfer) => {
    const tk = `${tf.from}|${tf.to}|${tf.amountCents}`;
    const ok = await confirmAsync(
      t('settle.markPaidQ'),
      t('settle.markPaidText', { from: name(tf.from), to: name(tf.to), amount: formatMoney(tf.amountCents) }),
      t('settle.markPaid'),
    );
    if (!ok) return;
    if (!keys.current.has(tk)) keys.current.set(tk, newClientKey());
    setBusy(tk);
    try {
      await api.recordSettlement({ groupId: view.group.id, from: tf.from, to: tf.to, amountCents: tf.amountCents, clientKey: keys.current.get(tk)! });
      keys.current.delete(tk);
      await refresh();
    } catch (e) {
      notify(t('settle.failed'), errorMessage(e));
      await refresh();
    } finally {
      setBusy(null);
    }
  };

  const undo = async (sid: string, label: string) => {
    const ok = await confirmAsync(t('settle.undoQ'), `${label}\n\n${t('settle.undoText')}`, t('settle.undo'), true);
    if (!ok) return;
    try {
      await api.deleteSettlement(sid);
      await refresh();
    } catch (e) {
      notify(t('common.error'), errorMessage(e));
    }
  };

  return (
    <Screen>
      <SectionTitle>{t('settle.recommended')}</SectionTitle>
      {view.transfers.length === 0 ? (
        <Card>
          <EmptyState icon="checkmark-circle-outline" title={t('settle.doneTitle')} text={t('settle.doneText')} />
        </Card>
      ) : (
        <>
          <Text variant="caption" muted style={{ marginBottom: 10 }}>
            {t('settle.count', { n: view.transfers.length })}
          </Text>
          {view.transfers.map((tf) => {
            const tk = `${tf.from}|${tf.to}|${tf.amountCents}`;
            return (
              <Card key={tk} style={{ marginBottom: 10 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <View style={{ alignItems: 'center', width: 90 }}>
                    <Avatar name={view.memberById.get(tf.from)?.display_name ?? '?'} seed={tf.from} size={40} />
                    <Text variant="caption" numberOfLines={1} style={{ marginTop: 4 }}>
                      {name(tf.from)}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'center', flex: 1 }}>
                    <Money cents={tf.amountCents} variant="h2" />
                    <Row gap={2}>
                      <View style={{ height: 2, width: 40, backgroundColor: colors.border }} />
                      <Ionicons name="arrow-forward" size={16} color={colors.muted} />
                    </Row>
                    <Text variant="caption" muted>
                      {t('settle.paysTo')}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'center', width: 90 }}>
                    <Avatar name={view.memberById.get(tf.to)?.display_name ?? '?'} seed={tf.to} size={40} />
                    <Text variant="caption" numberOfLines={1} style={{ marginTop: 4 }}>
                      {name(tf.to)}
                    </Text>
                  </View>
                </Row>
                {!archived && (
                  <Button title={t('settle.markPaid')} icon="checkmark" small variant="secondary" style={{ marginTop: 14 }} loading={busy === tk} disabled={!!busy} onPress={() => markPaid(tf)} />
                )}
              </Card>
            );
          })}
        </>
      )}

      {creditors.length > 0 && (
        <>
          <SectionTitle>{t('settle.creditors')}</SectionTitle>
          <Card style={{ paddingVertical: 4 }}>
            {creditors.map((m, i) => (
              <View key={m.id}>
                {i > 0 && <Divider />}
                <ListItem left={<Avatar name={m.display_name} seed={m.id} size={32} />} title={name(m.id)} right={<Money cents={view.balances.get(m.id) ?? 0} colored signed />} />
              </View>
            ))}
          </Card>
        </>
      )}
      {debtors.length > 0 && (
        <>
          <SectionTitle>{t('settle.debtors')}</SectionTitle>
          <Card style={{ paddingVertical: 4 }}>
            {debtors.map((m, i) => (
              <View key={m.id}>
                {i > 0 && <Divider />}
                <ListItem left={<Avatar name={m.display_name} seed={m.id} size={32} />} title={name(m.id)} right={<Money cents={view.balances.get(m.id) ?? 0} colored />} />
              </View>
            ))}
          </Card>
        </>
      )}

      <SectionTitle>{t('settle.history')}</SectionTitle>
      {view.settlements.length === 0 ? (
        <Text muted>{t('settle.noHistory')}</Text>
      ) : (
        <Card style={{ paddingVertical: 4 }}>
          {view.settlements.map((s, i) => {
            const label = `${name(s.from_member)} → ${name(s.to_member)} · ${formatMoney(s.amount_cents)}`;
            return (
              <View key={s.id}>
                {i > 0 && <Divider />}
                <ListItem
                  title={`${name(s.from_member)} → ${name(s.to_member)}`}
                  subtitle={formatDateLabel(s.settled_on)}
                  right={
                    <Row gap={4}>
                      <Money cents={s.amount_cents} />
                      {!archived && <IconButton icon="arrow-undo-outline" size={18} color={colors.muted} label={t('settle.undoLabel')} onPress={() => undo(s.id, label)} />}
                    </Row>
                  }
                />
              </View>
            );
          })}
        </Card>
      )}
    </Screen>
  );
}
