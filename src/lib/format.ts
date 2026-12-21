const eur = new Intl.NumberFormat('pt-PT', { style: 'currency', currency: 'EUR', minimumFractionDigits: 2 });

/** 12345 → "123,45 €" */
export function formatMoney(cents: number, opts: { sign?: boolean } = {}): string {
  const s = eur.format(Math.abs(cents) / 100);
  if (opts.sign && cents > 0) return `+${s}`;
  if (cents < 0) return `−${s}`;
  return s;
}

/** Versão curta para gráficos: 1234567 → "12,3 mil €" */
export function formatMoneyShort(cents: number): string {
  const v = cents / 100;
  if (Math.abs(v) >= 1000) return `${(v / 1000).toLocaleString('pt-PT', { maximumFractionDigits: 1 })} mil €`;
  return `${Math.round(v).toLocaleString('pt-PT')} €`;
}

/** "12,5" / "12.50" / "1 234,56" → cêntimos. Devolve null se inválido. */
export function parseAmount(input: string): number | null {
  let s = input.replace(/[€\s]/g, '');
  if (!s) return null;
  // aceita vírgula ou ponto como separador decimal
  const lastSep = Math.max(s.lastIndexOf(','), s.lastIndexOf('.'));
  if (lastSep >= 0) {
    const intPart = s.slice(0, lastSep).replace(/[.,]/g, '');
    const dec = s.slice(lastSep + 1);
    if (dec.length > 2 || !/^\d*$/.test(dec)) {
      // "1.234" sem decimais (separador de milhares)
      if (dec.length === 3 && /^\d+$/.test(intPart + dec)) s = intPart + dec;
      else return null;
    } else s = `${intPart}.${dec}`;
  }
  if (!/^\d+(\.\d{0,2})?$/.test(s)) return null;
  const [i, d = ''] = s.split('.');
  const cents = Number(i) * 100 + Number((d + '00').slice(0, 2));
  return Number.isSafeInteger(cents) && cents > 0 ? cents : null;
}

/** cêntimos → "12,50" para preencher um campo */
export function centsToInput(cents: number): string {
  return (cents / 100).toFixed(2).replace('.', ',');
}

const MONTHS = ['janeiro', 'fevereiro', 'março', 'abril', 'maio', 'junho', 'julho', 'agosto', 'setembro', 'outubro', 'novembro', 'dezembro'];
const MONTHS_SHORT = ['jan', 'fev', 'mar', 'abr', 'mai', 'jun', 'jul', 'ago', 'set', 'out', 'nov', 'dez'];

export const monthName = (m: number) => MONTHS[m];
export const monthShort = (m: number) => MONTHS_SHORT[m];

/** Data local em formato ISO "AAAA-MM-DD" */
export function toISODate(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function fromISODate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

export function todayISO() {
  return toISODate(new Date());
}

export function addDaysISO(iso: string, days: number) {
  const d = fromISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

/** "2026-12-21" → "Hoje", "Ontem" ou "21 de dezembro" (+ ano se diferente) */
export function formatDateLabel(iso: string): string {
  const today = todayISO();
  if (iso === today) return 'Hoje';
  if (iso === addDaysISO(today, -1)) return 'Ontem';
  const d = fromISODate(iso);
  const sameYear = d.getFullYear() === new Date().getFullYear();
  return `${d.getDate()} de ${MONTHS[d.getMonth()]}${sameYear ? '' : ` de ${d.getFullYear()}`}`;
}

/** "2026-12-21" → "21/12/2026" */
export function formatDateShort(iso: string): string {
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

/** "21/12/2026" → "2026-12-21" (ou null) */
export function parseDateInput(s: string): string | null {
  const m = s.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  if (!m) return null;
  const d = new Date(Number(m[3]), Number(m[2]) - 1, Number(m[1]));
  if (d.getDate() !== Number(m[1]) || d.getMonth() !== Number(m[2]) - 1) return null;
  return toISODate(d);
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
