import { useQuery } from '@tanstack/react-query';
import { router } from 'expo-router';
import { useMemo } from 'react';
import { RefreshControl, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ExpenseRow, GroupCard } from '@/components/items';
import { Button, Card, Divider, EmptyState, IconCircle, ListItem, Loading, MAX_WIDTH, Money, Row, SectionTitle, Text } from '@/components/ui';
import { api } from '@/lib/api';
import { buildGroupView, categoryMap, myShareOf } from '@/lib/derive';
import { todayISO } from '@/lib/format';
import { useAuth } from '@/providers/auth';
import { useAppData } from '@/providers/data';
import { useI18n } from '@/providers/i18n';
import { useTheme } from '@/providers/theme';

export default function Home() {
  const { colors } = useTheme();
  const { t, formatMoney } = useI18n();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const uid = session?.user.id;
  const { data, ready, isRefetching, refetch, error } = useAppData();
  const invites = useQuery({ queryKey: ['pending-invites', uid], queryFn: api.pendingInvites, enabled: !!uid });

  const s = useMemo(() => {
    const active = data.groups.filter((g) => !g.archived_at);
    const views = active.map((g) => buildGroupView(data, g.id, uid)!).filter(Boolean);
    const myMemberIds = new Set(data.members.filter((m) => m.user_id === uid).map((m) => m.id));
    const today = todayISO();
    const month = today.slice(0, 7);
    const year = today.slice(0, 4);
    let total = 0, monthTotal = 0, yearTotal = 0, myMonth = 0;
    for (const e of data.expenses) {
      total += e.amount_cents;
      if (e.expense_date.startsWith(year)) yearTotal += e.amount_cents;
      if (e.expense_date.startsWith(month)) {
        monthTotal += e.amount_cents;
        myMonth += myShareOf(e, myMemberIds);
      }
    }
    let toReceive = 0, toPay = 0;
    for (const v of views) {
      const b = v.me ? v.balances.get(v.me.id) ?? 0 : 0;
      if (b > 0) toReceive += b;
      else toPay -= b;
    }
    return { active, views, myMemberIds, total, monthTotal, yearTotal, myMonth, toReceive, toPay };
  }, [data, uid]);

  const cats = useMemo(() => categoryMap(data), [data]);
  const memberById = useMemo(() => new Map(data.members.map((m) => [m.id, m])), [data]);
  const groupById = useMemo(() => new Map(data.groups.map((g) => [g.id, g])), [data]);
  const me = data.profiles.find((p) => p.id === uid);

  if (!ready && !error) return <Loading />;

  return (
    <ScrollView
      style={{ backgroundColor: colors.bg }}
      refreshControl={<RefreshControl refreshing={isRefetching} onRefresh={() => { refetch(); }} />}
      contentContainerStyle={{ padding: 16, paddingBottom: 32 + insets.bottom, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' }}>
      <Text muted>{me?.display_name ? t('home.helloName', { name: me.display_name }) : t('home.hello')}</Text>

      {/* Saldo global */}
      <Card style={{ marginTop: 12, backgroundColor: colors.primary, borderColor: colors.primary }}>
        <Text variant="caption" color={colors.onPrimary} style={{ opacity: 0.85 }}>
          {t('home.balance')}
        </Text>
        <Text variant="big" color={colors.onPrimary} style={{ marginTop: 4 }}>
          {formatMoney(s.toReceive - s.toPay, { sign: true })}
        </Text>
        <Row style={{ marginTop: 14 }} gap={24}>
          <View>
            <Text variant="caption" color={colors.onPrimary} style={{ opacity: 0.8 }}>
              {t('home.toReceive')}
            </Text>
            <Text variant="h3" color={colors.onPrimary}>
              {formatMoney(s.toReceive)}
            </Text>
          </View>
          <View>
            <Text variant="caption" color={colors.onPrimary} style={{ opacity: 0.8 }}>
              {t('home.toPay')}
            </Text>
            <Text variant="h3" color={colors.onPrimary}>
              {formatMoney(s.toPay)}
            </Text>
          </View>
        </Row>
      </Card>

      {/* Totais */}
      <Row style={{ marginTop: 12 }} gap={10}>
        <Stat label={t('home.thisMonth')} cents={s.monthTotal} />
        <Stat label={t('home.thisYear')} cents={s.yearTotal} />
        <Stat label={t('common.total')} cents={s.total} />
      </Row>
      {s.myMonth > 0 && (
        <Text variant="caption" muted style={{ marginTop: 8 }}>
          {t('home.myPart', { amount: formatMoney(s.myMonth) })}
        </Text>
      )}

      {/* Convites pendentes */}
      {(invites.data ?? []).length > 0 && (
        <>
          <SectionTitle>{t('home.invites')}</SectionTitle>
          <Card>
            {invites.data!.map((inv, i) => (
              <View key={inv.token}>
                {i > 0 && <Divider />}
                <ListItem
                  left={<IconCircle icon={inv.group_icon} color={inv.group_color} />}
                  title={inv.group_name}
                  subtitle={inv.invited_by ? t('home.inviteFrom', { name: inv.invited_by }) : t('home.invite')}
                  right={<Button small title={t('home.view')} onPress={() => router.push(`/invite/${inv.token}`)} />}
                />
              </View>
            ))}
          </Card>
        </>
      )}

      {/* Contas ativas */}
      <SectionTitle action={{ label: t('home.seeAll'), onPress: () => router.push('/groups') }}>{t('home.active')}</SectionTitle>
      {s.views.length === 0 ? (
        <Card>
          <EmptyState
            icon="wallet-outline"
            title={t('home.firstTitle')}
            text={t('home.firstText')}
            action={<Button title={t('groups.new')} icon="add" onPress={() => router.push('/group/new')} />}
          />
        </Card>
      ) : (
        s.views.slice(0, 5).map((v) => (
          <GroupCard
            key={v.group.id}
            group={v.group}
            totalCents={v.totalCents}
            myBalance={v.me ? v.balances.get(v.me.id) ?? 0 : null}
            count={v.activeMembers.length}
          />
        ))
      )}

      {/* Despesas recentes */}
      {data.expenses.length > 0 && (
        <>
          <SectionTitle action={{ label: t('home.history'), onPress: () => router.push('/history') }}>{t('home.recent')}</SectionTitle>
          <Card style={{ paddingVertical: 6 }}>
            {data.expenses.slice(0, 6).map((e, i) => (
              <View key={e.id}>
                {i > 0 && <Divider />}
                <ExpenseRow
                  expense={e}
                  category={e.category_id ? cats.get(e.category_id) : undefined}
                  payer={memberById.get(e.paid_by)}
                  group={groupById.get(e.group_id)}
                  showGroup
                />
              </View>
            ))}
          </Card>
        </>
      )}
    </ScrollView>
  );
}

function Stat({ label, cents }: { label: string; cents: number }) {
  return (
    <Card style={{ flex: 1, padding: 12 }}>
      <Text variant="caption" muted>
        {label}
      </Text>
      <Money cents={cents} variant="h3" style={{ marginTop: 4 }} />
    </Card>
  );
}
