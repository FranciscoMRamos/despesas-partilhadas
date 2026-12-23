import { ScrollView, View } from 'react-native';

import type { I18n } from '@/i18n';
import { personKey } from '@/lib/derive';
import type { AppData } from '@/lib/types';
import { useI18n } from '@/providers/i18n';

import { Chip, Text } from './ui';

export interface FilterState {
  groupId: string | null;
  person: string | null; // personKey
  categoryId: string | null;
}

export const emptyFilters: FilterState = { groupId: null, person: null, categoryId: null };

/** Lista de pessoas (sem repetir quem está em várias contas). */
export function peopleOptions(data: AppData, groupId: string | null, uid: string | undefined, t: I18n['t']) {
  const map = new Map<string, string>();
  for (const m of data.members) {
    if (groupId && m.group_id !== groupId) continue;
    const k = personKey(m);
    if (!map.has(k)) map.set(k, m.user_id === uid ? t('common.me', { name: m.display_name }) : m.display_name);
  }
  return Array.from(map.entries()).map(([key, label]) => ({ key, label }));
}

export function FilterBar({ data, value, onChange, uid }: { data: AppData; value: FilterState; onChange: (f: FilterState) => void; uid?: string }) {
  const { t } = useI18n();
  const people = peopleOptions(data, value.groupId, uid, t);
  const cats = data.categories.filter((c) => c.group_id === null || !value.groupId || c.group_id === value.groupId);
  return (
    <View style={{ gap: 8 }}>
      <FilterRow label={t('common.group')}>
        <Chip label={t('common.all')} selected={!value.groupId} onPress={() => onChange({ ...value, groupId: null, person: null })} />
        {data.groups.map((g) => (
          <Chip key={g.id} label={g.name} color={g.color} selected={value.groupId === g.id} onPress={() => onChange({ ...value, groupId: g.id, person: null })} />
        ))}
      </FilterRow>
      <FilterRow label={t('common.person')}>
        <Chip label={t('common.all')} selected={!value.person} onPress={() => onChange({ ...value, person: null })} />
        {people.map((p) => (
          <Chip key={p.key} label={p.label} selected={value.person === p.key} onPress={() => onChange({ ...value, person: p.key })} />
        ))}
      </FilterRow>
      <FilterRow label={t('common.category')}>
        <Chip label={t('common.all')} selected={!value.categoryId} onPress={() => onChange({ ...value, categoryId: null })} />
        {cats.map((c) => (
          <Chip key={c.id} label={c.name} icon={c.icon as never} color={c.color} selected={value.categoryId === c.id} onPress={() => onChange({ ...value, categoryId: c.id })} />
        ))}
      </FilterRow>
    </View>
  );
}

function FilterRow({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <View>
      <Text variant="caption" muted style={{ marginBottom: 4, fontWeight: '600' }}>
        {label}
      </Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {children}
      </ScrollView>
    </View>
  );
}

/** Ids de participantes que correspondem a uma "pessoa". */
export function memberIdsForPerson(data: AppData, person: string | null): Set<string> | null {
  if (!person) return null;
  return new Set(data.members.filter((m) => personKey(m) === person).map((m) => m.id));
}
