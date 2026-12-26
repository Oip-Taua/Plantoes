import { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CalendarCheck2,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Lock,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  buildOriginSummaryForNewTimeOff,
  formatDateBR,
  getDateRangeISO,
  getHolidayName,
  getMonthCalendarDays,
  getWeekdayIndex,
  isOrdinaryWorkday,
  isTodayOrFuture,
  MONTH_NAMES_PT,
  todayISODate,
  WEEKDAY_LABELS_FULL,
  WEEKDAY_LABELS_SHORT,
} from '../lib/dateUtils';
import { getOfficerAvatarClass, getOfficerInitials } from '../lib/uiHelpers';
import { createTimeOff, deleteTimeOff, updateTimeOff } from '../services/firestoreService';
import type { DailyTimeOffSlot, Officer, Shift, TimeOff, WorkRules } from '../types/domain';

interface TimeOffsViewProps {
  isAdmin: boolean;
  myOfficer: Officer | null;
  officers: Officer[];
  shifts: Shift[];
  timeOffs: TimeOff[];
  dailySlots: Record<string, DailyTimeOffSlot>;
  workRules: WorkRules;
  actor: { uid: string; name: string };
}

export function TimeOffsView({
  isAdmin,
  myOfficer,
  officers,
  shifts,
  timeOffs,
  dailySlots,
  workRules,
  actor,
}: TimeOffsViewProps) {
  const selectableOfficers = useMemo(() => {
    if (!isAdmin) return myOfficer ? [myOfficer] : [];
    return officers.filter((o) => o.status === 'active');
  }, [isAdmin, myOfficer, officers]);

  const [filterOfficer, setFilterOfficer] = useState<string>('all');
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<TimeOff | null>(null);

  const [officerId, setOfficerId] = useState<string>('');
  const [startDate, setStartDate] = useState<string>(todayISODate());
  const [daysCount, setDaysCount] = useState<number>(1);
  const [reason, setReason] = useState<string>('');
  const [adminOverrideNegative, setAdminOverrideNegative] = useState<boolean>(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [confirmDelete, setConfirmDelete] = useState<TimeOff | null>(null);

  const maxPerDay = workRules.maxTimeOffPerDay ?? 2;
  const todayISO = todayISODate();

  const selectedOfficer = useMemo(
    () => officers.find((o) => o.id === officerId) || null,
    [officers, officerId]
  );

  const officerShifts = useMemo(
    () => shifts.filter((s) => s.officerId === officerId),
    [shifts, officerId]
  );

  const officerTimeOffs = useMemo(
    () => timeOffs.filter((t) => t.officerId === officerId),
    [timeOffs, officerId]
  );

  const coveredDates = useMemo(
    () => (startDate && daysCount >= 1 ? getDateRangeISO(startDate, daysCount) : []),
    [startDate, daysCount]
  );

  const quotaChecks = useMemo(() => {
    return coveredDates.map((d) => {
      const slot = dailySlots[d];
      const existingNames = slot
        ? slot.officerNames.filter((_, idx) => slot.timeOffIds[idx] !== editing?.id)
        : [];
      const existingIds = slot
        ? slot.officerIds.filter((_, idx) => slot.timeOffIds[idx] !== editing?.id)
        : [];

      const alreadyBooked = existingIds.includes(officerId);
      const countWithoutSelf = existingIds.length;
      const isFull = countWithoutSelf >= maxPerDay;

      return {
        date: d,
        countWithoutSelf,
        existingNames,
        alreadyBooked,
        isFull,
      };
    });
  }, [coveredDates, dailySlots, editing, officerId, maxPerDay]);

  const hasQuotaBlocker = quotaChecks.some((q) => q.isFull || q.alreadyBooked);

  const projectedBalance = useMemo(() => {
    if (!selectedOfficer) return 0;
    const oldDays = editing ? editing.daysCount : 0;
    return selectedOfficer.balance + oldDays - daysCount;
  }, [selectedOfficer, editing, daysCount]);

  const needsNegativeOverride = projectedBalance < 0;

  const traceabilityPreview = useMemo(() => {
    if (!officerId || !startDate) return '';
    return buildOriginSummaryForNewTimeOff(
      officerShifts,
      officerTimeOffs,
      startDate,
      daysCount,
      editing?.id
    ).originSummary;
  }, [officerId, officerShifts, officerTimeOffs, startDate, daysCount, editing]);

  const filteredTimeOffs = useMemo(() => {
    return timeOffs.filter((t) => {
      if (filterOfficer !== 'all' && t.officerId !== filterOfficer) return false;
      return true;
    });
  }, [timeOffs, filterOfficer]);

  const [calendarAnchor, setCalendarAnchor] = useState<string>(todayISO);
  const [selectedDay, setSelectedDay] = useState<string>(todayISO);
  const [dayModalOpen, setDayModalOpen] = useState<boolean>(false);

  const [calYear, calMonthNum] = calendarAnchor.split('-').map(Number);
  const calMonthIndex0 = calMonthNum - 1;

  const monthCells = useMemo(
    () => getMonthCalendarDays(calYear, calMonthIndex0),
    [calYear, calMonthIndex0]
  );

  const selectedDayTimeOffs = useMemo(
    () => timeOffs.filter((t) => t.dates.includes(selectedDay)),
    [timeOffs, selectedDay]
  );
  const selectedDaySlot = dailySlots[selectedDay];
  const selectedDayCount = selectedDaySlot?.count ?? 0;
  const selectedDayFreeSlots = Math.max(0, maxPerDay - selectedDayCount);
  const selectedDayIsFull = selectedDayCount >= maxPerDay;
  const selectedDayHasConflict = selectedDayCount > maxPerDay;
  const selectedDayWeekday = WEEKDAY_LABELS_FULL[getWeekdayIndex(selectedDay)] || '';
  const selectedDayHoliday = getHolidayName(selectedDay);
  const selectedDayIsOrdinary = isOrdinaryWorkday(selectedDay, workRules);
  const selectedDayIsPast = !isTodayOrFuture(selectedDay);
  const selectedDayCanBook =
    selectableOfficers.length > 0 && !selectedDayIsFull && !selectedDayIsPast;

  const selectedDayModalEntries = useMemo(() => {
    const byId = new Map(selectedDayTimeOffs.map((t) => [t.id, t]));
    const slot = selectedDaySlot;
    const entries: Array<{
      key: string;
      officerName: string;
      record: TimeOff | null;
    }> = [];
    const includedIds = new Set<string>();

    if (slot && slot.officerNames.length > 0) {
      slot.officerNames.forEach((name, idx) => {
        const tId = slot.timeOffIds[idx];
        const oId = slot.officerIds[idx];
        const matched =
          (tId ? byId.get(tId) : undefined) ||
          selectedDayTimeOffs.find((t) => t.officerId === oId) ||
          null;
        if (matched) includedIds.add(matched.id);
        entries.push({
          key: tId || `${selectedDay}_${oId || idx}`,
          officerName: matched?.officerName || name,
          record: matched,
        });
      });
    }

    for (const t of selectedDayTimeOffs) {
      if (!includedIds.has(t.id)) {
        entries.push({
          key: t.id,
          officerName: t.officerName,
          record: t,
        });
      }
    }

    return entries;
  }, [selectedDayTimeOffs, selectedDaySlot, selectedDay]);

  function handleSelectDay(iso: string) {
    setSelectedDay(iso);
    setDayModalOpen(true);
  }

  function navigateCalendar(deltaMonths: number) {
    const target = new Date(calYear, calMonthIndex0 + deltaMonths, 1, 12, 0, 0);
    setCalendarAnchor(
      `${target.getFullYear()}-${String(target.getMonth() + 1).padStart(2, '0')}-01`
    );
  }

  function openCreate(prefillDate?: string) {
    setDayModalOpen(false);
    setEditing(null);
    setOfficerId(selectableOfficers[0]?.id || myOfficer?.id || '');
    const targetDate = prefillDate || selectedDay || todayISO;
    setStartDate(targetDate < todayISO ? todayISO : targetDate);
    setDaysCount(1);
    setReason('');
    setAdminOverrideNegative(false);
    setErrorMsg(null);
    setModalOpen(true);
  }

  function isTimeOffPast(t: TimeOff): boolean {
    return !isTodayOrFuture(t.startDate);
  }

  function openEdit(t: TimeOff) {
    if (!canUserEditOrDelete(t)) return;
    setDayModalOpen(false);
    setEditing(t);
    setOfficerId(t.officerId);
    setStartDate(t.startDate);
    setDaysCount(t.daysCount);
    setReason(t.reason);
    setAdminOverrideNegative(t.adminOverrideNegative);
    setErrorMsg(null);
    setModalOpen(true);
  }

  function canUserEditOrDelete(t: TimeOff): boolean {
    if (isTimeOffPast(t)) return false;
    if (isAdmin) return true;
    return Boolean(myOfficer && t.officerId === myOfficer.id);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!officerId) {
      setErrorMsg('Nenhum policial selecionado.');
      return;
    }
    if (!isTodayOrFuture(startDate)) {
      setErrorMsg('Não é possível programar ou alterar folga para uma data que já passou.');
      return;
    }
    if (hasQuotaBlocker) {
      setErrorMsg(`Existe dia com limite máximo de ${maxPerDay} policiais de folga atingido.`);
      return;
    }
    if (needsNegativeOverride && !(isAdmin && adminOverrideNegative)) {
      setErrorMsg('Saldo insuficiente. Somente o administrador pode autorizar saldo negativo.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      if (editing) {
        await updateTimeOff(
          editing,
          { startDate, daysCount, reason, adminOverrideNegative },
          {
            actorUid: actor.uid,
            actorName: actor.name,
            isAdmin,
            officerShifts,
            officerTimeOffs,
          }
        );
      } else {
        await createTimeOff(
          { officerId, startDate, daysCount, reason, adminOverrideNegative },
          {
            actorUid: actor.uid,
            actorName: actor.name,
            isAdmin,
            officerShifts,
            officerTimeOffs,
          }
        );
      }
      setModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao registrar folga.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!confirmDelete) return;
    setSubmitting(true);
    setErrorMsg(null);
    try {
      await deleteTimeOff(confirmDelete, actor);
      setConfirmDelete(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao cancelar folga.');
    } finally {
      setSubmitting(false);
    }
  }

  const selectedDayOccupancyPct = Math.min(
    100,
    Math.round((selectedDayCount / Math.max(1, maxPerDay)) * 100)
  );

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Folgas Utilizadas e Programadas
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Regra ativa: máximo de {maxPerDay} policiais em folga compensatória por dia, com
            rastreabilidade automática dos plantões de origem.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openCreate()}
          disabled={selectableOfficers.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#F59E0B] text-white text-sm font-semibold rounded-xl hover:bg-[#D97706] active:scale-[0.99] disabled:opacity-50 transition-all whitespace-nowrap self-start cursor-pointer shadow-sm"
        >
          <Plus className="w-4 h-4" />
          {isAdmin ? 'Lançar folga' : 'Programar folga futura'}
        </button>
      </div>

      {/* Interactive Time-Off Calendar (Light) + Dark Daily Quota Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-6 items-start">
        <div className="xl:col-span-3 bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-slate-900">
              Calendário de Gozo de Folgas — {MONTH_NAMES_PT[calMonthIndex0]} {calYear}
            </h2>

            <div className="flex items-center gap-3">
              <div className="hidden sm:flex items-center gap-3.5 text-xs">
                <span className="inline-flex items-center gap-1.5 text-[#16A34A] font-semibold">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#16A34A]" />
                  Folga disponível
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#D97706] font-semibold">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#F59E0B]" />
                  Folga programada
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#DC2626] font-semibold">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#DC2626]" />
                  Lotado / Conflito
                </span>
                <span className="inline-flex items-center gap-1.5 text-violet-800 font-semibold">
                  <span className="w-2.5 h-2.5 rounded-xs bg-violet-400" />
                  Feriado
                </span>
                <span className="inline-flex items-center gap-1.5 text-sky-800 font-semibold">
                  <span className="w-2.5 h-2.5 rounded-xs bg-sky-400" />
                  Fim de semana
                </span>
              </div>

              <div className="flex items-center gap-1 bg-slate-100 border border-slate-200 rounded-xl p-1">
                <button
                  type="button"
                  onClick={() => navigateCalendar(-1)}
                  aria-label="Mês anterior"
                  className="p-1.5 text-slate-700 bg-white hover:bg-slate-50 hover:text-[#2563EB] rounded-lg cursor-pointer transition-colors shadow-2xs"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setCalendarAnchor(todayISO);
                    setSelectedDay(todayISO);
                  }}
                  className="px-3 py-1 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] rounded-lg whitespace-nowrap cursor-pointer transition-colors"
                >
                  Hoje
                </button>
                <button
                  type="button"
                  onClick={() => navigateCalendar(1)}
                  aria-label="Próximo mês"
                  className="p-1.5 text-slate-700 bg-white hover:bg-slate-50 hover:text-[#2563EB] rounded-lg cursor-pointer transition-colors shadow-2xs"
                >
                  <ChevronRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </div>

          <div className="grid grid-cols-7 bg-[#142B4A] text-white">
            {WEEKDAY_LABELS_SHORT.map((wd) => (
              <div key={wd} className="py-2.5 text-center text-xs font-semibold uppercase tracking-wider">
                {wd}
              </div>
            ))}
          </div>

          <div className="grid grid-cols-7 divide-x divide-y divide-slate-200">
            {monthCells.map((cell) => {
              const slot = dailySlots[cell.iso];
              const count = slot?.count ?? 0;
              const names = slot?.officerNames ?? [];
              const isFull = count >= maxPerDay;
              const isOver = count > maxPerDay;
              const isSelected = cell.iso === selectedDay;
              const isToday = cell.iso === todayISO;
              const holidayName = getHolidayName(cell.iso);
              const weekdayIdx = getWeekdayIndex(cell.iso);
              const isWeekend = weekdayIdx === 0 || weekdayIdx === 6;

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => handleSelectDay(cell.iso)}
                  className={`min-h-[96px] p-2 text-left flex flex-col transition-colors cursor-pointer ${
                    !cell.inMonth
                      ? 'bg-slate-50 text-slate-400'
                      : isOver
                        ? 'bg-red-100/75 hover:bg-red-100'
                        : holidayName
                          ? 'bg-violet-100/85 hover:bg-violet-100'
                          : isWeekend
                            ? 'bg-sky-100/70 hover:bg-sky-100'
                            : 'bg-white hover:bg-blue-50/40'
                  } ${isSelected ? 'ring-2 ring-inset ring-[#2563EB]' : ''}`}
                >
                  <div className="flex items-center justify-between w-full mb-1">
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
                      {cell.inMonth && holidayName && (
                        <span
                          title={holidayName}
                          className="px-1 rounded text-[9px] font-bold bg-violet-200/85 text-violet-900 border border-violet-300"
                        >
                          FER
                        </span>
                      )}
                      {cell.inMonth && !holidayName && isWeekend && (
                        <span
                          title="Fim de semana"
                          className="px-1 rounded text-[9px] font-bold bg-sky-200/75 text-sky-900 border border-sky-300"
                        >
                          FDS
                        </span>
                      )}
                      {count > 0 && (
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] tabular-nums font-bold border ${
                            isFull
                              ? 'bg-red-100 text-red-800 border-red-300'
                              : 'bg-emerald-100 text-emerald-800 border-emerald-300'
                          }`}
                        >
                          {count}/{maxPerDay}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1 w-full">
                    {names.slice(0, 2).map((nm, idx) => (
                      <div
                        key={`${cell.iso}_${idx}`}
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold truncate border ${
                          isOver
                            ? 'bg-red-50 text-red-700 border-red-200'
                            : 'bg-amber-50 text-amber-800 border-amber-200'
                        }`}
                      >
                        Folga · {nm.split(' ')[0]}
                      </div>
                    ))}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Quota & Action Panel (Dark Contrast Highlight Box) */}
        <div className="bg-[#0F1B30] text-white border border-slate-800 rounded-2xl p-5 space-y-4 shadow-xl">
          <div className="flex items-start justify-between gap-2 pb-3 border-b border-slate-800">
            <div>
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-[#142B4A] text-amber-300 border border-slate-700 flex items-center justify-center">
                  <CalendarDays className="w-4 h-4" />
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

          {selectedDayHasConflict && (
            <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-xs text-red-300 font-bold flex items-center gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              Excesso de folgas nesta data ({selectedDayCount}/{maxPerDay}).
            </div>
          )}

          <div className="grid grid-cols-2 gap-2.5 text-xs">
            <div className="p-3 rounded-xl bg-amber-500/10 border border-amber-500/25 text-center">
              <p className="text-[11px] font-semibold text-amber-400">Programadas</p>
              <p className="text-lg font-bold text-white tabular-nums mt-0.5">
                {selectedDayCount}
              </p>
            </div>
            <div className="p-3 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-center">
              <p className="text-[11px] font-semibold text-emerald-400">Vagas livres</p>
              <p
                className={`text-lg font-bold tabular-nums mt-0.5 ${
                  selectedDayIsFull ? 'text-red-400' : 'text-emerald-400'
                }`}
              >
                {selectedDayFreeSlots}
              </p>
            </div>
          </div>

          <div>
            <div className="flex items-center justify-between text-[11px] text-slate-400 mb-1.5 tabular-nums">
              <span>Ocupação do dia</span>
              <span
                className={`font-bold ${
                  selectedDayIsFull ? 'text-red-400' : 'text-emerald-400'
                }`}
              >
                {selectedDayCount}/{maxPerDay}
              </span>
            </div>
            <div className="w-full h-2 bg-slate-800 rounded-full overflow-hidden">
              <div
                className={`h-full rounded-full transition-all ${
                  selectedDayIsFull
                    ? 'bg-[#DC2626]'
                    : selectedDayCount > 0
                      ? 'bg-[#F59E0B]'
                      : 'bg-[#16A34A]'
                }`}
                style={{ width: `${selectedDayOccupancyPct}%` }}
              />
            </div>
          </div>

          {selectedDayIsPast ? (
            <div className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 bg-slate-800/80 text-slate-400 border border-slate-700 text-xs font-semibold rounded-xl">
              <Lock className="w-3.5 h-3.5 shrink-0" />
              Data encerrada · Programação bloqueada
            </div>
          ) : (
            <button
              type="button"
              onClick={() => openCreate(selectedDay)}
              disabled={!selectedDayCanBook}
              className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 bg-[#F59E0B] text-white text-xs font-semibold rounded-xl hover:bg-[#D97706] disabled:opacity-50 transition-all cursor-pointer shadow-xs"
            >
              <Plus className="w-3.5 h-3.5" />
              {selectedDayIsFull
                ? `Dia lotado (${maxPerDay}/${maxPerDay})`
                : `Programar folga em ${formatDateBR(selectedDay)}`}
            </button>
          )}

          <div className="space-y-2">
            <p className="text-xs font-bold text-slate-200">
              Policiais em folga nesta data:
            </p>
            {(selectedDaySlot?.officerNames ?? []).length === 0 ? (
              <p className="text-xs text-emerald-300 font-medium py-4 text-center bg-emerald-500/10 border border-dashed border-emerald-500/30 rounded-xl">
                Todas as {maxPerDay} vagas estão disponíveis neste dia.
              </p>
            ) : (
              (selectedDaySlot?.officerNames ?? []).map((nm, idx) => (
                <div
                  key={`${selectedDay}_n_${idx}`}
                  className="px-3.5 py-2.5 rounded-xl bg-amber-500/15 border border-amber-500/30 text-xs font-semibold text-amber-200"
                >
                  {nm}
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {isAdmin && (
        <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center gap-4 shadow-xs">
          <div>
            <label className="block text-xs font-semibold text-slate-500 mb-1">
              Filtrar por policial
            </label>
            <select
              value={filterOfficer}
              onChange={(e) => setFilterOfficer(e.target.value)}
              className="px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 text-slate-900 rounded-xl focus:outline-none focus:bg-white focus:border-[#2563EB]"
            >
              <option value="all">Todos os policiais</option>
              {officers.map((o) => (
                <option key={o.id} value={o.id}>
                  {o.fullName}
                </option>
              ))}
            </select>
          </div>
        </div>
      )}

      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        {/* Mobile Cards */}
        <div className="md:hidden divide-y divide-slate-100">
          {filteredTimeOffs.map((t) => {
            const editable = canUserEditOrDelete(t);
            return (
              <div key={`mob_${t.id}`} className="p-4 space-y-2.5 odd:bg-white even:bg-slate-50/70">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-bold text-slate-900 tabular-nums">
                    {formatDateBR(t.startDate)}
                    {t.dates.length > 1 ? ` até ${formatDateBR(t.dates[t.dates.length - 1])}` : ''}
                  </span>
                  <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 tabular-nums">
                    -{t.daysCount} d
                  </span>
                </div>
                <div className="flex items-center gap-2.5">
                  <div
                    className={`w-8 h-8 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 ${getOfficerAvatarClass(t.officerName)}`}
                  >
                    {getOfficerInitials(t.officerName)}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{t.officerName}</p>
                    <p className="text-[11px] text-slate-500">Por {t.recordedByName}</p>
                  </div>
                </div>
                {t.originSummary && (
                  <p className="text-xs text-slate-600 bg-slate-50 border border-slate-200 rounded-lg px-2.5 py-1.5">
                    {t.originSummary}
                  </p>
                )}
                {editable ? (
                  <div className="flex items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => openEdit(t)}
                      className="flex-1 py-1.5 text-xs font-semibold text-white bg-[#F59E0B] hover:bg-[#D97706] rounded-lg cursor-pointer"
                    >
                      Editar
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setErrorMsg(null);
                        setConfirmDelete(t);
                      }}
                      className="flex-1 py-1.5 text-xs font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg cursor-pointer"
                    >
                      Cancelar
                    </button>
                  </div>
                ) : isTimeOffPast(t) ? (
                  <div className="pt-1">
                    <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-[11px] font-semibold bg-slate-100 text-slate-500 border border-slate-200">
                      <Lock className="w-3 h-3" />
                      Data encerrada · Bloqueado
                    </span>
                  </div>
                ) : null}
              </div>
            );
          })}
          {filteredTimeOffs.length === 0 && (
            <div className="py-10 text-center text-sm text-slate-500">
              Nenhuma folga compensatória registrada.
            </div>
          )}
        </div>

        {/* Desktop Table */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#142B4A] text-white text-xs font-semibold uppercase tracking-wide">
                <th className="py-3.5 px-6">Período da folga</th>
                <th className="py-3.5 px-4">Policial</th>
                <th className="py-3.5 px-4 text-right">Dias</th>
                <th className="py-3.5 px-4">Origem dos créditos (Rastreabilidade)</th>
                <th className="py-3.5 px-4">Motivo / Observação</th>
                <th className="py-3.5 px-4">Lançado por</th>
                <th className="py-3.5 px-6 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredTimeOffs.map((t) => {
                const editable = canUserEditOrDelete(t);
                return (
                  <tr
                    key={t.id}
                    className="odd:bg-white even:bg-slate-50/70 hover:bg-blue-50/70 transition-colors"
                  >
                    <td className="py-3.5 px-6 whitespace-nowrap">
                      <p className="text-xs font-bold text-slate-900 tabular-nums">
                        {formatDateBR(t.startDate)}
                      </p>
                      {t.dates.length > 1 && (
                        <p className="text-[11px] text-slate-500 tabular-nums">
                          até {formatDateBR(t.dates[t.dates.length - 1])}
                        </p>
                      )}
                    </td>
                    <td className="py-3.5 px-4">
                      <div className="flex items-center gap-2.5">
                        <div
                          className={`w-8 h-8 rounded-lg text-[11px] font-bold flex items-center justify-center shrink-0 ${getOfficerAvatarClass(t.officerName)}`}
                        >
                          {getOfficerInitials(t.officerName)}
                        </div>
                        <div>
                          <p className="font-semibold text-slate-900">{t.officerName}</p>
                          {t.adminOverrideNegative && (
                            <span className="inline-block mt-0.5 px-1.5 py-0.5 rounded text-[10px] font-semibold bg-amber-50 text-amber-800 border border-amber-200">
                              Autorização administrativa
                            </span>
                          )}
                        </div>
                      </div>
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-amber-50 text-amber-800 border border-amber-200 tabular-nums">
                        -{t.daysCount} d
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600 max-w-xs">
                      {t.originSummary || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-500 max-w-xs">
                      {t.reason || '—'}
                    </td>
                    <td className="py-3.5 px-4 text-xs text-slate-600">{t.recordedByName}</td>
                    <td className="py-3.5 px-6 text-right whitespace-nowrap">
                      {editable ? (
                        <div className="inline-flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={() => openEdit(t)}
                            title="Corrigir folga"
                            className="p-2 text-white bg-[#F59E0B] hover:bg-[#D97706] rounded-lg cursor-pointer transition-colors"
                          >
                            <Pencil className="w-4 h-4" />
                          </button>
                          <button
                            type="button"
                            onClick={() => {
                              setErrorMsg(null);
                              setConfirmDelete(t);
                            }}
                            title="Cancelar folga"
                            className="p-2 text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg cursor-pointer transition-colors"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ) : isTimeOffPast(t) ? (
                        <span
                          title="Após passar a data da folga não é mais possível cancelar nem editar"
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md text-xs font-medium bg-slate-100 text-slate-500 border border-slate-200"
                        >
                          <Lock className="w-3 h-3" />
                          Data encerrada
                        </span>
                      ) : (
                        <span className="text-xs text-slate-400">Somente leitura</span>
                      )}
                    </td>
                  </tr>
                );
              })}
              {filteredTimeOffs.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-10 text-center text-sm text-slate-500">
                    Nenhuma folga compensatória registrada.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create/Edit TimeOff Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-xl max-h-[92vh] overflow-y-auto shadow-2xl">
            <div className="px-6 py-4 bg-[#142B4A] text-white flex items-center justify-between sticky top-0">
              <h2 className="text-base font-bold">
                {editing ? 'Corrigir folga programada' : 'Lançar folga utilizada'}
              </h2>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 text-slate-300 hover:text-white hover:bg-white/10 rounded-lg cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={(e) => void handleSubmit(e)} className="p-6 space-y-4">
              {errorMsg && (
                <div className="p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 font-medium">
                  {errorMsg}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">Policial *</label>
                <select
                  value={officerId}
                  disabled={!isAdmin || Boolean(editing)}
                  onChange={(e) => setOfficerId(e.target.value)}
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 text-slate-900 rounded-xl disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:bg-white focus:border-[#2563EB]"
                >
                  {selectableOfficers.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.fullName} — Saldo atual: {o.balance} dia(s)
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Data inicial da folga *
                  </label>
                  <input
                    type="date"
                    required
                    min={todayISO}
                    value={startDate}
                    onChange={(e) => setStartDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 text-slate-900 rounded-xl focus:outline-none focus:bg-white focus:border-[#2563EB]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Quantidade de dias *
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={15}
                    required
                    value={daysCount}
                    onChange={(e) =>
                      setDaysCount(Math.max(1, Math.min(15, Number(e.target.value) || 1)))
                    }
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 text-slate-900 rounded-xl tabular-nums focus:outline-none focus:bg-white focus:border-[#2563EB]"
                  />
                </div>
              </div>

              {/* Daily Quota Verification */}
              <div className="p-3.5 bg-slate-50 border border-slate-200 rounded-xl space-y-2">
                <p className="text-xs font-bold text-slate-800">
                  Verificação de vagas diárias (limite de {maxPerDay} policiais por dia)
                </p>
                <div className="space-y-1.5">
                  {quotaChecks.map((qc) => (
                    <div
                      key={qc.date}
                      className={`flex items-center justify-between text-xs px-3 py-1.5 rounded-lg border ${
                        qc.isFull || qc.alreadyBooked
                          ? 'bg-red-50 border-red-200 text-red-700 font-semibold'
                          : 'bg-emerald-50 border-emerald-200 text-emerald-700 font-semibold'
                      }`}
                    >
                      <span className="tabular-nums">{formatDateBR(qc.date)}</span>
                      <span>
                        {qc.alreadyBooked
                          ? 'Policial já possui folga neste dia'
                          : qc.isFull
                            ? `Lotado (${qc.countWithoutSelf}/${maxPerDay}: ${qc.existingNames.join(', ')})`
                            : `Disponível (${qc.countWithoutSelf}/${maxPerDay} ocupadas)`}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Balance & Traceability Preview */}
              {selectedOfficer && (
                <div
                  className={`p-3.5 rounded-xl border text-xs space-y-1.5 ${
                    needsNegativeOverride
                      ? 'bg-amber-50 border-amber-200 text-amber-900'
                      : 'bg-emerald-50 border-emerald-200 text-emerald-900'
                  }`}
                >
                  <div className="flex items-center justify-between font-bold">
                    <span className="inline-flex items-center gap-1.5">
                      {needsNegativeOverride ? (
                        <AlertTriangle className="w-4 h-4 text-[#D97706]" />
                      ) : (
                        <CalendarCheck2 className="w-4 h-4 text-[#16A34A]" />
                      )}
                      Projeção de saldo após lançamento
                    </span>
                    <span className="tabular-nums font-bold">
                      {selectedOfficer.balance}d → {projectedBalance}d
                    </span>
                  </div>
                  <p className="text-[11px] opacity-90">
                    <strong>Origem dos créditos:</strong> {traceabilityPreview}
                  </p>

                  {needsNegativeOverride && isAdmin && (
                    <label className="flex items-center gap-2 pt-1.5 text-xs font-semibold text-amber-800 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={adminOverrideNegative}
                        onChange={(e) => setAdminOverrideNegative(e.target.checked)}
                        className="rounded border-amber-400 bg-white"
                      />
                      Autorizar saldo negativo administrativamente
                    </label>
                  )}
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Motivo ou observação
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Ex.: Compensação referente aos plantões de dezembro..."
                  className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 text-slate-900 placeholder:text-slate-400 rounded-xl focus:outline-none focus:bg-white focus:border-[#2563EB]"
                />
              </div>

              <div className="text-xs text-slate-500">
                Responsável pelo lançamento: <strong className="text-slate-900">{actor.name}</strong>
              </div>

              <div className="pt-2 flex items-center justify-end gap-3">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  disabled={
                    submitting ||
                    hasQuotaBlocker ||
                    (needsNegativeOverride && !(isAdmin && adminOverrideNegative))
                  }
                  className={`px-4 py-2 text-sm font-semibold text-white rounded-xl disabled:opacity-50 cursor-pointer shadow-xs transition-colors ${
                    editing
                      ? 'bg-[#F59E0B] hover:bg-[#D97706]'
                      : 'bg-[#16A34A] hover:bg-[#15803D]'
                  }`}
                >
                  {submitting ? 'Processando...' : editing ? 'Salvar alterações' : 'Confirmar folga'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900">Cancelar lançamento de folga</h3>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Deseja cancelar a folga de <strong className="text-slate-900">{confirmDelete.officerName}</strong> marcada para{' '}
              <strong className="text-slate-900">{formatDateBR(confirmDelete.startDate)}</strong> ({confirmDelete.daysCount}{' '}
              dia(s))? Os dias serão estornados ao saldo e as vagas diárias serão liberadas.
            </p>
            {errorMsg && (
              <div className="mt-3 p-3 bg-red-50 border border-red-200 rounded-xl text-xs text-red-700 font-medium">
                {errorMsg}
              </div>
            )}
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
              >
                Voltar
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#DC2626] rounded-xl hover:bg-[#B91C1C] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Cancelando...' : 'Confirmar cancelamento'}
              </button>
            </div>
          </div>
        </div>
      )}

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
                <p className="text-xs font-semibold text-amber-300">Resumo dos Eventos do Dia</p>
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
              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200">
                  <p className="text-[#D97706] font-semibold">Folgas no dia</p>
                  <p
                    className={`text-xl font-bold tabular-nums mt-1 ${
                      selectedDayIsFull ? 'text-[#DC2626]' : 'text-slate-900'
                    }`}
                  >
                    {selectedDayCount}/{maxPerDay}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <p className="text-[#16A34A] font-semibold">Vagas livres</p>
                  <p className="text-xl font-bold text-[#16A34A] tabular-nums mt-1">
                    {selectedDayFreeSlots}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-slate-50 border border-slate-200">
                  <p className="text-slate-500 font-semibold">Situação</p>
                  <p
                    className={`text-sm font-bold mt-2 ${
                      selectedDayIsFull ? 'text-[#DC2626]' : 'text-[#16A34A]'
                    }`}
                  >
                    {selectedDayIsFull ? 'Limite atingido' : 'Com vaga'}
                  </p>
                </div>
              </div>

              <div className="px-4 py-3 rounded-xl bg-[#0F1B30] text-xs text-slate-200">
                {selectedDayHoliday ? (
                  <p>
                    <strong className="text-white">Feriado:</strong> {selectedDayHoliday} (sem expediente ordinário)
                  </p>
                ) : selectedDayIsOrdinary ? (
                  <p>
                    <strong className="text-white">Expediente ordinário:</strong> {workRules.ordinaryStart} às{' '}
                    {workRules.ordinaryEnd}
                  </p>
                ) : (
                  <p>
                    <strong className="text-white">Final de semana / Dia não ordinário</strong>
                  </p>
                )}
              </div>

              <div className="space-y-2.5">
                <h3 className="text-xs font-bold text-slate-700">
                  Policiais em Folga nesta Data ({selectedDayModalEntries.length})
                </h3>
                {selectedDayModalEntries.length === 0 ? (
                  <p className="text-sm text-emerald-700 py-6 text-center bg-emerald-50 border border-dashed border-emerald-200 rounded-xl">
                    Todas as {maxPerDay} vagas de folga estão livres nesta data.
                  </p>
                ) : (
                  selectedDayModalEntries.map((entry) => {
                    const t = entry.record;
                    return (
                      <div
                        key={`modal_timeoff_${entry.key}`}
                        className="p-3.5 rounded-xl border bg-amber-50 border-amber-200 text-amber-900 text-sm"
                      >
                        <div className="flex items-center justify-between font-bold">
                          <span className="text-slate-900">{entry.officerName}</span>
                          {t && (
                            <span className="text-xs tabular-nums text-[#D97706]">
                              {t.daysCount} {t.daysCount === 1 ? 'dia' : 'dias'}
                            </span>
                          )}
                        </div>
                        {t ? (
                          <>
                            <p className="mt-1 text-xs opacity-90 tabular-nums">
                              {t.dates.length > 1
                                ? `Período: ${formatDateBR(t.startDate)} até ${formatDateBR(t.dates[t.dates.length - 1])}`
                                : `Data: ${formatDateBR(t.startDate)}`}
                            </p>
                            {t.originSummary && (
                              <p className="mt-1 text-xs opacity-85">
                                Origem: {t.originSummary}
                              </p>
                            )}
                            {t.reason && (
                              <p className="mt-1 text-xs opacity-85">
                                Obs.: {t.reason}
                              </p>
                            )}
                            {canUserEditOrDelete(t) ? (
                              <div className="mt-2.5 flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => openEdit(t)}
                                  className="px-2.5 py-1 text-xs font-semibold text-white bg-[#F59E0B] hover:bg-[#D97706] rounded-lg cursor-pointer"
                                >
                                  Editar
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setDayModalOpen(false);
                                    setErrorMsg(null);
                                    setConfirmDelete(t);
                                  }}
                                  className="px-2.5 py-1 text-xs font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg cursor-pointer"
                                >
                                  Cancelar folga
                                </button>
                              </div>
                            ) : isTimeOffPast(t) ? (
                              <p className="mt-2.5 inline-flex items-center gap-1.5 text-[11px] font-semibold text-slate-500">
                                <Lock className="w-3 h-3" />
                                Data encerrada — edição e cancelamento bloqueados
                              </p>
                            ) : null}
                          </>
                        ) : (
                          <p className="mt-1 text-xs opacity-85">
                            Folga compensatória registrada nesta data.
                          </p>
                        )}
                      </div>
                    );
                  })
                )}
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              {selectedDayIsPast ? (
                <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-500">
                  <Lock className="w-3.5 h-3.5 shrink-0" />
                  Data encerrada · Programação indisponível
                </span>
              ) : (
                <button
                  type="button"
                  onClick={() => openCreate(selectedDay)}
                  disabled={!selectedDayCanBook}
                  className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#F59E0B] hover:bg-[#D97706] disabled:opacity-50 rounded-xl cursor-pointer transition-colors"
                >
                  <Plus className="w-3.5 h-3.5" />
                  {selectedDayIsFull
                    ? `Dia lotado (${maxPerDay}/${maxPerDay})`
                    : 'Programar folga nesta data'}
                </button>
              )}
              <button
                type="button"
                onClick={() => setDayModalOpen(false)}
                className="px-4 py-2 text-xs font-semibold text-slate-700 bg-white border border-slate-200 hover:bg-slate-100 rounded-xl cursor-pointer transition-colors"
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
