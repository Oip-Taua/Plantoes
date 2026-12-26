import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Moon,
  Sun,
  X,
} from 'lucide-react';
import {
  addDaysISO,
  formatDateBR,
  getHolidayName,
  getMonthCalendarDays,
  getWeekCalendarDays,
  getWeekdayIndex,
  isOrdinaryWorkday,
  MONTH_NAMES_PT,
  todayISODate,
  WEEKDAY_LABELS_FULL,
  WEEKDAY_LABELS_SHORT,
} from '../lib/dateUtils';
import type { CalendarEvent, DailyTimeOffSlot, Officer, WorkRules } from '../types/domain';

interface CalendarViewProps {
  events: CalendarEvent[];
  dailySlots: Record<string, DailyTimeOffSlot>;
  officers: Officer[];
  workRules: WorkRules;
}

interface DayConflictInfo {
  hasConflict: boolean;
  reasons: string[];
}

export function CalendarView({
  events,
  dailySlots,
  officers,
  workRules,
}: CalendarViewProps) {
  const today = todayISODate();
  const [viewMode, setViewMode] = useState<'month' | 'week'>('month');
  const [anchorDate, setAnchorDate] = useState<string>(today);
  const [selectedDay, setSelectedDay] = useState<string>(today);
  const [dayModalOpen, setDayModalOpen] = useState<boolean>(false);
  const [filterType, setFilterType] = useState<'all' | '12h' | '24h' | 'folga'>('all');
  const [filterOfficerId, setFilterOfficerId] = useState<string>('all');
  const [showOrdinary, setShowOrdinary] = useState<boolean>(true);

  const [yearNum, monthNum] = anchorDate.split('-').map(Number);
  const monthIndex0 = monthNum - 1;
  const maxPerDay = workRules.maxTimeOffPerDay ?? 2;

  const monthCells = useMemo(
    () => getMonthCalendarDays(yearNum, monthIndex0),
    [yearNum, monthIndex0]
  );

  const weekCells = useMemo(() => getWeekCalendarDays(anchorDate), [anchorDate]);

  const eventsByDate = useMemo(() => {
    const map: Record<string, CalendarEvent[]> = {};
    for (const ev of events) {
      if (filterType !== 'all' && ev.type !== filterType) continue;
      if (filterOfficerId !== 'all' && ev.officerId !== filterOfficerId) continue;
      if (!map[ev.date]) map[ev.date] = [];
      map[ev.date].push(ev);
    }
    return map;
  }, [events, filterType, filterOfficerId]);

  const conflictsByDate = useMemo(() => {
    const allByDate: Record<string, CalendarEvent[]> = {};
    for (const ev of events) {
      if (!allByDate[ev.date]) allByDate[ev.date] = [];
      allByDate[ev.date].push(ev);
    }

    const result: Record<string, DayConflictInfo> = {};
    const allDates = new Set([...Object.keys(allByDate), ...Object.keys(dailySlots)]);

    for (const iso of allDates) {
      const list = allByDate[iso] || [];
      const slot = dailySlots[iso];
      const folgaCount = slot?.count ?? list.filter((e) => e.type === 'folga').length;
      const reasons: string[] = [];

      if (folgaCount > maxPerDay) {
        reasons.push(`Excesso de folgas (${folgaCount}/${maxPerDay})`);
      }

      const shiftOfficers = new Set<string>();
      const folgaOfficers = new Set<string>();
      const shiftSeen = new Set<string>();

      for (const ev of list) {
        if (ev.type === 'folga') {
          folgaOfficers.add(ev.officerId);
        } else {
          if (shiftSeen.has(ev.officerId)) {
            reasons.push(`${ev.officerName.split(' ')[0]} com múltiplos plantões no mesmo dia`);
          }
          shiftSeen.add(ev.officerId);
          shiftOfficers.add(ev.officerId);
        }
      }

      for (const oId of shiftOfficers) {
        if (folgaOfficers.has(oId)) {
          const name = list.find((e) => e.officerId === oId)?.officerName.split(' ')[0] || 'Oficial';
          reasons.push(`${name} escalado em plantão e folga no mesmo dia`);
        }
      }

      if (reasons.length > 0) {
        result[iso] = { hasConflict: true, reasons };
      }
    }

    return result;
  }, [events, dailySlots, maxPerDay]);

  function navigatePrev() {
    if (viewMode === 'month') {
      const prev = new Date(yearNum, monthIndex0 - 1, 1, 12, 0, 0);
      const iso = `${prev.getFullYear()}-${String(prev.getMonth() + 1).padStart(2, '0')}-01`;
      setAnchorDate(iso);
    } else {
      setAnchorDate(addDaysISO(anchorDate, -7));
    }
  }

  function navigateNext() {
    if (viewMode === 'month') {
      const next = new Date(yearNum, monthIndex0 + 1, 1, 12, 0, 0);
      const iso = `${next.getFullYear()}-${String(next.getMonth() + 1).padStart(2, '0')}-01`;
      setAnchorDate(iso);
    } else {
      setAnchorDate(addDaysISO(anchorDate, 7));
    }
  }

  function handleSelectDay(iso: string) {
    setSelectedDay(iso);
    setDayModalOpen(true);
  }

  const selectedDayEvents = eventsByDate[selectedDay] || [];
  const selectedDayAllEvents = useMemo(
    () => events.filter((ev) => ev.date === selectedDay),
    [events, selectedDay]
  );
  const selectedDaySlot = dailySlots[selectedDay];
  const selectedDayHoliday = getHolidayName(selectedDay);
  const selectedDayIsOrdinary = isOrdinaryWorkday(selectedDay, workRules);
  const selectedDayWeekday = WEEKDAY_LABELS_FULL[getWeekdayIndex(selectedDay)] || '';
  const selectedDayConflict = conflictsByDate[selectedDay];
  const selectedDaySummary = useMemo(() => {
    const s12 = selectedDayEvents.filter((e) => e.type === '12h');
    const s24 = selectedDayEvents.filter((e) => e.type === '24h');
    const folgas = selectedDayEvents.filter((e) => e.type === 'folga');
    const slotCount = selectedDaySlot?.count ?? folgas.length;
    const freeSlots = Math.max(0, maxPerDay - slotCount);
    return { s12, s24, folgas, slotCount, freeSlots };
  }, [selectedDayEvents, selectedDaySlot, maxPerDay]);

  return (
    <div className="space-y-6">
      <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Calendário de Serviços e Folgas
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Identificação rápida por cores de plantões 12h, plantões 24h, expediente ordinário, vagas de folga e conflitos ({maxPerDay}/dia).
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-1 p-1 bg-white border border-slate-200 rounded-xl shadow-2xs">
            <button
              type="button"
              onClick={() => setViewMode('month')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                viewMode === 'month'
                  ? 'bg-[#142B4A] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              Mensal
            </button>
            <button
              type="button"
              onClick={() => setViewMode('week')}
              className={`px-3.5 py-1.5 text-xs font-semibold rounded-lg transition-all whitespace-nowrap cursor-pointer ${
                viewMode === 'week'
                  ? 'bg-[#142B4A] text-white shadow-xs'
                  : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
              }`}
            >
              Semanal
            </button>
          </div>

          <div className="flex items-center gap-1 bg-white border border-slate-200 rounded-xl p-1 shadow-2xs">
            <button
              type="button"
              onClick={navigatePrev}
              aria-label="Período anterior"
              className="p-1.5 text-slate-700 bg-slate-50 hover:bg-slate-100 hover:text-[#2563EB] rounded-lg cursor-pointer transition-colors"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setAnchorDate(today);
                setSelectedDay(today);
              }}
              className="px-3 py-1 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg whitespace-nowrap cursor-pointer transition-colors"
            >
              Hoje
            </button>
            <button
              type="button"
              onClick={navigateNext}
              aria-label="Próximo período"
              className="p-1.5 text-slate-700 bg-slate-50 hover:bg-slate-100 hover:text-[#2563EB] rounded-lg cursor-pointer transition-colors"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>
      </div>

      {/* Controls & Full 6-Color Legend */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 space-y-3 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-3">
            <h2 className="text-base font-bold text-slate-900 min-w-[170px]">
              {MONTH_NAMES_PT[monthIndex0]} {yearNum}
            </h2>

            <select
              aria-label="Filtrar por modalidade"
              value={filterType}
              onChange={(e) => setFilterType(e.target.value as 'all' | '12h' | '24h' | 'folga')}
              className="px-3 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 text-slate-900 rounded-xl focus:outline-none focus:bg-white focus:border-[#2563EB]"
            >
              <option value="all">Todos os serviços</option>
              <option value="12h">Somente Plantão Noturno (12h)</option>
              <option value="24h">Somente Plantão 24h</option>
              <option value="folga">Somente Folgas</option>
            </select>

            <select
              aria-label="Filtrar por policial"
              value={filterOfficerId}
              onChange={(e) => setFilterOfficerId(e.target.value)}
              className="px-3 py-1.5 text-xs font-medium bg-slate-50 border border-slate-200 text-slate-900 rounded-xl focus:outline-none focus:bg-white focus:border-[#2563EB]"
            >
              <option value="all">Toda a equipe</option>
              {officers.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.fullName}
                </option>
              ))}
            </select>

            <label className="inline-flex items-center gap-2 text-xs text-slate-600 cursor-pointer">
              <input
                type="checkbox"
                checked={showOrdinary}
                onChange={(e) => setShowOrdinary(e.target.checked)}
                className="rounded border-slate-300 bg-white text-[#2563EB] focus:ring-[#2563EB]"
              />
              Exibir expediente ({workRules.ordinaryStart}–{workRules.ordinaryEnd})
            </label>
          </div>
        </div>

        <div className="pt-2.5 border-t border-slate-100 flex flex-wrap items-center gap-x-5 gap-y-2 text-xs">
          <span className="inline-flex items-center gap-1.5 text-[#2563EB] font-semibold">
            <span className="w-3 h-3 rounded-xs bg-[#2563EB]" />
            Plantão noturno (12h)
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#A16207] font-semibold">
            <span className="w-3 h-3 rounded-xs bg-[#EAB308]" />
            Plantão 24 horas
          </span>
          <span className="inline-flex items-center gap-1.5 text-slate-600 font-semibold">
            <span className="w-3 h-3 rounded-xs bg-slate-400" />
            Expediente ordinário
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#16A34A] font-semibold">
            <span className="w-3 h-3 rounded-xs bg-[#16A34A]" />
            Folga disponível
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#EA580C] font-semibold">
            <span className="w-3 h-3 rounded-xs bg-[#F97316]" />
            Folga programada
          </span>
          <span className="inline-flex items-center gap-1.5 text-[#DC2626] font-semibold">
            <span className="w-3 h-3 rounded-xs bg-[#DC2626]" />
            Conflito ou lotado
          </span>
          <span className="inline-flex items-center gap-1.5 text-violet-800 font-semibold">
            <span className="w-3 h-3 rounded-xs bg-violet-400 border border-violet-500" />
            Feriado
          </span>
          <span className="inline-flex items-center gap-1.5 text-sky-800 font-semibold">
            <span className="w-3 h-3 rounded-xs bg-sky-400 border border-sky-500" />
            Fim de semana
          </span>
        </div>
      </div>

      {/* Main Grid + Dark Day Detail Drawer */}
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-6 items-start">
        <div className="xl:col-span-3 bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="grid grid-cols-7 bg-[#142B4A] text-white">
            {WEEKDAY_LABELS_SHORT.map((wd) => (
              <div
                key={wd}
                className="py-3 px-2 text-center text-xs font-semibold uppercase tracking-wider"
              >
                {wd}
              </div>
            ))}
          </div>

          {viewMode === 'month' ? (
            <div className="grid grid-cols-7 divide-x divide-y divide-slate-200">
              {monthCells.map((cell) => {
                const dayEvents = eventsByDate[cell.iso] || [];
                const slot = dailySlots[cell.iso];
                const folgaCount = slot?.count ?? 0;
                const isSelected = cell.iso === selectedDay;
                const isToday = cell.iso === today;
                const holidayName = getHolidayName(cell.iso);
                const weekdayIdx = getWeekdayIndex(cell.iso);
                const isWeekend = weekdayIdx === 0 || weekdayIdx === 6;
                const isOrdinary = isOrdinaryWorkday(cell.iso, workRules);
                const conflict = conflictsByDate[cell.iso];
                const isFull = folgaCount >= maxPerDay;

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => handleSelectDay(cell.iso)}
                    className={`min-h-[116px] p-2 text-left flex flex-col transition-colors cursor-pointer ${
                      !cell.inMonth
                        ? 'bg-slate-50 text-slate-400'
                        : conflict?.hasConflict
                          ? 'bg-red-100/75 hover:bg-red-100'
                          : holidayName
                            ? 'bg-violet-100/85 hover:bg-violet-100'
                            : isWeekend
                              ? 'bg-sky-100/70 hover:bg-sky-100'
                              : 'bg-white hover:bg-blue-50/40'
                    } ${isSelected ? 'ring-2 ring-inset ring-[#2563EB]' : ''}`}
                  >
                    <div className="flex items-center justify-between w-full mb-1.5 gap-1">
                      <span
                        className={`text-xs tabular-nums ${
                          isToday
                            ? 'px-2 py-0.5 rounded-md bg-[#2563EB] text-white font-bold shadow-2xs'
                            : cell.inMonth
                              ? 'text-slate-900 font-bold'
                              : 'text-slate-400'
                        }`}
                      >
                        {cell.day}
                      </span>

                      <div className="flex items-center gap-1">
                        {conflict?.hasConflict && (
                          <span
                            title={conflict.reasons.join(' · ')}
                            className="inline-flex items-center justify-center w-4 h-4 rounded bg-[#DC2626] text-white"
                          >
                            <AlertTriangle className="w-2.5 h-2.5" />
                          </span>
                        )}
                        {folgaCount > 0 && (
                          <span
                            className={`px-1.5 py-0.5 rounded text-[10px] tabular-nums font-bold border ${
                              isFull || conflict?.hasConflict
                                ? 'bg-red-100 text-red-800 border-red-300'
                                : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                            }`}
                          >
                            {folgaCount}/{maxPerDay}
                          </span>
                        )}
                      </div>
                    </div>

                    {cell.inMonth && holidayName ? (
                      <div
                        title={holidayName}
                        className="px-1.5 py-0.5 rounded bg-violet-200/80 border border-violet-300 text-[10px] font-semibold text-violet-900 truncate mb-1 w-full"
                      >
                        Feriado · {holidayName}
                      </div>
                    ) : cell.inMonth && isWeekend ? (
                      <div className="px-1.5 py-0.5 rounded bg-sky-200/75 border border-sky-300 text-[10px] font-semibold text-sky-900 truncate mb-1 w-full">
                        Fim de semana
                      </div>
                    ) : showOrdinary && isOrdinary && cell.inMonth ? (
                      <div className="px-1.5 py-0.5 rounded bg-slate-100 border border-slate-200 text-[10px] font-medium text-slate-600 truncate mb-1 w-full">
                        Exp. {workRules.ordinaryStart}–{workRules.ordinaryEnd}
                      </div>
                    ) : null}

                    <div className="space-y-1 w-full">
                      {dayEvents.slice(0, 3).map((ev) => (
                        <div
                          key={ev.id}
                          className={`px-1.5 py-0.5 rounded-md text-[11px] font-semibold truncate border ${
                            ev.type === '12h'
                              ? 'bg-blue-50 text-blue-700 border-blue-200'
                              : ev.type === '24h'
                                ? 'bg-yellow-50 text-yellow-800 border-yellow-300'
                                : 'bg-orange-50 text-orange-700 border-orange-200'
                          }`}
                        >
                          {ev.type === '12h' ? '12h' : ev.type === '24h' ? '24h' : 'Folga'} ·{' '}
                          {ev.officerName.split(' ')[0]}
                        </div>
                      ))}
                      {dayEvents.length > 3 && (
                        <p className="text-[10px] text-[#2563EB] font-bold pl-1">
                          +{dayEvents.length - 3} registro(s)
                        </p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-7 divide-y md:divide-y-0 md:divide-x divide-slate-200">
              {weekCells.map((cell) => {
                const dayEvents = eventsByDate[cell.iso] || [];
                const slot = dailySlots[cell.iso];
                const folgaCount = slot?.count ?? 0;
                const isSelected = cell.iso === selectedDay;
                const isToday = cell.iso === today;
                const holidayName = getHolidayName(cell.iso);
                const isWeekend = cell.weekdayIndex === 0 || cell.weekdayIndex === 6;
                const isOrdinary = isOrdinaryWorkday(cell.iso, workRules);
                const conflict = conflictsByDate[cell.iso];
                const isFull = folgaCount >= maxPerDay;

                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => handleSelectDay(cell.iso)}
                    className={`min-h-[290px] p-3 text-left flex flex-col transition-colors cursor-pointer ${
                      conflict?.hasConflict
                        ? 'bg-red-100/75 hover:bg-red-100'
                        : holidayName
                          ? 'bg-violet-100/85 hover:bg-violet-100'
                          : isWeekend
                            ? 'bg-sky-100/70 hover:bg-sky-100'
                            : 'bg-white hover:bg-blue-50/40'
                    } ${isSelected ? 'ring-2 ring-inset ring-[#2563EB]' : ''}`}
                  >
                    <div className="flex items-center justify-between w-full pb-2 mb-2 border-b border-slate-200/70">
                      <span
                        className={`text-xs tabular-nums ${
                          isToday
                            ? 'px-2 py-0.5 rounded-md bg-[#2563EB] text-white font-bold'
                            : 'text-slate-900 font-bold'
                        }`}
                      >
                        {formatDateBR(cell.iso).slice(0, 5)}
                      </span>
                      {folgaCount > 0 && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] tabular-nums font-bold border ${
                            isFull || conflict?.hasConflict
                              ? 'bg-red-100 text-red-800 border-red-300'
                              : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          }`}
                        >
                          {folgaCount}/{maxPerDay}
                        </span>
                      )}
                    </div>

                    {conflict?.hasConflict && (
                      <div className="px-2 py-1 rounded-md bg-red-100 border border-red-200 text-red-800 text-[10px] font-bold mb-2 flex items-center gap-1">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        Conflito na escala
                      </div>
                    )}

                    {holidayName ? (
                      <div className="px-2 py-1 rounded-md bg-violet-200/80 border border-violet-300 text-violet-900 text-[11px] font-semibold mb-2">
                        Feriado · {holidayName}
                      </div>
                    ) : isWeekend ? (
                      <div className="px-2 py-1 rounded-md bg-sky-200/75 border border-sky-300 text-sky-900 text-[11px] font-semibold mb-2">
                        Fim de semana
                      </div>
                    ) : showOrdinary && isOrdinary ? (
                      <div className="px-2 py-1 rounded-md bg-slate-100 border border-slate-200 text-slate-600 text-[11px] font-medium mb-2">
                        Expediente {workRules.ordinaryStart}–{workRules.ordinaryEnd}
                      </div>
                    ) : null}

                    <div className="space-y-1.5 w-full">
                      {dayEvents.map((ev) => (
                        <div
                          key={ev.id}
                          className={`p-2 rounded-lg text-xs border ${
                            ev.type === '12h'
                              ? 'bg-blue-50 text-blue-800 border-blue-200'
                              : ev.type === '24h'
                                ? 'bg-yellow-50 text-yellow-900 border-yellow-300'
                                : 'bg-orange-50 text-orange-800 border-orange-200'
                          }`}
                        >
                          <p className="font-bold">
                            {ev.type === '12h'
                              ? 'Plantão 12h'
                              : ev.type === '24h'
                                ? 'Plantão 24h'
                                : 'Folga programada'}
                          </p>
                          <p className="truncate mt-0.5 font-medium">{ev.officerName}</p>
                          {ev.startTime && (
                            <p className="text-[10px] opacity-80 mt-0.5 tabular-nums">
                              {ev.startTime}–{ev.endTime}
                            </p>
                          )}
                        </div>
                      ))}
                      {dayEvents.length === 0 && !isOrdinary && !holidayName && (
                        <p className="text-xs text-slate-400">Sem registros</p>
                      )}
                    </div>
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Selected Day Inspection Panel (Dark Contrast Highlight Box) */}
        <div className="bg-[#0F1B30] text-white border border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-800">
            <div>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#142B4A] border border-slate-700 text-white flex items-center justify-center">
                  <CalendarDays className="w-4 h-4 text-blue-400" />
                </div>
                <h3 className="text-sm font-bold text-white tabular-nums">
                  {formatDateBR(selectedDay)}
                </h3>
              </div>
              <p className="text-xs text-slate-400 mt-1">{selectedDayWeekday}</p>
            </div>
            <button
              type="button"
              onClick={() => setDayModalOpen(true)}
              className="px-2.5 py-1.5 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg cursor-pointer whitespace-nowrap transition-colors"
            >
              Ver resumo
            </button>
          </div>

          {selectedDayConflict?.hasConflict && (
            <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-xs text-red-300 space-y-1">
              <p className="font-bold flex items-center gap-1.5">
                <AlertTriangle className="w-4 h-4 shrink-0" />
                Inconsistência detectada neste dia
              </p>
              {selectedDayConflict.reasons.map((r, i) => (
                <p key={i} className="text-[11px]">
                  • {r}
                </p>
              ))}
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-blue-500/10 border border-blue-500/25">
              <p className="text-[11px] font-semibold text-blue-400">Noturno 12h</p>
              <p className="text-lg font-bold text-white tabular-nums mt-0.5">
                {selectedDaySummary.s12.length}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-yellow-500/10 border border-yellow-500/25">
              <p className="text-[11px] font-semibold text-yellow-400">Plantões 24h</p>
              <p className="text-lg font-bold text-white tabular-nums mt-0.5">
                {selectedDaySummary.s24.length}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-orange-500/10 border border-orange-500/25">
              <p className="text-[11px] font-semibold text-orange-400">Folgas prog.</p>
              <p
                className={`text-lg font-bold tabular-nums mt-0.5 ${
                  selectedDaySummary.slotCount >= maxPerDay ? 'text-red-400' : 'text-white'
                }`}
              >
                {selectedDaySummary.slotCount}/{maxPerDay}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25">
              <p className="text-[11px] font-semibold text-emerald-400">Vagas livres</p>
              <p className="text-lg font-bold text-emerald-400 tabular-nums mt-0.5">
                {selectedDaySummary.freeSlots}
              </p>
            </div>
          </div>

          <div className="text-xs text-slate-300 bg-[#0B1120] border border-slate-800 rounded-xl px-3.5 py-2.5">
            {selectedDayHoliday ? (
              <p>
                <strong className="text-white">Feriado:</strong> {selectedDayHoliday} (sem expediente ordinário · escala
                preferencial de 24h)
              </p>
            ) : selectedDayIsOrdinary ? (
              <p>
                <strong className="text-white">Expediente ordinário:</strong> {workRules.ordinaryStart} às{' '}
                {workRules.ordinaryEnd}
              </p>
            ) : (
              <p>
                <strong className="text-white">Final de semana / Dia não ordinário</strong> (escala preferencial de 24h)
              </p>
            )}
          </div>

          <div className="space-y-2.5">
            {selectedDayEvents.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center border border-dashed border-slate-700 rounded-xl">
                Nenhum plantão ou folga programada para esta data.
              </p>
            ) : (
              selectedDayEvents.map((ev) => (
                <div
                  key={ev.id}
                  className={`p-3 rounded-xl border text-xs ${
                    ev.type === '12h'
                      ? 'bg-blue-500/10 border-blue-500/25 text-blue-200'
                      : ev.type === '24h'
                        ? 'bg-yellow-500/10 border-yellow-500/25 text-yellow-200'
                        : 'bg-orange-500/10 border-orange-500/25 text-orange-200'
                  }`}
                >
                  <div className="flex items-center justify-between font-bold">
                    <span>
                      {ev.type === '12h'
                        ? 'Plantão Noturno 12h'
                        : ev.type === '24h'
                          ? 'Plantão 24 horas'
                          : 'Folga Programada'}
                    </span>
                    <span className="tabular-nums">
                      {ev.type === 'folga' ? `${ev.creditsOrDays}d` : `+${ev.creditsOrDays}d`}
                    </span>
                  </div>
                  <p className="mt-1 font-semibold text-white">{ev.officerName}</p>
                  {ev.startTime && (
                    <p className="mt-0.5 text-[11px] opacity-80 tabular-nums">
                      Horário: {ev.startTime} às {ev.endTime}
                    </p>
                  )}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Day Summary Modal */}
      {dayModalOpen && (
        <div
          className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4"
          onClick={() => setDayModalOpen(false)}
        >
          <div
            className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl max-h-[85vh] flex flex-col overflow-hidden shadow-2xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="px-6 py-4 bg-[#142B4A] text-white flex items-start justify-between gap-4">
              <div>
                <p className="text-xs font-semibold text-blue-200">Resumo dos Eventos do Dia</p>
                <h2 className="text-lg font-bold mt-0.5 tabular-nums">
                  {selectedDayWeekday}, {formatDateBR(selectedDay)}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setDayModalOpen(false)}
                aria-label="Fechar resumo do dia"
                className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <div className="p-6 space-y-5 overflow-y-auto">
              {selectedDayConflict?.hasConflict && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 space-y-1">
                  <p className="font-bold flex items-center gap-1.5">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    Conflito ou inconsistência identificada nesta data
                  </p>
                  {selectedDayConflict.reasons.map((r, i) => (
                    <p key={i}>• {r}</p>
                  ))}
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                  <div className="flex items-center justify-between text-[#2563EB] font-semibold">
                    <span>Noturno 12h</span>
                    <Moon className="w-3.5 h-3.5" />
                  </div>
                  <p className="text-xl font-bold text-slate-900 tabular-nums mt-1.5">
                    {selectedDaySummary.s12.length}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-yellow-50 border border-yellow-300">
                  <div className="flex items-center justify-between text-[#A16207] font-semibold">
                    <span>Plantões 24h</span>
                    <Sun className="w-3.5 h-3.5" />
                  </div>
                  <p className="text-xl font-bold text-slate-900 tabular-nums mt-1.5">
                    {selectedDaySummary.s24.length}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-orange-50 border border-orange-200">
                  <div className="flex items-center justify-between text-[#EA580C] font-semibold">
                    <span>Folgas no dia</span>
                    <CalendarCheck2 className="w-3.5 h-3.5" />
                  </div>
                  <p
                    className={`text-xl font-bold tabular-nums mt-1.5 ${
                      selectedDaySummary.slotCount >= maxPerDay
                        ? 'text-[#DC2626]'
                        : 'text-slate-900'
                    }`}
                  >
                    {selectedDaySummary.slotCount}/{maxPerDay}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <p className="text-[#16A34A] font-semibold">Vagas livres</p>
                  <p className="text-xl font-bold text-[#16A34A] tabular-nums mt-1.5">
                    {selectedDaySummary.freeSlots}
                  </p>
                </div>
              </div>

              <div className="px-4 py-3 rounded-xl bg-[#0F1B30] text-xs text-slate-200">
                {selectedDayHoliday ? (
                  <p>
                    <strong className="text-white">Feriado:</strong> {selectedDayHoliday} (sem expediente ordinário — escala
                    preferencial para plantão de 24 horas).
                  </p>
                ) : selectedDayIsOrdinary ? (
                  <p>
                    <strong className="text-white">Expediente ordinário:</strong> {workRules.ordinaryStart} às{' '}
                    {workRules.ordinaryEnd}
                  </p>
                ) : (
                  <p>
                    <strong className="text-white">Final de semana / Dia não ordinário:</strong> escala preferencial para
                    plantão de 24 horas.
                  </p>
                )}
              </div>

              {(filterType !== 'all' || filterOfficerId !== 'all') &&
                selectedDayAllEvents.length !== selectedDayEvents.length && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-800 flex items-center justify-between gap-3">
                    <span>
                      Exibindo {selectedDayEvents.length} de {selectedDayAllEvents.length} registro(s)
                      conforme os filtros ativos.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setFilterType('all');
                        setFilterOfficerId('all');
                      }}
                      className="px-2.5 py-1 bg-[#2563EB] text-white rounded-lg font-semibold hover:bg-[#1D4ED8] cursor-pointer shrink-0"
                    >
                      Mostrar todos
                    </button>
                  </div>
                )}

              <div className="space-y-2.5">
                <h3 className="text-xs font-bold text-slate-700">
                  Detalhamento de Serviços e Folgas ({selectedDayEvents.length})
                </h3>
                {selectedDayEvents.length === 0 ? (
                  <p className="text-sm text-slate-500 py-6 text-center border border-dashed border-slate-200 rounded-xl">
                    Nenhum plantão ou folga programada para esta data.
                  </p>
                ) : (
                  selectedDayEvents.map((ev) => (
                    <div
                      key={`modal_${ev.id}`}
                      className={`p-3.5 rounded-xl border text-sm ${
                        ev.type === '12h'
                          ? 'bg-blue-50 border-blue-200 text-blue-900'
                          : ev.type === '24h'
                            ? 'bg-yellow-50 border-yellow-300 text-yellow-900'
                            : 'bg-orange-50 border-orange-200 text-orange-900'
                      }`}
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span>
                          {ev.type === '12h'
                            ? 'Plantão Noturno 12h'
                            : ev.type === '24h'
                              ? 'Plantão 24 horas'
                              : 'Folga Programada'}
                        </span>
                        <span className="text-xs tabular-nums">
                          {ev.type === 'folga'
                            ? `${ev.creditsOrDays} ${ev.creditsOrDays === 1 ? 'dia' : 'dias'}`
                            : `+${ev.creditsOrDays} dias`}
                        </span>
                      </div>
                      <p className="mt-1 font-semibold text-sm text-slate-900">{ev.officerName}</p>
                      {ev.startTime && (
                        <p className="mt-0.5 text-xs opacity-80 tabular-nums">
                          Horário: {ev.startTime} às {ev.endTime}
                        </p>
                      )}
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex justify-end">
              <button
                type="button"
                onClick={() => setDayModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-xl cursor-pointer transition-colors"
              >
                Fechar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
