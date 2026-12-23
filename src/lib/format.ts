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

/** "21/12/2026", "21.12.2026" ou "2026/12/21" → "2026-12-21" (ou null) */
export function parseDateInput(s: string): string | null {
  const dmy = s.trim().match(/^(\d{1,2})[/.-](\d{1,2})[/.-](\d{4})$/);
  const ymd = s.trim().match(/^(\d{4})[/.-](\d{1,2})[/.-](\d{1,2})$/);
  if (!dmy && !ymd) return null;
  const [y, m, d] = (dmy ? [dmy[3], dmy[2], dmy[1]] : ymd!.slice(1)).map(Number);
  const date = new Date(y, m - 1, d);
  if (date.getDate() !== d || date.getMonth() !== m - 1) return null;
  return toISODate(date);
}

export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}
