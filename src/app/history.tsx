import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { FilterBar, emptyFilters, memberIdsForPerson, type FilterState } from '@/components/filters';
import { ExpenseRow, groupByDate } from '@/components/items';
import { Button, Card, Chip, Divider, EmptyState, Field, Loading, Money, Row, Screen, Spacer, Text } from '@/components/ui';
import type { Key } from '@/i18n';
import { categoryMap } from '@/lib/derive';
import { useAuth } from '@/providers/auth';
import { useAppData } from '@/providers/data';
import { useI18n } from '@/providers/i18n';

type Sort = 'date_desc' | 'date_asc' | 'amount_desc' | 'amount_asc';
const SORTS: { value: Sort; label: Key }[] = [
  { value: 'date_desc', label: 'hist.newest' },
  { value: 'date_asc', label: 'hist.oldest' },
  { value: 'amount_desc', label: 'hist.highest' },
  { value: 'amount_asc', label: 'hist.lowest' },
];
const PAGE = 60;

export default function History() {
  const { session } = useAuth();
  const { t, formatDateLabel } = useI18n();
  const { data, ready } = useAppData();
  const [q, setQ] = useState('');
  const [filters, setFilters] = useState<FilterState>(emptyFilters);
  const [sort, setSort] = useState<Sort>('date_desc');
  const [showFilters, setShowFilters] = useState(false);
  const [limit, setLimit] = useState(PAGE);

  const cats = useMemo(() => categoryMap(data), [data]);
  const members = useMemo(() => new Map(data.members.map((m) => [m.id, m])), [data]);
  const groups = useMemo(() => new Map(data.groups.map((g) => [g.id, g])), [data]);

  const list = useMemo(() => {
    const needle = q.trim().toLowerCase();
    const personIds = memberIdsForPerson(data, filters.person);
    const out = data.expenses.filter(
      (e) =>
        (!needle || e.description.toLowerCase().includes(needle) || (e.notes ?? '').toLowerCase().includes(needle)) &&
        (!filters.groupId || e.group_id === filters.groupId) &&
        (!filters.categoryId || e.category_id === filters.categoryId) &&
        (!personIds || personIds.has(e.paid_by) || e.expense_shares.some((s) => personIds.has(s.member_id))),
    );
    const cmp: Record<Sort, (a: (typeof out)[number], b: (typeof out)[number]) => number> = {
      date_desc: (a, b) => b.expense_date.localeCompare(a.expense_date) || b.created_at.localeCompare(a.created_at),
      date_asc: (a, b) => a.expense_date.localeCompare(b.expense_date) || a.created_at.localeCompare(b.created_at),
      amount_desc: (a, b) => b.amount_cents - a.amount_cents,
      amount_asc: (a, b) => a.amount_cents - b.amount_cents,
    };
    return out.sort(cmp[sort]);
  }, [data, q, filters, sort]);

  if (!ready) return <Loading />;

  const total = list.reduce((s, e) => s + e.amount_cents, 0);
  const active = (filters.groupId ? 1 : 0) + (filters.person ? 1 : 0) + (filters.categoryId ? 1 : 0);
  const shown = list.slice(0, limit);
  const byDate = sort.startsWith('date');

  return (
    <Screen>
      <Field value={q} onChangeText={setQ} placeholder={t('hist.search')} clearButtonMode="while-editing" />
      <Row style={{ justifyContent: 'space-between', marginTop: -4 }}>
        <Button title={active ? t('common.filtersN', { n: active }) : t('common.filters')} icon="options-outline" small variant={active ? 'primary' : 'secondary'} onPress={() => setShowFilters(!showFilters)} />
        {active > 0 && <Button title={t('common.clear')} small variant="ghost" onPress={() => setFilters(emptyFilters)} />}
      </Row>
      {showFilters && (
        <Card style={{ marginTop: 10 }}>
          <FilterBar data={data} value={filters} onChange={setFilters} uid={session?.user.id} />
        </Card>
      )}
      <Spacer h={10} />
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
        {SORTS.map((s) => (
          <Chip key={s.value} label={t(s.label)} selected={sort === s.value} onPress={() => setSort(s.value)} />
        ))}
      </View>
      <Row style={{ justifyContent: 'space-between', marginVertical: 12 }}>
        <Text muted>{t('common.expensesN', { n: list.length })}</Text>
        <Money cents={total} />
      </Row>

      {list.length === 0 ? (
        <Card>
          <EmptyState icon="search-outline" title={t('hist.none')} text={t('hist.noneText')} />
        </Card>
      ) : byDate ? (
        groupByDate(shown).map((sec) => (
          <View key={sec.date} style={{ marginBottom: 10 }}>
            <Text variant="caption" muted style={{ marginBottom: 6, marginLeft: 4, fontWeight: '600' }}>
              {formatDateLabel(sec.date)}
            </Text>
            <Card style={{ paddingVertical: 4 }}>
              {sec.items.map((e, i) => (
                <View key={e.id}>
                  {i > 0 && <Divider />}
                  <ExpenseRow expense={e} category={e.category_id ? cats.get(e.category_id) : undefined} payer={members.get(e.paid_by)} group={groups.get(e.group_id)} showGroup />
                </View>
              ))}
            </Card>
          </View>
        ))
      ) : (
        <Card style={{ paddingVertical: 4 }}>
          {shown.map((e, i) => (
            <View key={e.id}>
              {i > 0 && <Divider />}
              <ExpenseRow expense={e} category={e.category_id ? cats.get(e.category_id) : undefined} payer={members.get(e.paid_by)} group={groups.get(e.group_id)} showGroup />
            </View>
          ))}
        </Card>
      )}
      {list.length > limit && <Button title={t('hist.more')} variant="ghost" onPress={() => setLimit(limit + PAGE)} />}
    </Screen>
  );
}
