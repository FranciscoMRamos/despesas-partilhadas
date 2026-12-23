import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { BarChart, DonutChart, HBarList, type Datum } from '@/components/charts';
import { FilterBar, emptyFilters, memberIdsForPerson, peopleOptions, type FilterState } from '@/components/filters';
import { Badge, Button, Card, EmptyState, IconButton, Loading, Money, Row, Screen, SectionTitle, Segmented, Spacer, Text } from '@/components/ui';
import { FALLBACK_CATEGORY, personKey } from '@/lib/derive';
import { todayISO } from '@/lib/format';
import type { Expense } from '@/lib/types';
import { useAuth } from '@/providers/auth';
import { useAppData } from '@/providers/data';
import { useI18n } from '@/providers/i18n';
import { useTheme } from '@/providers/theme';

type Period = 'month' | 'year' | 'all';
const PERSON_COLORS = ['#5B7BD5', '#4FA387', '#D08A4E', '#B06AB3', '#C85C6C', '#4A9FBF', '#8E8A3E', '#7A6BC9'];

export default function Stats() {
  const { colors } = useTheme();
  const { t, formatMoney, formatMonth, monthShort } = useI18n();
  const { session } = useAuth();
  const uid = session?.user.id;
  const { data, ready } = useAppData();
  const now = todayISO();
  const [period, setPeriod] = useState<Period>('month');
  const [year, setYear] = useState(Number(now.slice(0, 4)));
  const [month, setMonth] = useState(Number(now.slice(5, 7)) - 1);
  const [filters, setFilters] = useState<FilterState>(emptyFilters);
  const [showFilters, setShowFilters] = useState(false);

  const s = useMemo(() => {
    const personIds = memberIdsForPerson(data, filters.person);
    // valor de uma despesa: total, ou só a parte da pessoa filtrada
    const value = (e: Expense) =>
      personIds ? e.expense_shares.filter((x) => personIds.has(x.member_id)).reduce((a, x) => a + x.share_cents, 0) : e.amount_cents;
    const base = data.expenses.filter(
      (e) =>
        (!filters.groupId || e.group_id === filters.groupId) &&
        (!filters.categoryId || e.category_id === filters.categoryId) &&
        value(e) > 0,
    );
    const ym = (y: number, m: number) => `${y}-${String(m + 1).padStart(2, '0')}`;
    const inPeriod = (e: Expense) =>
      period === 'all' ? true : period === 'year' ? e.expense_date.startsWith(String(year)) : e.expense_date.startsWith(ym(year, month));
    const list = base.filter(inPeriod);
    const total = list.reduce((a, e) => a + value(e), 0);

    // por categoria
    const catAgg = new Map<string, number>();
    for (const e of list) catAgg.set(e.category_id ?? 'none', (catAgg.get(e.category_id ?? 'none') ?? 0) + value(e));
    const byCategory: Datum[] = Array.from(catAgg.entries())
      .map(([id, v]) => {
        const c = data.categories.find((x) => x.id === id) ?? FALLBACK_CATEGORY;
        return { key: id, label: c === FALLBACK_CATEGORY ? t('cat.none') : c.name, value: v, color: c.color };
      })
      .sort((a, b) => b.value - a.value);

    // por participante (parte de cada um e quem pagou)
    const memberById = new Map(data.members.map((m) => [m.id, m]));
    const labels = new Map(peopleOptions(data, filters.groupId, uid, t).map((p) => [p.key, p.label]));
    const shareAgg = new Map<string, number>();
    const paidAgg = new Map<string, number>();
    for (const e of list) {
      for (const x of e.expense_shares) {
        const m = memberById.get(x.member_id);
        if (!m || (personIds && !personIds.has(m.id))) continue;
        shareAgg.set(personKey(m), (shareAgg.get(personKey(m)) ?? 0) + x.share_cents);
      }
      const p = memberById.get(e.paid_by);
      if (p) paidAgg.set(personKey(p), (paidAgg.get(personKey(p)) ?? 0) + e.amount_cents);
    }
    const toData = (agg: Map<string, number>): Datum[] =>
      Array.from(agg.entries())
        .map(([k, v], i) => ({ key: k, label: labels.get(k) ?? '—', value: v, color: PERSON_COLORS[i % PERSON_COLORS.length] }))
        .sort((a, b) => b.value - a.value);

    // por conta
    const groupAgg = new Map<string, number>();
    for (const e of list) groupAgg.set(e.group_id, (groupAgg.get(e.group_id) ?? 0) + value(e));
    const byGroup: Datum[] = Array.from(groupAgg.entries())
      .map(([id, v]) => {
        const g = data.groups.find((x) => x.id === id);
        return { key: id, label: g?.name ?? '—', value: v, color: g?.color };
      })
      .sort((a, b) => b.value - a.value);

    // evolução mensal: 12 meses até ao mês selecionado
    const endY = period === 'month' ? year : period === 'year' ? year : Number(now.slice(0, 4));
    const endM = period === 'month' ? month : period === 'year' ? (year === Number(now.slice(0, 4)) ? Number(now.slice(5, 7)) - 1 : 11) : Number(now.slice(5, 7)) - 1;
    const monthly: Datum[] = [];
    for (let i = 11; i >= 0; i--) {
      const d = new Date(endY, endM - i, 1);
      const key = ym(d.getFullYear(), d.getMonth());
      monthly.push({ key, label: monthShort(d.getMonth()), value: base.filter((e) => e.expense_date.startsWith(key)).reduce((a, e) => a + value(e), 0) });
    }

    // comparação: mês selecionado vs anterior
    const cur = monthly[11].value;
    const prev = monthly[10].value;
    const prevKey = monthly[10].key;
    const curKey = monthly[11].key;
    const catDelta = new Map<string, number>();
    for (const e of base) {
      const k = e.category_id ?? 'none';
      if (e.expense_date.startsWith(curKey)) catDelta.set(k, (catDelta.get(k) ?? 0) + value(e));
      else if (e.expense_date.startsWith(prevKey)) catDelta.set(k, (catDelta.get(k) ?? 0) - value(e));
    }
    const deltas = Array.from(catDelta.entries())
      .filter(([, v]) => v !== 0)
      .map(([id, v]) => ({ name: data.categories.find((c) => c.id === id)?.name ?? t('cat.none'), v }))
      .sort((a, b) => Math.abs(b.v) - Math.abs(a.v))
      .slice(0, 4);

    return { list, total, byCategory, byShare: toData(shareAgg), byPaid: toData(paidAgg), byGroup, monthly, cur, prev, curKey, deltas };
  }, [data, filters, period, year, month, uid, now, t, monthShort]);

  if (!ready) return <Loading />;

  const shift = (d: number) => {
    if (period === 'year') return setYear(year + d);
    const dt = new Date(year, month + d, 1);
    setYear(dt.getFullYear());
    setMonth(dt.getMonth());
  };
  const periodLabel = period === 'month' ? formatMonth(year, month) : period === 'year' ? String(year) : t('stats.allTime');
  const active = (filters.groupId ? 1 : 0) + (filters.person ? 1 : 0) + (filters.categoryId ? 1 : 0);
  const pct = s.prev > 0 ? Math.round(((s.cur - s.prev) / s.prev) * 100) : null;
  const [cy, cm] = s.curKey.split('-').map(Number);

  return (
    <Screen title={t('tab.stats')}>
      <Segmented
        value={period}
        onChange={setPeriod}
        options={[
          { value: 'month', label: t('stats.month') },
          { value: 'year', label: t('stats.year') },
          { value: 'all', label: t('stats.all') },
        ]}
      />
      <Row style={{ justifyContent: 'space-between', marginTop: 10 }}>
        {period !== 'all' ? <IconButton icon="chevron-back" label={t('common.previous')} onPress={() => shift(-1)} /> : <View style={{ width: 34 }} />}
        <Text variant="h3">{periodLabel}</Text>
        {period !== 'all' ? <IconButton icon="chevron-forward" label={t('common.next')} onPress={() => shift(1)} /> : <View style={{ width: 34 }} />}
      </Row>

      <Row style={{ justifyContent: 'space-between', marginTop: 6 }}>
        <Button title={active ? t('common.filtersN', { n: active }) : t('common.filters')} icon="options-outline" small variant={active ? 'primary' : 'secondary'} onPress={() => setShowFilters(!showFilters)} />
        {active > 0 && <Button title={t('common.clear')} small variant="ghost" onPress={() => setFilters(emptyFilters)} />}
      </Row>
      {showFilters && (
        <Card style={{ marginTop: 10 }}>
          <FilterBar data={data} value={filters} onChange={setFilters} uid={uid} />
        </Card>
      )}
      {filters.person && (
        <Text variant="caption" muted style={{ marginTop: 8 }}>
          {t('stats.personNote')}
        </Text>
      )}

      <Card style={{ marginTop: 12 }}>
        <Text variant="caption" muted>
          {`${t('stats.spent')} · ${t('common.expensesN', { n: s.list.length })}`}
        </Text>
        <Money cents={s.total} variant="big" />
      </Card>

      {s.list.length === 0 ? (
        <Card style={{ marginTop: 12 }}>
          <EmptyState icon="pie-chart-outline" title={t('stats.none')} text={t('stats.noneText')} />
        </Card>
      ) : (
        <>
          <SectionTitle>{t('stats.byCategory')}</SectionTitle>
          <Card>
            <DonutChart data={s.byCategory} />
            <Spacer />
            <HBarList data={s.byCategory} />
          </Card>

          <SectionTitle>{t('stats.byPerson')}</SectionTitle>
          <Card>
            <Text variant="caption" muted style={{ marginBottom: 10, fontWeight: '600' }}>
              {t('stats.shares')}
            </Text>
            <HBarList data={s.byShare} />
            {!filters.person && (
              <>
                <Spacer />
                <Text variant="caption" muted style={{ marginBottom: 10, fontWeight: '600' }}>
                  {t('form.whoPaid')}
                </Text>
                <HBarList data={s.byPaid} />
              </>
            )}
          </Card>

          {!filters.groupId && s.byGroup.length > 0 && (
            <>
              <SectionTitle>{t('stats.byGroup')}</SectionTitle>
              <Card>
                <HBarList data={s.byGroup} />
              </Card>
            </>
          )}
        </>
      )}

      <SectionTitle>{t('stats.monthly')}</SectionTitle>
      <Card>
        <BarChart data={s.monthly} highlightKey={s.curKey} />
      </Card>

      <SectionTitle>{t('stats.compare')}</SectionTitle>
      <Card>
        <Row style={{ justifyContent: 'space-between' }}>
          <View>
            <Text variant="caption" muted>
              {formatMonth(cy, cm - 1)}
            </Text>
            <Money cents={s.cur} variant="h2" />
          </View>
          {pct !== null && <Badge label={`${pct > 0 ? '+' : ''}${pct}%`} tone={pct > 0 ? 'negative' : pct < 0 ? 'positive' : 'neutral'} />}
          <View style={{ alignItems: 'flex-end' }}>
            <Text variant="caption" muted>
              {t('stats.previous')}
            </Text>
            <Money cents={s.prev} variant="h2" style={{ color: colors.muted }} />
          </View>
        </Row>
        {s.deltas.length > 0 && (
          <View style={{ marginTop: 14, gap: 6 }}>
            {s.deltas.map((d) => (
              <Row key={d.name} style={{ justifyContent: 'space-between' }}>
                <Text>{d.name}</Text>
                <Text color={d.v > 0 ? colors.negative : colors.positive} style={{ fontWeight: '600' }}>
                  {`${d.v > 0 ? '+' : '−'}${formatMoney(Math.abs(d.v))}`}
                </Text>
              </Row>
            ))}
          </View>
        )}
      </Card>
    </Screen>
  );
}
