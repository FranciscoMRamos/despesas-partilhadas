import { router } from 'expo-router';
import { useState } from 'react';
import { View } from 'react-native';

import { ColorPicker, IconPicker } from '@/components/pickers';
import { Avatar, Button, Card, Chip, Field, IconButton, IconCircle, Row, Screen, SectionTitle, Spacer, Text } from '@/components/ui';
import { api } from '@/lib/api';
import { errorMessage } from '@/lib/errors';
import { useAppData, useRefresh } from '@/providers/data';
import { useAuth } from '@/providers/auth';

const SUGGESTIONS = [
  { name: 'Despesas de Casa', icon: 'home' },
  { name: 'Despesas do Casal', icon: 'heart' },
  { name: 'Viagem', icon: 'airplane' },
  { name: 'Prendas', icon: 'gift' },
  { name: 'Férias', icon: 'sunny' },
  { name: 'Amigos', icon: 'people' },
  { name: 'Jantares', icon: 'restaurant' },
];

export default function NewGroup() {
  const refresh = useRefresh();
  const { session } = useAuth();
  const { data } = useAppData();
  const myName = data.profiles.find((p) => p.id === session?.user.id)?.display_name || 'Eu';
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
          <Field label="Nome da conta" value={name} onChangeText={setName} placeholder="Ex.: Despesas de Casa" autoFocus maxLength={80} />
        </View>
      </Row>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginBottom: 8 }}>
        {SUGGESTIONS.map((s) => (
          <Chip key={s.name} label={s.name} selected={name === s.name} onPress={() => (setName(s.name), setIcon(s.icon))} />
        ))}
      </View>
      <Spacer h={8} />
      <Field label="Descrição (opcional)" value={description} onChangeText={setDescription} placeholder="Para que serve esta conta?" maxLength={500} />

      <SectionTitle>Participantes</SectionTitle>
      <Card style={{ paddingVertical: 8 }}>
        <Row style={{ paddingVertical: 6 }}>
          <Avatar name={myName} size={32} />
          <Text style={{ flex: 1 }}>{`${myName} (tu)`}</Text>
          <Text variant="caption" muted>
            administrador
          </Text>
        </Row>
        {people.map((p) => (
          <Row key={p} style={{ paddingVertical: 6 }}>
            <Avatar name={p} size={32} />
            <Text style={{ flex: 1 }}>{p}</Text>
            <IconButton icon="close-circle" label={`Remover ${p}`} onPress={() => setPeople(people.filter((x) => x !== p))} />
          </Row>
        ))}
      </Card>
      <Spacer h={10} />
      <Row gap={8}>
        <View style={{ flex: 1 }}>
          <Field value={person} onChangeText={setPerson} placeholder="Nome da pessoa (ex.: Ana)" onSubmitEditing={addPerson} returnKeyType="done" style={{ marginBottom: 0 }} />
        </View>
        <Button title="Adicionar" small variant="secondary" onPress={addPerson} disabled={!person.trim()} style={{ marginBottom: 14, height: 48 }} />
      </Row>
      <Text variant="caption" muted>
        Podes adicionar pessoas só pelo nome. Depois, na conta, envias-lhes um convite para entrarem com a sua própria conta.
      </Text>

      <SectionTitle>Ícone</SectionTitle>
      <IconPicker value={icon} color={color} onChange={setIcon} />
      <SectionTitle>Cor</SectionTitle>
      <ColorPicker value={color} onChange={setColor} />

      <Spacer h={24} />
      {error && (
        <Text color="#DC2626" style={{ marginBottom: 10 }}>
          {error}
        </Text>
      )}
      <Button title="Criar conta" onPress={save} loading={loading} disabled={!name.trim()} />
    </Screen>
  );
}
