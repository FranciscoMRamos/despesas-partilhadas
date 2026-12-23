import { router } from 'expo-router';
import { useMemo, useState } from 'react';

import { GroupCard } from '@/components/items';
import { LanguageButton } from '@/components/language-button';
import { Button, Card, EmptyState, IconButton, Loading, Row, Screen, Segmented, Spacer } from '@/components/ui';
import { buildGroupView } from '@/lib/derive';
import { useAuth } from '@/providers/auth';
import { useAppData } from '@/providers/data';
import { useI18n } from '@/providers/i18n';

export default function Groups() {
  const { session } = useAuth();
  const { t } = useI18n();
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
    <Screen title={t('tab.groups')} headerRight={() => (
        <Row gap={0}>
          <LanguageButton />
          <IconButton icon="add-circle" size={28} label={t('groups.new')} onPress={() => router.push('/group/new')} />
        </Row>
      )}>
      <Segmented
        value={tab}
        onChange={setTab}
        options={[
          { value: 'active', label: t('groups.tabActive') },
          { value: 'archived', label: t('groups.tabArchived') },
        ]}
      />
      <Spacer h={14} />
      {views.length === 0 ? (
        <Card>
          {tab === 'active' ? (
            <EmptyState
              icon="wallet-outline"
              title={t('groups.emptyTitle')}
              text={t('groups.emptyText')}
              action={<Button title={t('groups.new')} icon="add" onPress={() => router.push('/group/new')} />}
            />
          ) : (
            <EmptyState icon="archive-outline" title={t('groups.noArchived')} text={t('groups.noArchivedText')} />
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
      {tab === 'active' && views.length > 0 && <Button title={t('groups.new')} icon="add" variant="secondary" onPress={() => router.push('/group/new')} style={{ marginTop: 8 }} />}
    </Screen>
  );
}
