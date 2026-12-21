import Ionicons from '@expo/vector-icons/Ionicons';
import { Stack, router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ExpenseRow, groupByDate } from '@/components/items';
import {
  Avatar,
  Badge,
  Button,
  Card,
  Divider,
  EmptyState,
  IconButton,
  IconCircle,
  ListItem,
  Loading,
  MAX_WIDTH,
  Money,
  Row,
  Segmented,
  Spacer,
  Text,
} from '@/components/ui';
import { formatDateLabel, formatMoney } from '@/lib/format';
import { useGroupView } from '@/providers/data';
import { useTheme } from '@/providers/theme';

type Tab = 'expenses' | 'balances' | 'payments';

export default function GroupScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { view, ready, refetch } = useGroupView(id);
  const [tab, setTab] = useState<Tab>('expenses');
  const [refreshing, setRefreshing] = useState(false);

  const catById = useMemo(() => new Map((view?.categories ?? []).map((c) => [c.id, c])), [view]);
  const myShareFor = (shares: { member_id: string; share_cents: number }[]) =>
    view?.me ? shares.find((s) => s.member_id === view.me!.id)?.share_cents ?? 0 : 0;

  if (!ready) return <Loading />;
  if (!view)
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg }}>
        <EmptyState icon="alert-circle-outline" title="Conta não encontrada" text="Pode ter sido eliminada ou já não fazes parte dela." />
      </View>
    );

  const { group, me } = view;
  const myBalance = me ? view.balances.get(me.id) ?? 0 : 0;
  const archived = !!group.archived_at;
  const sortedBalances = [...view.activeMembers].sort((a, b) => (view.balances.get(b.id) ?? 0) - (view.balances.get(a.id) ?? 0));

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <Stack.Screen
        options={{
          title: group.name,
          headerRight: () => (
            <IconButton icon="settings-outline" label="Definições da conta" onPress={() => router.push(`/group/${group.id}/settings`)} />
          ),
        }}
      />
      <ScrollView
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={async () => (setRefreshing(true), await refetch(), setRefreshing(false))} />}
        contentContainerStyle={{ padding: 16, paddingBottom: 110 + insets.bottom, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' }}>
        <Card>
          <Row>
            <IconCircle icon={group.icon} color={group.color} size={52} />
            <View style={{ flex: 1 }}>
              <Text variant="h2" numberOfLines={2}>
                {group.name}
              </Text>
              {group.description ? (
                <Text variant="caption" muted numberOfLines={2}>
                  {group.description}
                </Text>
              ) : null}
            </View>
            {archived && <Badge label="Arquivada" />}
          </Row>
          <Row style={{ marginTop: 16 }} gap={10}>
            <View style={{ flex: 1 }}>
              <Text variant="caption" muted>
                Total de despesas
              </Text>
              <Money cents={view.totalCents} variant="h2" />
            </View>
            {me && (
              <View style={{ flex: 1, alignItems: 'flex-end' }}>
                <Text variant="caption" muted>
                  {myBalance > 0 ? 'Tens a receber' : myBalance < 0 ? 'Tens a pagar' : 'O teu saldo'}
                </Text>
                <Text variant="h2" color={myBalance > 0 ? colors.positive : myBalance < 0 ? colors.negative : colors.muted}>
                  {formatMoney(Math.abs(myBalance))}
                </Text>
              </View>
            )}
          </Row>
          <Row style={{ marginTop: 14 }} gap={10}>
            <Button
              title={view.transfers.length ? `Acertar contas (${view.transfers.length})` : 'Acertar contas'}
              icon="swap-horizontal"
              small
              style={{ flex: 1 }}
              onPress={() => router.push(`/group/${group.id}/settle`)}
            />
            <Button title="Convidar" icon="person-add" small variant="secondary" onPress={() => router.push(`/group/${group.id}/settings`)} />
          </Row>
        </Card>

        <Spacer h={16} />
        <Segmented
          value={tab}
          onChange={setTab}
          options={[
            { value: 'expenses', label: 'Despesas' },
            { value: 'balances', label: 'Saldos' },
            { value: 'payments', label: 'Pagamentos' },
          ]}
        />
        <Spacer h={12} />

        {tab === 'expenses' &&
          (view.expenses.length === 0 ? (
            <Card>
              <EmptyState icon="receipt-outline" title="Ainda sem despesas" text="Toca no botão + para adicionar a primeira despesa." />
            </Card>
          ) : (
            groupByDate(view.expenses).map((sec) => (
              <View key={sec.date} style={{ marginBottom: 10 }}>
                <Text variant="caption" muted style={{ marginBottom: 6, marginLeft: 4, fontWeight: '600' }}>
                  {formatDateLabel(sec.date)}
                </Text>
                <Card style={{ paddingVertical: 4 }}>
                  {sec.items.map((e, i) => (
                    <View key={e.id}>
                      {i > 0 && <Divider />}
                      <ExpenseRow
                        expense={e}
                        category={e.category_id ? catById.get(e.category_id) : undefined}
                        payer={view.memberById.get(e.paid_by)}
                        myShare={myShareFor(e.expense_shares)}
                      />
                    </View>
                  ))}
                </Card>
              </View>
            ))
          ))}

        {tab === 'balances' && (
          <Card style={{ paddingVertical: 6 }}>
            {sortedBalances.map((m, i) => {
              const b = view.balances.get(m.id) ?? 0;
              return (
                <View key={m.id}>
                  {i > 0 && <Divider />}
                  <ListItem
                    left={<Avatar name={m.display_name} seed={m.id} />}
                    title={m.id === me?.id ? `${m.display_name} (tu)` : m.display_name}
                    subtitle={b > 0 ? 'tem a receber' : b < 0 ? 'tem a pagar' : 'contas acertadas'}
                    right={<Money cents={b} signed colored />}
                  />
                </View>
              );
            })}
          </Card>
        )}

        {tab === 'payments' &&
          (view.settlements.length === 0 ? (
            <Card>
              <EmptyState icon="checkmark-done-outline" title="Sem pagamentos registados" text="Quando alguém marcar uma transferência como paga, fica registada aqui." />
            </Card>
          ) : (
            <Card style={{ paddingVertical: 6 }}>
              {view.settlements.map((s, i) => (
                <View key={s.id}>
                  {i > 0 && <Divider />}
                  <ListItem
                    left={<IconCircle icon="checkmark" color={colors.positive} size={38} />}
                    title={`${view.memberById.get(s.from_member)?.display_name ?? '—'} → ${view.memberById.get(s.to_member)?.display_name ?? '—'}`}
                    subtitle={formatDateLabel(s.settled_on)}
                    right={<Money cents={s.amount_cents} />}
                  />
                </View>
              ))}
            </Card>
          ))}
      </ScrollView>

      {!archived && (
        <Pressable
          accessibilityLabel="Adicionar despesa"
          onPress={() => router.push({ pathname: '/expense/new', params: { groupId: group.id } })}
          style={({ pressed }) => ({
            position: 'absolute',
            right: 20,
            bottom: 24 + insets.bottom,
            width: 60,
            height: 60,
            borderRadius: 22,
            backgroundColor: colors.primary,
            alignItems: 'center',
            justifyContent: 'center',
            shadowColor: '#000',
            shadowOpacity: 0.2,
            shadowRadius: 10,
            shadowOffset: { width: 0, height: 4 },
            elevation: 6,
            transform: [{ scale: pressed ? 0.94 : 1 }],
          })}>
          <Ionicons name="add" size={32} color={colors.onPrimary} />
        </Pressable>
      )}
    </View>
  );
}
