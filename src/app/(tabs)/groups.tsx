import { router } from 'expo-router';
import { useMemo, useState } from 'react';

import { GroupCard } from '@/components/items';
import { Button, Card, EmptyState, IconButton, Loading, Screen, Segmented, Spacer } from '@/components/ui';
import { buildGroupView } from '@/lib/derive';
import { useAuth } from '@/providers/auth';
import { useAppData } from '@/providers/data';

export default function Groups() {
  const { session } = useAuth();
  const uid = session?.user.id;
  const { data, ready } = useAppData();
  const [tab, setTab] = useState<'active' | 'archived'>('active');

  const views = useMemo(
    () =>
      data.groups
        .filter((g) => (tab === 'active' ? !g.archived_at : !!g.archived_at))
        .map((g) => buildGroupView(data, g.id, uid)!)
        .filter(Boolean)
        .sort((a, b) => (b.expenses[0]?.created_at ?? b.group.created_at).localeCompare(a.expenses[0]?.created_at ?? a.group.created_at)),
    [data, tab, uid],
  );

  if (!ready) return <Loading />;

  return (
    <Screen title="Contas" headerRight={() => <IconButton icon="add-circle" size={28} label="Nova conta" onPress={() => router.push('/group/new')} />}>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'active', label: 'Ativas' },
          { value: 'archived', label: 'Arquivadas' },
        ]}
      />
      <Spacer h={14} />
      {views.length === 0 ? (
        <Card>
          {tab === 'active' ? (
            <EmptyState
              icon="wallet-outline"
              title="Sem contas ativas"
              text="Cria uma conta para começares a registar despesas partilhadas."
              action={<Button title="Nova conta" icon="add" onPress={() => router.push('/group/new')} />}
            />
          ) : (
            <EmptyState icon="archive-outline" title="Sem contas arquivadas" text="As contas que arquivares aparecem aqui." />
          )}
        </Card>
      ) : (
        views.map((v) => (
          <GroupCard
            key={v.group.id}
            group={v.group}
            totalCents={v.totalCents}
            myBalance={v.me ? v.balances.get(v.me.id) ?? 0 : null}
            count={v.activeMembers.length}
          />
        ))
      )}
      {tab === 'active' && views.length > 0 && <Button title="Nova conta" icon="add" variant="secondary" onPress={() => router.push('/group/new')} style={{ marginTop: 8 }} />}
    </Screen>
  );
}
