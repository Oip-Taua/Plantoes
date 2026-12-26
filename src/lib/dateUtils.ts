import type {
  Shift,
  ShiftModality,
  ShiftTraceUsage,
  TimeOff,
  TimeOffTraceOrigin,
  WorkRules,
} from '../types/domain';

export const WEEKDAY_LABELS_SHORT = ['Dom', 'Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb'];
export const WEEKDAY_LABELS_FULL = [
  'Domingo',
  'Segunda-feira',
  'Terça-feira',
  'Quarta-feira',
  'Quinta-feira',
  'Sexta-feira',
  'Sábado',
];

export const MONTH_NAMES_PT = [
  'Janeiro',
  'Fevereiro',
  'Março',
  'Abril',
  'Maio',
  'Junho',
  'Julho',
  'Agosto',
  'Setembro',
  'Outubro',
  'Novembro',
  'Dezembro',
];

export function toISODate(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export function todayISODate(): string {
  return toISODate(new Date());
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.split('-').map(Number);
  return new Date(y, (m || 1) - 1, d || 1, 12, 0, 0, 0);
}

export function formatDateBR(iso: string): string {
  if (!iso || iso.length !== 10) return iso;
  const [y, m, d] = iso.split('-');
  return `${d}/${m}/${y}`;
}

export function addDaysISO(iso: string, days: number): string {
  const d = parseISODate(iso);
  d.setDate(d.getDate() + days);
  return toISODate(d);
}

export function getDateRangeISO(startDate: string, daysCount: number): string[] {
  const list: string[] = [];
  for (let i = 0; i < daysCount; i += 1) {
    list.push(addDaysISO(startDate, i));
  }
  return list;
}

export function getWeekdayIndex(iso: string): number {
  return parseISODate(iso).getDay();
}

function getEasterDateISO(year: number): string {
  const a = year % 19;
  const b = Math.floor(year / 100);
  const c = year % 100;
  const d = Math.floor(b / 4);
  const e = b % 4;
  const f = Math.floor((b + 8) / 25);
  const g = Math.floor((b - f + 1) / 3);
  const h = (19 * a + b - d - g + 15) % 30;
  const i = Math.floor(c / 4);
  const k = c % 4;
  const l = (32 + 2 * e + 2 * i - h - k) % 7;
  const m = Math.floor((a + 11 * h + 22 * l) / 451);
  const month = Math.floor((h + l - 7 * m + 114) / 31);
  const day = ((h + l - 7 * m + 114) % 31) + 1;
  return `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;
}

const FIXED_HOLIDAYS_BR_CE: Record<string, string> = {
  '01-01': 'Confraternização Universal',
  '03-19': 'Dia de São José (Ceará)',
  '03-25': 'Data Magna do Ceará',
  '04-21': 'Tiradentes',
  '05-01': 'Dia do Trabalho',
  '09-07': 'Independência do Brasil',
  '10-12': 'Nossa Senhora Aparecida',
  '11-02': 'Finados',
  '11-15': 'Proclamação da República',
  '11-20': 'Dia da Consciência Negra',
  '12-25': 'Natal',
};

const movableHolidayCache: Record<number, Record<string, string>> = {};

function getMovableHolidaysForYear(year: number): Record<string, string> {
  if (!movableHolidayCache[year]) {
    const easterISO = getEasterDateISO(year);
    movableHolidayCache[year] = {
      [addDaysISO(easterISO, -48)]: 'Carnaval',
      [addDaysISO(easterISO, -47)]: 'Carnaval',
      [addDaysISO(easterISO, -2)]: 'Paixão de Cristo',
      [addDaysISO(easterISO, 60)]: 'Corpus Christi',
    };
  }
  return movableHolidayCache[year];
}

export function getHolidayName(iso: string): string | null {
  if (!iso || iso.length !== 10) return null;
  const year = Number(iso.slice(0, 4));
  const mmdd = iso.slice(5);
  if (FIXED_HOLIDAYS_BR_CE[mmdd]) {
    return FIXED_HOLIDAYS_BR_CE[mmdd];
  }
  if (!Number.isNaN(year)) {
    const movable = getMovableHolidaysForYear(year);
    if (movable[iso]) {
      return movable[iso];
    }
  }
  return null;
}

export function isOrdinaryWorkday(iso: string, rules: Pick<WorkRules, 'ordinaryWeekdays'>): boolean {
  if (getHolidayName(iso)) return false;
  return rules.ordinaryWeekdays.includes(getWeekdayIndex(iso));
}

export function isTodayOrFuture(iso: string): boolean {
  return iso >= todayISODate();
}

export function getMonthCalendarDays(year: number, monthIndex0: number): {
  iso: string;
  day: number;
  inMonth: boolean;
}[] {
  const firstDay = new Date(year, monthIndex0, 1, 12, 0, 0);
  const startOffset = firstDay.getDay(); // 0 = Sunday
  const startDate = new Date(year, monthIndex0, 1 - startOffset, 12, 0, 0);

  const cells: { iso: string; day: number; inMonth: boolean }[] = [];
  for (let i = 0; i < 42; i += 1) {
    const cur = new Date(startDate);
    cur.setDate(startDate.getDate() + i);
    cells.push({
      iso: toISODate(cur),
      day: cur.getDate(),
      inMonth: cur.getMonth() === monthIndex0,
    });
  }
  return cells;
}

export function getWeekCalendarDays(anchorISO: string): {
  iso: string;
  day: number;
  weekdayIndex: number;
}[] {
  const anchor = parseISODate(anchorISO);
  const offset = anchor.getDay();
  const sunday = new Date(anchor);
  sunday.setDate(anchor.getDate() - offset);

  const days: { iso: string; day: number; weekdayIndex: number }[] = [];
  for (let i = 0; i < 7; i += 1) {
    const cur = new Date(sunday);
    cur.setDate(sunday.getDate() + i);
    days.push({
      iso: toISODate(cur),
      day: cur.getDate(),
      weekdayIndex: cur.getDay(),
    });
  }
  return days;
}

export function inferModalityFromHours(startTime: string, endTime: string): ShiftModality {
  if (startTime === endTime) return '24h';
  const [sh, sm] = startTime.split(':').map(Number);
  const [eh, em] = endTime.split(':').map(Number);
  const startMin = sh * 60 + sm;
  const endMin = eh * 60 + em;
  const diff = endMin > startMin ? endMin - startMin : 1440 - startMin + endMin;
  return diff >= 18 * 60 ? '24h' : '12h';
}

export function getShiftEndDate(
  shift: Pick<Shift, 'date' | 'modality' | 'startTime' | 'endTime'>
): Date {
  const [y, m, d] = shift.date.split('-').map(Number);
  const [sh, sm] = (shift.startTime || '00:00').split(':').map(Number);
  const [eh, em] = (shift.endTime || '23:59').split(':').map(Number);

  const startHour = Number.isFinite(sh) ? sh : 0;
  const startMin = Number.isFinite(sm) ? sm : 0;
  const endHour = Number.isFinite(eh) ? eh : 23;
  const endMin = Number.isFinite(em) ? em : 59;

  const startTotalMin = startHour * 60 + startMin;
  const endTotalMin = endHour * 60 + endMin;
  const crossesDay = shift.modality === '24h' || endTotalMin <= startTotalMin;

  return new Date(y, (m || 1) - 1, (d || 1) + (crossesDay ? 1 : 0), endHour, endMin, 0, 0);
}

export function isShiftCompleted(
  shift: Pick<Shift, 'date' | 'modality' | 'startTime' | 'endTime'>,
  now: Date = new Date()
): boolean {
  if (!shift.date || shift.date.length !== 10) return false;
  return now.getTime() >= getShiftEndDate(shift).getTime();
}

export function computeCreditTraceability(
  shifts: Shift[],
  timeOffs: TimeOff[]
): {
  shiftUsageMap: Record<string, ShiftTraceUsage>;
  timeOffOriginMap: Record<string, TimeOffTraceOrigin>;
} {
  const sortedShifts = [...shifts].sort((a, b) => a.date.localeCompare(b.date));
  const sortedTimeOffs = [...timeOffs].sort((a, b) => a.startDate.localeCompare(b.startDate));

  const shiftStates = sortedShifts.map((s) => ({
    shift: s,
    remaining: s.credits,
    allocations: [] as ShiftTraceUsage['allocations'],
  }));

  const timeOffOriginMap: Record<string, TimeOffTraceOrigin> = {};

  for (const to of sortedTimeOffs) {
    let needed = to.daysCount;
    const origins: TimeOffTraceOrigin['origins'] = [];

    for (const st of shiftStates) {
      if (needed <= 0) break;
      if (st.remaining <= 0) continue;

      const used = Math.min(st.remaining, needed);
      st.remaining -= used;
      needed -= used;

      st.allocations.push({
        timeOffId: to.id,
        startDate: to.startDate,
        daysAllocated: used,
        reason: to.reason,
      });

      origins.push({
        shiftId: st.shift.id,
        shiftDate: st.shift.date,
        modality: st.shift.modality,
        daysUsedFromShift: used,
      });
    }

    timeOffOriginMap[to.id] = {
      timeOffId: to.id,
      origins,
      uncoveredDays: needed,
    };
  }

  const shiftUsageMap: Record<string, ShiftTraceUsage> = {};
  for (const st of shiftStates) {
    const consumed = st.shift.credits - st.remaining;
    shiftUsageMap[st.shift.id] = {
      shiftId: st.shift.id,
      shiftDate: st.shift.date,
      modality: st.shift.modality,
      totalCredits: st.shift.credits,
      consumedCredits: consumed,
      remainingCredits: st.remaining,
      allocations: st.allocations,
    };
  }

  return { shiftUsageMap, timeOffOriginMap };
}

export function buildOriginSummaryForNewTimeOff(
  existingShifts: Shift[],
  existingTimeOffs: TimeOff[],
  newStartDate: string,
  newDaysCount: number,
  excludeTimeOffId?: string
): { originShiftIds: string[]; originSummary: string } {
  const filteredTimeOffs = existingTimeOffs.filter((t) => t.id !== excludeTimeOffId);
  const { shiftUsageMap } = computeCreditTraceability(existingShifts, filteredTimeOffs);

  const sortedShifts = [...existingShifts].sort((a, b) => a.date.localeCompare(b.date));
  let needed = newDaysCount;
  const originShiftIds: string[] = [];
  const parts: string[] = [];

  for (const s of sortedShifts) {
    if (needed <= 0) break;
    const avail = shiftUsageMap[s.id]?.remainingCredits ?? s.credits;
    if (avail <= 0) continue;

    const take = Math.min(avail, needed);
    needed -= take;
    originShiftIds.push(s.id);
    parts.push(`Plantão ${s.modality} (${formatDateBR(s.date)}): ${take}d`);
  }

  if (needed > 0) {
    parts.push(`Autorização administrativa (${needed}d)`);
  }

  const summaryRaw = parts.length > 0 ? parts.join(' + ') : `Folga em ${formatDateBR(newStartDate)}`;
  return {
    originShiftIds: originShiftIds.slice(0, 20),
    originSummary: summaryRaw.slice(0, 400),
  };
}
