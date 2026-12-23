import { router } from 'expo-router';
import { View } from 'react-native';

import { FALLBACK_CATEGORY } from '@/lib/derive';
import type { Category, Expense, Group, Member } from '@/lib/types';
import { useI18n } from '@/providers/i18n';
import { useTheme } from '@/providers/theme';

import { Card, IconCircle, ListItem, Money, Row, Text } from './ui';

export function ExpenseRow({
  expense,
  category,
  payer,
  group,
  myShare,
  showGroup,
}: {
  expense: Expense;
  category?: Category;
  payer?: Member;
  group?: Group;
  myShare?: number;
  showGroup?: boolean;
}) {
  const { colors } = useTheme();
  const { t, formatMoney, formatDateLabel } = useI18n();
  const cat = category ?? FALLBACK_CATEGORY;
  const sub = [
    t('exp.paid', { name: payer?.display_name ?? '—' }),
    showGroup && group ? group.name : formatDateLabel(expense.expense_date),
  ].join(' · ');
  return (
    <ListItem
      onPress={() => router.push(`/expense/${expense.id}`)}
      left={<IconCircle icon={cat.icon} color={cat.color} />}
      title={expense.description}
      subtitle={sub}
      right={
        <View style={{ alignItems: 'flex-end' }}>
          <Money cents={expense.amount_cents} />
          {myShare !== undefined && myShare > 0 ? (
            <Text variant="caption" muted>
              {t('exp.myShare', { amount: formatMoney(myShare) })}
            </Text>
          ) : showGroup ? (
            <Text variant="caption" color={colors.faint}>
              {formatDateLabel(expense.expense_date)}
            </Text>
          ) : null}
        </View>
      }
    />
  );
}

export function GroupCard({ group, totalCents, myBalance, count }: { group: Group; totalCents: number; myBalance: number | null; count: number }) {
  const { colors } = useTheme();
  const { t, formatMoney } = useI18n();
  return (
    <Card onPress={() => router.push(`/group/${group.id}`)} style={{ marginBottom: 10 }}>
      <Row>
        <IconCircle icon={group.icon} color={group.color} size={46} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text variant="h3" numberOfLines={1}>
            {group.name}
          </Text>
          <Text variant="caption" muted numberOfLines={1}>
            {t('groups.cardInfo', { n: count, total: formatMoney(totalCents) })}
          </Text>
        </View>
        {myBalance !== null && (
          <View style={{ alignItems: 'flex-end' }}>
            <Text variant="caption" muted>
              {myBalance > 0 ? t('groups.receive') : myBalance < 0 ? t('groups.pay') : t('groups.settled')}
            </Text>
            <Text
              variant="h3"
              color={myBalance > 0 ? colors.positive : myBalance < 0 ? colors.negative : colors.muted}
              style={{ fontVariant: ['tabular-nums'] }}>
              {formatMoney(Math.abs(myBalance))}
            </Text>
          </View>
        )}
      </Row>
    </Card>
  );
}

/** Agrupa uma lista de despesas por data (para listas com cabeçalhos). */
export function groupByDate<T extends { expense_date: string }>(items: T[]): { date: string; items: T[] }[] {
  const out: { date: string; items: T[] }[] = [];
  for (const it of items) {
    const last = out[out.length - 1];
    if (last && last.date === it.expense_date) last.items.push(it);
    else out.push({ date: it.expense_date, items: [it] });
  }
  return out;
}
