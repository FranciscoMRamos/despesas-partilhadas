import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ColorPicker, IconPicker } from '@/components/pickers';
import { Avatar, Button, Card, Chip, Field, IconButton, IconCircle, Row, Screen, SectionTitle, Spacer, Text } from '@/components/ui';
import type { Key } from '@/i18n';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { useAppData, useRefresh } from '@/providers/data';
import { useAuth } from '@/providers/auth';
import { useI18n } from '@/providers/i18n';

const SUGGESTIONS: { name: Key; icon: string }[] = [
  { name: 'sug.house', icon: 'home' },
  { name: 'sug.couple', icon: 'heart' },
  { name: 'sug.trip', icon: 'airplane' },
  { name: 'sug.gifts', icon: 'gift' },
  { name: 'sug.holidays', icon: 'sunny' },
  { name: 'sug.friends', icon: 'people' },
  { name: 'sug.dinners', icon: 'restaurant' },
];

export default function NewGroup() {
  const refresh = useRefresh();
  const { t } = useI18n();
  const { session } = useAuth();
  const { data } = useAppData();
  const myName = data.profiles.find((p) => p.id === session?.user.id)?.display_name || t('newGroup.me');
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [icon, setIcon] = useState('wallet');
  const [color, setColor] = useState('#4F7CAC');
  const [people, setPeople] = useState<string[]>([]);
  const [person, setPerson] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const addPerson = () => {
    const n = person.trim();
    if (n && !people.includes(n)) setPeople([...people, n]);
    setPerson('');
  };

  const save = async () => {
    setError(null);
    setLoading(true);
    try {
      const all = person.trim() ? [...people, person.trim()] : people;
      const id = await api.createGroup({ name: name.trim(), description, icon, color, participants: all });
      await refresh();
      router.replace(`/group/${id}`);
    } catch (e) {
      setError(errorMessage(e));
    } finally {
      setLoading(false);
    }
  };

  return (
    <Screen>
      <Row>
        <IconCircle icon={icon} color={color} size={56} />
        <View style={{ flex: 1 }}>
          <Field label={t('newGroup.name')} value={name} onChangeText={setName} placeholder={t('newGroup.namePh')} autoFocus maxLength={80} />
        </View>
      </Row>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
        {SUGGESTIONS.map((s) => (
          <Chip key={s.name} label={t(s.name)} selected={name === t(s.name)} onPress={() => (setName(t(s.name)), setIcon(s.icon))} />
        ))}
      </View>
      <Spacer h={8} />
      <Field label={t('newGroup.description')} value={description} onChangeText={setDescription} placeholder={t('newGroup.descriptionPh')} maxLength={500} />

      <SectionTitle>{t('newGroup.participants')}</SectionTitle>
      <Card style={{ paddingVertical: 8 }}>
        <Row style={{ paddingVertical: 6 }}>
          <Avatar name={myName} size={32} />
          <Text style={{ flex: 1 }}>{t('common.you', { name: myName })}</Text>
          <Text variant="caption" muted>
            {t('newGroup.admin')}
          </Text>
        </Row>
        {people.map((p) => (
          <Row key={p} style={{ paddingVertical: 6 }}>
            <Avatar name={p} size={32} />
            <Text style={{ flex: 1 }}>{p}</Text>
            <IconButton icon="close-circle" label={t('set.removeName', { name: p })} onPress={() => setPeople(people.filter((x) => x !== p))} />
          </Row>
        ))}
      </Card>
      <Spacer h={10} />
      <Row gap={8}>
        <View style={{ flex: 1 }}>
          <Field value={person} onChangeText={setPerson} placeholder={t('newGroup.personPh')} onSubmitEditing={addPerson} returnKeyType="done" style={{ marginBottom: 0 }} />
        </View>
        <Button title={t('common.add')} small variant="secondary" onPress={addPerson} disabled={!person.trim()} style={{ marginBottom: 14, height: 48 }} />
      </Row>
      <Text variant="caption" muted>
        {t('newGroup.hint')}
      </Text>

      <SectionTitle>{t('common.icon')}</SectionTitle>
      <IconPicker value={icon} color={color} onChange={setIcon} />
      <SectionTitle>{t('common.color')}</SectionTitle>
      <ColorPicker value={color} onChange={setColor} />

      <Spacer h={24} />
      {error && (
        <Text color="#DC2626" style={{ marginBottom: 10 }}>
          {error}
        </Text>
      )}
      <Button title={t('newGroup.create')} onPress={save} loading={loading} disabled={!name.trim()} />
    </Screen>
  );
}
