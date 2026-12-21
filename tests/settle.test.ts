import { describe, expect, it } from 'vitest';

import { computeBalances, minimizeTransfers, splitEqually, type Transfer } from '../src/lib/settle';

const J = 'joao', A = 'ana', P = 'pedro', M = 'maria';

/** Aplica as transferências e confirma que todos os saldos ficam a 0. */
function settlesAll(balances: Record<string, number>, transfers: Transfer[]) {
  const b = { ...balances };
  for (const t of transfers) {
    expect(t.amountCents).toBeGreaterThan(0);
    expect(t.from).not.toBe(t.to);
    b[t.from] += t.amountCents;
    b[t.to] -= t.amountCents;
  }
  for (const v of Object.values(b)) expect(v === 0).toBe(true);
}

/** Força bruta independente: maior partição em subconjuntos de soma 0. */
function bruteMinTransfers(values: number[]): number {
  const nz = values.filter((v) => v !== 0);
  const best = (rest: number[]): number => {
    if (rest.length === 0) return 0;
    const [first, ...others] = rest;
    let max = 0;
    const n = others.length;
    for (let mask = 0; mask < 1 << n; mask++) {
      let s = first;
      const inSet: number[] = [];
      const out: number[] = [];
      for (let i = 0; i < n; i++) (mask >> i) & 1 ? (s += others[i], inSet.push(i)) : out.push(others[i]);
      if (s === 0) max = Math.max(max, 1 + best(out));
    }
    return max;
  };
  return nz.length - best(nz);
}

describe('divisão igualitária', () => {
  it('100 € por 4 = 25 € cada', () => {
    expect(splitEqually(10000, [J, A, P, M]).map((s) => s.shareCents)).toEqual([2500, 2500, 2500, 2500]);
  });
  it('60 € por 3 (uma pessoa excluída) = 20 € cada', () => {
    const s = splitEqually(6000, [J, A, P]);
    expect(s).toHaveLength(3);
    expect(s.every((x) => x.shareCents === 2000)).toBe(true);
  });
  it.each([
    [10000, 2], [10000, 3], [1000, 3], [1, 3], [2, 3], [9999, 7], [33333, 4], [101, 5], [5, 6],
  ])('%i cêntimos por %i pessoas: soma exata, diferença máx. 1 cêntimo', (amount, n) => {
    const ids = Array.from({ length: n }, (_, i) => `p${i}`);
    const s = splitEqually(amount, ids).map((x) => x.shareCents);
    expect(s.reduce((a, b) => a + b, 0)).toBe(amount);
    expect(Math.max(...s) - Math.min(...s)).toBeLessThanOrEqual(1);
  });
  it('ignora participantes repetidos', () => {
    expect(splitEqually(900, [J, J, A, P])).toHaveLength(3);
  });
});

describe('saldos', () => {
  it('exemplo obrigatório: João e Ana pagam 100 € cada, divididos por 4', () => {
    const all = [J, A, P, M];
    const bal = computeBalances(all, [
      { amountCents: 10000, paidBy: J, shares: splitEqually(10000, all) },
      { amountCents: 10000, paidBy: A, shares: splitEqually(10000, all) },
    ]);
    expect(Object.fromEntries(bal)).toEqual({ joao: 5000, ana: 5000, pedro: -5000, maria: -5000 });
  });
  it('apenas a primeira despesa: João adiantou 75 €', () => {
    const all = [J, A, P, M];
    const bal = computeBalances(all, [{ amountCents: 10000, paidBy: J, shares: splitEqually(10000, all) }]);
    expect(Object.fromEntries(bal)).toEqual({ joao: 7500, ana: -2500, pedro: -2500, maria: -2500 });
  });
  it('pagamentos registados reduzem as dívidas', () => {
    const all = [J, P];
    const bal = computeBalances(all, [{ amountCents: 1000, paidBy: J, shares: splitEqually(1000, all) }], [
      { from: P, to: J, amountCents: 500 },
    ]);
    expect(Object.fromEntries(bal)).toEqual({ joao: 0, pedro: 0 });
  });
  it('a soma dos saldos é sempre zero', () => {
    const all = [J, A, P, M];
    const bal = computeBalances(all, [
      { amountCents: 1001, paidBy: J, shares: splitEqually(1001, [J, A, P]) },
      { amountCents: 777, paidBy: M, shares: splitEqually(777, all) },
      { amountCents: 1, paidBy: P, shares: splitEqually(1, [A, M]) },
    ]);
    expect(Array.from(bal.values()).reduce((a, b) => a + b, 0)).toBe(0);
  });
});

