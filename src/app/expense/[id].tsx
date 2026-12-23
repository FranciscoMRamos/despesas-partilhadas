import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ExpenseForm } from '@/components/expense-form';
import { Avatar, Button, Card, Divider, EmptyState, IconButton, IconCircle, ListItem, Loading, Money, Row, Screen, SectionTitle, Spacer, Text, confirmAsync, notify } from '@/components/ui';
import { api } from '@/lib/api';
import { FALLBACK_CATEGORY } from '@/lib/derive';
import { errorMessage } from '@/lib/errors';
import { useAppData, useGroupView, useRefresh } from '@/providers/data';
import { useI18n } from '@/providers/i18n';
import { useTheme } from '@/providers/theme';

export default function ExpenseDetail() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const { t, formatDateLabel, formatDateTime } = useI18n();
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
        <EmptyState icon="receipt-outline" title={t('exp.notFound')} text={t('exp.notFoundText')} />
      </Screen>
    );

  const archived = !!view.group.archived_at;
  if (editing)
    return (
      <>
        <Stack.Screen options={{ title: t('exp.editTitle'), headerRight: () => null }} />
        <ExpenseForm expense={expense} onDone={() => setEditing(false)} />
      </>
    );

  const cat = view.categories.find((c) => c.id === expense.category_id) ?? FALLBACK_CATEGORY;
  const payer = view.memberById.get(expense.paid_by);
  const created = view.members.find((m) => m.user_id === expense.created_by);

  const remove = async () => {
    const ok = await confirmAsync(t('exp.deleteQ'), t('exp.deleteText', { name: expense.description }), t('common.delete'), true);
    if (!ok) return;
    setDeleting(true);
    try {
      await api.deleteExpense(expense.id);
      await refresh();
      if (router.canGoBack()) router.back();
      else router.replace(`/group/${view.group.id}`);
    } catch (e) {
      notify(t('common.error'), errorMessage(e));
    } finally {
      setDeleting(false);
    }
  };

  return (
    <Screen
      title={t('exp.title')}
      headerRight={archived ? undefined : () => <IconButton icon="create-outline" label={t('common.edit')} onPress={() => setEditing(true)} />}>
      <Card style={{ alignItems: 'center', paddingVertical: 24 }}>
        <IconCircle icon={cat.icon} color={cat.color} size={56} />
        <Spacer h={10} />
        <Text variant="h2" center>
          {expense.description}
        </Text>
        <Money cents={expense.amount_cents} variant="big" style={{ marginTop: 6 }} />
        <Text muted>{`${cat === FALLBACK_CATEGORY ? t('cat.none') : cat.name} · ${formatDateLabel(expense.expense_date)}`}</Text>
        <Text variant="caption" muted style={{ marginTop: 4 }} numberOfLines={1}>
          {view.group.name}
        </Text>
      </Card>

      <SectionTitle>{t('exp.paidBy')}</SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        <ListItem left={<Avatar name={payer?.display_name ?? '?'} seed={payer?.id} />} title={payer?.display_name ?? '—'} right={<Money cents={expense.amount_cents} />} />
      </Card>

      <SectionTitle>{t('exp.splitBy', { n: expense.expense_shares.length })}</SectionTitle>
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
          <SectionTitle>{t('exp.notes')}</SectionTitle>
          <Card>
            <Text>{expense.notes}</Text>
          </Card>
        </>
      ) : null}

      <Text variant="caption" muted style={{ marginTop: 16 }}>
        {`${t('exp.created', { name: created?.display_name ?? '—', date: formatDateTime(expense.created_at) })}${
          expense.version > 1 ? ` · ${t('exp.edited', { n: expense.version - 1 })}` : ''
        }`}
      </Text>

      {!archived && (
        <Row style={{ marginTop: 20 }} gap={10}>
          <Button title={t('common.edit')} icon="create-outline" variant="secondary" style={{ flex: 1 }} onPress={() => setEditing(true)} />
          <Button title={t('common.delete')} icon="trash-outline" variant="danger" style={{ flex: 1 }} loading={deleting} onPress={remove} />
        </Row>
      )}
      {archived && (
        <Text variant="caption" color={colors.muted} style={{ marginTop: 12 }}>
          {t('exp.archived')}
        </Text>
      )}
    </Screen>
  );
}
