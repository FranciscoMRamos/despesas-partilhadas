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
import { formatDateLabel, formatMoney } from '@/lib/format';
import type { Transfer } from '@/lib/settle';
import { useGroupView, useRefresh } from '@/providers/data';
import { useTheme } from '@/providers/theme';

export default function Settle() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const { view, ready } = useGroupView(id);
  const refresh = useRefresh();
  const [busy, setBusy] = useState<string | null>(null);
  // uma chave por transferência: tocar duas vezes nunca regista dois pagamentos
  const keys = useRef(new Map<string, string>());

  if (!ready) return <Loading />;
  if (!view) return <Screen><EmptyState icon="alert-circle-outline" title="Conta não encontrada" /></Screen>;

  const name = (mid: string) => {
    const m = view.memberById.get(mid);
    return m ? (m.id === view.me?.id ? `${m.display_name} (tu)` : m.display_name) : '—';
  };
  const creditors = view.activeMembers.filter((m) => (view.balances.get(m.id) ?? 0) > 0);
  const debtors = view.activeMembers.filter((m) => (view.balances.get(m.id) ?? 0) < 0);
  const archived = !!view.group.archived_at;

  const markPaid = async (t: Transfer) => {
    const tk = `${t.from}|${t.to}|${t.amountCents}`;
    const ok = await confirmAsync(
      'Marcar como paga?',
      `${name(t.from)} pagou ${formatMoney(t.amountCents)} a ${name(t.to)}. Os saldos serão atualizados para todos.`,
      'Marcar como paga',
    );
    if (!ok) return;
    if (!keys.current.has(tk)) keys.current.set(tk, newClientKey());
    setBusy(tk);
    try {
      await api.recordSettlement({ groupId: view.group.id, from: t.from, to: t.to, amountCents: t.amountCents, clientKey: keys.current.get(tk)! });
      keys.current.delete(tk);
      await refresh();
    } catch (e) {
      notify('Não foi possível registar', errorMessage(e));
      await refresh();
    } finally {
      setBusy(null);
    }
  };

  const undo = async (sid: string, label: string) => {
    const ok = await confirmAsync('Anular pagamento?', `${label}\n\nOs saldos voltam a contar com este valor em dívida.`, 'Anular', true);
    if (!ok) return;
    try {
      await api.deleteSettlement(sid);
      await refresh();
    } catch (e) {
      notify('Erro', errorMessage(e));
    }
  };

  return (
    <Screen>
      <SectionTitle>Transferências recomendadas</SectionTitle>
      {view.transfers.length === 0 ? (
        <Card>
          <EmptyState icon="checkmark-circle-outline" title="Está tudo acertado!" text="Ninguém deve nada a ninguém nesta conta." />
        </Card>
      ) : (
        <>
          <Text variant="caption" muted style={{ marginBottom: 10 }}>
            {`Bastam ${view.transfers.length} ${view.transfers.length === 1 ? 'transferência' : 'transferências'} para acertar todas as despesas da conta.`}
          </Text>
          {view.transfers.map((t) => {
            const tk = `${t.from}|${t.to}|${t.amountCents}`;
            return (
              <Card key={tk} style={{ marginBottom: 10 }}>
                <Row style={{ justifyContent: 'space-between' }}>
                  <View style={{ alignItems: 'center', width: 90 }}>
                    <Avatar name={view.memberById.get(t.from)?.display_name ?? '?'} seed={t.from} size={40} />
                    <Text variant="caption" numberOfLines={1} style={{ marginTop: 4 }}>
                      {name(t.from)}
                    </Text>
                  </View>
                  <View style={{ alignItems: 'center', flex: 1 }}>
                    <Money cents={t.amountCents} variant="h2" />
                    <Row gap={2}>
                      <View style={{ height: 2, width: 40, backgroundColor: colors.border }} />
                      <Ionicons name="arrow-forward" size={16} color={colors.muted} />
                    </Row>
                    <Text variant="caption" muted>
                      paga a
                    </Text>
                  </View>
                  <View style={{ alignItems: 'center', width: 90 }}>
                    <Avatar name={view.memberById.get(t.to)?.display_name ?? '?'} seed={t.to} size={40} />
                    <Text variant="caption" numberOfLines={1} style={{ marginTop: 4 }}>
                      {name(t.to)}
                    </Text>
                  </View>
                </Row>
                {!archived && (
                  <Button title="Marcar como paga" icon="checkmark" small variant="secondary" style={{ marginTop: 14 }} loading={busy === tk} disabled={!!busy} onPress={() => markPaid(t)} />
                )}
              </Card>
            );
          })}
        </>
      )}

      {creditors.length > 0 && (
        <>
          <SectionTitle>Têm a receber</SectionTitle>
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
          <SectionTitle>Têm a pagar</SectionTitle>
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

      <SectionTitle>Histórico de pagamentos</SectionTitle>
      {view.settlements.length === 0 ? (
        <Text muted>Ainda não há pagamentos registados.</Text>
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
                      {!archived && <IconButton icon="arrow-undo-outline" size={18} color={colors.muted} label="Anular pagamento" onPress={() => undo(s.id, label)} />}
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
