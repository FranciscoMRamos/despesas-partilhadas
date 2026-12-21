import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ExpenseForm } from '@/components/expense-form';
import { Avatar, Button, Card, Divider, EmptyState, IconButton, IconCircle, ListItem, Loading, Money, Row, Screen, SectionTitle, Spacer, Text, confirmAsync, notify } from '@/components/ui';
import { api } from '@/lib/api';
import { FALLBACK_CATEGORY } from '@/lib/derive';
import { errorMessage } from '@/lib/errors';
import { formatDateLabel } from '@/lib/format';
import { useAppData, useGroupView, useRefresh } from '@/providers/data';
import { useTheme } from '@/providers/theme';

export default function ExpenseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const { data, ready } = useAppData();
  const expense = data.expenses.find((e) => e.id === id);
  const { view } = useGroupView(expense?.group_id);
  const refresh = useRefresh();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);

  if (!ready) return <Loading />;
  if (!expense || !view)
    return (
      <Screen>
        <EmptyState icon="receipt-outline" title="Despesa não encontrada" text="Pode ter sido eliminada por outro participante." />
      </Screen>
    );

  const archived = !!view.group.archived_at;
  if (editing)
    return (
      <>
        <Stack.Screen options={{ title: 'Editar despesa', headerRight: () => null }} />
        <ExpenseForm expense={expense} onDone={() => setEditing(false)} />
      </>
    );

  const cat = view.categories.find((c) => c.id === expense.category_id) ?? FALLBACK_CATEGORY;
  const payer = view.memberById.get(expense.paid_by);
  const created = view.members.find((m) => m.user_id === expense.created_by);

  const remove = async () => {
    const ok = await confirmAsync('Eliminar despesa?', `"${expense.description}" será eliminada para todos e os saldos recalculados.`, 'Eliminar', true);
    if (!ok) return;
    setDeleting(true);
    try {
      await api.deleteExpense(expense.id);
      await refresh();
      if (router.canGoBack()) router.back();
      else router.replace(`/group/${view.group.id}`);
    } catch (e) {
      notify('Erro', errorMessage(e));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Screen
      title="Despesa"
      headerRight={archived ? undefined : () => <IconButton icon="create-outline" label="Editar" onPress={() => setEditing(true)} />}>
      <Card style={{ alignItems: 'center', paddingVertical: 24 }}>
        <IconCircle icon={cat.icon} color={cat.color} size={56} />
        <Spacer h={10} />
        <Text variant="h2" center>
          {expense.description}
        </Text>
        <Money cents={expense.amount_cents} variant="big" style={{ marginTop: 6 }} />
        <Text muted>{`${cat.name} · ${formatDateLabel(expense.expense_date)}`}</Text>
        <Text variant="caption" muted style={{ marginTop: 4 }} numberOfLines={1}>
          {view.group.name}
        </Text>
      </Card>

      <SectionTitle>Pago por</SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        <ListItem left={<Avatar name={payer?.display_name ?? '?'} seed={payer?.id} />} title={payer?.display_name ?? '—'} right={<Money cents={expense.amount_cents} />} />
      </Card>

      <SectionTitle>{`Dividido igualmente por ${expense.expense_shares.length}`}</SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        {expense.expense_shares
          .map((s) => ({ ...s, m: view.memberById.get(s.member_id) }))
          .sort((a, b) => (a.m?.display_name ?? '').localeCompare(b.m?.display_name ?? ''))
          .map((s, i) => (
            <View key={s.member_id}>
              {i > 0 && <Divider />}
              <ListItem left={<Avatar name={s.m?.display_name ?? '?'} seed={s.member_id} size={32} />} title={s.m?.display_name ?? '—'} right={<Money cents={s.share_cents} variant="body" />} />
            </View>
          ))}
      </Card>

      {expense.notes ? (
        <>
          <SectionTitle>Notas</SectionTitle>
          <Card>
            <Text>{expense.notes}</Text>
          </Card>
        </>
      ) : null}

      <Text variant="caption" muted style={{ marginTop: 16 }}>
        {`Registada por ${created?.display_name ?? '—'} em ${new Date(expense.created_at).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' })}${
          expense.version > 1 ? ` · editada ${expense.version - 1}×` : ''
        }`}
      </Text>

      {!archived && (
        <Row style={{ marginTop: 20 }} gap={10}>
          <Button title="Editar" icon="create-outline" variant="secondary" style={{ flex: 1 }} onPress={() => setEditing(true)} />
          <Button title="Eliminar" icon="trash-outline" variant="danger" style={{ flex: 1 }} loading={deleting} onPress={remove} />
        </Row>
      )}
      {archived && (
        <Text variant="caption" color={colors.muted} style={{ marginTop: 12 }}>
          Conta arquivada — só de consulta.
        </Text>
      )}
    </Screen>
  );
}
