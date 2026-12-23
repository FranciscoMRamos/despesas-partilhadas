import { useQuery } from '@tanstack/react-query';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ColorPicker, IconPicker } from '@/components/pickers';
import {
  Avatar,
  Button,
  Card,
  Divider,
  EmptyState,
  Field,
  IconButton,
  IconCircle,
  ListItem,
  Loading,
  Row,
  Screen,
  SectionTitle,
  Spacer,
  Text,
  confirmAsync,
  notify,
  type IconName,
} from '@/components/ui';
import type { I18n } from '@/i18n';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { inviteMessage, inviteUrl, openInviteEmail, shareText } from '@/lib/share';
import type { ActivityEntry, Member } from '@/lib/types';
import { useAuth } from '@/providers/auth';
import { useGroupView, useRefresh } from '@/providers/data';
import { useI18n } from '@/providers/i18n';
import { useTheme } from '@/providers/theme';

const CATEGORY_ICONS: IconName[] = ['pricetag', 'basket', 'shirt', 'fitness', 'book', 'paw', 'construct', 'cafe', 'beer', 'ticket', 'bed', 'phone-portrait'];

export default function GroupSettings() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
  const i18n = useI18n();
  const { t, formatMoney } = i18n;
  const { session } = useAuth();
  const { view, ready } = useGroupView(id);
  const refresh = useRefresh();

  const [busy, setBusy] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [newMember, setNewMember] = useState('');
  const [editing, setEditing] = useState<{ id: string; name: string } | null>(null);
  const [form, setForm] = useState({ name: '', description: '', icon: 'wallet', color: '#4F7CAC' });
  const [catName, setCatName] = useState('');
  const [catIcon, setCatIcon] = useState<IconName>('pricetag');

  const groupSig = view ? `${view.group.id}|${view.group.name}|${view.group.description}|${view.group.icon}|${view.group.color}` : '';
  const [syncedSig, setSyncedSig] = useState('');
  if (view && groupSig !== syncedSig) {
    setSyncedSig(groupSig);
    setForm({ name: view.group.name, description: view.group.description ?? '', icon: view.group.icon, color: view.group.color });
  }

  const activity = useQuery({ queryKey: ['activity', id, view?.expenses.length, view?.settlements.length], queryFn: () => api.activity(id!), enabled: !!id && !!view });

  if (!ready) return <Loading />;
  if (!view) return <Screen><EmptyState icon="alert-circle-outline" title={t('group.notFound')} /></Screen>;

  const { group, isAdmin, me } = view;
  const archived = !!group.archived_at;

  const run = async (key: string, fn: () => Promise<unknown>, after?: () => void) => {
    setBusy(key);
    try {
      await fn();
      await refresh();
      after?.();
    } catch (e) {
      notify(t('set.failed'), errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const shareLink = () =>
    run('link', async () => {
      const token = await api.createInvite(group.id);
      await shareText(inviteMessage(group.name, token), inviteUrl(token));
    });

  const inviteByEmail = () =>
    run('email', async () => {
      const e = email.trim().toLowerCase();
      const token = await api.createInvite(group.id, { email: e });
      await openInviteEmail(e, group.name, token);
      setEmail('');
      notify(t('set.inviteCreated'), t('set.inviteCreatedText', { email: e }));
    });

  const invitePlaceholder = (m: Member) =>
    run(`inv-${m.id}`, async () => {
      const token = await api.createInvite(group.id, { memberId: m.id });
      await shareText(`${t('share.hello', { name: m.display_name })} ${inviteMessage(group.name, token)}`, inviteUrl(token));
    });

  const removeMember = async (m: Member) => {
    const isMe = m.id === me?.id;
    const bal = view.balances.get(m.id) ?? 0;
    if (bal !== 0)
      return notify(t('set.balanceTitle'), t(isMe ? 'set.balanceLeave' : 'set.balanceRemove', { name: m.display_name, amount: formatMoney(bal, { sign: true }) }));
    // quem tinha conta pode ter guardado links: a base de dados anula os convites ativos
    const text = [t(isMe ? 'set.leaveText' : 'set.removeText'), m.user_id ? t('set.invitesRevoked') : ''].filter(Boolean).join('\n\n');
    const ok = await confirmAsync(
      isMe ? t('set.leaveQ') : t('set.removeQ', { name: m.display_name }),
      text,
      isMe ? t('common.leave') : t('common.remove'),
      true,
    );
    if (!ok) return;
    run(`rm-${m.id}`, () => api.removeMember(m.id), isMe ? () => router.replace('/groups') : undefined);
  };

  const removed = view.members.filter((m) => m.removed_at);
  const customCats = view.categories.filter((c) => c.group_id === group.id);

  return (
    <Screen>
      {archived && (
        <Card style={{ backgroundColor: colors.cardAlt, marginBottom: 8 }}>
          <Text>{t('set.archivedNote')}</Text>
        </Card>
      )}

      {/* CONVIDAR */}
      {!archived && (
        <>
          <SectionTitle>{t('set.invitePeople')}</SectionTitle>
          <Card>
            <Text muted variant="caption">
              {t('set.inviteText')}
            </Text>
            <Spacer h={10} />
            <Button title={t('set.shareLink')} icon="share-social" onPress={shareLink} loading={busy === 'link'} />
            <Spacer h={16} />
            <Field label={t('set.orEmail')} value={email} onChangeText={setEmail} placeholder={t('auth.emailPh')} autoCapitalize="none" keyboardType="email-address" />
            <Button title={t('set.sendEmail')} icon="mail" variant="secondary" onPress={inviteByEmail} loading={busy === 'email'} disabled={!/^\S+@\S+\.\S+$/.test(email.trim())} />
          </Card>
        </>
      )}

      {/* PARTICIPANTES */}
      <SectionTitle>{t('set.participantsN', { n: view.activeMembers.length })}</SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        {view.activeMembers.map((m, i) => {
          const isMe = m.id === me?.id;
          const canEdit = !archived && (isAdmin || isMe);
          if (editing?.id === m.id)
            return (
              <View key={m.id} style={{ paddingVertical: 8 }}>
                {i > 0 && <Divider />}
                <Field label={t('common.name')} value={editing.name} onChangeText={(v) => setEditing({ id: m.id, name: v })} autoFocus maxLength={60} />
                <Row>
                  <Button title={t('common.cancel')} small variant="ghost" onPress={() => setEditing(null)} />
                  <Button
                    title={t('common.save')}
                    small
                    disabled={!editing.name.trim()}
                    loading={busy === `ed-${m.id}`}
                    onPress={() => run(`ed-${m.id}`, () => api.updateMember(m.id, editing.name.trim()), () => setEditing(null))}
                  />
                </Row>
              </View>
            );
          return (
            <View key={m.id}>
              {i > 0 && <Divider />}
              <ListItem
                left={<Avatar name={m.display_name} seed={m.id} />}
                title={isMe ? t('common.you', { name: m.display_name }) : m.display_name}
                subtitle={m.user_id ? (m.role === 'admin' ? t('set.admin') : t('set.member')) : t('set.noAccount')}
                right={
                  <Row gap={0}>
                    {!m.user_id && !archived && (
                      <Button title={t('group.invite')} small variant="secondary" loading={busy === `inv-${m.id}`} onPress={() => invitePlaceholder(m)} />
                    )}
                    {canEdit && <IconButton icon="create-outline" size={20} label={t('set.rename', { name: m.display_name })} onPress={() => setEditing({ id: m.id, name: m.display_name })} />}
                    {isAdmin && !archived && m.user_id && !isMe && (
                      <IconButton
                        icon={m.role === 'admin' ? 'shield' : 'shield-outline'}
                        size={20}
                        label={m.role === 'admin' ? t('set.removeAdmin') : t('set.makeAdmin')}
                        onPress={() => run(`role-${m.id}`, () => api.updateMember(m.id, m.display_name, m.role === 'admin' ? 'member' : 'admin'))}
                      />
                    )}
                    {canEdit && (
                      <IconButton icon={isMe ? 'exit-outline' : 'trash-outline'} size={20} color={colors.danger} label={isMe ? t('set.leave') : t('set.removeName', { name: m.display_name })} onPress={() => removeMember(m)} />
                    )}
                  </Row>
                }
              />
            </View>
          );
        })}
      </Card>
      {!archived && (
        <Row gap={8} style={{ marginTop: 10, alignItems: 'flex-start' }}>
          <View style={{ flex: 1 }}>
            <Field value={newMember} onChangeText={setNewMember} placeholder={t('set.addByName')} maxLength={60} />
          </View>
          <Button
            title={t('common.add')}
            small
            variant="secondary"
            style={{ height: 48 }}
            disabled={!newMember.trim()}
            loading={busy === 'add'}
            onPress={() => run('add', () => api.addMember(group.id, newMember.trim()), () => setNewMember(''))}
          />
        </Row>
      )}
      {removed.length > 0 && (
        <Text variant="caption" muted>
          {t('set.former', { names: removed.map((m) => m.display_name).join(', ') })}
        </Text>
      )}

      {/* EDITAR CONTA */}
      {isAdmin && !archived && (
        <>
          <SectionTitle>{t('set.edit')}</SectionTitle>
          <Card>
            <Row>
              <IconCircle icon={form.icon} color={form.color} size={48} />
              <View style={{ flex: 1 }}>
                <Field label={t('common.name')} value={form.name} onChangeText={(v) => setForm({ ...form, name: v })} maxLength={80} />
              </View>
            </Row>
            <Field label={t('common.description')} value={form.description} onChangeText={(v) => setForm({ ...form, description: v })} maxLength={500} />
            <Text variant="caption" muted style={{ marginBottom: 8, fontWeight: '600' }}>
              {t('common.icon')}
            </Text>
            <IconPicker value={form.icon} color={form.color} onChange={(ic) => setForm({ ...form, icon: ic })} />
            <Text variant="caption" muted style={{ marginVertical: 8, fontWeight: '600' }}>
              {t('common.color')}
            </Text>
            <ColorPicker value={form.color} onChange={(c) => setForm({ ...form, color: c })} />
            <Spacer />
            <Button title={t('common.saveChanges')} disabled={!form.name.trim()} loading={busy === 'save'} onPress={() => run('save', () => api.updateGroup(group.id, form), () => notify(t('common.saved')))} />
          </Card>
        </>
      )}

      {/* CATEGORIAS */}
      <SectionTitle>{t('set.categories')}</SectionTitle>
      <Card>
        {customCats.length === 0 && (
          <Text muted variant="caption" style={{ marginBottom: 10 }}>
            {t('set.noCategories')}
          </Text>
        )}
        {customCats.map((c) => (
          <ListItem
            key={c.id}
            left={<IconCircle icon={c.icon} color={c.color} size={34} />}
            title={c.name}
            right={
              !archived ? (
                <IconButton
                  icon="trash-outline"
                  size={18}
                  color={colors.danger}
                  label={t('set.deleteCatLabel', { name: c.name })}
                  onPress={async () => {
                    if (await confirmAsync(t('set.deleteCatQ'), t('set.deleteCatText', { name: c.name }), t('set.deleteCat'), true)) run(`cat-${c.id}`, () => api.deleteCategory(c.id));
                  }}
                />
              ) : undefined
            }
          />
        ))}
        {!archived && (
          <>
            <Field value={catName} onChangeText={setCatName} placeholder={t('set.catPh')} maxLength={40} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              {CATEGORY_ICONS.map((ic) => (
                <IconButton key={ic} icon={ic} color={ic === catIcon ? colors.primary : colors.faint} label={ic} onPress={() => setCatIcon(ic)} />
              ))}
            </View>
            <Button
              title={t('set.createCat')}
              small
              variant="secondary"
              disabled={!catName.trim()}
              loading={busy === 'cat'}
              onPress={() => run('cat', () => api.addCategory(group.id, catName, catIcon, group.color), () => setCatName(''))}
            />
          </>
        )}
      </Card>

      {/* ATIVIDADE */}
      <SectionTitle>{t('set.activity')}</SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        {(activity.data ?? []).slice(0, 30).map((a, i) => (
          <View key={a.id}>
            {i > 0 && <Divider />}
            <ListItem title={describeActivity(i18n, a, view.memberById, view.members, session?.user.id)} subtitle={i18n.formatDateTime(a.created_at)} />
          </View>
        ))}
        {activity.data?.length === 0 && <Text muted>{t('set.noActivity')}</Text>}
      </Card>

      {/* ZONA DE GESTÃO */}
      {isAdmin && (
        <>
          <SectionTitle>{t('set.manage')}</SectionTitle>
          <Button
            title={archived ? t('set.unarchive') : t('set.archive')}
            icon={archived ? 'refresh' : 'archive-outline'}
            variant="secondary"
            loading={busy === 'arch'}
            onPress={async () => {
              if (archived || (await confirmAsync(t('set.archiveQ'), t('set.archiveText'), t('set.archiveOk'))))
                run('arch', () => api.setArchived(group.id, !archived));
            }}
          />
          <Spacer h={10} />
          <Button
            title={t('set.delete')}
            icon="trash"
            variant="danger"
            loading={busy === 'del'}
            onPress={async () => {
              const ok = await confirmAsync(
                t('set.deleteQ', { name: group.name }),
                t('set.deleteText', { n: view.expenses.length }),
                t('set.deleteOk'),
                true,
              );
              if (ok) run('del', () => api.deleteGroup(group.id), () => router.replace('/groups'));
            }}
          />
        </>
      )}
    </Screen>
  );
}

function describeActivity({ t, formatMoney }: I18n, a: ActivityEntry, byId: Map<string, Member>, members: Member[], uid?: string) {
  const who = a.actor === uid ? t('act.you') : members.find((m) => m.user_id === a.actor)?.display_name ?? t('act.someone');
  const d = a.details as Record<string, string | number | null>;
  const money = (v: unknown) => (typeof v === 'number' ? formatMoney(v) : '');
  const what = String(d.description ?? '');
  const amount = money(d.amount_cents);
  const name = String(d.name ?? '');
  switch (`${a.entity}:${a.action}`) {
    case 'expense:create':
      return t('act.expenseCreate', { who, what, amount });
    case 'expense:update':
      return `${t('act.expenseUpdate', { who, what })}${d.previous_amount_cents !== d.amount_cents ? ` (${money(d.previous_amount_cents)} → ${amount})` : ''}`;
    case 'expense:delete':
      return t('act.expenseDelete', { who, what, amount });
    case 'settlement:create':
      return t('act.paymentCreate', { who, amount, from: byId.get(String(d.from))?.display_name ?? '?', to: byId.get(String(d.to))?.display_name ?? '?' });
    case 'settlement:delete':
      return t('act.paymentDelete', { who, amount });
    case 'member:create':
      return t('act.memberCreate', { who, name });
    case 'member:update':
      return t('act.memberUpdate', { who, name });
    case 'member:delete':
      return t('act.memberDelete', { who, name });
    case 'member:join':
      return t('act.memberJoin', { who });
    case 'invite:create':
      return d.email ? t('act.inviteFor', { who, email: d.email }) : t('act.invite', { who });
    case 'group:create':
      return t('act.groupCreate', { who });
    case 'group:update':
      return t('act.groupUpdate', { who });
    case 'group:archive':
      return t('act.groupArchive', { who });
    case 'group:unarchive':
      return t('act.groupUnarchive', { who });
    default:
      return `${who}: ${a.action} ${a.entity}`;
  }
}
