import { useLocalSearchParams } from 'expo-router';

import { ExpenseForm } from '@/components/expense-form';
import { Loading } from '@/components/ui';
import { useAppData } from '@/providers/data';

export default function NewExpense() {
  const { groupId } = useLocalSearchParams<{ groupId?: string }>();
  const { ready } = useAppData();
  if (!ready) return <Loading />;
  return <ExpenseForm initialGroupId={groupId} />;
}
