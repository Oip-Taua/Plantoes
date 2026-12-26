import { useMemo, useState } from 'react';
import {
  AlertCircle,
  AlertTriangle,
  CalendarDays,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import {
  formatDateBR,
  getHolidayName,
  getMonthCalendarDays,
  getWeekdayIndex,
  inferModalityFromHours,
  isOrdinaryWorkday,
  MONTH_NAMES_PT,
  todayISODate,
  WEEKDAY_LABELS_FULL,
  WEEKDAY_LABELS_SHORT,
} from '../lib/dateUtils';
import { getOfficerAvatarClass, getOfficerInitials } from '../lib/uiHelpers';
import { createShift, deleteShift, updateShift } from '../services/firestoreService';
import type { Officer, Shift, ShiftModality, WorkRules } from '../types/domain';

interface ShiftsViewProps {
  officers: Officer[];
  shifts: Shift[];
  workRules: WorkRules;
  actor: { uid: string; name: string };
}

export function ShiftsView({ officers, shifts, workRules, actor }: ShiftsViewProps) {
  const activeOfficers = useMemo(
    () => officers.filter((o) => o.status === 'active'),
    [officers]
  );

  const [filterOfficer, setFilterOfficer] = useState<string>('all');
  const [filterModality, setFilterModality] = useState<'all' | ShiftModality>('all');
  const [filterMonth, setFilterMonth] = useState<string>('all');

  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Shift | null>(null);
  const [officerId, setOfficerId] = useState<string>('');
  const [date, setDate] = useState<string>(todayISODate());
  const [modality, setModality] = useState<ShiftModality>('12h');
  const [startTime, setStartTime] = useState<string>(workRules.shift12hStart);
  const [endTime, setEndTime] = useState<string>(workRules.shift12hEnd);
  const [notes, setNotes] = useState<string>('');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const [confirmDelete, setConfirmDelete] = useState<Shift | null>(null);

  const monthOptions = useMemo(() => {
    const set = new Set<string>();
    for (const s of shifts) {
      set.add(s.date.slice(0, 7));
    }
    return Array.from(set).sort((a, b) => b.localeCompare(a));
  }, [shifts]);

  const filteredShifts = useMemo(() => {
    return shifts.filter((s) => {
      if (filterOfficer !== 'all' && s.officerId !== filterOfficer) return false;
      if (filterModality !== 'all' && s.modality !== filterModality) return false;
      if (filterMonth !== 'all' && !s.date.startsWith(filterMonth)) return false;
      return true;
    });
  }, [shifts, filterOfficer, filterModality, filterMonth]);

  const predictedCredits =
    modality === '12h' ? workRules.shift12hCredits : workRules.shift24hCredits;

  const isDuplicatePreview = useMemo(() => {
    if (!officerId || !date) return false;
    return shifts.some(
      (s) =>
        s.id !== editing?.id &&
        s.officerId === officerId &&
        s.date === date &&
        s.modality === modality
    );
  }, [shifts, editing, officerId, date, modality]);

  function handleModalityChange(next: ShiftModality) {
    setModality(next);
    if (next === '12h') {
      setStartTime(workRules.shift12hStart);
      setEndTime(workRules.shift12hEnd);
    } else {
      setStartTime(workRules.shift24hStart);
      setEndTime(workRules.shift24hEnd);
    }
  }

  function handleTimeChange(nextStart: string, nextEnd: string) {
    setStartTime(nextStart);
    setEndTime(nextEnd);
    if (nextStart.length === 5 && nextEnd.length === 5) {
      setModality(inferModalityFromHours(nextStart, nextEnd));
    }
  }

  const today = todayISODate();
  const [calendarAnchor, setCalendarAnchor] = useState<string>(today);
  const [selectedDay, setSelectedDay] = useState<string>(today);
  const [dayModalOpen, setDayModalOpen] = useState<boolean>(false);

  const [calYear, calMonthNum] = calendarAnchor.split('-').map(Number);
  const calMonthIndex0 = calMonthNum - 1;

  const monthCells = useMemo(
    () => getMonthCalendarDays(calYear, calMonthIndex0),
    [calYear, calMonthIndex0]
  );

  const shiftsByDate = useMemo(() => {
    const map: Record<string, Shift[]> = {};
    for (const s of shifts) {
      if (filterOfficer !== 'all' && s.officerId !== filterOfficer) continue;
      if (filterModality !== 'all' && s.modality !== filterModality) continue;
      if (!map[s.date]) map[s.date] = [];
      map[s.date].push(s);
    }
    return map;
  }, [shifts, filterOfficer, filterModality]);

  const conflictDates = useMemo(() => {
    const byDate: Record<string, Set<string>> = {};
    const conflict = new Set<string>();
    for (const s of shifts) {
      if (!byDate[s.date]) byDate[s.date] = new Set();
      if (byDate[s.date].has(s.officerId)) {
        conflict.add(s.date);
      }
      byDate[s.date].add(s.officerId);
    }
    return conflict;
  }, [shifts]);

  const selectedDayShifts = shiftsByDate[selectedDay] || [];
  const selectedDayAllShifts = useMemo(
    () => shifts.filter((s) => s.date === selectedDay),
    [shifts, selectedDay]
  );
  const selectedDayWeekday = WEEKDAY_LABELS_FULL[getWeekdayIndex(selectedDay)] || '';
  const selectedDayHoliday = getHolidayName(selectedDay);
  const selectedDayIsOrdinary = isOrdinaryWorkday(selectedDay, workRules);
  const selectedDayCount12h = selectedDayShifts.filter((s) => s.modality === '12h').length;
  const selectedDayCount24h = selectedDayShifts.filter((s) => s.modality === '24h').length;
  const selectedDayTotalCredits = selectedDayShifts.reduce((acc, s) => acc + s.credits, 0);
  const selectedDayHasConflict = conflictDates.has(selectedDay);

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
    setOfficerId(activeOfficers[0]?.id || '');
    setDate(prefillDate || selectedDay || todayISODate());
    setModality('12h');
    setStartTime(workRules.shift12hStart);
    setEndTime(workRules.shift12hEnd);
    setNotes('');
    setErrorMsg(null);
    setModalOpen(true);
  }

  function openEdit(s: Shift) {
    setDayModalOpen(false);
    setEditing(s);
    setOfficerId(s.officerId);
    setDate(s.date);
    setModality(s.modality);
    setStartTime(s.startTime);
    setEndTime(s.endTime);
    setNotes(s.notes);
    setErrorMsg(null);
    setModalOpen(true);
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (!officerId) {
      setErrorMsg('Selecione o policial responsável.');
      return;
    }
    if (isDuplicatePreview) {
      setErrorMsg('Já existe um plantão desta modalidade para este policial nesta data.');
      return;
    }

    setSubmitting(true);
    setErrorMsg(null);
    try {
      if (editing) {
        await updateShift(editing.id, { date, modality, startTime, endTime, notes }, actor);
      } else {
        await createShift({ officerId, date, modality, startTime, endTime, notes }, actor);
      }
      setModalOpen(false);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao registrar plantão.');
    } finally {
      setSubmitting(false);
    }
  }

  async function handleConfirmDelete() {
    if (!confirmDelete) return;
    setSubmitting(true);
    try {
      await deleteShift(confirmDelete, actor);
      setConfirmDelete(null);
    } catch (err) {
      setErrorMsg(err instanceof Error ? err.message : 'Erro ao excluir plantão.');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
        <div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            Registro de Plantões
          </h1>
          <p className="text-sm text-slate-500 mt-1">
            Cada plantão registrado contabiliza automaticamente os créditos de folga no saldo do oficial investigador.
          </p>
        </div>

        <button
          type="button"
          onClick={() => openCreate()}
          disabled={activeOfficers.length === 0}
          className="inline-flex items-center gap-2 px-4 py-2.5 bg-[#2563EB] text-white text-sm font-semibold rounded-xl hover:bg-[#1D4ED8] active:scale-[0.99] disabled:opacity-50 transition-all whitespace-nowrap self-start cursor-pointer shadow-sm"
        >
          <Plus className="w-4 h-4" />
          Registrar plantão
        </button>
      </div>

      {/* Interactive Shifts Calendar (Light) + Dark Selected Day Panel */}
      <div className="grid grid-cols-1 xl:grid-cols-4 gap-6 items-start">
        <div className="xl:col-span-3 bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
          <div className="px-5 py-4 border-b border-slate-200 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-sm font-bold text-slate-900">
              Calendário de Plantões — {MONTH_NAMES_PT[calMonthIndex0]} {calYear}
            </h2>

            <div className="flex items-center gap-3">
              <div className="hidden sm:flex items-center gap-3.5 text-xs">
                <span className="inline-flex items-center gap-1.5 text-[#2563EB] font-semibold">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#2563EB]" />
                  Noturno 12h (+{workRules.shift12hCredits}d)
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#A16207] font-semibold">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#EAB308]" />
                  24h (+{workRules.shift24hCredits}d)
                </span>
                <span className="inline-flex items-center gap-1.5 text-slate-600 font-medium">
                  <span className="w-2.5 h-2.5 rounded-xs bg-slate-400" />
                  Expediente
                </span>
                <span className="inline-flex items-center gap-1.5 text-[#DC2626] font-semibold">
                  <span className="w-2.5 h-2.5 rounded-xs bg-[#DC2626]" />
                  Conflito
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
                    setCalendarAnchor(today);
                    setSelectedDay(today);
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
              const dayShifts = shiftsByDate[cell.iso] || [];
              const isSelected = cell.iso === selectedDay;
              const isToday = cell.iso === today;
              const holidayName = getHolidayName(cell.iso);
              const weekdayIdx = getWeekdayIndex(cell.iso);
              const isWeekend = weekdayIdx === 0 || weekdayIdx === 6;
              const isOrd = isOrdinaryWorkday(cell.iso, workRules);
              const hasConflict = conflictDates.has(cell.iso);

              return (
                <button
                  key={cell.iso}
                  type="button"
                  onClick={() => handleSelectDay(cell.iso)}
                  className={`min-h-[96px] p-2 text-left flex flex-col transition-colors cursor-pointer ${
                    !cell.inMonth
                      ? 'bg-slate-50 text-slate-400'
                      : hasConflict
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
                      {hasConflict && (
                        <span
                          title="Oficial com mais de um plantão no mesmo dia"
                          className="inline-flex items-center justify-center w-4 h-4 rounded bg-[#DC2626] text-white"
                        >
                          <AlertTriangle className="w-2.5 h-2.5" />
                        </span>
                      )}
                      {cell.inMonth && (
                        <span
                          title={holidayName || (isWeekend ? 'Fim de semana' : undefined)}
                          className={`px-1 rounded text-[9px] font-bold border ${
                            holidayName
                              ? 'bg-violet-200/85 text-violet-900 border-violet-300'
                              : isOrd
                                ? 'bg-slate-100 text-slate-600 border-slate-200'
                                : 'bg-sky-200/75 text-sky-900 border-sky-300'
                          }`}
                        >
                          {holidayName ? 'FER' : isOrd ? 'EXP' : 'FDS'}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="space-y-1 w-full">
                    {dayShifts.slice(0, 2).map((s) => (
                      <div
                        key={s.id}
                        className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold truncate border ${
                          s.modality === '12h'
                            ? 'bg-blue-50 text-blue-700 border-blue-200'
                            : 'bg-yellow-50 text-yellow-800 border-yellow-300'
                        }`}
                      >
                        {s.modality} · {s.officerName.split(' ')[0]}
                      </div>
                    ))}
                    {dayShifts.length > 2 && (
                      <p className="text-[10px] text-[#2563EB] font-bold pl-0.5">
                        +{dayShifts.length - 2} plantão(ões)
                      </p>
                    )}
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        {/* Selected Day Action Panel (Dark Contrast Highlight Box) */}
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

          {selectedDayHasConflict && (
            <div className="p-3 rounded-xl bg-red-500/15 border border-red-500/30 text-xs text-red-300 flex items-center gap-2 font-semibold">
              <AlertTriangle className="w-4 h-4 shrink-0" />
              Múltiplos plantões para o mesmo policial nesta data.
            </div>
          )}

          <div className="grid grid-cols-3 gap-2 text-xs">
            <div className="p-2.5 rounded-xl bg-blue-500/10 border border-blue-500/25 text-center">
              <p className="text-[10px] font-semibold text-blue-400">12h</p>
              <p className="text-base font-bold text-white tabular-nums">{selectedDayCount12h}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-yellow-500/10 border border-yellow-500/25 text-center">
              <p className="text-[10px] font-semibold text-yellow-400">24h</p>
              <p className="text-base font-bold text-white tabular-nums">{selectedDayCount24h}</p>
            </div>
            <div className="p-2.5 rounded-xl bg-emerald-500/10 border border-emerald-500/25 text-center">
              <p className="text-[10px] font-semibold text-emerald-400">Créditos</p>
              <p className="text-base font-bold text-emerald-400 tabular-nums">
                +{selectedDayTotalCredits}d
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openCreate(selectedDay)}
            disabled={activeOfficers.length === 0}
            className="w-full inline-flex items-center justify-center gap-2 px-3 py-2.5 bg-[#2563EB] text-white text-xs font-semibold rounded-xl hover:bg-[#1D4ED8] disabled:opacity-50 transition-all cursor-pointer shadow-xs"
          >
            <Plus className="w-3.5 h-3.5" />
            Registrar plantão em {formatDateBR(selectedDay)}
          </button>

          <div className="space-y-2.5">
            {selectedDayShifts.length === 0 ? (
              <p className="text-xs text-slate-400 py-4 text-center border border-dashed border-slate-700 rounded-xl">
                Nenhum plantão registrado nesta data.
              </p>
            ) : (
              selectedDayShifts.map((s) => (
                <div
                  key={s.id}
                  className={`p-3 rounded-xl border text-xs ${
                    s.modality === '12h'
                      ? 'bg-blue-500/10 border-blue-500/25 text-blue-200'
                      : 'bg-yellow-500/10 border-yellow-500/25 text-yellow-200'
                  }`}
                >
                  <div className="flex items-center justify-between font-bold">
                    <span>{s.modality === '12h' ? 'Noturno 12h' : 'Escala 24h'}</span>
                    <span className="text-emerald-400 tabular-nums">+{s.credits}d</span>
                  </div>
                  <p className="mt-1 font-semibold text-white">{s.officerName}</p>
                  <p className="text-[11px] opacity-80 tabular-nums">
                    {s.startTime} às {s.endTime}
                  </p>
                  <div className="mt-2.5 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openEdit(s)}
                      className="px-2.5 py-1 text-[11px] font-semibold text-white bg-[#F59E0B] hover:bg-[#D97706] rounded-lg cursor-pointer transition-colors"
                    >
                      Corrigir
                    </button>
                    <button
                      type="button"
                      onClick={() => setConfirmDelete(s)}
                      className="px-2.5 py-1 text-[11px] font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg cursor-pointer transition-colors"
                    >
                      Excluir
                    </button>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      </div>

      {/* Filters */}
      <div className="bg-white border border-slate-200 rounded-2xl p-4 flex flex-wrap items-center gap-4 shadow-xs">
        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1">Policial</label>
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

        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1">Modalidade</label>
          <select
            value={filterModality}
            onChange={(e) => setFilterModality(e.target.value as 'all' | ShiftModality)}
            className="px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 text-slate-900 rounded-xl focus:outline-none focus:bg-white focus:border-[#2563EB]"
          >
            <option value="all">Todas</option>
            <option value="12h">Plantão Noturno (12h)</option>
            <option value="24h">Plantão 24 horas</option>
          </select>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-500 mb-1">Competência</label>
          <select
            value={filterMonth}
            onChange={(e) => setFilterMonth(e.target.value)}
            className="px-3 py-1.5 text-sm bg-slate-50 border border-slate-200 text-slate-900 rounded-xl focus:outline-none focus:bg-white focus:border-[#2563EB]"
          >
            <option value="all">Todos os meses</option>
            {monthOptions.map((ym) => {
              const [y, m] = ym.split('-');
              return (
                <option key={ym} value={ym}>
                  {MONTH_NAMES_PT[Number(m) - 1]} / {y}
                </option>
              );
            })}
          </select>
        </div>
      </div>

      {/* Table + Mobile Cards */}
      <div className="bg-white border border-slate-200 rounded-2xl overflow-hidden shadow-xs">
        <div className="md:hidden divide-y divide-slate-100">
          {filteredShifts.map((s) => (
            <div key={`mob_${s.id}`} className="p-4 space-y-2.5 odd:bg-white even:bg-slate-50/70">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-bold text-slate-900 tabular-nums">
                  {formatDateBR(s.date)} · {s.startTime}–{s.endTime}
                </span>
                <span
                  className={`px-2 py-0.5 rounded-md text-[11px] font-semibold border ${
                    s.modality === '12h'
                      ? 'bg-blue-50 text-blue-700 border-blue-200'
                      : 'bg-yellow-50 text-yellow-800 border-yellow-300'
                  }`}
                >
                  {s.modality === '12h' ? 'Noturno 12h' : '24 horas'}
                </span>
              </div>
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2.5">
                  <div
                    className={`w-8 h-8 rounded-lg text-xs font-bold flex items-center justify-center shrink-0 ${getOfficerAvatarClass(s.officerName)}`}
                  >
                    {getOfficerInitials(s.officerName)}
                  </div>
                  <div>
                    <p className="text-sm font-semibold text-slate-900">{s.officerName}</p>
                    <p className="text-[11px] text-slate-500">Por {s.recordedByName}</p>
                  </div>
                </div>
                <span className="px-2 py-0.5 rounded-md text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 tabular-nums">
                  +{s.credits}d
                </span>
              </div>
              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => openEdit(s)}
                  className="flex-1 py-1.5 text-xs font-semibold text-white bg-[#F59E0B] hover:bg-[#D97706] rounded-lg cursor-pointer"
                >
                  Corrigir
                </button>
                <button
                  type="button"
                  onClick={() => setConfirmDelete(s)}
                  className="flex-1 py-1.5 text-xs font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg cursor-pointer"
                >
                  Excluir
                </button>
              </div>
            </div>
          ))}
          {filteredShifts.length === 0 && (
            <div className="py-10 text-center text-sm text-slate-500">
              Nenhum plantão registrado para os filtros selecionados.
            </div>
          )}
        </div>

        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="bg-[#142B4A] text-white text-xs font-semibold uppercase tracking-wide">
                <th className="py-3.5 px-6">Data</th>
                <th className="py-3.5 px-4">Policial responsável</th>
                <th className="py-3.5 px-4">Modalidade</th>
                <th className="py-3.5 px-4">Horário</th>
                <th className="py-3.5 px-4 text-right">Crédito gerado</th>
                <th className="py-3.5 px-4">Lançado por</th>
                <th className="py-3.5 px-4">Observações</th>
                <th className="py-3.5 px-6 text-right">Ações</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredShifts.map((s) => (
                <tr
                  key={s.id}
                  className="odd:bg-white even:bg-slate-50/70 hover:bg-blue-50/70 transition-colors"
                >
                  <td className="py-3.5 px-6 text-xs font-bold text-slate-900 tabular-nums whitespace-nowrap">
                    {formatDateBR(s.date)}
                  </td>
                  <td className="py-3.5 px-4">
                    <div className="flex items-center gap-2.5">
                      <div
                        className={`w-8 h-8 rounded-lg text-[11px] font-bold flex items-center justify-center shrink-0 ${getOfficerAvatarClass(s.officerName)}`}
                      >
                        {getOfficerInitials(s.officerName)}
                      </div>
                      <div>
                        <p className="font-semibold text-slate-900">{s.officerName}</p>
                        {s.officerBadge && (
                          <p className="text-xs text-slate-500">{s.officerBadge}</p>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="py-3.5 px-4">
                    <span
                      className={`inline-flex items-center px-2.5 py-0.5 rounded-md text-xs font-semibold border ${
                        s.modality === '12h'
                          ? 'bg-blue-50 text-blue-700 border-blue-200'
                          : 'bg-yellow-50 text-yellow-800 border-yellow-300'
                      }`}
                    >
                      {s.modality === '12h' ? 'Plantão Noturno 12h' : 'Plantão 24 horas'}
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-600 tabular-nums whitespace-nowrap">
                    {s.startTime} às {s.endTime}
                  </td>
                  <td className="py-3.5 px-4 text-right whitespace-nowrap">
                    <span className="inline-flex items-center px-2 py-0.5 rounded-md text-xs font-bold bg-emerald-50 text-emerald-700 border border-emerald-200 tabular-nums">
                      +{s.credits} dias
                    </span>
                  </td>
                  <td className="py-3.5 px-4 text-xs text-slate-600">{s.recordedByName}</td>
                  <td className="py-3.5 px-4 text-xs text-slate-500 max-w-xs truncate">
                    {s.notes || '—'}
                  </td>
                  <td className="py-3.5 px-6 text-right whitespace-nowrap">
                    <div className="inline-flex items-center gap-1.5">
                      <button
                        type="button"
                        onClick={() => openEdit(s)}
                        title="Corrigir plantão"
                        className="p-2 text-white bg-[#F59E0B] hover:bg-[#D97706] rounded-lg cursor-pointer transition-colors"
                      >
                        <Pencil className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDelete(s)}
                        title="Excluir plantão"
                        className="p-2 text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg cursor-pointer transition-colors"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </td>
                </tr>
              ))}
              {filteredShifts.length === 0 && (
                <tr>
                  <td colSpan={8} className="py-10 text-center text-sm text-slate-500">
                    Nenhum plantão registrado para os filtros selecionados.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create/Edit Shift Modal */}
      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-lg overflow-hidden shadow-2xl">
            <div className="px-6 py-4 bg-[#142B4A] text-white flex items-center justify-between">
              <h2 className="text-base font-bold">
                {editing ? 'Corrigir plantão realizado' : 'Registrar novo plantão'}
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
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Policial responsável *
                </label>
                <select
                  value={officerId}
                  disabled={Boolean(editing)}
                  onChange={(e) => setOfficerId(e.target.value)}
                  className="w-full px-3 py-2 text-sm border border-slate-200 rounded-xl bg-slate-50 text-slate-900 disabled:bg-slate-100 disabled:text-slate-500 focus:outline-none focus:bg-white focus:border-[#2563EB]"
                >
                  {activeOfficers.map((o) => (
                    <option key={o.id} value={o.id}>
                      {o.fullName} {o.badgeId ? `(${o.badgeId})` : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Data do plantão *
                  </label>
                  <input
                    type="date"
                    required
                    value={date}
                    onChange={(e) => setDate(e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 text-slate-900 rounded-xl focus:outline-none focus:bg-white focus:border-[#2563EB]"
                  />
                </div>

                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Modalidade *
                  </label>
                  <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 border border-slate-200 rounded-xl">
                    <button
                      type="button"
                      onClick={() => handleModalityChange('12h')}
                      className={`py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                        modality === '12h'
                          ? 'bg-[#2563EB] text-white shadow-xs'
                          : 'text-[#2563EB] hover:bg-blue-50'
                      }`}
                    >
                      Noturno 12h
                    </button>
                    <button
                      type="button"
                      onClick={() => handleModalityChange('24h')}
                      className={`py-1.5 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                        modality === '24h'
                          ? 'bg-[#CA8A04] text-white shadow-xs'
                          : 'text-[#A16207] hover:bg-yellow-50'
                      }`}
                    >
                      Escala 24h
                    </button>
                  </div>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-4">
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Horário de início
                  </label>
                  <input
                    type="time"
                    required
                    value={startTime}
                    onChange={(e) => handleTimeChange(e.target.value, endTime)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 text-slate-900 rounded-xl tabular-nums focus:outline-none focus:bg-white focus:border-[#2563EB]"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-slate-700 mb-1">
                    Horário de término
                  </label>
                  <input
                    type="time"
                    required
                    value={endTime}
                    onChange={(e) => handleTimeChange(startTime, e.target.value)}
                    className="w-full px-3 py-2 text-sm bg-slate-50 border border-slate-200 text-slate-900 rounded-xl tabular-nums focus:outline-none focus:bg-white focus:border-[#2563EB]"
                  />
                </div>
              </div>

              {/* Automatic Credit Calculation Banner */}
              {isDuplicatePreview ? (
                <div className="p-3.5 bg-red-50 border border-red-200 rounded-xl flex items-start gap-2.5 text-xs text-red-800">
                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    <p className="font-bold">Duplicidade detectada</p>
                    <p className="mt-0.5">
                      Este policial já possui um plantão de {modality} registrado em{' '}
                      {formatDateBR(date)}.
                    </p>
                  </div>
                </div>
              ) : (
                <div className="p-3.5 bg-emerald-50 border border-emerald-200 rounded-xl flex items-center justify-between text-xs text-emerald-800">
                  <div className="flex items-center gap-2 font-medium">
                    <CheckCircle2 className="w-4 h-4 shrink-0 text-[#16A34A]" />
                    <span>
                      Crédito automático ({modality === '12h' ? 'Plantão Noturno 12h' : 'Plantão 24h'}):
                    </span>
                  </div>
                  <span className="font-bold text-sm tabular-nums text-[#16A34A]">
                    +{predictedCredits} dias de folga
                  </span>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1">
                  Observações
                </label>
                <textarea
                  rows={2}
                  maxLength={500}
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Ocorrências, cobertura de escala ou observações operacionais..."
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
                  disabled={submitting || isDuplicatePreview}
                  className={`px-4 py-2 text-sm font-semibold text-white rounded-xl disabled:opacity-50 cursor-pointer shadow-xs transition-colors ${
                    editing
                      ? 'bg-[#F59E0B] hover:bg-[#D97706]'
                      : 'bg-[#16A34A] hover:bg-[#15803D]'
                  }`}
                >
                  {submitting ? 'Salvando...' : editing ? 'Salvar correção' : 'Confirmar plantão'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {confirmDelete && (
        <div className="fixed inset-0 z-50 bg-slate-900/55 backdrop-blur-xs flex items-center justify-center p-4">
          <div className="bg-white border border-slate-200 rounded-2xl w-full max-w-md p-6 shadow-2xl">
            <h3 className="text-base font-bold text-slate-900">Excluir registro de plantão</h3>
            <p className="text-sm text-slate-600 mt-2 leading-relaxed">
              Deseja excluir o plantão de <strong className="text-slate-900">{confirmDelete.modality}</strong> de{' '}
              <strong className="text-slate-900">{confirmDelete.officerName}</strong> em{' '}
              <strong className="text-slate-900">{formatDateBR(confirmDelete.date)}</strong>? O crédito de{' '}
              <strong className="text-slate-900">{confirmDelete.credits} dia(s)</strong> será estornado automaticamente do
              saldo do policial.
            </p>
            <div className="mt-6 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setConfirmDelete(null)}
                className="px-4 py-2 text-sm font-medium text-slate-700 bg-white border border-slate-200 rounded-xl hover:bg-slate-50 cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleConfirmDelete()}
                className="px-4 py-2 text-sm font-semibold text-white bg-[#DC2626] rounded-xl hover:bg-[#B91C1C] disabled:opacity-60 cursor-pointer"
              >
                {submitting ? 'Excluindo...' : 'Excluir e recalcular saldo'}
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
              {selectedDayHasConflict && (
                <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs text-red-800 flex items-center gap-2 font-bold">
                  <AlertTriangle className="w-4 h-4 shrink-0" />
                  Conflito detectado: oficial com múltiplos plantões nesta mesma data.
                </div>
              )}

              <div className="grid grid-cols-3 gap-3 text-xs">
                <div className="p-3 rounded-xl bg-blue-50 border border-blue-200">
                  <p className="text-[#2563EB] font-semibold">Noturno 12h</p>
                  <p className="text-xl font-bold text-slate-900 tabular-nums mt-1">
                    {selectedDayCount12h}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-yellow-50 border border-yellow-300">
                  <p className="text-[#A16207] font-semibold">Plantões 24h</p>
                  <p className="text-xl font-bold text-slate-900 tabular-nums mt-1">
                    {selectedDayCount24h}
                  </p>
                </div>
                <div className="p-3 rounded-xl bg-emerald-50 border border-emerald-200">
                  <p className="text-[#16A34A] font-semibold">Créditos gerados</p>
                  <p className="text-xl font-bold text-[#16A34A] tabular-nums mt-1">
                    +{selectedDayTotalCredits}d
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

              {(filterOfficer !== 'all' || filterModality !== 'all') &&
                selectedDayAllShifts.length !== selectedDayShifts.length && (
                  <div className="px-3.5 py-2.5 rounded-xl bg-blue-50 border border-blue-200 text-xs text-blue-800 flex items-center justify-between gap-3">
                    <span>
                      Exibindo {selectedDayShifts.length} de {selectedDayAllShifts.length} plantão(ões)
                      conforme os filtros ativos.
                    </span>
                    <button
                      type="button"
                      onClick={() => {
                        setFilterOfficer('all');
                        setFilterModality('all');
                      }}
                      className="px-2.5 py-1 bg-[#2563EB] text-white rounded-lg font-semibold hover:bg-[#1D4ED8] cursor-pointer shrink-0"
                    >
                      Mostrar todos
                    </button>
                  </div>
                )}

              <div className="space-y-2.5">
                <h3 className="text-xs font-bold text-slate-700">
                  Detalhamento de Plantões ({selectedDayShifts.length})
                </h3>
                {selectedDayShifts.length === 0 ? (
                  <p className="text-sm text-slate-500 py-6 text-center border border-dashed border-slate-200 rounded-xl">
                    Nenhum plantão registrado nesta data.
                  </p>
                ) : (
                  selectedDayShifts.map((s) => (
                    <div
                      key={`modal_${s.id}`}
                      className={`p-3.5 rounded-xl border text-sm ${
                        s.modality === '12h'
                          ? 'bg-blue-50 border-blue-200 text-blue-900'
                          : 'bg-yellow-50 border-yellow-300 text-yellow-900'
                      }`}
                    >
                      <div className="flex items-center justify-between font-bold">
                        <span>
                          {s.modality === '12h' ? 'Plantão Noturno 12h' : 'Plantão 24 horas'}
                        </span>
                        <span className="text-xs text-[#16A34A] tabular-nums">
                          +{s.credits} {s.credits === 1 ? 'dia' : 'dias'}
                        </span>
                      </div>
                      <p className="mt-1 font-semibold text-sm text-slate-900">{s.officerName}</p>
                      <p className="mt-0.5 text-xs opacity-80 tabular-nums">
                        Horário: {s.startTime} às {s.endTime}
                      </p>
                      {s.notes && (
                        <p className="mt-1.5 text-xs opacity-85">
                          Obs.: {s.notes}
                        </p>
                      )}
                      <div className="mt-2.5 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => openEdit(s)}
                          className="px-2.5 py-1 text-xs font-semibold text-white bg-[#F59E0B] hover:bg-[#D97706] rounded-lg cursor-pointer"
                        >
                          Corrigir
                        </button>
                        <button
                          type="button"
                          onClick={() => {
                            setDayModalOpen(false);
                            setConfirmDelete(s);
                          }}
                          className="px-2.5 py-1 text-xs font-semibold text-white bg-[#DC2626] hover:bg-[#B91C1C] rounded-lg cursor-pointer"
                        >
                          Excluir
                        </button>
                      </div>
                    </div>
                  ))
                )}
              </div>
            </div>

            <div className="px-6 py-3.5 border-t border-slate-200 bg-slate-50 flex items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => openCreate(selectedDay)}
                disabled={activeOfficers.length === 0}
                className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#2563EB] hover:bg-[#1D4ED8] disabled:opacity-50 rounded-xl cursor-pointer transition-colors"
              >
                <Plus className="w-3.5 h-3.5" />
                Registrar plantão nesta data
              </button>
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
