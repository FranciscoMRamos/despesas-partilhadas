const MESSAGES: Record<string, string> = {
  not_authenticated: 'A tua sessão terminou. Entra novamente.',
  not_a_member: 'Já não fazes parte desta conta.',
  not_admin: 'Só o administrador da conta pode fazer isto.',
  group_archived: 'Esta conta está arquivada. Reativa-a para fazer alterações.',
  invalid_amount: 'Indica um valor válido.',
  invalid_description: 'Escreve uma descrição.',
  no_participants: 'Escolhe pelo menos uma pessoa para dividir.',
  invalid_participants: 'Há participantes que já não pertencem a esta conta.',
  invalid_payer: 'A pessoa que pagou já não pertence a esta conta.',
  invalid_category: 'Categoria inválida.',
  conflict: 'Esta despesa foi alterada por outra pessoa entretanto. Volta a abri-la para veres a versão mais recente.',
  already_settled: 'Este pagamento já foi registado (os saldos já estão acertados).',
  same_member: 'Quem paga e quem recebe têm de ser pessoas diferentes.',
  balance_not_zero: 'Só é possível remover alguém com o saldo a zero. Acerta as contas primeiro.',
  last_admin: 'A conta precisa de ter pelo menos um administrador.',
  member_without_account: 'Esta pessoa ainda não tem conta na app.',
  invalid_invite: 'Este convite já não é válido (expirou, foi usado ou cancelado).',
  invalid_member: 'Esse lugar já foi ocupado por outra pessoa.',
  not_found: 'Não encontrado — pode ter sido eliminado.',
  'Invalid login credentials': 'Email ou palavra-passe incorretos.',
  'Email not confirmed': 'Confirma o teu email antes de entrar (verifica a caixa de correio).',
  'User already registered': 'Já existe uma conta com este email. Experimenta entrar.',
  'Password should be at least 6 characters.': 'A palavra-passe tem de ter pelo menos 6 caracteres.',
};

export function errorMessage(err: unknown): string {
  const raw = (err as { message?: string })?.message ?? String(err ?? '');
  for (const [k, v] of Object.entries(MESSAGES)) if (raw === k || raw.includes(k)) return v;
  if (/network|fetch/i.test(raw)) return 'Sem ligação à internet. Tenta novamente.';
  if (/rate limit/i.test(raw)) return 'Demasiadas tentativas. Aguarda um pouco e tenta de novo.';
  return raw || 'Ocorreu um erro inesperado.';
}
