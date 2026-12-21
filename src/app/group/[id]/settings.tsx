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
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { formatMoney } from '@/lib/format';
import { inviteMessage, inviteUrl, openInviteEmail, shareText } from '@/lib/share';
import type { ActivityEntry, Member } from '@/lib/types';
import { useAuth } from '@/providers/auth';
import { useGroupView, useRefresh } from '@/providers/data';
import { useTheme } from '@/providers/theme';

const CATEGORY_ICONS: IconName[] = ['pricetag', 'basket', 'shirt', 'fitness', 'book', 'paw', 'construct', 'cafe', 'beer', 'ticket', 'bed', 'phone-portrait'];

export default function GroupSettings() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { colors } = useTheme();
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
  if (!view) return <Screen><EmptyState icon="alert-circle-outline" title="Conta não encontrada" /></Screen>;

  const { group, isAdmin, me } = view;
  const archived = !!group.archived_at;

  const run = async (key: string, fn: () => Promise<unknown>, after?: () => void) => {
    setBusy(key);
    try {
      await fn();
      await refresh();
      after?.();
    } catch (e) {
      notify('Não foi possível concluir', errorMessage(e));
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
      notify('Convite criado', `Quando ${e} entrar na app com este email, verá o convite. Também abrimos uma mensagem de email com o link para enviares.`);
    });

  const invitePlaceholder = (m: Member) =>
    run(`inv-${m.id}`, async () => {
      const token = await api.createInvite(group.id, { memberId: m.id });
      await shareText(`Olá ${m.display_name}! ${inviteMessage(group.name, token)}`, inviteUrl(token));
    });

  const removeMember = async (m: Member) => {
    const isMe = m.id === me?.id;
    const bal = view.balances.get(m.id) ?? 0;
    if (bal !== 0) return notify('Saldo por acertar', `${m.display_name} tem um saldo de ${formatMoney(bal, { sign: true })}. Acerta as contas antes de ${isMe ? 'saíres' : 'removeres esta pessoa'}.`);
    const ok = await confirmAsync(
      isMe ? 'Sair da conta?' : `Remover ${m.display_name}?`,
      isMe ? 'Deixas de ter acesso a esta conta. As despesas antigas mantêm-se no histórico.' : 'A pessoa deixa de participar nesta conta. As despesas antigas mantêm-se no histórico.',
      isMe ? 'Sair' : 'Remover',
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
          <Text>Esta conta está arquivada: pode ser consultada mas não alterada.</Text>
        </Card>
      )}

      {/* CONVIDAR */}
      {!archived && (
        <>
          <SectionTitle>Convidar pessoas</SectionTitle>
          <Card>
            <Text muted variant="caption">
              Envia um link: quem o abrir cria a sua conta e entra diretamente nesta conta partilhada.
            </Text>
            <Spacer h={10} />
            <Button title="Partilhar link de convite" icon="share-social" onPress={shareLink} loading={busy === 'link'} />
            <Spacer h={16} />
            <Field label="Ou convidar por email" value={email} onChangeText={setEmail} placeholder="nome@exemplo.pt" autoCapitalize="none" keyboardType="email-address" />
            <Button title="Enviar convite por email" icon="mail" variant="secondary" onPress={inviteByEmail} loading={busy === 'email'} disabled={!/^\S+@\S+\.\S+$/.test(email.trim())} />
          </Card>
        </>
      )}

      {/* PARTICIPANTES */}
      <SectionTitle>{`Participantes (${view.activeMembers.length})`}</SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        {view.activeMembers.map((m, i) => {
          const isMe = m.id === me?.id;
          const canEdit = !archived && (isAdmin || isMe);
          if (editing?.id === m.id)
            return (
              <View key={m.id} style={{ paddingVertical: 8 }}>
                {i > 0 && <Divider />}
                <Field label="Nome" value={editing.name} onChangeText={(t) => setEditing({ id: m.id, name: t })} autoFocus maxLength={60} />
                <Row>
                  <Button title="Cancelar" small variant="ghost" onPress={() => setEditing(null)} />
                  <Button
                    title="Guardar"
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
                title={isMe ? `${m.display_name} (tu)` : m.display_name}
                subtitle={m.user_id ? (m.role === 'admin' ? 'Administrador' : 'Participante') : 'Ainda sem conta na app'}
                right={
                  <Row gap={0}>
                    {!m.user_id && !archived && (
                      <Button title="Convidar" small variant="secondary" loading={busy === `inv-${m.id}`} onPress={() => invitePlaceholder(m)} />
                    )}
                    {canEdit && <IconButton icon="create-outline" size={20} label={`Mudar o nome de ${m.display_name}`} onPress={() => setEditing({ id: m.id, name: m.display_name })} />}
                    {isAdmin && !archived && m.user_id && !isMe && (
                      <IconButton
                        icon={m.role === 'admin' ? 'shield' : 'shield-outline'}
                        size={20}
                        label={m.role === 'admin' ? 'Retirar administrador' : 'Tornar administrador'}
                        onPress={() => run(`role-${m.id}`, () => api.updateMember(m.id, m.display_name, m.role === 'admin' ? 'member' : 'admin'))}
                      />
                    )}
                    {canEdit && (
                      <IconButton icon={isMe ? 'exit-outline' : 'trash-outline'} size={20} color={colors.danger} label={isMe ? 'Sair da conta' : `Remover ${m.display_name}`} onPress={() => removeMember(m)} />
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
            <Field value={newMember} onChangeText={setNewMember} placeholder="Adicionar pessoa pelo nome" maxLength={60} />
          </View>
          <Button
            title="Adicionar"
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
          {`Antigos participantes: ${removed.map((m) => m.display_name).join(', ')}`}
        </Text>
      )}

      {/* EDITAR CONTA */}
      {isAdmin && !archived && (
        <>
          <SectionTitle>Editar conta</SectionTitle>
          <Card>
            <Row>
              <IconCircle icon={form.icon} color={form.color} size={48} />
              <View style={{ flex: 1 }}>
                <Field label="Nome" value={form.name} onChangeText={(t) => setForm({ ...form, name: t })} maxLength={80} />
              </View>
            </Row>
            <Field label="Descrição" value={form.description} onChangeText={(t) => setForm({ ...form, description: t })} maxLength={500} />
            <Text variant="caption" muted style={{ marginBottom: 8, fontWeight: '600' }}>
              Ícone
            </Text>
            <IconPicker value={form.icon} color={form.color} onChange={(ic) => setForm({ ...form, icon: ic })} />
            <Text variant="caption" muted style={{ marginVertical: 8, fontWeight: '600' }}>
              Cor
            </Text>
            <ColorPicker value={form.color} onChange={(c) => setForm({ ...form, color: c })} />
            <Spacer />
            <Button title="Guardar alterações" disabled={!form.name.trim()} loading={busy === 'save'} onPress={() => run('save', () => api.updateGroup(group.id, form), () => notify('Guardado'))} />
          </Card>
        </>
      )}

      {/* CATEGORIAS */}
      <SectionTitle>Categorias personalizadas</SectionTitle>
      <Card>
        {customCats.length === 0 && (
          <Text muted variant="caption" style={{ marginBottom: 10 }}>
            Além das categorias pré-definidas, podes criar as tuas (ex.: Animais, Ginásio…).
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
                  label={`Apagar categoria ${c.name}`}
                  onPress={async () => {
                    if (await confirmAsync('Apagar categoria?', `As despesas de "${c.name}" ficam sem categoria.`, 'Apagar', true)) run(`cat-${c.id}`, () => api.deleteCategory(c.id));
                  }}
                />
              ) : undefined
            }
          />
        ))}
        {!archived && (
          <>
            <Field value={catName} onChangeText={setCatName} placeholder="Nome da nova categoria" maxLength={40} />
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
              {CATEGORY_ICONS.map((ic) => (
                <IconButton key={ic} icon={ic} color={ic === catIcon ? colors.primary : colors.faint} label={ic} onPress={() => setCatIcon(ic)} />
              ))}
            </View>
            <Button
              title="Criar categoria"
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
      <SectionTitle>Histórico de alterações</SectionTitle>
      <Card style={{ paddingVertical: 4 }}>
        {(activity.data ?? []).slice(0, 30).map((a, i) => (
          <View key={a.id}>
            {i > 0 && <Divider />}
            <ListItem title={describeActivity(a, view.memberById, view.members, session?.user.id)} subtitle={new Date(a.created_at).toLocaleString('pt-PT', { dateStyle: 'short', timeStyle: 'short' })} />
          </View>
        ))}
        {activity.data?.length === 0 && <Text muted>Sem atividade.</Text>}
      </Card>

      {/* ZONA DE GESTÃO */}
      {isAdmin && (
        <>
          <SectionTitle>Gestão</SectionTitle>
          <Button
            title={archived ? 'Reativar conta' : 'Arquivar conta'}
            icon={archived ? 'refresh' : 'archive-outline'}
            variant="secondary"
            loading={busy === 'arch'}
            onPress={async () => {
              if (archived || (await confirmAsync('Arquivar conta?', 'A conta fica só de consulta. Podes reativá-la mais tarde.', 'Arquivar')))
                run('arch', () => api.setArchived(group.id, !archived));
            }}
          />
          <Spacer h={10} />
          <Button
            title="Eliminar conta"
            icon="trash"
            variant="danger"
            loading={busy === 'del'}
            onPress={async () => {
              const ok = await confirmAsync(
                `Eliminar "${group.name}"?`,
                `Todas as despesas (${view.expenses.length}) e pagamentos desta conta serão apagados para todos os participantes. Esta ação não pode ser desfeita.`,
                'Eliminar definitivamente',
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

function describeActivity(a: ActivityEntry, byId: Map<string, Member>, members: Member[], uid?: string) {
  const who = a.actor === uid ? 'Tu' : members.find((m) => m.user_id === a.actor)?.display_name ?? 'Alguém';
  const d = a.details as Record<string, string | number | null>;
  const money = (v: unknown) => (typeof v === 'number' ? formatMoney(v) : '');
  switch (`${a.entity}:${a.action}`) {
    case 'expense:create':
      return `${who} adicionou "${d.description}" (${money(d.amount_cents)})`;
    case 'expense:update':
      return `${who} editou "${d.description}"${d.previous_amount_cents !== d.amount_cents ? ` (${money(d.previous_amount_cents)} → ${money(d.amount_cents)})` : ''}`;
    case 'expense:delete':
      return `${who} eliminou "${d.description}" (${money(d.amount_cents)})`;
    case 'settlement:create':
      return `${who} registou: ${byId.get(String(d.from))?.display_name ?? '?'} pagou ${money(d.amount_cents)} a ${byId.get(String(d.to))?.display_name ?? '?'}`;
    case 'settlement:delete':
      return `${who} anulou um pagamento de ${money(d.amount_cents)}`;
    case 'member:create':
      return `${who} adicionou ${d.name}`;
    case 'member:update':
      return `${who} alterou o participante ${d.name ?? ''}`;
    case 'member:delete':
      return `${who} removeu ${d.name}`;
    case 'member:join':
      return `${who} entrou na conta`;
    case 'invite:create':
      return `${who} criou um convite${d.email ? ` para ${d.email}` : ''}`;
    case 'group:create':
      return `${who} criou a conta`;
    case 'group:update':
      return `${who} editou a conta`;
    case 'group:archive':
      return `${who} arquivou a conta`;
    case 'group:unarchive':
      return `${who} reativou a conta`;
    default:
      return `${who}: ${a.action} ${a.entity}`;
  }
}
