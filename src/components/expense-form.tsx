import AsyncStorage from '@react-native-async-storage/async-storage';
import { router } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { api } from '@/lib/api';
import { buildGroupView } from '@/lib/derive';
import { errorMessage } from '@/lib/errors';
import { addDaysISO, parseAmount, parseDateInput, todayISO } from '@/lib/format';
import { splitEqually } from '@/lib/settle';
import type { Expense } from '@/lib/types';
import { useAuth } from '@/providers/auth';
import { useAppData, useRefresh } from '@/providers/data';
import { useI18n } from '@/providers/i18n';
import { useTheme } from '@/providers/theme';

import { Avatar, Button, Card, Chip, EmptyState, Field, MAX_WIDTH, Row, SectionTitle, Spacer, Text } from './ui';

const LAST_GROUP_KEY = 'last-group';

export function ExpenseForm({ expense, initialGroupId, onDone }: { expense?: Expense; initialGroupId?: string; onDone?: () => void }) {
  const { colors } = useTheme();
  const { t, formatMoney, formatDateShort, centsToInput } = useI18n();
  const insets = useSafeAreaInsets();
  const { session } = useAuth();
  const { data } = useAppData();
  const refresh = useRefresh();
  const uid = session?.user.id;

  const groups = useMemo(
    () => data.groups.filter((g) => !g.archived_at && data.members.some((m) => m.group_id === g.id && m.user_id === uid && !m.removed_at)),
    [data, uid],
  );

  const [groupId, setGroupId] = useState<string | undefined>(expense?.group_id ?? initialGroupId);
  const [amount, setAmount] = useState(expense ? centsToInput(expense.amount_cents) : '');
  const [description, setDescription] = useState(expense?.description ?? '');
  const [categoryId, setCategoryId] = useState<string | null>(expense?.category_id ?? null);
  const [date, setDate] = useState(expense?.expense_date ?? todayISO());
  const [dateText, setDateText] = useState('');
  const [paidByState, setPaidBy] = useState<string | undefined>(expense?.paid_by);
  // null = todos os participantes ativos da conta (valor por omissão)
  const [participantsState, setParticipants] = useState<string[] | null>(expense?.expense_shares.map((s) => s.member_id) ?? null);
  const [notes, setNotes] = useState(expense?.notes ?? '');
  const [showMore, setShowMore] = useState(!!expense?.notes);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // conta por omissão: a última usada (ou a única)
  useEffect(() => {
    if (groupId || groups.length === 0) return;
    AsyncStorage.getItem(LAST_GROUP_KEY)
      .then((last) => setGroupId(groups.find((g) => g.id === last)?.id ?? groups[groups.length - 1].id))
      .catch(() => setGroupId(groups[0].id));
  }, [groups, groupId]);

  const view = useMemo(() => (groupId ? buildGroupView(data, groupId, uid) : null), [data, groupId, uid]);

  // por omissão: quem pagou = eu; divide por todos
  const paidBy = paidByState ?? view?.me?.id ?? view?.activeMembers[0]?.id;
  const participants = participantsState ?? view?.activeMembers.map((m) => m.id) ?? [];

  const changeGroup = (gid: string) => {
    if (gid === groupId) return;
    setGroupId(gid);
    setPaidBy(undefined);
    setParticipants(null);
    setCategoryId((c) => (c && data.categories.some((x) => x.id === c && x.group_id === null) ? c : null));
  };

  const cents = parseAmount(amount);
  const shares = cents ? splitEqually(cents, participants) : [];
  const perPerson = shares.length ? shares[0].shareCents : 0;
  const uneven = shares.some((s) => s.shareCents !== perPerson);

  if (groups.length === 0 && !expense)
    return (
      <View style={{ flex: 1, backgroundColor: colors.bg, padding: 16 }}>
        <EmptyState
          icon="wallet-outline"
          title={t('form.noGroupTitle')}
          text={t('form.noGroupText')}
          action={<Button title={t('groups.new')} icon="add" onPress={() => router.replace('/group/new')} />}
        />
      </View>
    );

  const toggle = (mid: string) => setParticipants(participants.includes(mid) ? participants.filter((x) => x !== mid) : [...participants, mid]);

  const save = async () => {
    setError(null);
    if (!view || !groupId) return setError(t('form.errGroup'));
    if (!cents) return setError(t('form.errAmount', { example: centsToInput(1250) }));
    if (!description.trim()) return setError(t('err.invalid_description'));
    if (!paidBy) return setError(t('form.errPayer'));
    if (participants.length === 0) return setError(t('err.no_participants'));
    setSaving(true);
    try {
      await api.saveExpense({
        id: expense?.id,
        groupId,
        description: description.trim(),
        amountCents: cents,
        categoryId,
        date,
        paidBy,
        participants,
        notes: notes.trim() || null,
        expectedVersion: expense?.version,
      });
      AsyncStorage.setItem(LAST_GROUP_KEY, groupId).catch(() => {});
      await refresh();
      if (onDone) onDone();
      else if (router.canGoBack()) router.back();
      else router.replace(`/group/${groupId}`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setSaving(false);
    }
  };

  return (
    <KeyboardAvoidingView style={{ flex: 1, backgroundColor: colors.bg }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
      <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ padding: 16, paddingBottom: 40 + insets.bottom, width: '100%', maxWidth: MAX_WIDTH, alignSelf: 'center' }}>
        {/* VALOR */}
        <Card style={{ alignItems: 'center', paddingVertical: 20 }}>
          <Row gap={6}>
            <TextInput
              value={amount}
              onChangeText={setAmount}
              placeholder={centsToInput(0)}
              placeholderTextColor={colors.faint}
              keyboardType="decimal-pad"
              autoFocus={!expense}
              accessibilityLabel={t('form.amount')}
              style={{ fontSize: 44, fontWeight: '700', color: colors.text, minWidth: 120, textAlign: 'center', fontVariant: ['tabular-nums'] }}
            />
            <Text variant="title" muted>
              €
            </Text>
          </Row>
          {cents && participants.length > 0 ? (
            <Text muted variant="caption">
              {participants.length === 1
                ? t('form.onePerson')
                : `${t('form.perPerson', { n: participants.length, amount: formatMoney(perPerson) })}${uneven ? ` · ${t('form.uneven')}` : ''}`}
            </Text>
          ) : null}
        </Card>
        <Spacer h={12} />
        <Field value={description} onChangeText={setDescription} placeholder={t('form.descriptionPh')} maxLength={120} returnKeyType="done" />

        {/* CONTA */}
        {!expense && groups.length > 1 && (
          <>
            <SectionTitle>{t('common.group')}</SectionTitle>
            <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
              {groups.map((g) => (
                <Chip key={g.id} label={g.name} icon={g.icon as never} color={g.color} selected={g.id === groupId} onPress={() => changeGroup(g.id)} />
              ))}
            </ScrollView>
          </>
        )}

        {view && (
          <>
            {/* QUEM PAGOU */}
            <SectionTitle>{t('form.whoPaid')}</SectionTitle>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {view.activeMembers.map((m) => (
                <Chip key={m.id} label={m.id === view.me?.id ? t('common.me', { name: m.display_name }) : m.display_name} selected={paidBy === m.id} onPress={() => setPaidBy(m.id)} />
              ))}
            </View>

            {/* PARA QUEM */}
            <SectionTitle
              action={{
                label: participants.length === view.activeMembers.length ? t('form.none') : t('form.everyone'),
                onPress: () => setParticipants(participants.length === view.activeMembers.length ? [] : view.activeMembers.map((m) => m.id)),
              }}>
              {t('form.split')}
            </SectionTitle>
            <Card style={{ paddingVertical: 4 }}>
              {view.activeMembers.map((m) => {
                const on = participants.includes(m.id);
                const share = shares.find((s) => s.memberId === m.id)?.shareCents;
                return (
                  <Pressable key={m.id} onPress={() => toggle(m.id)} accessibilityRole="checkbox" accessibilityState={{ checked: on }}>
                    <Row style={{ paddingVertical: 9, opacity: on ? 1 : 0.5 }}>
                      <View
                        style={{
                          width: 22,
                          height: 22,
                          borderRadius: 7,
                          borderWidth: 2,
                          borderColor: on ? colors.primary : colors.faint,
                          backgroundColor: on ? colors.primary : 'transparent',
                          alignItems: 'center',
                          justifyContent: 'center',
                        }}>
                        {on && <Text color={colors.onPrimary} style={{ fontSize: 13, fontWeight: '800' }}>✓</Text>}
                      </View>
                      <Avatar name={m.display_name} seed={m.id} size={30} />
                      <Text style={{ flex: 1 }}>{m.id === view.me?.id ? t('common.me', { name: m.display_name }) : m.display_name}</Text>
                      <Text muted style={{ fontVariant: ['tabular-nums'] }}>
                        {on && share !== undefined ? formatMoney(share) : on ? '—' : t('form.excluded')}
                      </Text>
                    </Row>
                  </Pressable>
                );
              })}
            </Card>

            {/* CATEGORIA */}
            <SectionTitle>{t('common.category')}</SectionTitle>
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
              {view.categories.map((c) => (
                <Chip key={c.id} label={c.name} icon={c.icon as never} color={c.color} selected={categoryId === c.id} onPress={() => setCategoryId(categoryId === c.id ? null : c.id)} />
              ))}
            </View>

            {/* DATA */}
            <SectionTitle>{t('form.date')}</SectionTitle>
            <Row gap={8} style={{ flexWrap: 'wrap' }}>
              <Chip label={t('common.today')} selected={date === todayISO()} onPress={() => (setDate(todayISO()), setDateText(''))} />
              <Chip label={t('common.yesterday')} selected={date === addDaysISO(todayISO(), -1)} onPress={() => (setDate(addDaysISO(todayISO(), -1)), setDateText(''))} />
              <Chip label={t('form.minusDay')} onPress={() => (setDate(addDaysISO(date, -1)), setDateText(''))} />
              <Chip label={t('form.plusDay')} onPress={() => (setDate(addDaysISO(date, 1)), setDateText(''))} />
              <Text muted>{formatDateShort(date)}</Text>
            </Row>
            <Spacer h={8} />
            <Field
              value={dateText}
              onChangeText={(v) => {
                setDateText(v);
                const iso = parseDateInput(v);
                if (iso) setDate(iso);
              }}
              placeholder={t('form.otherDate')}
              keyboardType="numbers-and-punctuation"
              error={dateText && !parseDateInput(dateText) ? t('form.dateFormat', { example: formatDateShort('2026-12-21') }) : null}
            />

            {/* NOTAS */}
            {showMore ? (
              <Field label={t('exp.notes')} value={notes} onChangeText={setNotes} placeholder={t('common.optional')} multiline maxLength={1000} />
            ) : (
              <Button title={t('form.addNote')} icon="document-text-outline" variant="ghost" small onPress={() => setShowMore(true)} style={{ alignSelf: 'flex-start' }} />
            )}
          </>
        )}

        <Spacer h={16} />
        {error && (
          <Text color={colors.danger} style={{ marginBottom: 10 }}>
            {error}
          </Text>
        )}
        <Button title={expense ? t('common.saveChanges') : t('exp.add')} icon="checkmark" onPress={save} loading={saving} />
      </ScrollView>
    </KeyboardAvoidingView>
  );
}
