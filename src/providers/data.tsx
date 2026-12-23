import { QueryClient, QueryClientProvider, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useRef, type ReactNode } from 'react';

import { fetchAppData } from '@/lib/api';
import { buildGroupView } from '@/lib/derive';
import { supabase } from '@/lib/supabase';
import type { AppData } from '@/lib/types';

import { useAuth } from './auth';
import { useI18n } from './i18n';

export const queryClient = new QueryClient({
  defaultOptions: { queries: { staleTime: 30_000, retry: 2, refetchOnWindowFocus: true } },
});

const EMPTY: AppData = { groups: [], members: [], expenses: [], settlements: [], categories: [], profiles: [] };

export function DataProvider({ children }: { children: ReactNode }) {
  return (
    <QueryClientProvider client={queryClient}>
      <RealtimeSync />
      {children}
    </QueryClientProvider>
  );
}

/**
 * Sincronização automática: qualquer alteração feita por qualquer
 * participante (noutro telemóvel ou computador) chega aqui em tempo real
 * e os dados são recarregados. As regras de segurança garantem que só
 * recebemos eventos das contas em que participamos.
 */
function RealtimeSync() {
  const { session } = useAuth();
  const qc = useQueryClient();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const uid = session?.user.id;

  useEffect(() => {
    if (!uid) {
      qc.clear();
      return;
    }
    const refresh = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => qc.invalidateQueries({ queryKey: ['data'] }), 250);
    };
    const channel = supabase.channel(`sync-${uid}`);
    for (const table of ['groups', 'group_members', 'expenses', 'expense_shares', 'settlements', 'categories']) {
      channel.on('postgres_changes', { event: '*', schema: 'public', table }, refresh);
    }
    channel.subscribe((status) => {
      // ao (re)ligar, garante que não perdemos nada enquanto estivemos offline
      if (status === 'SUBSCRIBED') refresh();
    });
    return () => {
      if (timer.current) clearTimeout(timer.current);
      supabase.removeChannel(channel);
    };
  }, [uid, qc]);

  return null;
}

export function useAppData() {
  const { session } = useAuth();
  const q = useQuery({ queryKey: ['data', session?.user.id], queryFn: fetchAppData, enabled: !!session });
  const { categoryName } = useI18n();
  const data = useMemo(
    () => (q.data ? { ...q.data, categories: q.data.categories.map((c) => ({ ...c, name: categoryName(c) })) } : EMPTY),
    [q.data, categoryName],
  );
  return { ...q, data, ready: !!q.data };
}

export function useGroupView(groupId: string | undefined) {
  const { session } = useAuth();
  const uid = session?.user.id;
  const { data, ready, isLoading, error, refetch } = useAppData();
  const view = useMemo(() => (groupId ? buildGroupView(data, groupId, uid) : null), [data, groupId, uid]);
  return { view, ready, isLoading, error, refetch };
}

/** Força a atualização imediata depois de uma alteração feita por nós. */
export function useRefresh() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: ['data'] });
}