describe('minimização de transferências', () => {
  it('exemplo obrigatório: apenas 2 transferências e nunca entre João e Ana', () => {
    const balances = { joao: 5000, ana: 5000, pedro: -5000, maria: -5000 };
    const t = minimizeTransfers(balances);
    expect(t).toHaveLength(2);
    expect(t.every((x) => x.amountCents === 5000)).toBe(true);
    expect(t.some((x) => [x.from, x.to].includes(J) && [x.from, x.to].includes(A))).toBe(false);
    // várias soluções válidas: Pedro→João + Maria→Ana ou Pedro→Ana + Maria→João
    const recv = t.map((x) => x.to).sort();
    expect(recv).toEqual([A, J].sort());
    settlesAll(balances, t);
  });

  it('ninguém com saldo zero entra nas transferências', () => {
    const balances = { joao: 3000, ana: 0, pedro: -3000, maria: 0 };
    const t = minimizeTransfers(balances);
    expect(t).toEqual([{ from: P, to: J, amountCents: 3000 }]);
  });

  it('todos equilibrados → nenhuma transferência', () => {
    expect(minimizeTransfers({ a: 0, b: 0 })).toEqual([]);
  });

  it('um credor e vários devedores', () => {
    const balances = { a: 9000, b: -3000, c: -3000, d: -3000 };
    const t = minimizeTransfers(balances);
    expect(t).toHaveLength(3);
    settlesAll(balances, t);
  });

  it('encontra subgrupos que se compensam (greedy simples daria 4, ótimo é 3)', () => {
    // {a:+5,c:-5} e {b:+3,d:-1,e:-2}
    const balances = { a: 500, b: 300, c: -500, d: -100, e: -200 };
    const t = minimizeTransfers(balances);
    expect(t).toHaveLength(3);
    settlesAll(balances, t);
  });

  it('caso clássico em que o greedy falha: ótimo com 4 transferências', () => {
    const balances = { a: 600, b: 400, c: 300, d: -500, e: -500, f: -300 };
    const t = minimizeTransfers(balances);
    expect(t).toHaveLength(4);
    settlesAll(balances, t);
  });

  it('valores com cêntimos', () => {
    const balances = { a: 3334, b: -1667, c: -1667 };
    const t = minimizeTransfers(balances);
    expect(t).toHaveLength(2);
    settlesAll(balances, t);
  });

  it('total a receber = total a pagar; rejeita saldos desequilibrados', () => {
    expect(() => minimizeTransfers({ a: 100, b: -99 })).toThrow();
  });

  it('é ótimo em 2000 casos aleatórios (comparado com força bruta)', () => {
    let seed = 42;
    const rand = () => ((seed = (seed * 1103515245 + 12345) & 0x7fffffff) / 0x7fffffff);
    for (let iter = 0; iter < 2000; iter++) {
      const n = 2 + Math.floor(rand() * 7);
      const vals = Array.from({ length: n - 1 }, () => Math.round((rand() - 0.5) * 20) * 100 + (rand() < 0.3 ? Math.floor(rand() * 99) : 0));
      vals.push(-vals.reduce((a, b) => a + b, 0));
      const balances = Object.fromEntries(vals.map((v, i) => [`m${i}`, v]));
      const t = minimizeTransfers(balances);
      settlesAll(balances, t);
      expect(t.length).toBe(bruteMinTransfers(vals));
    }
  });

  it('grupos grandes (30 pessoas) continuam a liquidar tudo', () => {
    const vals = Array.from({ length: 29 }, (_, i) => (i % 2 ? 1 : -1) * (i * 137 + 11));
    vals.push(-vals.reduce((a, b) => a + b, 0));
    const balances = Object.fromEntries(vals.map((v, i) => [`m${i}`, v]));
    const t = minimizeTransfers(balances);
    settlesAll(balances, t);
    expect(t.length).toBeLessThanOrEqual(29);
  });

  it('cenário completo: despesas variadas, excluídos, vários pagadores, pagamento parcial', () => {
    const all = [J, A, P, M];
    const expenses = [
      { amountCents: 6000, paidBy: J, shares: splitEqually(6000, [J, A, P]) },
      { amountCents: 2550, paidBy: A, shares: splitEqually(2550, all) },
      { amountCents: 1000, paidBy: P, shares: splitEqually(1000, [P, M]) },
      { amountCents: 999, paidBy: M, shares: splitEqually(999, all) },
    ];
    const bal = computeBalances(all, expenses, [{ from: P, to: J, amountCents: 1000 }]);
    const obj = Object.fromEntries(bal);
    expect(Object.values(obj).reduce((a, b) => a + b, 0)).toBe(0);
    const t = minimizeTransfers(bal);
    settlesAll(obj, t);
    expect(t.length).toBeLessThanOrEqual(3);
  });
});
