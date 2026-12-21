/**
 * Algoritmo de acerto de contas (estilo Tricount).
 *
 * Todos os valores estão em CÊNTIMOS (inteiros) para nunca haver erros de
 * arredondamento.
 *
 * 1. Saldo líquido de cada pessoa = pagou − parte que lhe cabe
 *    (+ pagamentos que já enviou − pagamentos que já recebeu).
 *    Positivo → tem a receber. Negativo → tem a pagar. A soma é sempre 0.
 * 2. Pessoas com saldo 0 ficam de fora (nunca recebem transferências).
 * 3. Minimização do número de transferências: o mínimo possível é
 *    N − K, onde N é o nº de pessoas com saldo ≠ 0 e K é o maior número de
 *    subgrupos disjuntos cuja soma de saldos é 0. Encontramos K de forma
 *    EXATA com programação dinâmica sobre subconjuntos (até 18 pessoas com
 *    saldo ≠ 0, mais do que suficiente para contas de família/amigos).
 *    Para grupos maiores usa-se um método guloso (rápido e quase ótimo).
 * 4. Dentro de cada subgrupo de soma 0, o maior devedor paga ao maior
 *    credor até todos ficarem a zero (k pessoas → k−1 transferências).
 */

export type MemberId = string;

export interface Transfer {
  from: MemberId;
  to: MemberId;
  amountCents: number;
}

export interface ExpenseLike {
  amountCents: number;
  paidBy: MemberId;
  shares: { memberId: MemberId; shareCents: number }[];
}

export interface SettlementLike {
  from: MemberId;
  to: MemberId;
  amountCents: number;
}

/** Divide um valor igualmente. Os cêntimos que sobram vão para os primeiros. */
export function splitEqually(amountCents: number, memberIds: MemberId[]): { memberId: MemberId; shareCents: number }[] {
  const unique = Array.from(new Set(memberIds));
  if (unique.length === 0) return [];
  if (!Number.isInteger(amountCents) || amountCents < 0) throw new Error('Valor inválido');
  const base = Math.floor(amountCents / unique.length);
  const rem = amountCents - base * unique.length;
  return unique.map((memberId, i) => ({ memberId, shareCents: base + (i < rem ? 1 : 0) }));
}

/** Calcula o saldo líquido de cada participante. */
export function computeBalances(
  memberIds: MemberId[],
  expenses: ExpenseLike[],
  settlements: SettlementLike[] = [],
): Map<MemberId, number> {
  const bal = new Map<MemberId, number>();
  for (const id of memberIds) bal.set(id, 0);
  const add = (id: MemberId, v: number) => bal.set(id, (bal.get(id) ?? 0) + v);
  for (const e of expenses) {
    add(e.paidBy, e.amountCents);
    for (const s of e.shares) add(s.memberId, -s.shareCents);
  }
  for (const s of settlements) {
    add(s.from, s.amountCents);
    add(s.to, -s.amountCents);
  }
  return bal;
}

const EXACT_LIMIT = 18;

/** Calcula as transferências mínimas que põem todos os saldos a zero. */
export function minimizeTransfers(balances: Map<MemberId, number> | Record<MemberId, number>): Transfer[] {
  const entries = (balances instanceof Map ? Array.from(balances.entries()) : Object.entries(balances))
    .filter(([, v]) => v !== 0)
    // ordem estável: maiores valores absolutos primeiro, depois id
    .sort((a, b) => Math.abs(b[1]) - Math.abs(a[1]) || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));

  const total = entries.reduce((s, [, v]) => s + v, 0);
  if (total !== 0) throw new Error(`Saldos não equilibrados (soma = ${total} cêntimos)`);
  if (entries.length === 0) return [];

  const groups = entries.length <= EXACT_LIMIT ? zeroSumPartition(entries.map(([, v]) => v)) : [entries.map((_, i) => i)];
  const transfers: Transfer[] = [];
  for (const g of groups) transfers.push(...greedySettle(g.map((i) => entries[i])));
  return transfers;
}

/**
 * Parte os índices no maior número possível de subgrupos de soma zero.
 * dp[mask] = nº máximo de subgrupos de soma 0 completos dentro de mask
 * (considerando os elementos por uma ordem ótima).
 */
function zeroSumPartition(values: number[]): number[][] {
  const n = values.length;
  const full = (1 << n) - 1;
  const sum = new Float64Array(1 << n);
  const dp = new Int8Array(1 << n);
  for (let mask = 1; mask <= full; mask++) {
    const low = mask & -mask;
    const i = 31 - Math.clz32(low);
    sum[mask] = sum[mask ^ low] + values[i];
    let best = 0;
    for (let m = mask; m; m &= m - 1) {
      const bit = m & -m;
      const v = dp[mask ^ bit];
      if (v > best) best = v;
    }
    dp[mask] = best + (sum[mask] === 0 ? 1 : 0);
  }
  // reconstruir a ordem dos elementos
  const order: number[] = [];
  let mask = full;
  while (mask) {
    const z = sum[mask] === 0 ? 1 : 0;
    let chosen = -1;
    for (let m = mask; m; m &= m - 1) {
      const bit = m & -m;
      if (dp[mask ^ bit] === dp[mask] - z) {
        chosen = 31 - Math.clz32(bit);
        break;
      }
    }
    order.push(chosen);
    mask ^= 1 << chosen;
  }
  order.reverse();
  // cortar a sequência sempre que a soma acumulada volta a zero
  const groups: number[][] = [];
  let cur: number[] = [];
  let acc = 0;
  for (const i of order) {
    cur.push(i);
    acc += values[i];
    if (acc === 0) {
      groups.push(cur);
      cur = [];
    }
  }
  if (cur.length) groups.push(cur);
  return groups;
}

/** Dentro de um subgrupo de soma 0: maior devedor paga ao maior credor. */
function greedySettle(entries: [MemberId, number][]): Transfer[] {
  const creditors = entries.filter(([, v]) => v > 0).map(([id, v]) => ({ id, v }));
  const debtors = entries.filter(([, v]) => v < 0).map(([id, v]) => ({ id, v: -v }));
  const out: Transfer[] = [];
  const byDesc = (a: { id: string; v: number }, b: { id: string; v: number }) => b.v - a.v || (a.id < b.id ? -1 : 1);
  while (creditors.length && debtors.length) {
    creditors.sort(byDesc);
    debtors.sort(byDesc);
    // se houver um par com valores exatamente iguais, liquida-o primeiro
    let ci = 0;
    let di = 0;
    const match = debtors.findIndex((d) => creditors.some((c) => c.v === d.v));
    if (match >= 0) {
      di = match;
      ci = creditors.findIndex((c) => c.v === debtors[match].v);
    }
    const c = creditors[ci];
    const d = debtors[di];
    const amt = Math.min(c.v, d.v);
    out.push({ from: d.id, to: c.id, amountCents: amt });
    c.v -= amt;
    d.v -= amt;
    if (c.v === 0) creditors.splice(ci, 1);
    if (d.v === 0) debtors.splice(di, 1);
  }
  return out;
}
